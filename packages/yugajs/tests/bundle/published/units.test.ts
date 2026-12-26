/**
 * Every spelling of every unit, on every method that takes one: what the compiler says against what
 * the built package does. A spelling a method reads changes its result from the one for a unit that
 * doesn't exist, and the types accept exactly those. The units and the methods are read from the
 * declarations.
 */
import { execFileSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript-6.0";
import { addonsOf, allAddons, installApp, program, type Addon } from "./app.js";

const app = installApp();
const addons = addonsOf(app);

afterAll(app.remove);

// NOTE: Mismatches that are meant, each with its reason.
const approved = [
  // A stream: telling its units apart takes waiting for it.
  { call: /\.every\(/, reason: "needs a clock" },
  // NOTE: The entries below are open mistakes, not decisions: the fix of one removes its entry (a
  // test fails while an entry matches nothing).
  { call: /\("Isoweeks?"\)$/, reason: "open: this casing of `isoWeek` isn't typed" },
  {
    call: /^(factory\.duration|span\.\w+)\("(MS|S|H|W|Y|[Ii][sS][oO][wW][eE][eE][kK][sS]?)"\)$/,
    reason: "open: a duration's units lack spellings that work",
  },
  {
    call: /^span\.get\("([Dd](ate|ATE)[sS]?|(quarter|Quarter|QUARTER)[sS]?|D|q|Q)"\)$/,
    reason: "open: `get` gives 0 for these, `NaN` for a unit it doesn't know",
  },
  {
    call: /^(factory\.recurrence|rule\.with)\("[Ii][sS][oO][wW][eE][eE][kK][sS]?"\)$/,
    reason: "open: a rule's `frequency` doesn't type `isoWeek`",
  },
];

const receivers = [
  { name: "factory", code: "yuga" },
  { name: "day", code: `yuga("2024-05-15T12:34:56.789Z")` },
  { name: "span", code: "yuga.duration(90061001001)" },
  { name: "range", code: `yuga.interval(yuga("2024-05-14T00:00Z"), yuga("2024-05-17T00:00Z"))` },
  { name: "rule", code: `yuga.recurrence({ frequency: "day", start: yuga("2024-05-15T00:00Z") })` },
];
// NOTE: Values for the other parameters: a method is called once with each, so that one value a unit
// happens not to change (`set("day", 3)` on a Wednesday) doesn't hide it.
const instants = [
  `yuga("2024-05-15T12:34:56.789Z")`,
  `yuga("2024-05-15T12:34:56.790Z")`,
  `yuga("2024-05-14T00:00:00Z")`,
  `yuga("2024-05-16T00:00:00Z")`,
  `yuga("2019-02-03T04:05:06Z")`,
  `yuga("2031-09-02T03:04:05Z")`,
];
const numbers = ["2", "3"];

interface Call {
  method: string;
  /**
   * The call, `$U` where the unit goes.
   */
  variants: string[];
}

/**
 * The methods of the factory's values that take a unit, with calls of them.
 */
const callsOf = (factory: string, setup: string): { units: string[]; calls: Call[] } => {
  const probe = app.write(
    `units/${factory}.probe.ts`,
    `${setup}
import type { yuga as types } from "yugajs";
export declare const unit: types.Unit;
export const receivers = {
${receivers.map(({ name, code }) => `  ${name}: () => ${code},`).join("\n")}
};`
  );
  const compiled = program([probe], {
    lib: ["lib.es2022.d.ts"],
    types: [],
    module: ts.ModuleKind.NodeNext,
    strict: true,
    noEmit: true,
  });
  const checker = compiled.getTypeChecker();
  const source = compiled.getSourceFile(probe)!;
  const declarations = source.statements
    .filter((statement) => ts.isVariableStatement(statement))
    .map((statement) => statement.declarationList.declarations[0]!);
  const declared = (name: string) =>
    declarations.find((declaration) => declaration.name.getText() === name)!;
  const literals = (type: ts.Type): string[] =>
    type.isUnion() ? type.types.flatMap(literals) : type.isStringLiteral() ? [type.value] : [];
  const spelled = literals(checker.getTypeAtLocation(declared("unit").name));
  const units = [
    ...new Set(
      spelled.flatMap((unit) =>
        unit.length === 1 || unit === "ms"
          ? [unit]
          : [unit, unit.toLowerCase(), unit.toUpperCase(), unit[0]!.toUpperCase() + unit.slice(1)]
      )
    ),
  ];
  const day = checker.getStringLiteralType("day");
  const instance = checker.getTypeAtLocation(declared("receivers").name);
  const members = (<ts.ObjectLiteralExpression>declared("receivers").initializer).properties;
  const make = checker
    .getTypeAtLocation(members.find((member) => member.name!.getText() === "day")!)
    .getCallSignatures()[0]!
    .getReturnType();
  const takesUnit = (type: ts.Type) =>
    checker.isTypeAssignableTo(day, type) &&
    // A `string` parameter takes "day" too: a unit's doesn't take any text.
    !checker.isTypeAssignableTo(checker.getStringType(), type);
  // NOTE: A parameter that takes a date and a number is tried with both, one call list each.
  const fill = (type: ts.Type, n: number, prefer: "instant" | "number") => {
    const instant = checker.isTypeAssignableTo(make, type)
      ? instants[n % instants.length]
      : undefined;
    const number = checker.isTypeAssignableTo(checker.getNumberType(), type)
      ? numbers[n % numbers.length]
      : undefined;

    return prefer === "instant" ? (instant ?? number) : (number ?? instant);
  };
  const calls: Call[] = [];

  for (const member of members) {
    const receiver = member.name!.getText();
    const type = checker.getTypeAtLocation(member).getCallSignatures()[0]!.getReturnType();

    // NOTE: A factory without the addon that makes this value.
    if (type.flags & ts.TypeFlags.Any || instance.flags & ts.TypeFlags.Any) continue;

    for (const property of checker.getPropertiesOfType(type)) {
      if (property.name.startsWith("$") || !/^\w+$/.test(property.name)) continue;

      for (const signature of checker
        .getTypeOfSymbolAtLocation(property, source)
        .getCallSignatures()) {
        const parameters = signature.getParameters().map((parameter) => ({
          type: checker.getTypeOfSymbolAtLocation(parameter, source),
          optional: checker.isOptionalParameter(
            <ts.ParameterDeclaration>parameter.valueDeclaration
          ),
        }));
        const at = parameters.findIndex((parameter) =>
          takesUnit(checker.getNonNullableType(parameter.type))
        );

        if (at === -1) {
          // NOTE: A unit that is an option of the first argument, a recurrence rule's `frequency`.
          const options = parameters[0] ? checker.getPropertiesOfType(parameters[0].type) : [];
          const option = options.find((candidate) =>
            takesUnit(
              checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(candidate, source))
            )
          );

          if (!option) continue;

          const start = options.some(({ name }) => name === "start")
            ? `start: ${instants[0]!}, `
            : "";

          calls.push({
            method: `${receiver}.${property.name}`,
            variants: [`${receiver}().${property.name}({ ${start}${option.name}: "$U" })`],
          });
          break;
        }

        const variants = (<const>["instant", "number"]).flatMap((prefer) =>
          instants.flatMap((_, n) => {
            const others = parameters.flatMap((parameter, i) =>
              i === at || (i > at && parameter.optional)
                ? []
                : [fill(parameter.type, n + i, prefer)]
            );

            if (others.includes(undefined)) return [];

            const args = others.toSpliced(at, 0, '"$U"');

            return [`${receiver}().${property.name}(${args.join(", ")})`];
          })
        );

        if (variants.length) {
          calls.push({ method: `${receiver}.${property.name}`, variants: [...new Set(variants)] });
          break;
        }
      }
    }
  }

  return { units, calls };
};

/**
 * What the built package returns for every call, in a process of its own.
 */
const resultsOf = (factory: string, setup: string, calls: string[]) => {
  const script = app.write(
    `units/${factory}.mjs`,
    `${setup}
const receivers = {
${receivers.map(({ name, code }) => `  ${name}: () => ${code},`).join("\n")}
};
const text = (value) =>
  value === null || typeof value !== "object"
    ? String(value)
    : Array.isArray(value)
      ? value.slice(0, 5).map(text).join()
      : Symbol.iterator in value && !("toISOString" in value)
        ? Iterator.from(value).take(5).toArray().map(text).join()
      : value.isValid?.() === false
        ? "invalid"
        : String(value.toISOString?.() ?? value);
const results = [];
for (const call of [
${calls.map((call) => `  ({ ${receivers.map(({ name }) => name).join(", ")} }) => ${call},`).join("\n")}
]) {
  try {
    results.push(text(call(receivers)));
  } catch {
    results.push("throws");
  }
}
console.log(JSON.stringify(results));
`
  );

  return <string[]>JSON.parse(
    execFileSync(process.execPath, [script], {
      encoding: "utf8",
      env: { ...process.env, TZ: "UTC", NODE_ENV: "production" },
      maxBuffer: 1 << 26,
    })
  );
};

/**
 * The mismatches of a factory's methods that no factory before it has had.
 */
const mismatches = (factory: string, setup: string, done: Set<string>) => {
  const { units, calls } = callsOf(factory, setup);
  const rows = calls
    .filter(({ method }) => factory === "all" || !done.has(method))
    .flatMap(({ method, variants }) =>
      [...units, "bogus"].map((unit) => ({
        method,
        unit,
        call: `${method}("${unit}")`,
        codes: variants.map((variant) => variant.replaceAll("$U", unit)),
      }))
    );

  if (factory !== "all") for (const { method } of calls) done.add(method);

  if (!rows.length) return [];

  // NOTE: A value's type isn't known to the script, the compiler checks one line per call.
  const lines = [
    setup,
    ...receivers.map(({ name, code }) => `const ${name} = () => ${code};`),
  ].join("\n");
  const head = lines.split("\n").length;
  const file = app.write(
    `units/${factory}.ts`,
    `${lines}\n${rows.map(({ codes }) => `${codes[0]!};`).join("\n")}\n`
  );
  const compiled = program([file], {
    lib: ["lib.es2022.d.ts"],
    types: [],
    module: ts.ModuleKind.NodeNext,
    strict: true,
    noEmit: true,
  });
  const source = compiled.getSourceFile(file)!;
  const rejected = new Set(
    compiled
      .getSemanticDiagnostics(source)
      .map((diagnostic) => source.getLineAndCharacterOfPosition(diagnostic.start!).line - head)
  );
  let results: string[];

  try {
    results = resultsOf(
      factory,
      setup.replaceAll(/^import type .*$|^export /gm, ""),
      rows.flatMap(({ codes }) => codes)
    );
  } catch (error) {
    return [
      `${factory}: ${String(error)
        .split("\n")
        .find((line) => line.includes("Error:"))}`,
    ];
  }
  let next = 0;
  const byCall = new Map(
    rows.map((row) => [row.call, results.slice(next, (next += row.codes.length)).join(" ")])
  );

  return rows.flatMap(({ method, unit, call }, i) => {
    if (unit === "bogus" || rows[i] === undefined) return [];

    const result = byCall.get(call)!;
    const unknown = byCall.get(`${method}("bogus")`)!;

    // NOTE: A method whose unit is the millisecond by default can't be told apart for it.
    if (/^(ms|milliseconds?)$/i.test(unit) && unknown === byCall.get(`${method}("millisecond")`))
      return [];

    const works = result !== unknown && !/^(invalid|NaN|undefined|null|throws)( \1)*$/.test(result);

    if (works !== rejected.has(i)) return [];

    return [
      `${factory}: ${call} ${works ? "works but is a type error" : "compiles but doesn't work"}`,
    ];
  });
};

const bare = `import { yuga } from "yugajs";`;
const alone = ({ specifier, name }: Addon) =>
  `import { yuga as core } from "yugajs";\nimport { ${name} } from "${specifier}";\nexport const yuga = core.with(${name});`;

describe("The units the types accept", () => {
  it("should be the ones every method reads", () => {
    const done = new Set<string>();
    const found = [
      ...mismatches("bare", bare, done),
      // NOTE: One addon at a time: a factory without `weeks` has no week unit, in its types either.
      ...addons.flatMap((addon) => mismatches(addon.name, alone(addon), done)),
      ...mismatches("all", allAddons(addons), done),
    ];
    const unexpected = found.filter(
      (line) => !approved.some(({ call }) => call.test(line.split(" ")[1]!))
    );

    // NOTE: One line per method and kind of mismatch, with its units.
    const grouped = new Map<string, Set<string>>();

    for (const line of unexpected) {
      const [, , method, unit, what] = /^(\S+) ([\w.]+)\("(\w+)"\) (.*)$/.exec(line) ?? [];
      const key = method ? `${method} ${what!}` : line;

      if (!grouped.has(key)) grouped.set(key, new Set());

      if (method) grouped.get(key)!.add(unit!);
    }

    expect(done.size).toBeGreaterThan(10);

    const stale = approved.filter(
      ({ call }) => !found.some((line) => call.test(line.split(" ")[1]!))
    );

    expect(stale.map(({ reason }) => reason)).toEqual([]);
    expect([...grouped].map(([key, units]) => `${key}: ${[...units].join(" ")}`)).toEqual([]);
  }, 180_000);
});
