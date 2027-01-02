// cspell:ignore toutes каждые
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";
import { build } from "tsdown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closureOf, entryScripts, fromRoot } from "./helpers.js";

// NOTE: The budgets are in `size-budgets.json`, in bytes of brotli (what a CDN sends).
// Each is about 5% above the size when it was set, rounded up to 10 bytes (50 from 1 kB). A change that
// grows a file past its budget fails here: either it's a regression, or its budget is raised on purpose
// in the same pull request. A new addon needs a budget too.
const budgets = <Record<string, number>>(
  JSON.parse(readFileSync(new URL("size-budgets.json", import.meta.url), "utf8"))
);

/**
 * The key of an entry in the budgets: `index`, or `addons/iso`.
 */
const keyOf = (file: string) =>
  file.replace(/^dist\/|\/index\.js$/g, "").replace(/^index\.js$/, "index");

// NOTE: Sizes are of the bundle as an app's bundler builds it for production, `process.env.NODE_ENV`
// replaced with "production" and minified again: the checks that only run in development (the
// locale limit's warning) are dropped, so they cost nothing. `dist` keeps them for its consumers' bundlers.
const output = mkdtempSync(join(tmpdir(), "yuga-size-"));

beforeAll(async () => {
  await build({
    config: fromRoot("tsdown.config.ts"),
    outDir: output,
    define: { "process.env.NODE_ENV": '"production"' },
    dts: false,
    copy: [],
    // NOTE: The config's hook writes to `dist`, and an empty `hooks` merges into it instead of
    // replacing it: it would rewrite the declarations other test files are reading and packing.
    hooks: { "build:done": () => {} },
    clean: true,
    logLevel: "silent",
  });
});

afterAll(() => rmSync(output, { recursive: true, force: true }));

/**
 * The brotli size of an entry, with the chunks it shares with the others (the code a bundler takes
 * with it when it is the only entry an app imports). Not core's `index.js` for an addon: every
 * addon imports it, its bindings (`$ab`) and `yugajs`, and an app always has it. It's measured as
 * `index`, whose budget also covers the internals of core's modules that only addons read (they are
 * in `index.js` too, as one file).
 */
const brotli = (file: string) =>
  brotliCompressSync(
    Buffer.concat(
      closureOf(file.replace(/^dist\//, ""), `${output}/`)
        .filter((part) => part !== "index.js" || file === "dist/index.js")
        .map((part) => readFileSync(join(output, part)))
    )
  ).length;

describe("Size budgets", () => {
  const files = entryScripts();

  it("should have a budget for every entry and none for anything else", () => {
    expect(Object.keys(budgets).toSorted()).toEqual(files.map(keyOf).toSorted());
  });

  it("should round the budgets", () => {
    for (const [key, budget] of Object.entries(budgets))
      // NOTE: Core's is exact to 10 bytes, it has a cap of its own.
      expect(budget % (budget < 1000 || key === "index" ? 10 : 50), `${key}`).toBe(0);
  });

  for (const file of files) {
    it(`${keyOf(file)} should be within its budget`, () => {
      const size = brotli(file);

      expect(size, `${file} is ${size} B of brotli`).toBeLessThanOrEqual(budgets[keyOf(file)]!);
      // NOTE: And not far under it, a budget left from before a file shrank would let it grow back.
      expect(size, `${file} is ${size} B of brotli, lower its budget`).toBeGreaterThan(
        budgets[keyOf(file)]! * 0.8
      );
    });
  }
});

const sizeOf = (path: string) => brotliCompressSync(readFileSync(join(output, path))).length;

describe("Packs of duration", () => {
  // NOTE: The builder every pack imports (once, a pack is its words) is a chunk of the build, not an
  // entry: `yugajs/locale/duration/<tag>` is a pack and nothing else.
  it("should have the builder within its budget, a chunk and no path of the package", () => {
    const chunk = /from"(?:\.\.\/)+([^"]+\.js)"/.exec(
      readFileSync(join(output, "locale", "duration", "de.js"), "utf8")
    )![1]!;

    expect(sizeOf(chunk)).toBeLessThanOrEqual(750);
    expect(
      readdirSync(join(output, "locale", "duration")).filter((file) => file.startsWith("_"))
    ).toEqual([]);
  });

  // NOTE: The largest are Hebrew's (he 365 B) and Canadian French's (fr-CA 300 B).
  it("should have no pack over its budget", () => {
    const packs = readdirSync(join(output, "locale", "duration")).filter((file) =>
      file.endsWith(".js")
    );
    const sizes = packs.map((file) => [file, sizeOf(`locale/duration/${file}`)]);

    expect(packs.length).toBeGreaterThan(60);
    expect(sizes.filter(([, size]) => size! > 380)).toEqual([]);
  });
});

