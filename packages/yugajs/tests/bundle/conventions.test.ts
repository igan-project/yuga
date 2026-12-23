import { describe, expect, it } from "vitest";
import { addons, read } from "./helpers.js";

// NOTE: Conventions of the source no linter rule covers, read off the files themselves:
//
// - Declarations inside `declare module "yugajs"` are written `export interface` / `export type`. A
//   bare one merges the same (everything in an ambient module is exported), the convention is that
//   they all read the same.

const sources = [
  ...addons.filter((name) => name !== "shared").map((name) => `src/addons/${name}/index.ts`),
  "src/addons/shared/localized-format.ts",
  "src/addons/shared/relative-words.ts",
];

/**
 * The lines of every `declare module "yugajs"` block of a source (the block ends at the first `}`
 * that isn't indented).
 */
const augmentations = (source: string): string[] =>
  [...source.matchAll(/^declare module "yugajs" \{\n(.*?)^\}/gms)].flatMap((match) =>
    match[1]!.split("\n")
  );

describe("Conventions of addons", () => {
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
