import { afterEach, describe, expect, it } from "vitest";
import config from "../../tsdown.config.js";
import { fromRoot, read } from "./helpers.js";

// NOTE: The build's plugin that keeps core in `index.js` renames the bindings that addons import
// (`fieldsAt` is `$aa`) in the minified output. It reads the forms the minifier writes, and fails the
// build for any other, rather than skip it.

type Chunk = { type: "chunk"; fileName: string; code: string };
type Plugin = {
  transform: { handler: (code: string, id: string) => { code: string } | null };
  generateBundle: (options: object, bundle: Record<string, Chunk>) => void;
};

const plugin = <Plugin>(<unknown[]>config.plugins)[0];
const index = fromRoot("src/index.ts");

const chunk = (fileName: string, code: string): Chunk => ({ type: "chunk", fileName, code });
const bundle = (core: string, addon: string, file = "addons/x/index.js") => ({
  "index.js": chunk("index.js", core),
  [file]: chunk(file, addon),
});

const core =
  "const a=1,b=2,c=3;class Yuga{}const yuga=1;export{a as fieldsAt,b as zonesFoo,Yuga,yuga,c as defineAddon}";
const generate = (files: Record<string, Chunk>) => plugin.generateBundle({}, files);

describe("The plugin that keeps core in index.js", () => {
  // NOTE: A test that reads other exports leaves them for the next, so the source's are read again.
  afterEach(() => {
    plugin.transform.handler(read("src/index.ts"), index);
  });

  it("should read the public names of src/index.ts", () => {
    plugin.transform.handler(read("src/index.ts"), index);

    const files = bundle(
      core,
      'import{fieldsAt as e,zonesFoo as t}from"../../index.js";export{e,t}'
    );

    generate(files);

    expect(files["index.js"]!.code).toBe(
      "const a=1,b=2,c=3;class Yuga{}const yuga=1;export{a as $aa,b as $ba,Yuga,yuga,c as defineAddon}"
    );
    expect(files["addons/x/index.js"]!.code).toBe(
      'import{$aa as e,$ba as t}from"../../index.js";export{e,t}'
    );
  });

  it("should keep the source map comment after the export list", () => {
    plugin.transform.handler(read("src/index.ts"), index);

    const files = bundle(`${core}\n//# sourceMappingURL=index.js.map\n`, "");

    generate(files);

    expect(files["index.js"]!.code).toBe(
      "const a=1,b=2,c=3;class Yuga{}const yuga=1;export{a as $aa,b as $ba,Yuga,yuga,c as defineAddon}\n//# sourceMappingURL=index.js.map\n"
    );
  });

  it("should keep an export of src/index.ts that it doesn't know", () => {
    plugin.transform.handler(`${read("src/index.ts")}\nexport const newApi = 1;`, index);

    const files = bundle(`${core.slice(0, -1)},a as newApi}`, "");

    generate(files);

    expect(files["index.js"]!.code).toContain("a as newApi}");
  });

  it("should add the exports of the core modules to src/index.ts", () => {
    expect(plugin.transform.handler("export const a = 1;", index)?.code).toMatch(
      /export \* from "\.\/internal\.js";/
    );
    plugin.transform.handler(read("src/index.ts"), index);
  });

  it("should leave other files alone", () => {
    expect(plugin.transform.handler("export const a = 1;", fromRoot("src/addons/x/index.ts"))).toBe(
      null
    );
  });

  it("should fail the build for an export of src/index.ts it can't read", () => {
    for (const statement of [
      "export enum A { B }",
      "export default 1;",
      "export namespace A {}",
      "export const { a } = {};",
      'export * as ns from "./text.js";',
    ])
      expect(() =>
        plugin.transform.handler(`${read("src/index.ts")}\n${statement}`, index)
      ).toThrow(/can't read/);
  });

  it("should read the names of an export list that has comments", () => {
    plugin.transform.handler(
      `export {\n  // a, b\n  a, /* c */ b as d,\n  type T,\n};\nexport type U = 1;`,
      index
    );

    const files = bundle("const a=1;export{a,a as d,a as c}", "");

    generate(files);

    expect(files["index.js"]!.code).toBe("const a=1;export{a,a as d,a as $aa}");
  });

  it("should not fail the build for a type namespace import of a core module", () => {
    expect(
      plugin.transform.handler(
        'import type * as internal from "../../internal.js";',
        fromRoot("src/addons/x/index.ts")
      )
    ).toBe(null);
  });

  it("should fail the build for a namespace import of a core module", () => {
    expect(() =>
      plugin.transform.handler(
        'import * as internal from "../../internal.js";',
        fromRoot("src/addons/x/index.ts")
      )
    ).toThrow(/namespace/);
    expect(
      plugin.transform.handler(
        'import * as arb from "./arbitraries.js";',
        fromRoot("src/addons/x/index.ts")
      )
    ).toBe(null);
  });

  const failures: [string, Record<string, Chunk>, RegExp][] = [
    ["no export list", bundle("const a=1;", ""), /no export list/],
    ["no index.js chunk", { "x.js": chunk("x.js", "") }, /no index\.js/],
    ["a namespace import", bundle(core, 'import*as e from"../../index.js";export{e}'), /refers to/],
    [
      "a default and named import",
      bundle(core, 'import e,{fieldsAt as t}from"../../index.js";export{e}'),
      /refers to/,
    ],
    ["a re-export", bundle(core, 'export{fieldsAt}from"../../index.js"'), /refers to/],
    [
      "a dynamic import",
      bundle(core, 'const m=()=>import("../../index.js");export{m}'),
      /refers to/,
    ],
    ["a path in a string", bundle(core, 'const s="../../index.js";export{s}'), /refers to/],
    ["a side-effect import", bundle(core, 'import"../../index.js";'), /refers to/],
    [
      "an import of a name it doesn't export",
      bundle(core, 'import{nope as e}from"../../index.js";export{e}'),
      /doesn't export/,
    ],
  ];

  for (const [name, files, message] of failures)
    it(`should fail the build for ${name}`, () => {
      plugin.transform.handler(read("src/index.ts"), index);

      expect(() => generate(files)).toThrow(message);
    });

  it("should fail the build when it didn't read the public names", () => {
    plugin.transform.handler("", index);

    expect(() => generate(bundle(core, ""))).toThrow(/public names/);
  });

  it("should fail the build for more names than it can rename", () => {
    plugin.transform.handler(read("src/index.ts"), index);

    const names = Array.from({ length: 52 * 52 + 1 }, (_, number) => `a${number} as n${number}`);

    expect(() => generate(bundle(`const a=1;export{${names.join(",")}}`, ""))).toThrow(
      /more names/
    );
  });
});