describe("Word packs of recurrence", () => {
  // NOTE: Each pack is a file of its own (an app pays for the languages it imports), the largest
  // are the Slavic ones (be 814 B with the phrase of moved dates). A pack over this is a regression or a raise on purpose.
  const packBudget = 850;

  it("should have a pack for each language, none over its budget", () => {
    const packs = readdirSync(join(output, "locale", "recurrence")).filter((file) =>
      file.endsWith(".js")
    );

    expect(packs).toHaveLength(99);

    const sizes = packs.map((file) => [
      file,
      brotliCompressSync(readFileSync(join(output, "locale", "recurrence", file))).length,
    ]);

    expect(sizes.filter(([, size]) => size! > packBudget)).toEqual([]);
  });
});

const bundled = async (name: string, source: string) => {
  const directory = join(output, "app");

  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, `${name}.js`), source);

  await build({
    config: false,
    entry: { [name]: join(directory, `${name}.js`) },
    outDir: join(directory, "out"),
    minify: { compress: { keepNames: { function: false, class: true } }, mangle: true },
    treeshake: { moduleSideEffects: false, propertyReadSideEffects: false },
    // NOTE: Core stays out, the same in both: it is not the addon's code.
    deps: { neverBundle: [/^yugajs/] },
    platform: "neutral",
    dts: false,
    logLevel: "silent",
    clean: false,
  });

  return brotliCompressSync(readFileSync(join(directory, "out", `${name}.js`))).length;
};

describe("Zone names of calendar files", () => {
  it("should have the Windows names within their budget", () => {
    expect(sizeOf("zones/windows.js")).toBeLessThanOrEqual(1600);
  });
});

describe("Date packs of interval", () => {
  // NOTE: Each pack is a file of its own with the patterns of the formats the engines write
  // differently and where the dash is between thin spaces (`t`), the largest is under 1450 B. A pack
  // over this is a regression or a raise on purpose.
  const packBudget = 1450;

  it("should have a pack for each language that needs one, none over its budget", () => {
    const packs = readdirSync(join(output, "locale", "date")).filter((file) =>
      file.endsWith(".js")
    );

    expect(packs).toHaveLength(290);

    const sizes = packs.map((file) => [file, sizeOf(`locale/date/${file}`)]);

    expect(sizes.filter(([, size]) => size! > packBudget)).toEqual([]);
    // NOTE: All of them, 143.4 kB: an app pays for the ones it imports.
    expect(sizes.reduce((sum, [, size]) => sum + size!, 0)).toBeLessThanOrEqual(143400);
  });
});

