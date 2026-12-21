import { Yuga, yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { describe, expect, it } from "vitest";
import {
  closureOf,
  distScripts,
  entryScripts,
  importsOf,
  read,
  resolved,
  root,
  run,
} from "./helpers.js";

// NOTE: Core is one module. An addon that bundled its own copy (or imported it by a path) would
// extend a different `Yuga` than the app's: installing it would change nothing the app sees.
//
// NOTE: The build shares code between entries in chunks (`dist/recurrence-<hash>.js`), which the
// entry and `yugajs/addons` import by a relative path. Everything else an entry imports is by its
// package subpath, core above all.

const entries = entryScripts();
const scripts = distScripts();
const dependents = scripts.filter((file) => file !== "dist/index.js");

const edges = dependents.flatMap((file) =>
  importsOf(file).map((specifier) => ({ from: file.replace(/^dist\//, ""), specifier }))
);

/**
 * Code with its one and two letter names (what the minifier writes) replaced.
 */
const normalize = (code: string) => code.replace(/\b[A-Za-z_$][\w$]?\b/g, "_");

/**
 * The addons and helpers an entry imports by package subpath (`addons/calendar`), through its
 * chunks too.
 */
const imports = (from: string) =>
  closureOf(`dist/${from}/index.js`)
    .flatMap((file) => importsOf(file))
    .filter((specifier) => specifier.startsWith("yugajs/"));

/**
 * The chunks of the helpers an entry shares with `yugajs/helpers` (`week-year`), by name.
 */
const chunksOf = (from: string) =>
  closureOf(`dist/${from}/index.js`)
    .map(
      (file) => /^dist\/(localized-format|relative-words|week-year)-[0-9a-f]+\.js$/.exec(file)?.[1]
    )
    .filter((name) => name !== undefined)
    .toSorted();

describe("One copy of core", () => {
  it("should import core and other entries by their package subpath, or a chunk by its path", () => {
    expect(entries).toHaveLength(1 + 44 + 1);
    expect(scripts).toContain("dist/addons/index.js");

    const specifiers = dependents.flatMap((file) =>
      importsOf(file).map((specifier) => ({ file, specifier }))
    );
    const chunkImports = specifiers.filter(({ specifier }) => /^\.\.?\//.test(specifier));

    // NOTE: A relative one is a file of the build, never core's own.
    expect(chunkImports.length).toBeGreaterThan(0);
    expect(
      chunkImports.filter(({ file, specifier }) => !scripts.includes(resolved(file, specifier)))
    ).toEqual([]);
    // NOTE: Except the bindings of core that addons import (`$ab`, the names `index.js` exports for
    // them), from `index.js` itself: they aren't API, so `yugajs` doesn't declare them.
    for (const { file, specifier } of chunkImports.filter(
      (chunkImport) => resolved(chunkImport.file, chunkImport.specifier) === "dist/index.js"
    ))
      expect(
        [...read(file).matchAll(/import\{([^}]*)\}from"[^"]*index\.js"/g)]
          .flatMap((match) => match[1]!.split(","))
          .every((part) => /^\$[a-zA-Z]{1,3} as /.test(part.trim())),
        `${file} imports ${specifier}`
      ).toBe(true);
    expect(
      specifiers.filter(
        ({ specifier }) =>
          !/^\.\.?\//.test(specifier) &&
          !/^yugajs(\/(addons(\/[a-z-]+)?|helpers))?$/.test(specifier)
      )
    ).toEqual([]);
  });

  it("should keep every piece of code once, in a chunk the entries share", () => {
    const chunks = scripts.filter(
      (file) => !entries.includes(file) && file !== "dist/addons/index.js"
    );

    expect(chunks.length).toBeGreaterThan(0);

    for (const chunk of chunks) {
      const importers = scripts.filter((file) =>
        importsOf(file).some(
          (specifier) => /^\.\.?\//.test(specifier) && resolved(file, specifier) === chunk
        )
      );

      // NOTE: A chunk one file imports would be that file's own code, and an entry `yugajs/addons/<name>`
      // and `yugajs/addons` import the same one rather than each their copy.
      expect(importers.length, `${chunk} is imported by ${importers}`).toBeGreaterThanOrEqual(2);
    }

    // NOTE: The entry of every addon is imported by the one of all of them, never copied into it.
    const barrel = importsOf("dist/addons/index.js").map((specifier) =>
      resolved("dist/addons/index.js", specifier)
    );

    for (const file of entries.filter((entry) => entry.startsWith("dist/addons/")))
      expect(
        barrel.some((target) => target === file || closureOf(file).includes(target)),
        `${file}`
      ).toBe(true);
  });

  it("should import the helpers and addons it needs", () => {
    expect(chunksOf("addons/calendar")).toEqual(["localized-format", "relative-words"]);
    expect(chunksOf("addons/locale-data")).toContain("localized-format");
    expect(chunksOf("addons/duration")).toEqual(["relative-words"]);
    expect(chunksOf("addons/recurrence")).toEqual(
      expect.arrayContaining(["localized-format", "relative-words"])
    );
    // NOTE: Only the helper an addon needs, not the whole of `yugajs/helpers`.
    expect(chunksOf("addons/advanced-format")).toEqual(["week-year"]);
    expect(chunksOf("addons/localized-format")).toEqual(["localized-format"]);
    expect(imports("addons/advanced-format")).not.toContain("yugajs/helpers");
    expect(imports("addons/duration-format").toSorted()).toEqual([
      "yugajs/addons/duration",
      "yugajs/addons/locales",
    ]);
    // NOTE: And doesn't copy it, the duration's methods stay in its own file.
    expect(read("dist/addons/duration-format/index.js")).not.toMatch(/humanize|asMilliseconds/);
    expect(imports("addons/interval")).toContain("yugajs/addons/duration");
    // NOTE: And doesn't copy it, the duration's methods stay in its own file.
    expect(read("dist/addons/interval/index.js")).not.toMatch(/humanize|asMilliseconds/);
    // NOTE: The addons import the helpers they share, not each other.
    for (const name of ["locales", "diff", "zone-names"])
      expect(imports(`addons/${name}`).filter((specifier) => /addons\//.test(specifier))).toEqual(
        []
      );
    // NOTE: Except the `format` they format with, the helpers they share stay chunks.
    for (const name of ["calendar", "localized-format"])
      expect(imports(`addons/${name}`).filter((specifier) => /addons\//.test(specifier))).toEqual([
        "yugajs/addons/format",
      ]);
    expect(imports("addons/weeks").toSorted()).toEqual([
      "yugajs/addons/format",
      "yugajs/addons/setters",
    ]);
    // NOTE: Except the addon they read: `diff` and the time zone names.
    expect(imports("addons/relative-time")).toContain("yugajs/addons/diff");
    expect(imports("addons/advanced-format")).toContain("yugajs/addons/zone-names");
  });

  it("should not inline core's code", () => {
    // NOTE: Core is its entry and the chunk of internals it shares with the addons that read them
    // (`bounds`, `rfc2822`, `lenient-parse`).
    const core = closureOf("dist/index.js")
      .map((file) => read(file))
      .join("\n");
    const normalized = normalize(core);
    // NOTE: Strings only core has (the marker of an instance, what its `util.inspect` hook prints, the
    // UTC ids and the Temporal calls of its time zone cache). The hook's key isn't one, the addons'
    // classes have hooks of their own.
    const markers = ["$isYugaClass", "Yuga<", "Etc\\/)?(UTC|UCT", "getTimeZoneTransition"];

    for (const marker of markers) expect(core, `${marker}`).toContain(marker);

    // NOTE: The check finds a copy, the same code written with other names.
    // The sample starts at a statement, half a number (`e5` of `1728e5`) would read as a name.
    const from = core.indexOf(";", 4000);
    const copy = normalize(core.slice(from, from + 200).replaceAll(/\be\b/g, "zz"));

    expect(normalized.includes(copy.slice(0, 80))).toBe(true);

    for (const file of dependents) {
      const source = read(file);

      // NOTE: The bounds of a unit shorter than a day read the transitions of Temporal's time zone.
      for (const marker of markers.filter(
        (name) => !(name === "getTimeZoneTransition" && file.startsWith("dist/bounds-"))
      ))
        expect(source, `${file} has ${marker}`).not.toContain(marker);

      // NOTE: Nor any stretch of core's code, a copy of its parser or formatter, whatever the minifier
      // named the variables of each. Windows of 80 characters, every 8 of them.
      // NOTE: Without the import lists, two files that read the same internals import the same names.
      const code = normalize(source.replaceAll(/import\{[^}]*\}from"[^"]*";?/g, ""));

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

  it("should give a factory its own instances on the core the app imports", () => {
    expect((yuga() as unknown as Record<string, unknown>)["isLeapYear"]).toBeUndefined();

    const extended = yuga.with(isLeapYear);

    expect(extended("2024-05-15").isLeapYear()).toBe(true);
    expect(Object.getPrototypeOf(extended().constructor.prototype)).toBe(Yuga.prototype);
    expect(extended(0).isLeapYear()).toBe(false);
    expect((yuga() as unknown as Record<string, unknown>)["isLeapYear"]).toBeUndefined();
  });

  it("should resolve every import to the one module, in Node.js", () => {
    // NOTE: The specifiers of packages, a chunk is a file whose path is its own.
    const edgesJson = JSON.stringify(edges.filter(({ specifier }) => !specifier.startsWith(".")));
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
        const resolved = import.meta.resolve(specifier, url("dist/" + from));
        if (resolved !== url(target(specifier))) unresolved.push(from + " " + specifier + " " + resolved);
        // NOTE: The same module, not a second copy that the URL and the specifier load apart.
        if ((await import(specifier)) !== (await import(url(target(specifier))))) different.push(specifier);
      }
      // NOTE: A factory made from the subpath has an addon from the subpath, on the core loaded by its URL.
      const byUrl = await import(url("dist/index.js"));
      const bySubpath = await import("yugajs");
      const { isLeapYear } = await import("yugajs/addons/is-leap-year");
      const before = typeof byUrl.yuga().isLeapYear;
      const extended = [before === "undefined", bySubpath.yuga.with(isLeapYear)("2024-05-15").isLeapYear(), byUrl.Yuga === bySubpath.Yuga];
      console.log(JSON.stringify({ unresolved, different, extended }));
    `);

    expect(result).toEqual({
      unresolved: [],
      different: [],
      extended: [true, true, true],
    });
  });
});

const revoked = () => {
  const { proxy, revoke } = Proxy.revocable({}, {});

  revoke();

  return proxy;
};
const boom = () => {
  throw new Error("x");
};
const trapped = () =>
  new Proxy(
    {},
    {
      getPrototypeOf() {
        throw new Error("x");
      },
    }
  );

describe("An object that can't be read", () => {
  it("is an invalid instance from the built package, not a throw", () => {
    const withLeap = yuga.with(isLeapYear);

    for (const value of [revoked(), trapped()] as never[]) {
      expect(yuga(value).isValid()).toBe(false);
      expect(withLeap(value).isValid()).toBe(false);
      expect(yuga.utc(value).isValid()).toBe(false);
      expect(yuga.with(isLeapYear)(value).isValid()).toBe(false);
    }
  });
});

describe("An object that can't be read in the other forms of the factory", () => {
  it("is an invalid instance from the built package, not a throw", () => {
    const a = yuga.with(isLeapYear);

    for (const value of [revoked(), trapped()] as never[]) {
      expect(yuga(value, {}).isValid()).toBe(false);
      expect(yuga(value, { utc: true }).isValid()).toBe(false);
      expect(yuga(value, "YYYY").isValid()).toBe(false);
      expect(a(value, {}).isValid()).toBe(false);
      expect(yuga.tz(value, "UTC").isValid()).toBe(false);
      expect(a.tz(value, "UTC").isValid()).toBe(false);
      expect(yuga.isYuga(value)).toBe(false);
    }
  });

  it("is invalid for a proxy whose has or get trap throws, or of a Date", () => {
    for (const value of [
      new Proxy({}, { has: boom }),
      new Proxy({}, { get: boom }),
      new Proxy(new Date(0), {}),
    ] as never[]) {
      expect(yuga(value).isValid()).toBe(false);
      expect(yuga(value, {}).isValid()).toBe(false);
      expect(yuga.tz(value, "UTC").isValid()).toBe(false);
    }
  });
});
