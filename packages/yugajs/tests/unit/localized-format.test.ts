// cspell:ignore hanidec
// cspell:ignore tháng
import { yuga as olderCore } from "@/index.js";
import { localizedFormat as olderLocalizedFormat } from "@/addons/localized-format/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { yuga as base } from "@/index.js";
import { localeData } from "@/addons/locale-data/index.js";
import dayjs from "dayjs";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import dayjsLocalizedFormat from "dayjs/plugin/localizedFormat.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";

import { packed } from "./helpers.js";
import { read, valid } from "../shared/valid.js";
const yuga = valid(base.with(localesAddon, formatAddon, customParseFormat, localizedFormat));

dayjs.extend(customParseFormatPlugin);
dayjs.extend(dayjsLocalizedFormat);

const long = ["LT", "LTS", "L", "LL", "LLL", "LLLL"];
const tokens = [...long, "l", "ll", "lll", "llll"];
// NOTE: Both day periods, single and double digit days, months and hours.
const dates = [
  "2024-05-15T10:20:30",
  "2024-01-05T09:07:03",
  "2024-12-25T00:30:45",
  "2024-11-30T23:59:59",
];

describe("localized formats in en", () => {
  it.each(tokens)("should format %s the same as Day.js", (token) => {
    for (const date of dates) {
      const format = `[x] ${token} ${token}`;

      expect(yuga(date).format(token)).toBe(dayjs(date).format(token));
      expect(yuga(date).format(format)).toBe(dayjs(date).format(format));
    }
  });

  it("should format them next to other tokens and bracketed text", () => {
    const format = "[L] LT, YYYY [LLL] ll";

    expect(yuga(dates[0]).format(format)).toBe(dayjs(dates[0]).format(format));
  });

  it.each(tokens)("should parse %s the same as Day.js", (token) => {
    for (const date of dates) {
      const text = dayjs(date).format(token);

      // NOTE: Day.js can't parse the weekday of `LLLL` (invalid date), compare without it.
      const expected = /^l{4}$/i.test(token)
        ? dayjs(text.replace(/^[^,]+, /, ""), token.slice(1)).valueOf()
        : dayjs(text, token).valueOf();

      expect(yuga(text, token).valueOf()).toBe(expected);
    }
  });

  it("should check the weekday against the locale", () => {
    expect(yuga("Bogus, May 15, 2024 10:20 AM", "LLLL").isValid()).toBe(false);
    expect(yuga("Monday, May 15, 2024 10:20 AM", "LLLL").format("YYYY-MM-DD HH:mm")).toBe(
      "2024-05-15 10:20"
    );
  });

  it("should parse them next to other tokens", () => {
    const format = "[at] LT [on] L";
    const text = dayjs(dates[0]).format(format);

    expect(yuga(text, format).valueOf()).toBe(dayjs(text, format).valueOf());
  });

  it("should parse formats named as a property of Object.prototype", () => {
    // NOTE: The expanded formats were a plain object, `"toLocaleString"` (it has an `l` and an
    // `L`) read `Object.prototype.toLocaleString` as its expansion.
    for (const format of ["toLocaleString", "valueOf", "__lookupGetter__"]) {
      expect(yuga.$.parseFormat!(format, {})).toBe(
        format.replace(/L/g, "MM/DD/YYYY").replace(/l/g, "M/D/YYYY")
      );
      expect(() => yuga("2024-05-15", format)).not.toThrow();
    }

    expect(yuga("to05/15/2024", "toL").valueOf()).toBe(new Date(2024, 4, 15).getTime());
  });

  it("should parse more localized formats than it caches", () => {
    const expected = new Date(2024, 4, 15).getTime();

    // NOTE: 256 expanded formats are cached per locale, a full cache drops all of them.
    for (let pass = 0; pass < 2; pass += 1) {
      for (let index = 0; index < 700; index += 1) {
        expect(yuga(`n${index} 05/15/2024`, `[n${index}] L`).valueOf()).toBe(expected);
        expect(yuga("May 15, 2024", "LL").valueOf()).toBe(expected);
      }
    }

    expect(yuga.$.parseFormat!("[n0] L", {})).toBe("[n0] MM/DD/YYYY");
  });

  it("should expand the same format by the locale, alternating between locales", () => {
    const de = yuga("2024-05-15").locale("de");
    const english = yuga("2024-05-15");

    for (let pass = 0; pass < 3; pass += 1) {
      expect(yuga("15.05.2024", "L", "de").valueOf()).toBe(de.valueOf());
      expect(yuga("05/15/2024", "L").valueOf()).toBe(english.valueOf());
      expect(yuga("05/15/2024 x", "L").valueOf()).toBe(english.valueOf());
      expect(yuga("15.05.2024", "L", "de").valueOf()).toBe(de.valueOf());
    }
  });

  it("should keep parsing formats without them", () => {
    expect(yuga("15/05/2024", "DD/MM/YYYY").valueOf()).toBe(
      dayjs("15/05/2024", "DD/MM/YYYY").valueOf()
    );
    expect(yuga("2024-05-15 10:20").valueOf()).toBe(dayjs("2024-05-15 10:20").valueOf());
  });

  it("should format the invalid date as Invalid Date", () => {
    expect(yuga(null).format("LLL")).toBe("Invalid Date");
  });
});

