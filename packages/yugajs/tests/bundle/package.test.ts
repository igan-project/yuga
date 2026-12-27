import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  addons,
  distFiles,
  fromRoot,
  packageJson,
  read,
  resolveExport,
  root,
  run,
} from "./helpers.js";

// NOTE: What `npm publish` would upload, `--ignore-scripts` keeps `npm` from building or running
// anything.
let tarball: string[] = [];

beforeAll(() => {
  const [pack] = <{ files: { path: string }[] }[]>JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: root,
      encoding: "utf8",
      // NOTE: npm's own error is in the message of a pack that fails.
      stdio: ["ignore", "pipe", "pipe"],
    })
  );

  tarball = pack!.files.map(({ path }) => path).toSorted();
}, 30_000);

/**
 * Every subpath of the `exports` that an app can import (`./addons/iso`).
 */
const packs = distFiles("dist/locale/recurrence/*.js").map((file) => file.slice(23, -3));
const durationPacks = distFiles("dist/locale/duration/*.js").map((file) => file.slice(21, -3));
const rangePacks = distFiles("dist/locale/range/*.js").map((file) => file.slice(18, -3));
const wordPacks = distFiles("dist/locale/words/*.js").map((file) => file.slice(18, -3));
const localeEntries = distFiles("dist/locale/*.js").map((file) => file.slice(12, -3));
const subpaths = [
  ".",
  "./addons",
  ...addons.map((name) => `./addons/${name}`),
  ...localeEntries.map((tag) => `./locale/${tag}`),
  ...packs.map((tag) => `./locale/recurrence/${tag}`),
  ...durationPacks.map((tag) => `./locale/duration/${tag}`),
  ...rangePacks.map((tag) => `./locale/range/${tag}`),
  ...wordPacks.map((tag) => `./locale/words/${tag}`),
];

const declarations = distFiles("dist/declarations/*.d.ts");

/**
 * Compiles files of `tests/bundle` (or absolute paths) as an app would, against the built types.
 */
function compile(
  lib: string,
  types: string,
  files: string[],
  output = "--noEmit"
): { status: number | null; stdout: string } {
  const options = `--ignoreConfig ${output} --strict --module nodenext --target es2022 --lib ${lib}`;
  const { status, stdout } = spawnSync(
    "pnpm",
    [
      "exec",
      "tsc",
      ...options.split(" "),
      "--types",
      types,
      ...files.map((f) => resolve(fromRoot("tests/bundle"), f)),
    ],
    { encoding: "utf8" }
  );

  return { status, stdout };
}

