// cspell:ignore customz arabext Unkn
// NOTE: The locale every addon gives `Intl` (`intlName`): a custom locale `Intl`
// has no data for is English everywhere, not the host's locale (what `Intl` falls back to for a
// well-formed tag) in some places and English in others.
import { format } from "@/addons/format/index.js";
import { decimalsOf } from "@/addons/locales/decimals.js";
import { resetAncestors } from "@/addons/locales/ancestor.js";
import { intlName } from "@/addons/locales/intl-name.js";
import { hasIntlData } from "@/addons/locales/resolve.js";
import { businessDays } from "@/addons/business-days/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { calendar } from "@/addons/calendar/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
import enFR from "@/locale/en-FR.js";
import enES from "@/locale/en-ES.js";
import enPL from "@/locale/en-PL.js";
import enCZ from "@/locale/en-CZ.js";
import enIT from "@/locale/en-IT.js";
import enLV from "@/locale/en-LV.js";
import enMT from "@/locale/en-MT.js";
import enUA from "@/locale/en-UA.js";
import enGS from "@/locale/en-GS.js";
import ptPT from "@/locale/pt-PT.js";
import { yuga as base } from "@/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { interval } from "@/addons/interval/index.js";
import { parseFormat } from "@/addons/parse-format/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";

const yuga = base.with(
  format,
  businessDays,
  chronology,
  calendar,
  localizedFormat,
  relativeTime,
  duration,
  durationFormat,
  interval,
  parseFormat
);