const styles: Record<string, [string?, string?]> = {
  LT: [undefined, "short"],
  LTS: [undefined, "medium"],
  L: ["short"],
  LL: ["long"],
  LLL: ["long", "short"],
  LLLL: ["full", "short"],
};

/**
 * What `Intl` formats, with 4-digit years and the standalone weekday name.
 *
 * NOTE: Some engines' `Intl` inflect the weekday inside a full date (WebKit's Ukrainian "середу",
 * Node.js and Chromium "середа"), the templates use the locale's standalone weekday names.
 */
const intl = (name: string, token: string, date: string): string => {
  const [dateStyle, timeStyle] = styles[token]!;
  const weekday = new Intl.DateTimeFormat(name, { weekday: "long" }).format(new Date(date));

  return new Intl.DateTimeFormat(name, <Intl.DateTimeFormatOptions>{
    dateStyle,
    timeStyle,
  })
    .formatToParts(new Date(date))
    .map(({ type, value }) =>
      type === "year" ? String(new Date(date).getFullYear()) : type === "weekday" ? weekday : value
    )
    .join("");
};

// NOTE: Latin digits, formatting writes them for every locale.
const locales = [
  "fr",
  "de",
  "en-GB",
  "es",
  "ja",
  "ru",
  "cs",
  "pl",
  "uk",
  "he",
  "ar-u-nu-latn",
  "en-US",
];

// NOTE: Apple's data (Safari on macOS) and older data (Safari on Linux) write these differently from
// CLDR (Chromium, Firefox, Node.js), yuga formats CLDR's in every engine: their text is asserted apart (see #444 below).
const appleDiffers = new Set(["ja", "pl", "ar-u-nu-latn", "en-GB", "es"]);

