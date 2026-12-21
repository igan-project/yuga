import { describe, expect, it } from "vitest";
import { distScripts, read } from "./helpers.js";

// NOTE: The names a module exports. A regex rather than the TypeScript API, the bundle's files have
// only a few forms (the declaration has `export declare const x` and `export { x as y }`, the script
// has `export{x as y}`), and anything else throws so the test can't pass without understanding it.
const exportedNames = (code: string, declaration: boolean) => {
  const names = new Set<string>();
  // NOTE: Strings and comments out first, `export` in a doc comment isn't one.
  const source = code.replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

  for (const [, list] of source.matchAll(/\bexport\s*\{([^}]*)\}/g)) {
    for (const part of list!.split(",")) {
      const item = part.trim();

      // NOTE: `export { type X }` is a type.
      if (!item || /^type\s/.test(item)) continue;

      const name = item.split(/\s+as\s+/).at(-1)!;

      // NOTE: The bindings of core that addons import, `index.js` exports them as `$ab`, not API.
      if (!declaration && /^\$[a-zA-Z]{1,3}$/.test(name)) continue;

      names.add(name);
    }
  }

  const declared = declaration
    ? /^export\s+declare\s+(?:abstract\s+)?(const|let|var|function|class|enum)\s+([\w$]+)/gm
    : /\bexport\s+(?:async\s+)?(const|let|var|function|class)\s+([\w$]+)/g;

  for (const [, , name] of source.matchAll(declared)) names.add(name!);

  const unsupported = /^export\s+(default|\*|=|declare\s+namespace|namespace|import)/m.exec(source);

  if (unsupported) throw new Error(`Unsupported export form: ${unsupported[0]}`);

  return [...names].toSorted();
};

describe("Runtime exports match the types", () => {
  const entries = distScripts().filter((file) => file.endsWith("/index.js"));

  it("should find every entry", () => {
    // NOTE: Core, the entry of every addon, the helpers and 39 addons.
    expect(entries).toHaveLength(1 + 1 + 1 + 42);
  });

  it("should read the forms of the exports", () => {
    expect(exportedNames("export{a as b,c};", false)).toEqual(["b", "c"]);
    expect(
      exportedNames("export declare const a: 1;\nexport type B = 1;\nexport { c, type D };", true)
    ).toEqual(["a", "c"]);
    expect(() => exportedNames("export default 1;", true)).toThrow(/Unsupported/);
  });

  for (const file of entries) {
    it(`${file.slice("dist/".length)} exports what its declaration does`, () => {
      const script = exportedNames(read(file), false);
      const declaration = exportedNames(read(file.replace(/\.js$/, ".d.ts")), true);

      expect(script.length).toBeGreaterThan(0);
      expect(script).toEqual(declaration);
    });
  }
});