afterEach(() => {
  vi.restoreAllMocks();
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

  yuga.define({
    locales: {
      [name]: { months: yuga.en.months, weekdays: yuga.en.weekdays, ordinal: yuga.en.ordinal },
    },
  });

  return name;
};

describe("intlName", () => {
  it("should be the name when Intl has data for it, otherwise en", () => {
    expect(intlName("fr")).toBe("fr");
    expect(intlName("en-gb")).toBe("en-gb");
    expect(intlName("fa-IR-u-ca-persian")).toBe("fa-IR-u-ca-persian");
    expect(intlName("en")).toBe("en");
    expect(intlName("custom")).toBe("en");
    expect(intlName("x_y")).toBe("en");
    expect(intlName("")).toBe("en");
  });

  it("should still build locales out of Intl, and not the ones it has no data for", async () => {
    expect((await yuga.locale("de-at")).locale()).toBe("de-at");
    expect(await yuga.locale("customz")).toBe(yuga);
    expect(await yuga.locale("x_y")).toBe(yuga);
  });

  it("should not take a start of English's name for a locale", async () => {
    expect(await yuga.locale("e")).toBe(yuga);
  });

  it("should check the data of the constructor it is given", () => {
    const none = { supportedLocalesOf: (): string[] => [] };

    expect(intlName("fr", none)).toBe("en");
    expect(intlName("fr", Intl.NumberFormat)).toBe("fr");
    expect(intlName("custom", Intl.RelativeTimeFormat)).toBe("en");
  });
});

const packs = [enFR, enES, enPL, enCZ, enIT, enLV, enMT, enUA, enGS];

/**
 * What `Intl.DateTimeFormat` is in an older ICU while `run` runs: it has the data of the tags it
 * knows, resolves the others to their language (`en-FR` to `en`, what the GTK build of WebKit
 * does), and says it supports them all. The factory is given the packs that name these tags'
 * parents first, unless `given` is false.
 */
const inOlder = <T>(known: string[], run: () => T, given = true): T => {
  const original = Intl.DateTimeFormat;

  class Older {
    static supportedLocalesOf = (tag: string): string[] => [tag];
    constructor(private readonly tag: string) {}
    resolvedOptions() {
      const [name = ""] = this.tag.split("-u-");

      return {
        locale: known.includes(name.toLowerCase()) ? this.tag : name.replace(/-.*/, ""),
      };
    }
  }

  resetAncestors();

  for (const pack of given ? packs : []) yuga.locale(pack);
  // NOTE: `pt-FR` has no entry of its own, its parent's pack lists it.
  if (given) yuga.locale("pt-FR", ptPT.packs);

  Intl.DateTimeFormat = <never>Older;

  try {
    return run();
  } finally {
    Intl.DateTimeFormat = original;
    resetAncestors();
  }
};

describe("intlName in an older ICU", () => {
  const engine = ["en", "en-150", "en-001", "yue-hant", "en-gb"];

  it("should be the nearest CLDR ancestor the engine has data of, with the extensions", () => {
    inOlder(engine, () => {
      expect(intlName("en-FR")).toBe("en-150");
      expect(intlName("en-fr")).toBe("en-150");
      expect(intlName("en-FR-u-ca-gregory-nu-latn")).toBe("en-150-u-ca-gregory-nu-latn");
      expect(intlName("en-GS")).toBe("en-001");
      expect(intlName("yue-Hant-CN")).toBe("yue-Hant");
    });
  });

  it("should be the name when the engine has its data or only the language's", () => {
    inOlder(engine, () => {
      expect(intlName("en-GB")).toBe("en-GB");
      expect(intlName("en-JP")).toBe("en-JP");
      expect(intlName("en")).toBe("en");
    });
    inOlder(["en"], () => {
      expect(intlName("en-LV")).toBe("en-LV");
    });
    inOlder([], () => {
      expect(intlName("en-MT")).toBe("en-MT");
    });
  });

  it("should be the name when the engine has its data", () => {
    inOlder(["en", "en-ua"], () => {
      expect(intlName("en-UA")).toBe("en-UA");
    });
  });

  it("should be CLDR's parent of a region, and a script only for a name with one", () => {
    inOlder(["pt", "pt-pt", "zh", "zh-hant"], () => {
      expect(intlName("pt-FR")).toBe("pt-PT");
      expect(intlName("zh-US")).toBe("zh-US");
    });
  });

  it("should be the engine's own fallback without a pack that names a parent", () => {
    inOlder(
      engine,
      () => {
        expect(intlName("en-FR")).toBe("en-FR");
        expect(intlName("pt-FR")).toBe("pt-FR");
        expect(intlName("yue-Hant-CN")).toBe("yue-Hant");
      },
      false
    );
  });

  it("should be the parent a hand-written pack lists the tag on", () => {
    inOlder(
      engine,
      () => {
        yuga.locale("en-KN", [{ kind: "words", tag: "en-150", serves: "en-KN" }]);

        expect(intlName("en-KN")).toBe("en-150");
      },
      false
    );
  });

  it("should be the language and region, of its likely script, or the script of a scripted name", () => {
    inOlder(
      ["en", "en-gb", "zh-cn", "zh-hant"],
      () => {
        expect(intlName("en-latn-gb")).toBe("en-gb");
        expect(intlName("zh-Hant-CN")).toBe("zh-Hant");
        expect(intlName("zh-hant-cn")).toBe("zh-hant-cn");
      },
      false
    );
  });

  it("should be the same text again", () => {
    inOlder(engine, () => {
      expect(intlName("en-IT")).toBe("en-150");
      expect(intlName("en-IT")).toBe("en-150");
    });
  });

  it("should not hold more than a few hundred names", () => {
    const known = ["en", "en-150"];

    inOlder(known, () => {
      expect(intlName("en-PL")).toBe("en-150");

      // NOTE: The engine changes under the cache, which still answers until it is full.
      known.splice(1, 1, "en-001");

      expect(intlName("en-PL")).toBe("en-150");

      for (let index = 0; index < 600; index++) intlName(`en-PL-x-${index.toString(36)}`);

      expect(intlName("en-PL")).toBe("en-001");
    });
  });
});

describe("decimalsOf in an older ICU", () => {
  it.each([
    ["en-FR", "1,234.5", "1\u00a0234,5"],
    ["en-ES", "1,234,567.25", "1.234.567,25"],
    ["en-PL-u-nu-latn", "12,345.5 h", "12.345,5 h"],
    ["en-CZ", "2 days, 3:04:05.678", "2 days, 3:04:05,678"],
  ])("should write %s's %s as %s", (name, text, expected) => {
    expect(inOlder(["en", "en-150"], () => decimalsOf(name, text))).toBe(expected);
  });

  it.each([
    ["en-SK", "1\u00a0234,5"],
    ["en-JP", "1,234.5"],
    ["en-GB", "1,234.5"],
  ])("should leave %s's %s as it is where the engine has its data", (name, text) => {
    expect(inOlder(["en", name.toLowerCase()], () => decimalsOf(name, text))).toBe(text);
  });
});

describe("a custom locale in every addon", () => {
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
        target["persian"] = local.chronology("persian").format("D MMMM YYYY N");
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
    const french = `fr-x-${name}`;

    yuga.define({
      locales: {
        [french]: { months: yuga.en.months, weekdays: yuga.en.weekdays, ordinal: yuga.en.ordinal },
      },
    });
    for (const constructor of ["DurationFormat", "NumberFormat", "RelativeTimeFormat"] as const) {
      vi.spyOn(
        <{ supportedLocalesOf: (locales: unknown) => string[] }>Intl[constructor],
        "supportedLocalesOf"
      ).mockImplementation((locales) =>
        [locales].flat().filter((tag): tag is string => tag === "en")
      );
    }

    const tags = tagsOf(() => {
      yuga.duration(5_400_000).locale(french).toLocaleString({ style: "long" });
      yuga.duration(1_234_567_000).locale(french).format("s", 0);
      yuga.utc("2024-05-15").locale(french).from(yuga.utc("2024-05-16"));
    });

    expect(tags).not.toContain(french);
    expect(yuga.utc("2024-05-15").locale(french).from(yuga.utc("2024-05-16"))).toBe("a day ago");
  });

  it("should read the weekend of a custom locale as en's", () => {
    const tags: unknown[] = [];
    const original = Intl.Locale;
    const name = custom("x_");

    // NOTE: In development the first instance of a tag checks for packs of it (once per tag, it reads
    // the tag with `Intl.Locale` too): it is made before the spy, the weekend is what is read below.
    yuga.utc("2024-05-18").locale(name);

    vi.spyOn(Intl, "Locale").mockImplementation(function (tag: unknown) {
      tags.push(tag);

      return new original(<string>tag);
    } as never);

    expect(yuga.utc("2024-05-18").locale(name).isBusinessDay()).toBe(false);
    expect(yuga.utc("2024-05-17").locale(name).isBusinessDay()).toBe(true);
    expect(tags).toContain("en");
    expect(tags).not.toContain(name);
  });
});