describe("localized formats in other locales", () => {
  it.each(locales.filter((name) => !appleDiffers.has(name)))(
    "should format %s the same as Intl",
    (name) => {
      for (const token of long) {
        for (const date of dates) {
          expect(yuga(date).locale(name).format(token)).toBe(intl(name, token, date));
        }
      }
    }
  );

  it("should format the short forms with shorter names and numbers", () => {
    const instance = yuga("2024-01-05T09:07:03").locale("fr");

    expect(instance.format("L")).toBe("05/01/2024");
    expect(instance.format("l")).toBe("5/1/2024");
    expect(instance.format("LL")).toBe("5 janvier 2024");
    expect(instance.format("ll")).toBe("5 janv. 2024");
  });

  it.each(locales)("should parse what %s formats", (name) => {
    for (const token of long) {
      const text = yuga(dates[0]).locale(name).format(token);

      expect(yuga(text, token, name).format(token)).toBe(text);
    }
  });

  test.prop([arb.epoch({ edges: false }), arb.locale, fc.constantFrom(...long)], { numRuns: 300 })(
    "should parse what any locale formats",
    (epoch, name, token) => {
      const text = yuga(epoch).locale(name).format(token);

      // NOTE: A time alone is read on today's date, one without a DST transition (on a day that
      // skips 2:00, "2:00 AM" reads as 3:00).
      vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2024, 4, 15, 12) });

      try {
        expect(yuga(text, token, name).format(token)).toBe(text);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it("should use the locale of the instance and the one of the factory", async () => {
    const german = await yuga.locale("de");

    expect(german(dates[0]).format("L")).toBe("15.05.2024");
    expect(yuga(dates[0]).format("L")).toBe("05/15/2024");
    expect(german(dates[0]).locale("en").format("L")).toBe("05/15/2024");
    expect(german("15.05.2024", "L").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(german("05/15/2024", "L", "en").format("YYYY-MM-DD")).toBe("2024-05-15");
  });

  it("should prefer the formats of a custom locale", () => {
    yuga.define({
      locales: {
        "lf-custom": {
          ...yuga.en,
          name: "lf-custom",
          formats: {
            LT: "HH[h]mm",
            L: "YYYY.MM.DD",
            LL: "D MMMM YYYY",
            ll: "D/M/YY",
          },
        },
      },
    });
    const custom = "lf-custom";
    const instance = yuga(dates[0]).locale(custom);

    expect(instance.format("LT")).toBe("10h20");
    expect(instance.format("L")).toBe("2024.05.15");
    expect(instance.format("l")).toBe("2024.5.15");
    expect(instance.format("LL")).toBe("15 May 2024");
    expect(instance.format("ll")).toBe("15/5/24");
    expect(yuga("2024.05.15", "L", custom).format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(yuga("10h20", "LT", custom).format("HH:mm")).toBe("10:20");
  });

  it("should use en's templates for a locale name Intl rejects", () => {
    yuga.define({ locales: { x_y: { ...yuga.en, name: "x_y" } } });
    const custom = "x_y";
    const instance = yuga(dates[0]).locale(custom);

    expect(instance.format("LLL")).toBe(dayjs(dates[0]).format("LLL"));
    expect(instance.format("lll")).toBe(dayjs(dates[0]).format("lll"));
    expect(yuga("05/15/2024", "L", custom).format("YYYY-MM-DD")).toBe("2024-05-15");
  });
});

describe("localized format, edge cases", () => {
  it("should keep the digits of a short date in a locale with other digits", () => {
    expect(yuga.with(localeData)("2024-05-15").locale("fa").localeData().longDateFormat("L")).toBe(
      "YYYY/M/D"
    );
  });

  it("should keep brackets of a locale's long format in its short form", () => {
    const locale: base.Locale<"localizedFormat"> = {
      name: "bracketed-ll",
      months: [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ],
      weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      ordinal: String,
      formats: { LL: "[MMMM] D MMMM YYYY" },
    };

    yuga.define({ locales: { [locale.name]: locale } });
    expect(yuga("2024-05-15").locale(locale.name).format("ll")).toBe("MMMM 15 May 2024");
  });

  it("should keep a bracketed long token literal when parsing", () => {
    expect(yuga("LL May 15, 2024", "[LL] LL").format("YYYY-MM-DD")).toBe("2024-05-15");
  });
});

// NOTE: With the word packs of the locale loaded, the text is CLDR's, the same in every engine (#444):
// Safari on macOS has Apple's data, Safari on Linux older data.
const loaded = async (name: string, token: string) =>
  (await packed(yuga, name)).utc("2027-12-31T13:05:09").locale(name).format(token);

describe("localized formats the same in every engine (#444)", () => {
  it.each([
    ["ja", "LLLL", "2027年12月31日金曜日 13:05"],
    ["ja", "llll", "2027年12月31日金 13:05"],
    ["zh", "LLLL", "2027年12月31日星期五 13:05"],
    ["zh", "llll", "2027年12月31日周五 13:05"],
    ["zh-Hant", "LLLL", "2027年12月31日 星期五 下午1:05"],
    ["zh-TW", "LLLL", "2027年12月31日 星期五 下午1:05"],
    ["zh-HK", "LLLL", "2027年12月31日星期五 下午1:05"],
    ["hi-Latn", "LLL", "31 December, 2027, 1:05 PM par"],
    ["hi-Latn", "LLLL", "Shukrawaar, 31 December 2027, 1:05 PM par"], // cspell:disable-line
    ["hi-IN", "LLL", "31 दिसंबर 2027 को 1:05 PM बजे"],
    ["ar", "LL", "31 ديسمبر 2027"],
    ["ar", "LLL", "31 ديسمبر 2027 في 1:05 م"],
    ["ar", "LLLL", "الجمعة، 31 ديسمبر 2027 في 1:05 م"],
    ["ar", "LT", "1:05 م"],
    ["hi", "LT", "1:05 PM"],
    ["hi", "LTS", "1:05:09 PM"],
    ["hi", "LLL", "31 दिसंबर 2027 को 1:05 PM बजे"],
    ["hi", "LLLL", "शुक्रवार, 31 दिसंबर 2027 को 1:05 PM बजे"],
    ["pl", "LLL", "31 grudnia 2027 13:05"],
    ["pl", "LLLL", "piątek, 31 grudnia 2027 13:05"],
    ["sv", "LLL", "31 december 2027 kl. 13:05"],
    ["sv", "LLLL", "fredag 31 december 2027 kl. 13:05"],
    ["vi", "LL", "31 tháng 12, 2027"],
    ["vi", "LLL", "lúc 13:05 31 tháng 12, 2027"],
    ["vi", "LLLL", "lúc 13:05 Thứ Sáu, 31 tháng 12, 2027"],
    ["el", "LLL", "31 Δεκεμβρίου 2027 στις 1:05 Μ.Μ."],
  ])("should format %s's %s as %s", async (name, token, text) => {
    expect((await loaded(name, token)).replace(/ /g, " ")).toBe(text);
  });

  it("should keep the right-to-left marks of CLDR's Arabic short date", async () => {
    expect(await loaded("ar", "L")).toBe("31\u200f/12\u200f/2027");
  });

  it("should have no no-break space before the day period of ar", async () => {
    expect(await loaded("ar", "LTS")).toBe("1:05:09 م");
  });
});

// cspell:disable
// NOTE: The text of CLDR's data for locales whose engine data differs (Safari on macOS and on Linux), #444.
describe("localized formats in locales Safari writes differently (#444)", () => {
  it.each([
    ["ar-MA", "LLL", "31 دجنبر 2027 في 23:05"],
    ["ca", "LLLL", "divendres, 31 de desembre del 2027, a les 23:05"],
    ["ca", "ll", "31 de des. del 2027"],
    ["fr-CA", "LT", "23 h 05"],
    ["fr-CA", "LTS", "23 h 05 min 09 s"],
    ["es-US", "L", "31/12/2027"],
    ["es-US", "LL", "31 de diciembre de 2027"],
    ["kn", "LL", "ಡಿಸೆಂಬರ್ 31, 2027"],
    ["gu", "LLLL", "શુક્રવાર, 31 ડિસેમ્બર, 2027 11:05 PM"],
    ["gu", "L", "31/12/2027"],
    ["ta", "LLL", "31 டிசம்பர், 2027 அன்று 11:05 PM"],
    ["te", "LL", "31 డిసెంబర్, 2027"],
    ["te", "LLLL", "31, డిసెంబర్ 2027, శుక్రవారం 11:05 PMకి"],
    ["hr", "L", "31. 12. 2027."],
    ["sr", "L", "31. 12. 2027."],
    ["sk", "LLL", "31. decembra 2027 o 23:05"],
    ["es", "LLL", "31 de diciembre de 2027 a las 23:05"],
    ["en-GB", "LLLL", "Friday, 31 December 2027 at 23:05"],
    ["es", "LLLL", "viernes, 31 de diciembre de 2027, 23:05"],
    ["en-AU", "LLLL", "Friday, 31 December 2027 at 11:05 PM"],
    ["en-IN", "LLLL", "Friday, 31 December 2027 at 11:05 PM"],
    ["ml", "LL", "2027 ഡിസംബർ 31"],
    ["sv-FI", "LT", "23.05"],
    ["mr", "LLL", "31 डिसेंबर, 2027 रोजी 11:05 PM वाजता"],
    ["hi-Latn", "LLLL", "Shukrawaar, 31 December 2027, 11:05 PM par"],
    ["gu", "LT", "11:05 PM"],
    ["ta", "LT", "11:05 PM"],
  ])("should format %s's %s as %s", async (name, token, text) => {
    expect(
      (await packed(yuga, name))
        .utc("2027-12-31T23:05:09")
        .locale(name)
        .format(token)
        .replace(/\u202f/g, " ")
    ).toBe(text.replace(/\u202f/g, " "));
  });
});

// cspell:disable
describe("day periods of Urdu and Pashto", () => {
  it("should put the day period of ur after the time, AM and PM as CLDR's", async () => {
    expect(await loaded("ur", "LT")).toBe("1:05 PM");
    expect(await loaded("ur-IN", "LTS")).toBe("1:05:09 PM");
    expect(await loaded("ur", "LLL")).toBe("31 دسمبر، 2027 کو 1:05 PM");
  });
});
// cspell:enable

describe("Chinese templates follow the locale's script and region (#444)", () => {
  it.each([
    ["zh-Hant-CN", true],
    ["zh-TW-u-nu-latn", true],
    ["zh-Hant-TW", true],
    ["zh-Hant", true],
    ["zh-HK", false],
    ["zh-Hant-HK", false],
    ["zh-Hant-MO", false],
    ["zh-CN", false],
    ["zh-Hans-TW", false],
  ])("should write the space before the weekday of %s: %s", async (tag, space) => {
    expect((await loaded(tag, "LLLL")).includes("日 ")).toBe(space);
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should write a date template as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = olderCore
        .with(olderLocalizedFormat)
        .locale("en-VC", [parentPack("ja-JP", "en-VC")]);

      expect(read(factory.utc("2024-03-01")).format("LL")).toBe("2024年3月1日");
    });
  });
});

describe("a number of hanidec's digits", () => {
  it.each([
    ["zh-u-nu-hanidec", "LL", "2024年3月5日"],
    ["zh-u-nu-hanidec", "L", "2024/3/5"],
    ["ja-u-nu-hanidec", "LL", "2024年3月5日"],
    ["ja-u-nu-hanidec", "L", "2024/03/05"],
    ["ko-u-nu-hanidec", "LL", "2024년 3월 5일"],
    ["en-u-nu-hanidec", "L", "3/5/2024"],
    ["ar-u-nu-hanidec", "l", "5\u200f/3\u200f/2024"],
  ])("should be a number in %s %s", (tag, token, expected) => {
    expect(yuga("2024-03-05").locale(tag).format(token)).toBe(expected);
  });
});
