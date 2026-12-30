// cspell:ignore vendredi customz arabext Unkn گھنٹے
// NOTE: The locale every addon gives `Intl` (`intlName`): a custom locale `Intl`
// has no data for is English everywhere, not the host's locale (what `Intl` falls back to for a
// well-formed tag) in some places and English in others.
import { format } from "@/addons/format/index.js";
import { decimalsOf } from "@/addons/locales/decimals.js";
import { inOlder, parentPack } from "./helpers.js";
import { cldrText, intlName } from "@/addons/locales/intl-name.js";
import { hasIntlData } from "@/addons/locales/resolve.js";
import { businessDays } from "@/addons/business-days/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { calendar } from "@/addons/calendar/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
import enFR from "@/locale/en-FR.js";
import enES from "@/locale/en-ES.js";
import { yuga as base } from "@/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { interval } from "@/addons/interval/index.js";
import { parseFormat } from "@/addons/parse-format/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(
  base.with(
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
  )
);

afterEach(() => {
  vi.restoreAllMocks();
});

const constructors = ["DateTimeFormat", "RelativeTimeFormat", "NumberFormat", "DurationFormat"];

/**
 * The locales given to `Intl`'s constructors while `run` runs (its formatters are built then, each
 * test has locales of its own so none is cached yet).
 */