describe("One entry of every addon", () => {
  // NOTE: An app that imports `{ recurrence }` from `yugajs/addons` gets the code of recurrence and
  // nothing else of the 37 addons, bundled and minified the way the sizes above are. It depends on
  // `"sideEffects": false` and on no addon running code at import time (`side-effects.test.ts`).
  it("should cost the same as the entry of the addon", async () => {
    const barrel = await bundled(
      "barrel",
      `import { recurrence } from ${JSON.stringify(join(output, "addons/index.js"))};\nconsole.log(recurrence);\n`
    );
    const direct = await bundled(
      "direct",
      `import { recurrence } from ${JSON.stringify(join(output, "addons/recurrence/index.js"))};\nconsole.log(recurrence);\n`
    );

    // NOTE: The length of the minified code, not its brotli size: the names the minifier gives differ,
    // which is a few characters but up to about 130 bytes of brotli, as much as the smallest addon.
    // Without tree shaking the barrel is the size of all 37 addons.
    const lengthOf = (name: string) =>
      readFileSync(join(output, "app", "out", `${name}.js`), "utf8").length;

    expect(direct, "the entry of the addon").toBeGreaterThan(10_000);
    expect(barrel, "through yugajs/addons").toBeGreaterThan(10_000);
    expect(
      lengthOf("barrel") - lengthOf("direct"),
      `${barrel} B through yugajs/addons, ${direct} B`
    ).toBeLessThanOrEqual(150);
  });

  // NOTE: The packs are imported by the app (`yugajs/locale/<tag>`), no addon holds one or loads one:
  // the bundle of an addon has no text of a language (French's "toutes les", Russian's "каждые",
  // German's "Sek.", Catalan's "de gen.") and no `import()`.
  it("should hold no pack and import none", async () => {
    for (const [name, addon, id] of [
      ["recurrence", "recurrence", "recurrence"],
      ["interval", "interval", "interval"],
      ["duration-format", "duration-format", "durationFormat"],
      ["locales", "locales", "locales"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop
      await bundled(
        `lazy-${name}`,
        `import { ${id} } from ${JSON.stringify(join(output, `addons/${addon}/index.js`))};\nconsole.log(${id});\n`
      );

      const main = readFileSync(join(output, "app", "out", `lazy-${name}.js`), "utf8");

      for (const text of ["toutes les", "каждые", "Sek.", "de gen."])
        expect(main, `${name} has ${text}`).not.toContain(text);
      expect(main.includes("import("), `${name} imports`).toBe(false);
    }
  });

  it("should cost nothing for an addon that is imported and not used", async () => {
    const used = await bundled(
      "used",
      `import { periods, recurrence } from ${JSON.stringify(join(output, "addons/index.js"))};\nconsole.log(recurrence);\n`
    );
    const alone = await bundled(
      "alone",
      `import { recurrence } from ${JSON.stringify(join(output, "addons/index.js"))};\nconsole.log(recurrence);\n`
    );

    expect(used, "an unused import").toBe(alone);
  });
});

// NOTE: The bundle of an app that imports these addons.
const codeOf = async (name: string, addons: string[]) => {
  const imports = addons.map(
    (addon) =>
      `import { ${addon} } from ${JSON.stringify(join(output, `addons/${addon}/index.js`))};\n`
  );

  await bundled(name, `${imports.join("")}console.log(${addons.join(", ")});\n`);

  return readFileSync(join(output, "app", "out", `${name}.js`), "utf8");
};

// NOTE: Plain intervals are the interval addon's code, dropped from an app without `plain` (see
// `src/shared/plain-interval.ts`): a reference to them from what `interval` runs would make every
// app with intervals pay about 1.3 kB for them. `$step` and `$wrap` are methods only they have.
describe("Plain intervals", () => {
  it("should be in an app with `interval` and `plain` only", async () => {
    const without = await codeOf("intervals", ["interval"]);
    const both = await codeOf("plain-intervals", ["interval", "plain"]);

    for (const name of ["$step(", "$wrap("]) {
      expect(both).toContain(name);
      expect(without).not.toContain(name);
    }
  });
});

const folderOf = (addon: string) => addon.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * The code of an app with core and `addons`, bundled from the build above.
 */
const appOf = async (name: string, addons: string[], extra = "") => {
  const directory = join(output, "app");

  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, `${name}.js`),
    [
      `import { yuga } from "yugajs";`,
      ...addons.map((addon) => `import { ${addon} } from "yugajs/addons/${folderOf(addon)}";`),
      `console.log(yuga.with(${addons.join()}));`,
      extra,
    ].join("\n")
  );

  await build({
    config: false,
    entry: { [name]: join(directory, `${name}.js`) },
    outDir: join(directory, "out"),
    define: { "process.env.NODE_ENV": '"production"' },
    minify: true,
    deps: { alwaysBundle: [/^yugajs/] },
    // NOTE: The package's own name is `dist`, this is the build in `output`.
    plugins: [
      {
        name: "yugajs",
        // NOTE: A locale pack is a file, not a folder with an `index.js`.
        resolveId: (id: string) =>
          /^yugajs($|\/)/.test(id)
            ? join(output, id.slice("yugajs".length), /\/locale\//.test(id) ? "" : "index.js") +
              (/\/locale\//.test(id) ? ".js" : "")
            : null,
      },
    ],
    platform: "neutral",
    dts: false,
    logLevel: "silent",
    clean: false,
  });

  return readFileSync(join(directory, "out", `${name}.js`), "utf8");
};

describe("Code for two addons", () => {
  // NOTE: Code of one addon that only runs with another is held by the first and read by the second
  // (`src/shared/plain-interval.ts`), so an app has it only with both. `mark` is text of that code
  // and of nothing else in the app.
  it.each([
    { pair: "calendars of a rule", app: "chronology", other: "recurrence", mark: /\b2400\b/ },
    { pair: "intervals of a rule", app: "interval", other: "recurrence", mark: /\.intervals\s*=/ },
    { pair: "observe of a rule", app: "observable", other: "recurrence", mark: /\$ms\b/ },
    { pair: "parsing of weeks", app: "weeks", other: "customParseFormat", mark: /\.ww\s*\?\?=/ },
    { pair: "relative time of a plain date", app: "plain", other: "relativeTime", mark: /864e8/ },
    {
      pair: "localized formats of a plain date",
      app: "plain",
      other: "localizedFormat",
      mark: /\^\(lll\|LLL\)/,
    },
    {
      pair: "durations of a plain value",
      app: "plain",
      other: "duration",
      mark: /%\s*1\)?\s*\*\s*365/,
    },
  ])("should only have the $pair in an app with both", async ({ app, other, mark }) => {
    expect(await appOf(`${app}-alone`, [app])).not.toMatch(mark);
    expect(await appOf(`${app}-${other}`, [app, other])).toMatch(mark);
  });
});

describe("A date pack's ranges", () => {
  // NOTE: The same rule for a pack and an addon (`src/shared/range-writer.ts`).
  it("should only be in an app with `interval`", async () => {
    const pack = `import de from "yugajs/locale/date/de";\nconsole.log(de);`;
    const mark = /h11\|h24/;

    expect(await appOf("pack-alone", [], pack)).not.toMatch(mark);
    expect(await appOf("pack-interval", ["interval"], pack)).toMatch(mark);
    expect(await appOf("interval-pack-alone", ["interval"])).not.toMatch(mark);
  });
});
