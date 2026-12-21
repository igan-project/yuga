import { Rolldown } from "tsdown";
import { describe, expect, it } from "vitest";
import {
  addons,
  closureOf,
  distScripts,
  fromRoot,
  packageJson,
  read,
  root,
  run,
} from "./helpers.js";

// NOTE: Importing an addon only defines it, `yuga.with` installs it.
// Nothing at import time touches core, the globals or the built-ins: an app that imports one and
// doesn't use it gets the same library, and a bundler can drop the import (`"sideEffects": false`).

const entries = [
  ...addons.map((name) => `yugajs/addons/${name}`),
  "yugajs/addons",
  "yugajs/helpers",
];

describe("Importing has no side effects", () => {
  const result = <
    { changedBy: string[]; detects: boolean; before: unknown; after: unknown; formats: string[][] }
  >run(`
    import { yuga as core, Yuga } from "yugajs";
    import { format } from "yugajs/addons/format";
    import { isoString } from "yugajs/addons/iso-string";

    // NOTE: The factory the snapshot and the formats read (format and locales are addons).
    const yuga = core.with(format, isoString);

    // NOTE: What an app can observe of the library and the platform: the names (and kinds) of what
    // core, the instances and the built-ins have.
    const kinds = (object) =>
      Object.getOwnPropertyNames(object).toSorted().map((name) => {
        const descriptor = Object.getOwnPropertyDescriptor(object, name);
        return name + ":" + ("value" in descriptor ? typeof descriptor.value : "accessor");
      }).join(",") + "|" + Object.getOwnPropertySymbols(object).map(String).join(",");
    const snapshot = () => [
      Yuga, Yuga.prototype, yuga, yuga.$, yuga.en, yuga.locales, yuga().$c ?? {}, globalThis, Object.prototype,
      Function.prototype, Array.prototype, String.prototype, Number.prototype, Date.prototype, Intl, Temporal,
      Intl.DateTimeFormat.prototype, Intl.RelativeTimeFormat.prototype, Temporal.ZonedDateTime.prototype,
    ].map(kinds).join("\\n");
    // NOTE: Every token an addon adds, and the parse of a format only an addon knows.
    const formats = () => {
      const date = yuga.utc("2024-05-15T10:20:30.040");
      return [
        date.format("L LL LLL LLLL LT LTS k kk X x z zz zzz Do Q gggg GGGG w ww wo W WW BBBB BB [x]"),
        date.locale("fr").format("dddd D MMMM YYYY, h A"),
        String(yuga("15/05/2024", "DD/MM/YYYY").isValid()),
        String(yuga.utc("2024-05-15T10:20:30+02:00[Europe/Paris]").valueOf()),
        String(yuga(10n ** 12n).isValid()),
        date.toISOString(),
      ];
    };

    // NOTE: Formatting first, it registers the locale (\`fr\`) and builds the caches that the snapshot
    // would otherwise see change.
    const formatsBefore = formats();
    const before = snapshot();
    const changedBy = [];
    let previous = before;

    for (const entry of ${JSON.stringify(entries)}) {
      await import(entry);

      const now = snapshot();
      if (now !== previous || formats().join() !== formatsBefore.join()) changedBy.push(entry);
      previous = now;
    }

    // NOTE: The control, a change of core is what the snapshot sees.
    Yuga.prototype.control = () => {};
    const detects = snapshot() !== previous;

    console.log(JSON.stringify({ changedBy, detects, before, after: previous, formats: [formatsBefore, formats()] }));
  `);

  it("should not change core, the globals or the built-ins", () => {
    expect(result.changedBy).toEqual([]);
    expect(result.after).toBe(result.before);
    expect(result.detects).toBe(true);
  });

  it("should format and parse the same", () => {
    expect(result.formats[1]).toEqual(result.formats[0]);
    // NOTE: Without the addons the tokens and formats are plain text or invalid.
    expect(result.formats[0]![2]).toBe("false");
    expect(result.formats[0]![4]).toBe("false");
  });

  it("should not import anything for its effects", () => {
    // NOTE: `import "yugajs/addons/x"` without a binding would be dropped with `sideEffects: false`.
    for (const file of distScripts()) expect(read(file), `${file}`).not.toMatch(/\bimport\s*["'`]/);
  });
});

describe("sideEffects", () => {
  it("should be declared false in package.json", () => {
    expect(packageJson.sideEffects).toBe(false);
  });
});

/**
 * What an app that imports these (and uses `use`) bundles, minified.
 */
const bundle = async (imports: string, use: string) => {
  const entry = fromRoot("app.js");
  const build = await Rolldown.rolldown({
    input: entry,
    cwd: root,
    logLevel: "silent",
    plugins: [
      {
        name: "app",
        // NOTE: An entry at the root of the package, resolving `yugajs` through `exports` like an app's
        // `node_modules/yugajs` does.
        resolveId: (id) => (id === entry ? id : undefined),
        load: (id) => (id === entry ? `${imports}\nglobalThis.out = ${use};` : undefined),
      },
    ],
  });
  const { output } = await build.generate({ format: "esm", minify: true });

  await build.close();

  return output.map((chunk) => (chunk.type === "chunk" ? chunk.code : "")).join("\n");
};

describe("Tree shaking", () => {
  // NOTE: Core is its entry and the chunk of internals it shares with some addons.
  const core = closureOf("dist/index.js")
    .map((file) => read(file))
    .join("\n");

  it("should drop an addon and an addon the app imports and doesn't use", async () => {
    const app = await bundle(
      `import { yuga } from "yugajs";
       import { relativeTime } from "yugajs/addons/relative-time";
       import { localizedFormat } from "yugajs/addons/localized-format";
       import { duration } from "yugajs/addons/duration";`,
      `yuga("2024-05-15").add(1, "day")`
    );

    // NOTE: Strings of the addons and the addon (the relative time's words, the localized formats and the
    // duration's ISO 8601 parts).
    for (const code of ["a few seconds", "%s ago", "LLLL", "humanize"])
      expect(app, `${code}`).not.toContain(code);
    expect(app).toContain("$isYugaClass");
    expect(app.length).toBeGreaterThan(core.length * 0.8);
    expect(app.length).toBeLessThan(core.length * 1.03);
  });

  it("should keep one it uses", async () => {
    // NOTE: The control, the same strings are there when the app installs the addon.
    const app = await bundle(
      `import { yuga } from "yugajs";
       import { relativeTime } from "yugajs/addons/relative-time";
       const app = yuga.with(relativeTime);`,
      `app("2024-05-15").fromNow()`
    );

    expect(app).toContain("a few seconds");
    expect(app).toContain("%s ago");
    expect(app.length).toBeGreaterThan(core.length + 1000);
  });

  it("should import without Yuga's class unless the app uses it", async () => {
    const app = await bundle(`import { yuga } from "yugajs";`, `yuga.isYuga(1)`);

    expect(app.length).toBeLessThan(core.length * 1.03);
  });
});
