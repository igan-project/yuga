import { Yuga, yuga } from "yugajs";
import { isLeapYear } from "yugajs/extension/is-leap-year";
import { describe, expect, it } from "vitest";
import { entryScripts, read, root, run } from "./helpers.js";

// NOTE: Core is one module. An extension or plugin that bundled its own copy (or imported it by a path)
// would extend a different `Yuga` than the app's: installing it would change nothing the app sees.

const dependents = entryScripts().filter((file) => file !== "dist/index.js");

/**
 * What an entry imports, its specifiers (`yugajs`, `yugajs/extension/iso`).
 */
const importsOf = (file: string) =>
  [...read(file).matchAll(/(?:\bfrom|\bimport)\s*["'`]([^"'`]+)["'`]/g)].map((match) => match[1]!);

const edges = dependents.flatMap((file) =>
  importsOf(file).map((specifier) => ({
    from: file.replace(/^dist\/|\/index\.js$/g, ""),
    specifier,
  }))
);

/**
 * Code with its one and two letter names (what the minifier writes) replaced.
 */
const normalize = (code: string) => code.replace(/\b[A-Za-z_$][\w$]?\b/g, "_");

/**
 * The extensions and plugins an entry imports (`extension/calendar`).
 */
const imports = (from: string) =>
  edges
    .filter((edge) => edge.from === from && edge.specifier !== "yugajs")
    .map((edge) => edge.specifier);

describe("One copy of core", () => {
  it("should import core and other entries by their package subpath only", () => {
    expect(dependents).toHaveLength(37);

    for (const file of dependents) {
      const specifiers = importsOf(file);

      for (const specifier of specifiers) {
        expect(specifier, `${file}`).toMatch(/^yugajs(\/(extension|plugin)\/[a-z-]+)?$/);
        expect(specifier, `${file}`).not.toMatch(/\.\.?\/|\.js$/);
      }
    }
  });

  it("should import the extensions it needs", () => {
    expect(imports("extension/calendar")).toEqual(
      expect.arrayContaining([
        "yugajs/extension/localized-format",
        "yugajs/extension/relative-time",
      ])
    );
    expect(imports("extension/locale-data")).toContain("yugajs/extension/localized-format");
    // NOTE: It reads a wall clock with `yuga.$.fromWall`, not with array-support.
    expect(imports("extension/object-support")).not.toContain("yugajs/extension/array-support");
    expect(imports("plugin/locale-data")).toContain("yugajs/extension/locale-data");
    expect(imports("plugin/duration")).toContain("yugajs/extension/relative-time");
    expect(imports("plugin/duration-format")).toEqual(["yugajs/plugin/duration"]);
    // NOTE: And doesn't copy it, the duration's methods stay in its own file.
    expect(read("dist/plugin/duration-format/index.js")).not.toMatch(/humanize|asMilliseconds/);
    expect(imports("plugin/interval")).toContain("yugajs/plugin/duration");
    // NOTE: And doesn't copy it, the duration's methods stay in its own file.
    expect(read("dist/plugin/interval/index.js")).not.toMatch(/humanize|asMilliseconds/);
  });

  it("should not inline core's code", () => {
    const core = read("dist/index.js");
    const normalized = normalize(core);
    // NOTE: Strings only core has (the marker of an instance, what its `util.inspect` hook prints, the
    // UTC ids and the Temporal calls of its time zone cache). The hook's key isn't one, the plugins'
    // classes have hooks of their own.
    const markers = [
      "$isYugaClass",
      "Yuga<",
      "Etc\\/)?(UTC|UCT",
      "getTimeZoneTransition",
      "YYYY-MM-DDTHH:mm:ss.SSSZ",
    ];

    for (const marker of markers) expect(core, `${marker}`).toContain(marker);

    // NOTE: The check finds a copy, the same code written with other names.
    // The sample starts at a statement, half a number (`e5` of `1728e5`) would read as a name.
    const from = core.indexOf(";", 4000);
    const copy = normalize(core.slice(from, from + 200).replaceAll(/\be\b/g, "zz"));

    expect(normalized.includes(copy.slice(0, 80))).toBe(true);

    for (const file of dependents) {
      const source = read(file);

      for (const marker of markers) expect(source, `${file} has ${marker}`).not.toContain(marker);

      // NOTE: Nor any stretch of core's code, a copy of its parser or formatter, whatever the minifier
      // named the variables of each. Windows of 80 characters, every 8 of them.
      const code = normalize(source);

      for (let index = 0; index + 80 <= code.length; index += 8) {
        const window = code.slice(index, index + 80);

        expect(normalized.includes(window), `${file} copies core: ${window}`).toBe(false);
      }

      // NOTE: A class of core's (`Yuga`) can't be redefined here, `Duration` and `Data` are theirs.
      expect(source, `${file}`).not.toMatch(
        /class\s+\w*\s*(extends\s+\w+\s*)?\{[^}]*\$isYugaClass/
      );
    }
  });

  it("should extend the instances of the core the app imports", () => {
    expect((yuga() as unknown as Record<string, unknown>)["isLeapYear"]).toBeUndefined();

    yuga.extend(isLeapYear);

    expect(yuga("2024-05-15").isLeapYear()).toBe(true);
    expect(Yuga.prototype.isLeapYear).toBeTypeOf("function");
    expect(yuga(0).isLeapYear()).toBe(false);
  });

  it("should resolve every import to the one module, in Node.js", () => {
    const edgesJson = JSON.stringify(edges);
    const result = <{ unresolved: string[]; different: string[]; extended: boolean[] }>run(`
      import { pathToFileURL } from "node:url";
      import { resolve } from "node:path";
      const root = ${JSON.stringify(root)};
      const url = (path) => pathToFileURL(resolve(root, path)).href;
      const target = (specifier) =>
        specifier === "yugajs" ? "dist/index.js" : "dist/" + specifier.slice("yugajs/".length) + "/index.js";
      const unresolved = [];
      const different = [];
      for (const { from, specifier } of ${edgesJson}) {
        // NOTE: What an app's Node.js resolves the specifier to, from the dist file's own location.
        const resolved = import.meta.resolve(specifier, url("dist/" + from + "/index.js"));
        if (resolved !== url(target(specifier))) unresolved.push(from + " " + specifier + " " + resolved);
        // NOTE: The same module, not a second copy that the URL and the specifier load apart.
        if ((await import(specifier)) !== (await import(url(target(specifier))))) different.push(specifier);
      }
      // NOTE: An extension installed from the subpath changes the instances of core loaded by its URL.
      const byUrl = await import(url("dist/index.js"));
      const bySubpath = await import("yugajs");
      const { isLeapYear } = await import("yugajs/extension/is-leap-year");
      const before = typeof byUrl.yuga().isLeapYear;
      bySubpath.yuga.extend(isLeapYear);
      const extended = [before === "undefined", byUrl.yuga("2024-05-15").isLeapYear(), byUrl.Yuga === bySubpath.Yuga];
      console.log(JSON.stringify({ unresolved, different, extended }));
    `);

    expect(result).toEqual({
      unresolved: [],
      different: [],
      extended: [true, true, true],
    });
  });
});