const tagsOf = (run: () => void): Intl.LocalesArgument[] => {
  const tags: Intl.LocalesArgument[] = [];

  for (const name of constructors) {
    const original = (<typeof Intl & Record<string, typeof Intl.DateTimeFormat>>Intl)[name]!;

    vi.spyOn(<typeof Intl & Record<string, () => void>>Intl, name).mockImplementation(function (
      locales: Intl.LocalesArgument,
      options: Intl.DateTimeFormatOptions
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

/**
 * The weekday of 2024-03-01, a Friday, in a factory's locale.
 */
const weekdayOf = (factory: typeof yuga): string => factory("2024-03-01T12:00").format("dddd");

describe("intlName in an older ICU", () => {
  it("should be the name when the engine has its data or only the language's", () => {
    inOlder(["en", "en-gb"], () => {
      expect(intlName("en-GB")).toBe("en-GB");
      expect(intlName("en-JP")).toBe("en-JP");
      expect(intlName("en")).toBe("en");
      expect(intlName("en-FR")).toBe("en-FR");
      expect(intlName("zh-US")).toBe("zh-US");
    });
  });

  it("should be the language and region, of its likely script, or the script of a scripted name", () => {
    inOlder(["en", "en-gb", "zh-cn", "zh-hant", "yue-hant"], () => {
      expect(intlName("en-latn-gb")).toBe("en-gb");
      expect(intlName("zh-Hant-CN")).toBe("zh-Hant");
      expect(intlName("zh-hant-cn")).toBe("zh-hant-cn");
      expect(intlName("yue-Hant-CN-u-ca-gregory")).toBe("yue-Hant-u-ca-gregory");
    });
  });

  it("should not hold more than a few hundred names", () => {
    const known = ["yue-hant"];

    inOlder(known, () => {
      expect(intlName("yue-Hant-CN")).toBe("yue-Hant");

      // NOTE: The engine changes under the cache, which still answers until it is full.
      known.splice(0, 1, "yue-hant-cn");

      expect(intlName("yue-Hant-CN")).toBe("yue-Hant");

      for (let index = 0; index < 600; index++) intlName(`yue-Hant-CN-x-${index.toString(36)}`);

      expect(intlName("yue-Hant-CN")).toBe("yue-Hant-CN");
    });
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should be the factory's own, whatever other factories are given", () => {
    inOlder(["ja-jp", "fr-fr"], () => {
      const made = yuga.locale("en-KN")("2024-03-01T12:00");
      const japanese = yuga.locale("en-KN", [parentPack("ja-JP", "en-KN")]);
      const french = yuga.locale("en-KN", [parentPack("fr-FR", "en-KN")]);
      const none = yuga.locale("en-KN");

      expect([japanese, french, none, japanese].map(weekdayOf)).toEqual([
        "金曜日",
        "vendredi",
        "Friday",
        "金曜日",
      ]);
      expect(made.format("dddd")).toBe("Friday");
    });
  });

  it("should hold for a tag formatted before its pack was given", () => {
    inOlder(["ja-jp"], () => {
      const before = yuga.locale("en-KY");
      const text = (factory: typeof yuga): string[] => [
        weekdayOf(factory),
        factory("2024-03-04").from(factory("2024-03-01")),
      ];

      expect(text(before)).toEqual(["Friday", "in 3 days"]);
      expect(text(yuga.locale("en-KY", [parentPack("ja-JP", "en-KY")]))).toEqual([
        "金曜日",
        expect.stringMatching(/^3\s?日後$/),
      ]);
      expect(text(before)).toEqual(["Friday", "in 3 days"]);
    });
  });

  it("should hold for a tag with an extension", () => {
    inOlder(["ja-jp"], () => {
      expect(weekdayOf(yuga.locale("en-LC-u-hc-h23", [parentPack("ja-JP", "en-LC")]))).toBe(
        "金曜日"
      );
    });
  });

  it("should not replace the region of a written-out script the engine has", () => {
    inOlder(["ja-jp", "en-ai"], () => {
      expect(weekdayOf(yuga.locale("en-Latn-AI", [parentPack("ja-JP", "en-AI")]))).toBe("Friday");
      expect(weekdayOf(yuga.locale("en-Latn-BB", [parentPack("ja-JP", "en-BB")]))).toBe("金曜日");
    });
  });

  it("should be the nearest the engine has, by the shortest list", () => {
    const packs = [parentPack("fr-FR", "en-BM en-BS"), parentPack("ja-JP", "en-BM")];

    inOlder(["ja-jp", "fr-fr"], () => {
      expect(weekdayOf(yuga.locale("en-BM", packs))).toBe("金曜日");
    });
    inOlder(["fr-fr"], () => {
      expect(
        weekdayOf(
          yuga.locale("en-CC", [parentPack("fr-FR", "en-CC en-CK"), parentPack("ja-JP", "en-CC")])
        )
      ).toBe("vendredi");
    });
  });

  it("should stay when the factory is given more packs of the tag", () => {
    inOlder(["ja-jp"], () => {
      const first = yuga.locale("en-BZ", [parentPack("ja-JP", "en-BZ")]);

      expect(weekdayOf(first.locale("en-BZ", [{ kind: "words", tag: "en-BZ" }]))).toBe("金曜日");
    });
  });

  it("should keep the tag's extension on the parent", () => {
    inOlder(["ja-jp"], () => {
      const factory = yuga.locale("en-NR-u-hc-h12", [parentPack("ja-JP", "en-NR")]);

      expect(read(factory("2024-03-01T15:00")).format("LT")).toMatch(/^PM\s?3:00$/);
    });
  });

  it("should not take a language alone for a parent", () => {
    inOlder(["ja"], () => {
      expect(weekdayOf(yuga.locale("en-NF", [parentPack("ja", "en-NF")]))).toBe("Friday");
    });
  });

  it("should not replace a tag the engine has", () => {
    inOlder(["ja-jp", "en-tk"], () => {
      expect(weekdayOf(yuga.locale("en-TK", [parentPack("ja-JP", "en-TK")]))).toBe("Friday");
    });
  });

  it("should be the parent listed for the language and region of a tag of another script", () => {
    inOlder(["ja-jp"], () => {
      expect(weekdayOf(yuga.locale("en-Shaw-BW", [parentPack("ja-JP", "en-BW")]))).toBe("金曜日");
    });
  });

  it.each([
    [enFR, "1\u00a0234,5"],
    [enES, "1.234,5"],
  ])("should write the hours of pack %# as %s", (pack, expected) => {
    expect(
      inOlder(["en", "en-150"], () => yuga.locale(pack).duration(4_444_200_000).format("h", 1))
    ).toBe(expected);
  });
});

describe("decimalsOf in an older ICU", () => {
  it.each([
    ["en-FR", "1,234.5", "1\u00a0234,5"],
    ["en-ES", "1,234,567.25", "1.234.567,25"],
    ["en-PL-u-nu-latn", "12,345.5 h", "12.345,5 h"],
    ["en-CZ", "2 days, 3:04:05.678", "2 days, 3:04:05,678"],
  ])("should write %s's %s as %s", (name, text, expected) => {
    expect(inOlder(["en", "en-150"], () => decimalsOf(name, text, "en-150"))).toBe(expected);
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
      type Outputs = Record<string, string | ReturnType<typeof yuga.parseFormat>>;
      const outputs: Outputs = {};
      const english: Outputs = {};
      const run = (target: Outputs, name: string) => {
        const local = date.locale(name);

        target["interval"] = yuga.interval(local, local.add(2, "day")).formatRange();
        target["duration"] = yuga
          .duration(5_400_000)
          .locale(name)
          .toLocaleString(undefined, { style: "long" });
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
        <{ supportedLocalesOf: (locales: Intl.LocalesArgument) => string[] }>Intl[constructor],
        "supportedLocalesOf"
      ).mockImplementation((locales) =>
        [locales].flat().filter((tag): tag is string => tag === "en")
      );
    }

    const tags = tagsOf(() => {
      yuga.duration(5_400_000).locale(french).toLocaleString(undefined, { style: "long" });
      yuga.duration(1_234_567_000).locale(french).format("s", 0);
      yuga.utc("2024-05-15").locale(french).from(yuga.utc("2024-05-16"));
    });

    expect(tags).not.toContain(french);
    expect(yuga.utc("2024-05-15").locale(french).from(yuga.utc("2024-05-16"))).toBe("a day ago");
  });

  it("should read the weekend of a custom locale as en's", () => {
    const tags: (string | Intl.Locale)[] = [];
    const original = Intl.Locale;
    const name = custom("x_");

    // NOTE: In development the first instance of a tag checks for packs of it (once per tag, it reads
    // the tag with `Intl.Locale` too): it is made before the spy, the weekend is what is read below.
    yuga.utc("2024-05-18").locale(name);

    vi.spyOn(Intl, "Locale").mockImplementation(function (tag: string | Intl.Locale) {
      tags.push(tag);

      return new original(tag);
    });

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
    ["ar", "ar-u-nu-latn"],
    ["ar-001", "ar-001-u-nu-latn"],
    ["ar-u-ca-gregory", "ar-u-ca-gregory-nu-latn"],
    ["ar-x-private", "ar-u-nu-latn-x-private"],
    ["ar-u-nu-arab", "ar-u-nu-arab"],
    ["ar-EG", "ar-EG"],
    ["ar-SA", "ar-SA"],
    ["en", "en"],
  ])("should give Intl %s as %s", (name, expected) => {
    expect(intlName(name)).toBe(expected);
  });

  it("should write the digits of Bengali, Marathi and Urdu of India the same in every engine", () => {
    expect(new Intl.NumberFormat(intlName("bn")).format(2)).toBe("২");
    expect(new Intl.NumberFormat(intlName("mr")).format(2)).toBe("२");
    expect(new Intl.NumberFormat(intlName("ur-IN")).format(2)).toBe("۲");
  });

  it("should write Latin digits in Arabic unless others are asked for", () => {
    expect(new Intl.NumberFormat(intlName("ar")).format(2)).toBe("2");
    expect(new Intl.NumberFormat(intlName("ar-u-nu-arab")).format(2)).toBe("٢");
    expect(new Intl.NumberFormat(intlName("ar"), { numberingSystem: "arab" }).format(2)).toBe("٢");
  });
});

describe("cldrText", () => {
  it.each([
    ["es", "11:05 p.\u00a0m.", "11:05 p. m."],
    ["es-AR", "12:00 a.\u00a0m. – 1:00 p.\u00a0m.", "12:00 a. m. – 1:00 p. m."],
    ["es-US", "11:05 p.m.", "11:05 p.m."],
    ["es-CO", "1\u00a0234 km, 11:05\u00a0p. m.", "1\u00a0234 km, 11:05\u00a0p. m."],
    ["fr", "1\u202f234 p.\u00a0m.", "1\u202f234 p.\u00a0m."],
    ["est", "p.\u00a0m.", "p.\u00a0m."],
    ["ur", "\u2068\u200e-2 دن\u2069، 3 گھنٹے", "\u200e-2 دن، 3 گھنٹے"],
    ["ur-IN", "\u200e-\u200e۲ دن", "\u200e-\u200e۲ دن"],
    ["ur", "\u200e12:00", "12:00"],
  ])("should write %s's %j as %j", (name, text, expected) => {
    expect(cldrText(text, name)).toBe(expected);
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

describe("cldrText's thin space of Traditional Chinese and Cantonese", () => {
  it.each(["zh-Hant", "zh-TW", "zh-HK", "zh-MO", "zh-Hant-CN", "yue", "zh-TW-u-nu-latn"])(
    "goes between a numeric date and its time in %s",
    (tag) => {
      expect(cldrText("2027/12/31 下午11:05:09 [UTC]", tag)).toBe(
        "2027/12/31\u2009下午11:05:09 [UTC]"
      );
      expect(cldrText("31/12/2027 23:05", tag)).toBe("31/12/2027\u200923:05");
      expect(cldrText("2027/12/31（週五） 下午11時", tag)).toBe("2027/12/31（週五）\u2009下午11時");
      expect(cldrText("2027/12/31\u2009下午11:05", tag)).toBe("2027/12/31\u2009下午11:05");
    }
  );

  // NOTE: As CLDR's short date and time: month and day, a day or a year alone, after the era, and
  // before the zone name in front of the time.
  it.each([
    "5/5 上午11時",
    "5日 上午3時",
    "2024年 上午11時",
    "民國113/5/5 凌晨3:04",
    "西元 2024/5/5 上午11時",
    "24/05/05 04",
    "2024/5/5 UTC 上午3:04:05",
    "2024/5/5 GMT+8 上午11:04",
    "5/5 GMT+8上午11時",
    "2024/5/5 台北標準時間 上午11:00:00",
    "5日 上午11 台北標準時間",
  ])("goes before the time of %s", (text) => {
    // NOTE: The last space after the date, `西元 2024/5/5`'s own stays.
    expect(cldrText(text, "zh-Hant-MY")).toBe(text.replace(/(?<=[\d日年]) /, "\u2009"));
  });

  it.each([
    "2024/5/5 [台北標準時間]",
    "2024/5/5 GMT+8",
    "2024/5/5 GMT+10",
    "三月27日 上午11時",
    "5月 上午11時",
    "週日 上午11 GMT+8",
    "2024年 5日週日",
    "2024年5月5日 星期日 上午11時",
  ])("isn't in %s", (text) => {
    expect(cldrText(text, "zh-TW")).toBe(text);
  });

  it("leaves other spaces", () => {
    expect(cldrText("2024/5/15 09:06", "yue-CN")).toBe("2024/5/15 09:06");
    expect(cldrText("2027年12月31日 下午11:05", "zh-TW")).toBe("2027年12月31日 下午11:05");
    expect(cldrText("2024/5/15 上午9:00 – 下午5:30", "zh-TW")).toBe(
      "2024/5/15 上午9:00 – 下午5:30"
    );
    expect(cldrText("2024/5/15 09:00–17:30", "yue-Hant-CN")).toBe("2024/5/15 09:00–17:30");
    expect(cldrText("2024/5/15 上午9:00至下午5:30", "zh-HK")).toBe("2024/5/15 上午9:00至下午5:30");
    expect(cldrText("2027/12/31 23:05", "yue-Hans")).toBe("2027/12/31 23:05");
    expect(cldrText("2027/12/31 23:05", "zh-CN")).toBe("2027/12/31 23:05");
  });
});
