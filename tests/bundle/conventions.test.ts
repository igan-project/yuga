import { describe, expect, it } from "vitest";
import { addons, read } from "./helpers.js";

// NOTE: Conventions of the source no linter rule covers, read off the files themselves:
//
// - An extension names the core import `yuga` (`import { yuga }` when the value is used, `import type
//   { yuga }` when only its types are), not an alias (`yuga as core`, `type yuga as yugaType`).
//   Plugins keep `yugaType`, their factory's parameter is named `yuga`.
// - Declarations inside `declare module "yugajs"` are written `export interface` / `export type`. A
//   bare one merges the same (everything in an ambient module is exported), the convention is that
//   they all read the same.

/**
 * Extensions whose import of core still has an alias, each is changed by a pull request of its own.
 * Remove a name from here when its file follows the convention.
 */
const aliased = new Set(["is-between", "is-today", "iso", "localized-format", "object-support"]);

const sources = [
  ...addons.map((name) => `src/addons/${name}/index.ts`),
  "src/helpers/localized-format.ts",
  "src/helpers/relative-words.ts",
];

// NOTE: Until `defineAddon` there are two kinds, told by the type of what the entry exports.
const extensions = addons.filter((name) =>
  /export const \w+: (yuga|yugaType)\.Extension</.test(read(`src/addons/${name}/index.ts`))
);

/**
 * The lines of every `declare module "yugajs"` block of a source (the block ends at the first `}`
 * that isn't indented).
 */
const augmentations = (source: string): string[] =>
  [...source.matchAll(/^declare module "yugajs" \{\n(.*?)^\}/gms)].flatMap((match) =>
    match[1]!.split("\n")
  );

describe("Conventions of addons", () => {
  for (const name of extensions.filter((extension) => !aliased.has(extension))) {
    it(`${name} should import core as yuga, without an alias`, () => {
      const imports = read(`src/addons/${name}/index.ts`).match(
        /^import [^;]*? from "yugajs";$/gms
      );

      expect(imports).toHaveLength(1);
      expect(imports![0]).not.toMatch(/\byuga as\b/);
      expect(imports![0]).toMatch(/[{,]\s*yuga\s*[,}]/);
    });
  }

  for (const file of sources) {
    it(`${file} should export every declaration it adds to yugajs`, () => {
      const source = read(file);
      const bare = augmentations(source).filter((line) =>
        /^\s*(declare\s+)?(interface|type|namespace)\s/.test(line)
      );

      expect(bare).toEqual([]);
    });
  }

  it("should find the declarations it checks", () => {
    // NOTE: The patterns above match the way the files are written, a file they can't read fails here
    // rather than passing with nothing checked.
    expect(augmentations('declare module "yugajs" {\n  interface A {}\n}\n')).toEqual([
      "  interface A {}",
      "",
    ]);
    expect(
      sources.filter((file) => read(file).includes('declare module "yugajs"')).length
    ).toBeGreaterThan(15);
    for (const file of sources) {
      const source = read(file);

      expect([file, augmentations(source).length > 0]).toEqual([
        file,
        source.includes('declare module "yugajs"'),
      ]);
    }
  });
});