describe("intlName numbering systems", () => {
  // NOTE: Apple's default (Safari on macOS) is Latin digits for these, CLDR's is their own.
  it.each([
    ["bn", "bn-u-nu-beng"],
    ["bn-IN", "bn-IN-u-nu-beng"],
    ["mr", "mr-u-nu-deva"],
    ["ur-IN", "ur-IN-u-nu-arabext"],
    ["ur", "ur"],
    ["bn-u-nu-latn", "bn-u-nu-latn"],
    ["bn-u-ca-gregory", "bn-u-ca-gregory-nu-beng"],
    ["mr-u-hc-h23", "mr-u-hc-h23-nu-deva"],
    ["ur-IN-u-ca-gregory", "ur-IN-u-ca-gregory-nu-arabext"],
    ["bn-u-ca-gregory-nu-latn", "bn-u-ca-gregory-nu-latn"],
    ["bn-u-nu-latn-ca-gregory", "bn-u-nu-latn-ca-gregory"],
    ["bn-u-attr", "bn-u-attr-nu-beng"],
    ["bn-u-ca-gregory-x-private", "bn-u-ca-gregory-nu-beng-x-private"],
    ["bn-x-private", "bn-u-nu-beng-x-private"],
    ["bn-Unkn", "bn-Unkn-u-nu-beng"],
    ["bn-t-en-u-ca-gregory", "bn-t-en-u-ca-gregory-nu-beng"],
    ["ur-u-ca-gregory", "ur-u-ca-gregory"],
    ["en", "en"],
  ])("should give Intl %s as %s", (name, expected) => {
    expect(intlName(name)).toBe(expected);
  });

  it("should write the digits of Bengali, Marathi and Urdu of India the same in every engine", () => {
    expect(new Intl.NumberFormat(intlName("bn")).format(2)).toBe("২");
    expect(new Intl.NumberFormat(intlName("mr")).format(2)).toBe("२");
    expect(new Intl.NumberFormat(intlName("ur-IN")).format(2)).toBe("۲");
  });
});

describe("hasIntlData", () => {
  it.each([
    ["en-US", true],
    ["zh-Hant", true],
    ["fa-IR-u-ca-persian", true],
    ["bn-u-ca-gregory", true],
    ["x-custom", false],
    ["e", false],
    ["", false],
    ["en_US", false],
  ])("should be whether Intl has data for %s", (name, expected) => {
    expect(hasIntlData(name)).toBe(expected);
  });
});

describe("decimalsOf", () => {
  it.each([
    ["fr-CH", "1.5", "1,5"],
    ["en-ZA", "1.5", "1,5"],
    ["en-ZA", "12\u00a0345.25", "12\u00a0345,25"],
    ["fr-CH", "1:30:30.5", "1:30:30,5"],
    ["fr-CH", "12'345.25 h 3.0.1", "12'345,25 h 3,0,1"],
    ["fr-ch-u-nu-latn", "0.5", "0,5"],
    ["fr-CH", "a.b 1. .5", "a.b 1. .5"],
    ["fr", "1.5", "1.5"],
    ["fr-CHX", "1.5", "1.5"],
    ["de-CH", "1.5", "1.5"],
    ["en", "1.5", "1.5"],
  ])("should write %s's %s as %s", (name, text, expected) => {
    expect(decimalsOf(name, text)).toBe(expected);
  });
});