// NOTE: The temporary folder is inside the package, for its files to resolve `yugajs`.
function inTemporaryFolder(test: (folder: string) => void): void {
  const folder = mkdtempSync(fromRoot("tests/bundle/emitted-"));

  try {
    test(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("Package contents", () => {
  it("should ship the files of every export, scripts and types", () => {
    for (const subpath of subpaths) {
      for (const condition of <const>["default", "types"]) {
        const path = resolveExport(subpath, condition);

        expect(path, `${subpath} ${condition}`).toBeTypeOf("string");
        expect(tarball, `${subpath} ${condition}`).toContain(path!.slice(2));
      }
    }
  });

  it("should ship the literal targets of the exports", () => {
    const targets = Object.values(packageJson.exports)
      .flatMap((value) => (typeof value === "string" ? [value] : Object.values(value)))
      .filter((path) => !path.includes("*"));

    expect(targets.length).toBeGreaterThan(0);
    for (const target of targets) expect(tarball, `${target}`).toContain(target.slice(2));
  });

  // NOTE: `ES2022` declares neither `Temporal` nor `Symbol.dispose`, the types reference their libs.
  it.each([
    { app: "without DOM", lib: "ES2022", types: "", files: ["older-lib.ts"] },
    { app: "with DOM", lib: "ES2022,DOM", types: "", files: ["older-lib.ts", "older-signal.ts"] },
    { app: "of Node.js", lib: "ES2022", types: "node", files: ["older-lib.ts", "older-signal.ts"] },
  ])("should have types that compile on an older lib $app, without skipLibCheck", (app) => {
    expect(compile(app.lib, app.types, app.files)).toEqual({ status: 0, stdout: "" });
  });

  // NOTE: One compile each: an addon imported by any file of a program declares its types for all.
  it.each(["base", "words", "duration", "range", "recurrence"])(
    "should have types of a %s pack that compile without its addon",
    (kind) => {
      expect(compile("ES2022", "", [`packs/${kind}.ts`])).toEqual({ status: 0, stdout: "" });
    }
  );

  it("should give an app the addons of a factory that another package emitted declarations of", () => {
    inTemporaryFolder((folder) => {
      writeFileSync(
        join(folder, "lib.ts"),
        `import { yuga as base } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { format } from "yugajs/addons/format";
export const yuga = base.with(format, duration);
`
      );
      expect(
        compile(
          "ES2022",
          "",
          [join(folder, "lib.ts")],
          `--declaration --emitDeclarationOnly --rootDir ${folder} --outDir ${join(folder, "out")}`
        )
      ).toEqual({ status: 0, stdout: "" });
      writeFileSync(
        join(folder, "out/app.ts"),
        `import { yuga as base } from "yugajs";
import { yuga } from "./lib.js";
export const text: string = yuga().format("YYYY");
export const iso: string = yuga.duration(1, "day").toISOString();
// @ts-expect-error -- a factory without the addon doesn't have it.
base().format("YYYY");
`
      );

      expect(compile("ES2022", "", [join(folder, "out/app.ts")])).toEqual({
        status: 0,
        stdout: "",
      });
    });
  });

  it("should name a key that an addon's config doesn't have", () => {
    inTemporaryFolder((folder) => {
      writeFileSync(
        join(folder, "app.ts"),
        `import { yuga } from "yugajs";
import { businessDays } from "yugajs/addons/business-days";
export const factory = yuga.with([businessDays, { weekend: [6, 7] }]);
`
      );

      expect(compile("ES2022", "", [join(folder, "app.ts")]).stdout).toContain(
        `NotAConfigKey<"weekend">`
      );
    });
  });

  it("should reference the lib of Temporal in the types, and keep the internals out of them", () => {
    const types = read("dist/index.d.ts");

    // NOTE: The types use the global `Temporal`: an app on `lib: ["ES2022"]` has none without it.
    expect(types).toContain('/// <reference lib="esnext.temporal" />');
    // NOTE: The state of the class is internal (`@internal`, stripped), `f` is the factory of an
    // instance's `constructor`.
    expect(types).toContain("static f: yuga.Factory;");
    expect(types).not.toMatch(/static (\$|s|a):/);
    expect(types).not.toContain("Settings");
  });

  it("should ship the declarations of `./declarations/*`", () => {
    expect(declarations.length).toBeGreaterThan(0);

    for (const file of declarations) {
      const name = file.slice("dist/declarations/".length, -".d.ts".length);

      expect(resolveExport(`./declarations/${name}`, "types")).toBe(`./${file}`);
      expect(tarball).toContain(file);
    }
  });

  it("should ship the readme, the license and the manifest", () => {
    expect(tarball).toEqual(expect.arrayContaining(["README.md", "LICENSE", "package.json"]));
  });

  it("should ship the root's readme and license", () => {
    // NOTE: The repository's own copies, kept at its root (GitHub shows them), are copied into the package.
    for (const file of ["README.md", "LICENSE"])
      expect(read(file)).toBe(
        readFileSync(new URL(`../../../../${file}`, import.meta.url), "utf8")
      );
  });

  it("should ship nothing else", () => {
    // NOTE: The chunks that entries share (`dist/recurrence-<hash>.js`) are no export, an entry imports them
    // by its path.
    const chunks = distFiles("dist/*.{js,d.ts}").filter(
      (file) => file !== "dist/index.js" && file !== "dist/index.d.ts"
    );
    const expected = new Set<string>([
      "README.md",
      "LICENSE",
      "package.json",
      ...declarations,
      ...chunks,
    ]);

    for (const subpath of subpaths) {
      for (const condition of <const>["default", "types"])
        expected.add(resolveExport(subpath, condition)!.slice(2));
    }

    expect(tarball.filter((path) => !expected.has(path))).toEqual([]);
    expect(
      tarball.filter((path) => !/^dist\/|^(README\.md|LICENSE|package\.json)$/.test(path))
    ).toEqual([]);
    expect(tarball.filter((path) => /\.map$|tsbuildinfo|^(src|tests)\//.test(path))).toEqual([]);
  });

  it("should ship every file of `dist`", () => {
    // NOTE: A chunk the build adds that no `exports` entry reaches would be missing from the tarball.
    expect(distFiles("dist/**/*.{js,ts}")).toEqual(
      tarball.filter((path) => path.startsWith("dist/"))
    );
  });
});

describe("Exports", () => {
  it("should resolve every addon of the source in `dist`", () => {
    expect(addons).toHaveLength(44);

    for (const subpath of subpaths) {
      for (const condition of <const>["default", "types"]) {
        const path = resolveExport(subpath, condition);

        expect(path, `${subpath} ${condition}`).toMatch(/^\.\/dist\//);
        expect(existsSync(fromRoot(path!.slice(2))), `${subpath} ${condition}`).toBe(true);
      }
    }
  });

  it("should not export anything `dist` doesn't build", () => {
    // NOTE: The reverse of the above, a directory of `dist` without a source directory is stale. Both
    // sorted, the glob orders `duration-format/index.js` before `duration/index.js`.
    const built = distFiles("dist/addons/*/index.js").map((file) => file.split("/")[2]);

    expect(built.toSorted()).toEqual(addons.toSorted());
  });

  it("should build a pack of the source for each language and no other", () => {
    expect(packs).toHaveLength(99);
    // NOTE: An app imports a pack by the canonical tag.
    for (const tag of packs) expect(new Intl.Locale(tag).baseName).toBe(tag);
    for (const tag of rangePacks) expect(new Intl.Locale(tag).baseName).toBe(tag);
    for (const tag of wordPacks) expect(new Intl.Locale(tag).baseName).toBe(tag);
    for (const tag of localeEntries) expect(new Intl.Locale(tag).baseName).toBe(tag);
    expect(wordPacks.toSorted()).toEqual(
      readdirSync(fromRoot("src/locale/words"))
        .map((file) => file.replace(/\.ts$/, ""))
        .toSorted()
    );
    expect(rangePacks.toSorted()).toEqual(
      readdirSync(fromRoot("src/locale/range"))
        .map((file) => file.replace(/\.ts$/, ""))
        .toSorted()
    );
    expect(durationPacks.toSorted()).toEqual(
      readdirSync(fromRoot("src/locale/duration"))
        .map((file) => file.replace(/\.ts$/, ""))
        .toSorted()
    );
    expect(localeEntries.toSorted()).toEqual(
      readdirSync(fromRoot("src/locale"))
        .filter((file) => file.endsWith(".ts"))
        .map((file) => file.replace(/\.ts$/, ""))
        .toSorted()
    );
    // NOTE: The list the development warning reads is made with the entries (`locale-packs:update`): each
    // tag with the kinds its entry imports.
    const kinds = ["words", "duration", "range", "recurrence"];

    expect(read("src/shared/locale-tags.ts").match(/(?<=export default ").*(?=")/)?.[0]).toBe(
      localeEntries
        .toSorted()
        .map((tag) => {
          const entry = read(`src/locale/${tag}.ts`);
          const mask = kinds.reduce(
            (bits, kind, index) => bits | (entry.includes(`from "./${kind}/`) ? 1 << index : 0),
            0
          );

          return `${tag}:${mask.toString(16)}`;
        })
        .join(" ")
    );
    expect(packs.toSorted()).toEqual(
      readdirSync(fromRoot("src/locale/recurrence"))
        .map((file) => file.replace(/\.ts$/, ""))
        .toSorted()
    );
  });
});

describe("Conditions", () => {
  // NOTE: `require("yugajs")` threw `ERR_PACKAGE_PATH_NOT_EXPORTED` when the scripts were under the
  // `import` condition only. The build is ES modules only, `default` lets Node.js `require` them
  // (`require(esm)`) and every bundler resolve them, whatever conditions it sets.
  it("should resolve scripts by `default`, after `types`, and never by `import`", () => {
    for (const [key, target] of Object.entries(packageJson.exports)) {
      if (typeof target === "string") continue;

      const conditions = Object.keys(target);

      expect(conditions, `${key}`).not.toContain("import");
      expect(conditions, `${key}`).not.toContain("require");
      // NOTE: Conditions match in order, `types` after `default` would never be read.
      expect(conditions[0], `${key}`).toBe("types");
      expect(conditions, `${key}`).toEqual(
        key.startsWith("./declarations/") ? ["types"] : ["types", "default"]
      );
    }
  });

  it("should export its manifest", () => {
    expect(packageJson.exports["./package.json"]).toBe("./package.json");
    expect(resolveExport("./package.json", "default")).toBe("./package.json");
  });
});

// NOTE: In a CommonJS script at the root, where `yugajs` is the package itself (a self-reference
// through `exports`), the way an app's `require` resolves it. A module with a top-level `await`
// can't be required (`ERR_REQUIRE_ASYNC_MODULE`), so this also checks the build has none.
const required = (script: string) => run(script, [], {}, "commonjs");

describe("require", () => {
  it("should load core with the same exports as `import`", () => {
    const names = <string[]>(
      required(`console.log(JSON.stringify(Object.keys(require("yugajs")).sort()))`)
    );
    const imported = <string[]>(
      run(`import * as core from "yugajs"; console.log(JSON.stringify(Object.keys(core).sort()))`)
    );

    expect(names).toEqual(imported);
    expect(names).toEqual(expect.arrayContaining(["Yuga", "yuga"]));
    expect(
      required(
        `const { yuga, Yuga } = require("yugajs");
         console.log(JSON.stringify([yuga.utc("2024-05-15").toDate().toISOString().slice(0, 10), yuga() instanceof Yuga]))`
      )
    ).toEqual(["2024-05-15", true]);
  });

  it("should load every subpath, with the same exports as `import`", () => {
    const specifiers = subpaths.map((subpath) => `yugajs${subpath.slice(1)}`);
    const list = JSON.stringify(specifiers);

    // NOTE: Node.js adds `__esModule` to what `require` gives of a module that only has a default export
    // (a pack), it is not an export of the file.
    const names = required(
      `console.log(JSON.stringify(${list}.map((name) => Object.keys(require(name)).filter((key) => key !== "__esModule").sort())))`
    );
    const imported = run(
      `const names = [];
       for (const name of ${list}) names.push(Object.keys(await import(name)).sort());
       console.log(JSON.stringify(names))`
    );

    expect(names).toEqual(imported);
    expect(<string[][]>names).toHaveLength(specifiers.length);
    for (const [index, exported] of (<string[][]>names).entries())
      expect(exported.length, `${specifiers[index]}`).toBeGreaterThan(0);
  });

  it("should share one core between `require` and `import`", () => {
    // NOTE: No dual package hazard, there is one build: an addon installed through `require` is
    // installed on the core `import` gives.
    expect(
      required(
        `const { yuga } = require("yugajs");
         const extended = yuga.with(require("yugajs/addons/is-leap-year").isLeapYear);
         import("yugajs").then((core) =>
           console.log(JSON.stringify([core.yuga === yuga, extended.utc("2024-01-01").isLeapYear()]))
         )`
      )
    ).toEqual([true, true]);
  });

  it("should load the manifest", () => {
    expect(required(`console.log(JSON.stringify(require("yugajs/package.json").name))`)).toBe(
      "yugajs"
    );
    expect(packageJson.name).toBe("yugajs");
  });
});
