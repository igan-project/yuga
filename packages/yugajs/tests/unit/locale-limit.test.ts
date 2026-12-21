import { format } from "@/addons/format/index.js";
import { bounds } from "@/addons/bounds/index.js";
// cspell:ignore unstub
import { locales } from "@/addons/locales/index.js";
import { type yuga as Types, yuga as base } from "@/index.js";
import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * How many locales were built out of `Intl` is module state, and the limit is reached for good (it
 * can't be set back), so these tests have a file of their own, and run in order even in a shuffled
 * run (`--sequence.shuffle.tests`): each one reads the state the ones before it left.
 */
// NOTE: Node.js only for the tests that run the library again (`vi.resetModules` doesn't, in the
// browser project) or stub `process` and `NODE_ENV` (Vite replaces it there).
const node = Boolean(
  (<{ process?: { versions?: { node?: string } } }>globalThis).process?.versions?.node
);

const yuga = base.with(locales, format, bounds);

describe("the limit of locales built out of Intl", { shuffle: false }, () => {
  const pirate: Types.Locale = { ...yuga.en, name: "pirate", weekStart: 1 };
  const tags = Array.from({ length: 600 }, (_, index) => `en-x-u${index}`);
  let before: Types.Yuga<"format" | "locales">;
  let logged: unknown[] = [];
  // NOTE: The refusal that logs is the first one of the file's first tests.
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  afterAll(() => warn.mockRestore());

  /**
   * A copy of the library with a limit of its own, built past 512 tags, and what it warned.
   */
  const warnings = async (count: number) => {
    vi.resetModules();
    warn.mockClear();

    const [{ yuga: core }, { locales: addon }, { format: formatAddon }, { bounds: boundsAddon }] =
      await Promise.all([
        import("@/index.js"),
        import("@/addons/locales/index.js"),
        import("@/addons/format/index.js"),
        import("@/addons/bounds/index.js"),
      ]);
    const fresh = core.with(addon, formatAddon, boundsAddon);

    for (let index = 0; index < count; index += 1) fresh.locale(`en-x-u${index}`, undefined, true);

    return warn.mock.calls.map(([message]) => message);
  };

  it.runIf(node)("should stay silent below the limit", async () => {
    expect(await warnings(511)).toEqual([]);
    expect(await warnings(512)).toEqual([]);
  });

  it.runIf(node)("should stay silent in production", async () => {
    vi.stubEnv("NODE_ENV", "production");

    try {
      expect(await warnings(600)).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.runIf(node).each([
    ["without env", {}, 0],
    ["without any process", undefined, 0],
    ["without NODE_ENV", { env: {} }, 1],
  ])("should never throw with a process %s", async (_, stub, count) => {
    vi.stubGlobal("process", stub);

    try {
      expect(await warnings(600)).toHaveLength(count);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.runIf(node)("should warn once, naming the first tag it refuses", async () => {
    // NOTE: `en` is built in, so 513 tags make 512 built and refuse the 513th.
    expect(await warnings(600)).toEqual([
      'yugajs: 512 locales were already built out of Intl, so "en-x-u512" is unknown and the locale stays as it was. Register the locales you need with yuga.locale(name, object).',
    ]);
  });

  it("should build at most 512 locales, later tags are unknown", () => {
    warn.mockClear();
    before = yuga("2024-05-15").locale("fr");

    expect(yuga.locale("de", undefined, true)).toBe("de");

    const names = tags.map((tag) => yuga.locale(tag, undefined, true));

    // NOTE: `fr` and `de` are 2 of the 512, `en` is built in.
    expect(names.slice(0, 510)).toEqual(tags.slice(0, 510));
    expect(names.slice(510)).toEqual(Array.from({ length: 90 }, () => null));
    expect(Object.keys(yuga.locales)).toHaveLength(513);
    expect(yuga.locales["en-x-u509"]?.name).toBe("en-x-u509");
    expect(yuga.locales["en-x-u510"]).toBeUndefined();

    logged = warn.mock.calls.map(([message]) => message);
  });

  it.runIf(node)("should have warned once, for the first tag refused", () => {
    // NOTE: Once per process: `en-x-u510` was refused first, not the tags after it (read after the
    // previous test, the mocks are cleared between tests).
    expect(logged).toEqual([expect.stringContaining('"en-x-u510" is unknown')]);
  });

  it("should treat a tag past the limit the same as an invalid one", () => {
    expect(yuga.locale("es", undefined, true)).toBeNull();
    // NOTE: Not again (the mocks are cleared between tests).
    expect(warn).not.toHaveBeenCalled();
    expect(yuga.locale("en_US", undefined, true)).toBeNull();

    // NOTE: The global locale is kept, and so is an instance's.
    expect(yuga.locale("de")).toBe("de");
    expect(yuga.locale("es")).toBe("de");
    expect(yuga.locale("en_US")).toBe("de");
    expect(yuga("2024-05-15").locale("es").locale()).toBe("de");
    expect(yuga("2024-05-15", { locale: "es" }).format("MMMM")).toBe("Mai");
    expect(yuga.locale("en")).toBe("en");
    expect(Object.keys(yuga.locales)).toHaveLength(513);
  });

  it("should keep resolving the locales already registered, by any casing", () => {
    expect(yuga.locale("FR", undefined, true)).toBe("fr");
    expect(yuga.locale("EN-X-U509", undefined, true)).toBe("en-x-u509");
    expect(yuga("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(yuga("2024-05-15").locale("en-x-u0").format("MMMM")).toBe("May");
  });

  it("should build a locale deleted from the locales again", () => {
    const { fr } = yuga.locales;

    delete yuga.locales["fr"];

    expect(yuga("2024-05-15").locale("fr").format("MMMM")).toBe("mai");
    expect(yuga.locales["fr"]).not.toBe(fr);
    // NOTE: A tag that wasn't built stays unknown, a deleted locale doesn't make room for it.
    expect(yuga.locale("it", undefined, true)).toBeNull();
  });

  it("should keep the locale of instances created before the limit", () => {
    expect(before.locale()).toBe("fr");
    expect(before.format("MMMM")).toBe("mai");
    expect(before.add(1, "day").format("D MMMM")).toBe("16 mai");
  });

  it("should still register a locale with an object, without limit", () => {
    expect(yuga.locale("pirate", pirate, true)).toBe("pirate");
    expect(yuga.locale({ ...pirate, name: "corsair" })).toBe("corsair");
    expect(yuga.locale("en")).toBe("en");
    // NOTE: An object under a tag `Intl` would have built, past the limit.
    expect(yuga.locale("es", { ...pirate, name: "es" }, true)).toBe("es");
    expect(yuga("2024-05-15").locale("pirate").startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-13"
    );
    expect(yuga("2024-05-15").locale("es").locale()).toBe("es");

    for (let index = 0; index < 100; index += 1)
      expect(yuga.locale(`custom-${index}`, pirate, true)).toBe(`custom-${index}`);

    expect(Object.keys(yuga.locales)).toHaveLength(616);
  });
});
