// cspell:ignore customz
// NOTE: The locale every extension and plugin gives `Intl` (`yuga.$.intlName`): a custom locale `Intl`
// has no data for is English everywhere, not the host's locale (what `Intl` falls back to for a
// well-formed tag) in some places and English in others.
import { businessDays } from "@/extension/business-days/index.js";
import { calendarSystems } from "@/extension/calendar-systems/index.js";
import { calendar } from "@/extension/calendar/index.js";
import { localizedFormat } from "@/extension/localized-format/index.js";
import { relativeTime } from "@/extension/relative-time/index.js";
import { yuga } from "@/index.js";
import { durationFormat } from "@/plugin/duration-format/index.js";
import { duration } from "@/plugin/duration/index.js";
import { interval } from "@/plugin/interval/index.js";
import { parseFormat } from "@/plugin/parse-format/index.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  yuga.extend(businessDays);
  yuga.extend(calendarSystems);
  yuga.extend(calendar);
  yuga.extend(localizedFormat);
  yuga.extend(relativeTime);
  yuga.plug(duration);
  yuga.plug(durationFormat);
  yuga.plug(interval);
  yuga.plug(parseFormat);
});

afterEach(() => {
  vi.restoreAllMocks();
  yuga.locale("en");
});

const constructors = ["DateTimeFormat", "RelativeTimeFormat", "NumberFormat", "DurationFormat"];

/**
 * The locales given to `Intl`'s constructors while `run` runs (its formatters are built then, each
 * test has locales of its own so none is cached yet).
 */
const tagsOf = (run: () => void): unknown[] => {
  const tags: unknown[] = [];

  for (const name of constructors) {
    const original = (<Record<string, new (...args: unknown[]) => unknown>>(<unknown>Intl))[name]!;

    vi.spyOn(<Record<string, () => unknown>>(<unknown>Intl), name).mockImplementation(function (
      locales: unknown,
      options: unknown
    ) {
      tags.push(locales);

      return new original(locales, options);
    } as never);
  }

  try {
    run();
  } finally {
    vi.restoreAllMocks();
  }

  return tags;
};

let names = 0;

/**
 * A custom locale with `en`'s data, under a new name: `"custom"` and a letter is a well-formed tag
 * `Intl` has no data for, `"x_"` and a letter a malformed one.
 */
const custom = (prefix: "custom" | "x_"): string => {
  const name = `${prefix}${String.fromCharCode(97 + names++)}`;

  yuga.locale({ ...yuga.en, name }, undefined, true);

  return name;
};

describe("yuga.$.intlName", () => {
  it("should be the name when Intl has data for it, otherwise en", () => {
    expect(yuga.$.intlName("fr")).toBe("fr");
    expect(yuga.$.intlName("en-gb")).toBe("en-gb");
    expect(yuga.$.intlName("fa-IR-u-ca-persian")).toBe("fa-IR-u-ca-persian");
    expect(yuga.$.intlName("en")).toBe("en");
    expect(yuga.$.intlName("custom")).toBe("en");
    expect(yuga.$.intlName("x_y")).toBe("en");
    expect(yuga.$.intlName("")).toBe("en");
  });

  it("should still build locales out of Intl, and not the ones it has no data for", () => {
    expect(yuga.locale("de-at", undefined, true)).toBe("de-at");
    expect(yuga.locale("customz", undefined, true)).toBeUndefined();
    expect(yuga.locale("x_y", undefined, true)).toBeUndefined();
  });

  it("should check the data of the constructor it is given", () => {
    const none = { supportedLocalesOf: (): string[] => [] };

    expect(yuga.$.intlName("fr", none)).toBe("en");
    expect(yuga.$.intlName("fr", Intl.NumberFormat)).toBe("fr");
    expect(yuga.$.intlName("custom", Intl.RelativeTimeFormat)).toBe("en");
  });
});

describe("a custom locale in every extension and plugin", () => {
  for (const prefix of <const>["custom", "x_"]) {
    it(`should give Intl en, not ${prefix}`, () => {
      const date = yuga.utc("2024-05-15T10:20");
      const outputs: Record<string, unknown> = {};
      const english: Record<string, unknown> = {};
      const run = (target: Record<string, unknown>, name: string) => {
        const local = date.locale(name);

        target["interval"] = yuga.interval(local, local.add(2, "day")).formatRange();
        target["duration"] = yuga
          .duration(5_400_000)
          .locale(name)
          .toLocaleString({ style: "long" });
        target["durationFormat"] = yuga
          .duration(1_234_567_000)
          .locale(name)
          .format("s", 0, { userLocale: name });
        target["relative"] = local.from(local.add(2, "hour"));
        target["calendar"] = local.calendar(date.subtract(1, "day"));
        target["localized"] = local.format("LLLL");
        target["parsed"] = yuga.parseFormat("05/06/2024", { locale: name });
        target["persian"] = local.withCalendar("persian").format("D MMMM YYYY N");
      };

      const name = custom(prefix);
      const tags = tagsOf(() => run(outputs, name));

      run(english, "en");

      expect(tags.length).toBeGreaterThan(0);
      expect(tags.filter((tag) => `${tag}`.startsWith(prefix))).toEqual([]);
      expect(outputs).toEqual(english);
    });
  }

  it("should ask each constructor for its own data", () => {
    // NOTE: An engine (or a polyfill) whose `DurationFormat`, `NumberFormat` or `RelativeTimeFormat`
    // has fewer locales than `DateTimeFormat`: a locale only `DateTimeFormat` has is English there.
    const name = custom("custom");
    const french = { ...yuga.en, name: `fr-x-${name}` };

    yuga.locale(french, undefined, true);
    for (const constructor of ["DurationFormat", "NumberFormat", "RelativeTimeFormat"] as const) {
      vi.spyOn(
        <{ supportedLocalesOf: (locales: unknown) => string[] }>Intl[constructor],
        "supportedLocalesOf"
      ).mockImplementation((locales) =>
        [locales].flat().filter((tag): tag is string => tag === "en")
      );
    }

    const tags = tagsOf(() => {
      yuga.duration(5_400_000).locale(french.name).toLocaleString({ style: "long" });
      yuga.duration(1_234_567_000).locale(french.name).format("s", 0);
      yuga.utc("2024-05-15").locale(french.name).from(yuga.utc("2024-05-16"));
    });

    expect(tags).not.toContain(french.name);
    expect(yuga.utc("2024-05-15").locale(french.name).from(yuga.utc("2024-05-16"))).toBe(
      "a day ago"
    );
  });

  it("should read the weekend of a custom locale as en's", () => {
    const tags: unknown[] = [];
    const original = Intl.Locale;

    vi.spyOn(Intl, "Locale").mockImplementation(function (tag: unknown) {
      tags.push(tag);

      return new original(<string>tag);
    } as never);

    const name = custom("x_");

    expect(yuga.utc("2024-05-18").locale(name).isBusinessDay()).toBe(false);
    expect(yuga.utc("2024-05-17").locale(name).isBusinessDay()).toBe(true);
    expect(tags).toContain("en");
    expect(tags).not.toContain(name);
  });
});
