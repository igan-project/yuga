/**
 * Every entry of `exports` compiles when it's the only thing an app imports, on the oldest setup
 * that is meant to work (`lib: ["ES2022"]`, no DOM, no `@types`, `skipLibCheck` off) and on the
 * newest TypeScript. A program of several entries hides a declaration one of them forgot to load.
 * `YUGA_FULL_MATRIX=1` (the nightly) adds the DOM and Node.js libraries, and every locale pack.
 */
import { execFile } from "node:child_process";
import { globSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { fromRoot, packageJson } from "../helpers.js";
import { errorsOf, installApp, program, strict } from "./app.js";

const full = Boolean(process.env["YUGA_FULL_MATRIX"]);
const app = installApp();

afterAll(app.remove);

// NOTE: One pack of each kind stands for the others, they are generated alike.
const specifiers = Object.entries(packageJson.exports).flatMap(([subpath, target]) => {
  const types = typeof target === "string" ? undefined : target["types"];

  if (!types) return [];

  const [before, after] = types.slice(2).split("*");

  if (after === undefined) return [`yugajs${subpath.slice(1)}`];

  const names = globSync(types.slice(2), { cwd: app.installed })
    .map((file) => file.slice(before!.length, file.length - after.length))
    // NOTE: `./locale/*` also matches the packs of the folders below it, which have their own.
    .filter((name) => !name.includes("/"))
    .toSorted();

  return (full || !subpath.startsWith("./locale/") ? names : names.slice(0, 1)).map(
    (name) => `yugajs${subpath.slice(1).replaceAll("*", name)}`
  );
});
const files = specifiers.map((specifier, i) =>
  app.write(
    `entries/${i}.ts`,
    `import type * as entry from "${specifier}";\nexport type { entry };\n`
  )
);
const setups = [
  { setup: "no DOM and no types", lib: ["es2022"], types: <string[]>[] },
  ...(full
    ? [
        { setup: "the DOM", lib: ["es2022", "dom"], types: <string[]>[] },
        { setup: "the types of Node.js", lib: ["es2022"], types: ["node"] },
      ]
    : []),
];
const typeRoots = [fromRoot("node_modules/@types")];

/**
 * The newest TypeScript is the repository's `tsc`, which has no API to load.
 */
const newest = (config: string) =>
  new Promise<string>((resolve) => {
    execFile(
      process.execPath,
      [fromRoot("node_modules/typescript/bin/tsc"), "-p", config],
      { maxBuffer: 1 << 24 },
      (error, stdout) => resolve(error ? stdout.split("\n")[0]!.replaceAll(app.folder, "") : "")
    );
  });

describe("Every entry compiles alone", () => {
  it.each(setups)(
    "should compile on the oldest supported TypeScript with $setup",
    ({ lib, types }) => {
      const options = { ...strict, lib: lib.map((name) => `lib.${name}.d.ts`), types, typeRoots };
      const failed = files.flatMap((file, i) => {
        const [first] = errorsOf(program([file], options), app);

        return first ? [`${specifiers[i]!}: ${first}`] : [];
      });

      expect(failed).toEqual([]);
    },
    full ? 900_000 : 120_000
  );

  it.each(setups)(
    "should compile on the newest TypeScript with $setup",
    async ({ setup, lib, types }) => {
      const failed: string[] = [];
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const i = next++;
          const config = app.write(
            `entries/${i}.${setups.findIndex((item) => item.setup === setup)}.json`,
            JSON.stringify({
              compilerOptions: {
                lib,
                types,
                typeRoots,
                module: "nodenext",
                target: "es2022",
                strict: true,
                noEmit: true,
                skipDefaultLibCheck: true,
              },
              files: [join(app.folder, `entries/${i}.ts`)],
            })
          );
          // oxlint-disable-next-line no-await-in-loop -- a worker runs one compiler at a time.
          const error = await newest(config);

          if (error) failed.push(`${specifiers[i]!}: ${error}`);
        }
      };

      await Promise.all(Array.from({ length: availableParallelism() }, worker));

      expect(failed.toSorted()).toEqual([]);
    },
    full ? 900_000 : 120_000
  );
});
