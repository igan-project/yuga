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
    hooks: {},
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
      expect(budget % (budget < 1000 ? 10 : 50), `${key}`).toBe(0);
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

    expect(sizeOf(chunk)).toBeLessThanOrEqual(710);
    expect(
      readdirSync(join(output, "locale", "duration")).filter((file) => file.startsWith("_"))
    ).toEqual([]);
  });

  // NOTE: The largest are Hebrew's (he 345 B) and Canadian French's (fr-CA 285 B).
  it("should have no pack over its budget", () => {
    const packs = readdirSync(join(output, "locale", "duration")).filter((file) =>
      file.endsWith(".js")
    );
    const sizes = packs.map((file) => [file, sizeOf(`locale/duration/${file}`)]);

    expect(packs.length).toBeGreaterThan(60);
    expect(sizes.filter(([, size]) => size! > 350)).toEqual([]);
  });
});

describe("Word packs of recurrence", () => {
  // NOTE: Each pack is a file of its own (an app pays for the languages it imports), the largest
  // are the Slavic ones (be 761 B, pl 751 B). A pack over this is a regression or a raise on purpose.
  const packBudget = 800;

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

describe("Range packs of interval", () => {
  // NOTE: Each pack is a file of its own with the patterns of the formats the engines write
  // differently and where the dash is between thin spaces (`t`), the largest is under 950 B. A pack
  // over this is a regression or a raise on purpose.
  const packBudget = 950;

  it("should have a pack for each language that needs one, none over its budget", () => {
    const packs = readdirSync(join(output, "locale", "range")).filter((file) =>
      file.endsWith(".js")
    );

    expect(packs).toHaveLength(283);

    const sizes = packs.map((file) => [file, sizeOf(`locale/range/${file}`)]);

    expect(sizes.filter(([, size]) => size! > packBudget)).toEqual([]);
    // NOTE: All of them, 120 kB: an app pays for the ones it imports.
    expect(sizes.reduce((sum, [, size]) => sum + size!, 0)).toBeLessThanOrEqual(126000);
  });

  it("should keep the range packs out of its bundle, a chunk each", async () => {
    await bundled(
      "range",
      `import { interval } from ${JSON.stringify(join(output, "addons/interval/index.js"))};\nconsole.log(interval);\n`
    );

    const files = readdirSync(join(output, "app", "out"));
    const main = readFileSync(join(output, "app", "out", "range.js"), "utf8");

    // NOTE: The app's file holds the addon and one lazy import of the map, not a pattern or a name of
    // a pack (Catalan's `de gen.`, a Russian month), and each of the 283 packs is a file of its own.
    expect(main).not.toContain("de gen.");
    expect(main).not.toContain("\u043c\u0430\u0440\u0442\u0430");
    expect(
      files.filter((file) => file !== "range.js" && file.endsWith(".js")).length
    ).toBeGreaterThanOrEqual(283);
    expect((main.match(/import\(/g) ?? []).length).toBeLessThan(5);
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

    // NOTE: A few bytes, the names the minifier gives. Without tree shaking the barrel is the size of
    // all 37 addons.
    expect(direct, "the entry of the addon").toBeGreaterThan(10_000);
    expect(
      Math.abs(barrel - direct),
      `${barrel} B through yugajs/addons, ${direct} B`
    ).toBeLessThanOrEqual(100);
  });

  it("should keep the word packs of recurrence out of its bundle, a chunk each", async () => {
    const lazy = await bundled(
      "lazy",
      `import { recurrence } from ${JSON.stringify(join(output, "addons/recurrence/index.js"))};\nconsole.log(recurrence);\n`
    );
    const files = readdirSync(join(output, "app", "out"));
    const main = readFileSync(join(output, "app", "out", "lazy.js"), "utf8");

    // NOTE: The app's file holds the addon and one lazy import of the map, not a phrase of a pack (French's
    // "toutes les", Russian's "каждые"), and each of the 99 packs is a file of its own that loads on
    // demand. The bundle is the same size as the entry of the addon, a pack adds nothing to it.
    expect(main).not.toContain("toutes les");
    expect(main).not.toContain("каждые");
    expect(
      files.filter((file) => file !== "lazy.js" && file.endsWith(".js")).length
    ).toBeGreaterThanOrEqual(99);
    expect(lazy, "the app's own file").toBeLessThan(budgets["addons/recurrence"]!);

    // NOTE: The map of the loaders is a chunk of its own too: the app's file imports it lazily, and the
    // file that holds the 99 `import()` of the packs is none of the packs and not the app's.
    const maps = files.filter(
      (file) =>
        file !== "lazy.js" &&
        file.endsWith(".js") &&
        (readFileSync(join(output, "app", "out", file), "utf8").match(/import\(/g) ?? []).length ===
          99
    );

    expect(maps).toHaveLength(1);
    expect((main.match(/import\(/g) ?? []).length).toBeLessThan(5);
  });

  it("should keep the packs of duration-format out of its bundle, a chunk each", async () => {
    await bundled(
      "lazy-duration",
      `import { durationFormat } from ${JSON.stringify(join(output, "addons/duration-format/index.js"))};\nconsole.log(durationFormat);\n`
    );
    const files = readdirSync(join(output, "app", "out")).filter((file) => file.endsWith(".js"));
    const main = readFileSync(join(output, "app", "out", "lazy-duration.js"), "utf8");
    const chunks = files
      .filter((file) => file !== "lazy-duration.js")
      .map((file) => readFileSync(join(output, "app", "out", file), "utf8"));

    // NOTE: The app's file holds one lazy import of the map and not a word of a pack (German's
    // "Sek.", Japanese's "秒"), the words are in chunks that load on demand.
    expect(main).not.toContain("Sek.");
    expect(main).not.toContain("Min.");
    expect((main.match(/import\(/g) ?? []).length).toBeLessThan(5);
    expect(chunks.some((chunk) => chunk.includes("Sek."))).toBe(true);
    expect(chunks.some((chunk) => chunk.includes("秒"))).toBe(true);
  });

  it("should cost nothing for an addon that is imported and not used", async () => {
    const used = await bundled(
      "used",
      `import { shift, recurrence } from ${JSON.stringify(join(output, "addons/index.js"))};\nconsole.log(recurrence);\n`
    );
    const alone = await bundled(
      "alone",
      `import { recurrence } from ${JSON.stringify(join(output, "addons/index.js"))};\nconsole.log(recurrence);\n`
    );

    expect(used, "an unused import").toBe(alone);
  });
});
