import { describe, expect, it } from "vitest";
import { distFiles, distScripts, packageJson, read } from "./helpers.js";

// NOTE: Strings and comments count too, the minified bundle has none the library didn't write, and a
// platform's name in a string is a smell as well.
const hits = (pattern: RegExp) =>
  distScripts().flatMap((file) =>
    [...read(file).matchAll(new RegExp(pattern, "g"))].map((match) => `${file}: ${match[0]}`)
  );

describe("Runs on any platform", () => {
  it("should be ESM only", () => {
    expect(packageJson).toMatchObject({ type: "module" });
    expect(distFiles("dist/**/*.{cjs,cts,mjs,mts}")).toEqual([]);

    for (const file of distScripts()) {
      expect(read(file), `${file}`).toMatch(/\bexport\s*\{|\bexport\s+(const|class|function)\b/);
    }

    expect(
      hits(/\brequire\s*\(|\bmodule\.exports\b|\bexports\.\w+\s*=|\b__(dirname|filename)\b/)
    ).toEqual([]);
  });

  it("should not use Node.js's modules or globals", () => {
    expect(hits(/\bnode:\w+/)).toEqual([]);
    // NOTE: Only the development guard, `process.env.NODE_ENV`: bundlers replace it, and a runtime
    // without `process` throws a ReferenceError the guard catches.
    expect(hits(/\bprocess\b(?!\.env\.NODE_ENV\b)/)).toEqual([]);
    expect(hits(/\bBuffer\b/)).toEqual([]);
    expect(hits(/\bglobal[.[]/)).toEqual([]);
  });

  it("should import nothing but itself", () => {
    // NOTE: No dependency, `yugajs` and its subpaths only (`Temporal` and `Intl` are the platform's),
    // and the chunks of the build (`./recurrence-<hash>.js`).
    const specifiers = distScripts().flatMap((file) =>
      [...read(file).matchAll(/(?:\bfrom|\bimport\s*\(?)\s*["'`]([^"'`]+)["'`]/g)].map(
        (match) => `${file}: ${match[1]}`
      )
    );

    expect(
      specifiers.filter((specifier) => !/: (yugajs(\/|$)|\.\.?\/.+\.js$)/.test(specifier))
    ).toEqual([]);
  });
});

describe("Clean output", () => {
  it("should not log, pause or point at source maps", () => {
    expect(hits(/\bconsole\./)).toEqual([]);
    expect(hits(/\bdebugger\b/)).toEqual([]);
    expect(hits(/sourceMappingURL/)).toEqual([]);
    expect(hits(/\balert\(|\bprompt\(/)).toEqual([]);
  });

  it("should not ship maps", () => {
    expect(distFiles("dist/**/*.map")).toEqual([]);
  });
});
