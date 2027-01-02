import { format } from "@/addons/format/index.js";
import { bounds } from "@/addons/bounds/index.js";
// cspell:ignore unstub
import { locales } from "@/addons/locales/index.js";
import { type yuga as Types, yuga as base } from "@/index.js";
import { afterAll, describe, expect, it, vi } from "vitest";
import { isNode } from "./helpers.js";
import { valid } from "../shared/valid.js";

/**
 * How many locales were built out of `Intl` is module state, and the limit is reached for good (it
 * can't be set back), so these tests have a file of their own, and run in order even in a shuffled
 * run (`--sequence.shuffle.tests`): each one reads the state the ones before it left.
 */
const yuga = valid(base.with(locales, format, bounds));

describe("the limit of locales built out of Intl", { shuffle: false }, () => {
  // NOTE: Registered by name (`define`), the object has no name of its own.
  const pirate = {
    months: yuga.en.months,
    weekdays: yuga.en.weekdays,
    ordinal: yuga.en.ordinal,
    weekStart: <Types.Weekday>1,
  };
  const tags = Array.from({ length: 600 }, (_, index) => `en-x-u${index}`);
  let before: Types.Yuga<"format" | "locales">;
  let logged: ReturnType<typeof limitWarnings> = [];
  // NOTE: The refusal that logs is the first one of the file's first tests.
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  // NOTE: Only the warning of the limit: the development probe of a tag with packs may still be running.
  const limitWarnings = () =>
    warn.mock.calls
      .map(([message]) => message)
      .filter((message) => String(message).includes("512 locales"));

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
    const fresh = valid(core.with(addon, formatAddon, boundsAddon));

    for (let index = 0; index < count; index += 1)
      // oxlint-disable-next-line no-await-in-loop -- in order, the first refused is the one warned.
      await fresh.locale(`en-x-u${index}`);

    return limitWarnings();
  };

  // NOTE: Node.js only for the tests that run the library again (`vi.resetModules` doesn't, in the
  // browser project) or stub `process` and `NODE_ENV` (Vite replaces it there).
  it.runIf(isNode)("should stay silent below the limit", async () => {
    expect(await warnings(511)).toEqual([]);
    expect(await warnings(512)).toEqual([]);
  });

  it.runIf(isNode)("should stay silent in production", async () => {
    vi.stubEnv("NODE_ENV", "production");

    try {
      expect(await warnings(600)).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.runIf(isNode).each([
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

  // NOTE: A page that loads yugajs without a bundler has no `process`.
  it.runIf(isNode)("should change the locale of a date without any process", () => {
    const localized = base.with(locales);
    vi.stubGlobal("process", undefined);

    try {
      expect(valid(valid(localized(0)).locale("fr")).locale()).toBe("fr");
      expect(valid(localized.locale("de")(0)).locale()).toBe("de");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.runIf(isNode)("should warn once, naming the first tag it refuses", async () => {
    // NOTE: `en` is built in, so 513 tags make 512 built and refuse the 513th.
    expect(await warnings(600)).toEqual([
      'yugajs: 512 locales were already built out of Intl, so "en-x-u512" is unknown and the locale stays as it was. Register the locales you need with yuga.define({ locales: { [name]: object } }).',
    ]);
  });

  // NOTE: A tag that doesn't resolve keeps the locale of the factory (it may have its packs, the text
  // is the same), the locale the factory has already is the same.
  const resolved = async (tag: string) => {
    const name = (await yuga.locale(tag)).locale();

    return name === yuga.locale() ? null : name;
  };

  it("should build at most 512 locales, later tags are unknown", async () => {
    warn.mockClear();
    before = yuga("2024-05-15").locale("fr");

    expect(await resolved("de")).toBe("de");

    const names: (string | null)[] = [];

    // NOTE: In order, the first 510 are built and the ones after are refused.
    for (const tag of tags)
      // oxlint-disable-next-line no-await-in-loop -- in order.
      names.push(await resolved(tag));

    // NOTE: `fr` and `de` are 2 of the 512, `en` is built in.
    expect(names.slice(0, 510)).toEqual(tags.slice(0, 510));
    expect(names.slice(510)).toEqual(Array.from({ length: 90 }, () => null));
    expect(Object.keys(yuga.locales)).toHaveLength(513);
    expect(yuga.locales["en-x-u509"]?.name).toBe("en-x-u509");
    expect(yuga.locales["en-x-u510"]).toBeUndefined();

    logged = limitWarnings();
  });

  it.runIf(isNode)("should have warned once, for the first tag refused", () => {
    // NOTE: Once per process: `en-x-u510` was refused first, not the tags after it (read after the
    // previous test, the mocks are cleared between tests).
    expect(logged).toEqual([expect.stringContaining('"en-x-u510" is unknown')]);
  });

  it("should treat a tag past the limit the same as an invalid one", async () => {
    expect(await resolved("es")).toBeNull();
    // NOTE: Not again (the mocks are cleared between tests).
    expect(limitWarnings()).toEqual([]);
    expect(await resolved("en_US")).toBeNull();

    // NOTE: The factory's locale is kept, and so is an instance's.
    const german = await yuga.locale("de");

    expect(german.locale()).toBe("de");
    expect((await german.locale("es")).locale()).toBe("de");
    expect(await german.locale("en_US")).toBe(german);
    expect(german("2024-05-15").locale("es").localeName).toBe("de");
    expect(german("2024-05-15", { locale: "es" }).format("MMMM")).toBe("Mai");
    expect((await german.locale("en")).locale()).toBe("en");
    expect(Object.keys(yuga.locales)).toHaveLength(513);
  });

  it("should keep resolving the locales already registered, by any casing", async () => {
    expect(await resolved("FR")).toBe("fr");
    expect(await resolved("EN-X-U509")).toBe("en-x-u509");
    expect(yuga("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(yuga("2024-05-15").locale("en-x-u0").format("MMMM")).toBe("May");
  });

  it("should keep the locales as they are, the view of them is read-only", async () => {
    const { fr } = yuga.locales;

    expect(() => {
      delete (<Record<string, Partial<typeof fr>>>yuga.locales)["fr"];
    }).toThrow(TypeError);
    expect(() => {
      (<Record<string, Partial<typeof fr>>>yuga.locales)["fr"] = {};
    }).toThrow(TypeError);
    expect(() => {
      (<Record<string, Partial<typeof fr>>>yuga.Ls)["xx-limit-view"] = {};
    }).toThrow(TypeError);
    expect(yuga.locales["fr"]).toBe(fr);
    expect(yuga.locales["xx-limit-view"]).toBeUndefined();
    expect(yuga("2024-05-15").locale("fr").format("MMMM")).toBe("mai");
    // NOTE: A tag that wasn't built stays unknown.
    expect(await resolved("it")).toBeNull();
  });

  it("should keep the locale of instances created before the limit", () => {
    expect(before.localeName).toBe("fr");
    expect(before.format("MMMM")).toBe("mai");
    expect(before.add(1, "day").format("D MMMM")).toBe("16 mai");
  });

  it("should still register a locale with an object, without limit", async () => {
    expect(yuga.define({ locales: { pirate } })).toBeNull();
    expect(await resolved("pirate")).toBe("pirate");
    expect(await resolved("en")).toBeNull();
    // NOTE: An object under a tag `Intl` would have built, past the limit.
    yuga.define({ locales: { es: pirate } });

    expect(await resolved("es")).toBe("es");
    expect(yuga("2024-05-15").locale("pirate").startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-13"
    );
    expect(yuga("2024-05-15").locale("es").localeName).toBe("es");

    for (let index = 0; index < 100; index += 1) {
      yuga.define({ locales: { [`custom-${index}`]: pirate } });

      // oxlint-disable-next-line no-await-in-loop -- one at a time.
      expect(await resolved(`custom-${index}`)).toBe(`custom-${index}`);
    }

    expect(Object.keys(yuga.locales)).toHaveLength(615);
  });

  it("should define a partial locale past the limit only under a name of the app's own", () => {
    yuga.define({ locales: { it: { weekStart: 3 }, "past-limit": { weekStart: 3 } } });

    // NOTE: `Intl` knows `it`: over English it would be English under Italian's name.
    expect(yuga("2024-05-15").locale("it").localeName).toBe("en");
    expect(yuga("2024-05-15").locale("past-limit").localeName).toBe("past-limit");
  });
});
