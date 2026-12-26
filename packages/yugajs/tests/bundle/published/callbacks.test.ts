/**
 * A public function that takes a value first can be a callback: `dates.map(yuga)` gives what
 * `yuga(date)` gives for each, although `map` also passes the index and the array. The functions
 * are read from the factory's types. One whose second parameter takes a number, so the index is a
 * real argument, is left out.
 */
import { execFileSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript-6.0";
import { addonsOf, allAddons, installApp, program, strict } from "./app.js";

const app = installApp();
const addons = addonsOf(app);

afterAll(app.remove);

// NOTE: Their second argument is real though no number is one (a zone, a second date, options), so
// by design they aren't callbacks.
const byDesign = ["parseZone", "tz", "interval", "recurrence", "preciseDiff", "min", "max"];

const values = {
  string: `["2024-01-01", "2024-02-02", "2024-03-03"]`,
  Date: `[new Date("2024-01-01T00:00Z"), new Date("2024-02-02T00:00Z"), new Date("2024-03-03T00:00Z")]`,
  number: `[1700000000000, 86400000, 2]`,
};

/**
 * `yuga`, `yuga.utc`, `yuga.tz.guess`…, with the kinds of value each takes as the only argument.
 */
const functionsOf = (setup: string, name: string) => {
  const probe = app.write(
    `callbacks/${name}.ts`,
    `${setup}\nexport const probe = [yuga, new Date()] as const;\n`
  );
  const compiled = program([probe], { ...strict, lib: ["lib.es2022.d.ts"] });
  const checker = compiled.getTypeChecker();
  const source = compiled.getSourceFile(probe)!;
  const statement = <ts.VariableStatement>source.statements.at(-1);
  const [factory, date] = checker.getTypeArguments(
    <ts.TypeReference>checker.getTypeAtLocation(statement.declarationList.declarations[0]!.name)
  );
  const samples = {
    string: checker.getStringType(),
    Date: date!,
    number: checker.getNumberType(),
  };
  const found: { path: string; kind: keyof typeof values }[] = [];
  const visit = (type: ts.Type, path: string, depth: number) => {
    for (const kind of <(keyof typeof values)[]>Object.keys(samples)) {
      const taking = type.getCallSignatures().filter((signature) => {
        const [first, ...rest] = signature.getParameters();
        const required = rest.filter(
          (parameter) =>
            !checker.isOptionalParameter(<ts.ParameterDeclaration>parameter.valueDeclaration)
        );

        return (
          !!first &&
          !required.length &&
          checker.isTypeAssignableTo(
            samples[kind],
            checker.getTypeOfSymbolAtLocation(first, source)
          )
        );
      });
      const indexed = type.getCallSignatures().some((signature) => {
        const second = signature.getParameters()[1];

        return (
          !!second &&
          checker.isTypeAssignableTo(
            samples.number,
            checker.getTypeOfSymbolAtLocation(second, source)
          )
        );
      });

      if (taking.length && !indexed) found.push({ path, kind });
    }

    if (depth)
      for (const property of checker.getPropertiesOfType(type))
        if (
          /^[a-z]\w*$/i.test(property.name) &&
          !["prototype", "constructor"].includes(property.name)
        )
          visit(
            checker.getTypeOfSymbolAtLocation(property, source),
            `${path}.${property.name}`,
            depth - 1
          );
  };

  visit(factory!, "yuga", 2);

  // NOTE: What every function has from `Function` isn't yuga's.
  return found.filter(
    ({ path }) =>
      !/\.(apply|call|bind|toString)$/.test(path) &&
      !byDesign.some((method) => path === `yuga.${method}`)
  );
};

const differences = (setup: string, name: string) => {
  const functions = functionsOf(setup, name);
  const script = app.write(
    `callbacks/${name}.mjs`,
    `${setup.replace("export ", "")}
const text = (value) => {
  if (value === null || typeof value !== "object") return String(value);
  if (Array.isArray(value)) return value.map(text).join();
  if (value.isValid?.() === false) return "invalid";
  return String(value.toISOString?.() ?? value);
};
const attempt = (run) => {
  try {
    return run();
  } catch {
    return "throws";
  }
};
const found = [];
${functions
  .map(
    ({ path, kind }) => `{
  const values = ${values[kind]};
  const alone = attempt(() => values.map((value) => text(${path}(value))).join(" "));
  const mapped = attempt(() => values.map(${path}).map(text).join(" "));
  if (alone !== mapped) found.push("${path} over ${kind}s");
}`
  )
  .join("\n")}
console.log(JSON.stringify(found));
process.exit(0);
`
  );
  const output = execFileSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...process.env, TZ: "UTC", NODE_ENV: "production" },
  });

  return { count: functions.length, found: <string[]>JSON.parse(output) };
};

describe("A public function as a callback", () => {
  it("should give with `map` what it gives for the value alone", () => {
    const bare = differences(`import { yuga } from "yugajs";`, "bare");
    const all = differences(allAddons(addons), "all");

    expect(all.count).toBeGreaterThan(bare.count);
    expect([...new Set([...bare.found, ...all.found])]).toEqual([]);
  }, 60_000);
});
