import { format as formatAddon } from "@/addons/format/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
// cspell:disable -- Weekday names in other languages.
import { type yuga as Types, yuga as core } from "@/index.js";
import { locales } from "@/addons/locales/registry.js";
import { locale } from "@/addons/locales/resolve.js";
import dayjs from "dayjs";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import weekOfYear from "dayjs/plugin/weekOfYear.js";
import moment from "moment";
import "moment/locale/fr.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(base.with(formatAddon, localesAddon, customParseFormat));

dayjs.extend(customParseFormatPlugin);
dayjs.extend(weekOfYear);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

type DayArgs = [
  date: dayjs.ConfigType,
  format?: dayjs.OptionType,
  localeOrStrict?: string | boolean,
  strict?: boolean,
];

/**
 * Whether Day.js reads an input as valid, and when so, its moment.
 */
const day = (...args: DayArgs) => {
  const value = (<(...args: DayArgs) => dayjs.Dayjs>dayjs)(...args);

  return value.isValid() ? value.valueOf() : NaN;
};

const time = (value: Types.Yuga) => (value.isValid() ? value.valueOf() : NaN);

describe("weekday names", () => {
  const names = {
    dddd: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    ddd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    dd: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  };

  // NOTE: 2024-05-12 is a Sunday.
  for (const [token, list] of Object.entries(names)) {
    it(`should parse ${token}`, () => {
      list.forEach((name, index) => {
        const date = `2024-05-${12 + index}`;

        expect(+yuga(`${name} ${date}`, `${token} YYYY-MM-DD`)).toBe(+yuga(date));
        expect(+yuga(`${name} ${date}`, `${token} YYYY-MM-DD`, true)).toBe(+yuga(date));
        expect(+yuga(`${name.toUpperCase()} ${date}`, `${token} YYYY-MM-DD`)).toBe(+yuga(date));
        expect(+yuga(`${name.toLowerCase()} ${date}`, `${token} YYYY-MM-DD`)).toBe(+yuga(date));
      });
    });
  }

  it("should round-trip format and parse in every form, in Intl locales", () => {
    for (const name of ["en", "fr", "de", "es", "ru", "ja", "ar", "pl", "he", "en-gb"]) {
      const resolved = locales[<string>locale(yuga.$.resolveLocale, name)]!;

      for (let date = 12; date < 19; date += 1) {
        const value = yuga(`2024-05-${date}`, { locale: name });

        for (const token of ["dd", "ddd", "dddd"]) {
          const text = value.format(`${token} YYYY-MM-DD`);
          const parsed = yuga(text, `${token} YYYY-MM-DD`, name, true);

          expect(resolved.name).toBe(name.toLowerCase());
          expect(+parsed).toBe(+value);
          expect(parsed.localeName).toBe(name);
          expect(+yuga(text.toUpperCase(), `${token} YYYY-MM-DD`, name)).toBe(+value);
        }
      }
    }
  });

  it("should read the other forms too", () => {
    expect(+yuga("Wed 2024-05-15", "dddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("Wednesday 2024-05-15", "ddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("We 2024-05-15", "ddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("Wed 2024-05-15", "dd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
  });

  it("should be invalid for unknown names, the same as Moment.js", () => {
    for (const [value, format] of [
      ["Xyzday 2024-05-15", "dddd YYYY-MM-DD"],
      ["Xyz 2024-05-15", "ddd YYYY-MM-DD"],
      ["Xy 2024-05-15", "dd YYYY-MM-DD"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(false);
      expect(moment(value, format).isValid()).toBe(false);
    }
  });

  it("should accept a name that doesn't match the date unless strict", () => {
    // NOTE: May 15th, 2024 is a Wednesday. Moment.js is invalid here, Day.js accepts any word.
    expect(+yuga("Monday 2024-05-15", "dddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("Mon 2024-05-15", "ddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("Mo 2024-05-15", "dd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(+yuga("1 2024-05-15", "d YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(day("Monday 2024-05-15", "dddd YYYY-MM-DD")).toBe(+yuga("2024-05-15"));
    expect(moment("Monday 2024-05-15", "dddd YYYY-MM-DD").isValid()).toBe(false);
  });

  it("should be invalid when strict and the name doesn't match the date", () => {
    expect(yuga("Monday 2024-05-15", "dddd YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga("Mon 2024-05-15", "ddd YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga("Mo 2024-05-15", "dd YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga("1 2024-05-15", "d YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga("3 2024-05-15", "d YYYY-MM-DD", true).isValid()).toBe(true);
    expect(yuga("Wednesday 2024-05-15", "dddd YYYY-MM-DD", "en", true).isValid()).toBe(true);
    expect(moment("Monday 2024-05-15", "dddd YYYY-MM-DD", true).isValid()).toBe(false);
    expect(moment("Wednesday 2024-05-15", "dddd YYYY-MM-DD", true).isValid()).toBe(true);
  });

  it("should be invalid with only a weekday", () => {
    expect(yuga("Monday", "dddd").isValid()).toBe(false);
    expect(yuga("Mon", "ddd").isValid()).toBe(false);
    expect(yuga("1", "d").isValid()).toBe(false);
    expect(yuga("Monday 10:20", "dddd HH:mm").isValid()).toBe(true);
  });

  it("should use the names of the locale", () => {
    expect(+yuga("mercredi 2024-05-15", "dddd YYYY-MM-DD", "fr", true)).toBe(+yuga("2024-05-15"));
    expect(+yuga("mer. 2024-05-15", "ddd YYYY-MM-DD", "fr", true)).toBe(+yuga("2024-05-15"));
    expect(yuga("Wednesday 2024-05-15", "dddd YYYY-MM-DD", "fr").isValid()).toBe(false);
    expect(+moment("mercredi 2024-05-15", "dddd YYYY-MM-DD", "fr", true)).toBe(+yuga("2024-05-15"));
  });
});

describe("strict parsing", () => {
  it("should accept inputs that format back to themselves", () => {
    for (const [value, format] of [
      ["2024-05-15", "YYYY-MM-DD"],
      ["15/05/2024 10:20", "DD/MM/YYYY HH:mm"],
      ["2024-02-29", "YYYY-MM-DD"],
      ["May 15, 2024", "MMMM D, YYYY"],
    ] as const) {
      expect(+yuga(value, format, true)).toBe(+yuga(value, format));
      expect(day(value, format, true)).toBe(+yuga(value, format, true));
    }
  });

  it("should reject overflowing values, the same as Day.js", () => {
    for (const [value, format] of [
      ["2024-02-30", "YYYY-MM-DD"],
      ["2023-02-29", "YYYY-MM-DD"],
      ["2024-13-01", "YYYY-MM-DD"],
      ["2024-05-15 25:00", "YYYY-MM-DD HH:mm"],
      ["2024-5-15", "YYYY-MM-DD"],
    ] as const) {
      expect(yuga(value, format, true).isValid()).toBe(false);
      expect(day(value, format, true)).toBeNaN();
    }

    expect(yuga("2024-02-30", "YYYY-MM-DD").isValid()).toBe(true);
  });

  it("should reject text after the format", () => {
    expect(yuga("2024-05-15 extra", "YYYY-MM-DD", true).isValid()).toBe(false);
    expect(day("2024-05-15 extra", "YYYY-MM-DD", true)).toBeNaN();
  });

  it("should take a locale before strict", () => {
    expect(+yuga("15 mai 2024", "D MMMM YYYY", "fr", true)).toBe(+yuga("2024-05-15"));
    expect(yuga("15 mai 2024", "D MMMM YYYY", "fr", true).localeName).toBe("fr");
    expect(yuga("15 may 2024", "D MMMM YYYY", "fr", true).isValid()).toBe(false);
    expect(yuga("31 avril 2024", "D MMMM YYYY", "fr", true).isValid()).toBe(false);
    expect(yuga("31 avril 2024", "D MMMM YYYY", "fr").isValid()).toBe(true);
  });

  it("should treat false as not strict", () => {
    expect(yuga("2024-02-30", "YYYY-MM-DD", false).isValid()).toBe(true);
    expect(yuga("2024-02-30", "YYYY-MM-DD", "en", false).isValid()).toBe(true);
  });

  it("should keep the locale of an invalid result", () => {
    const value = yuga("2024-02-30", "YYYY-MM-DD", "fr", true);

    expect(value.isValid()).toBe(false);
    // NOTE: No texts, the locale shows in its invalid date.
    expect(value.localeName).toBeNull();
    expect(value.format()).toBe(yuga(null).locale("fr").format());
  });
});

describe("several formats", () => {
  it("should keep the first valid result", () => {
    const formats = ["DD/MM/YYYY", "YYYY-MM-DD"];

    expect(+yuga("2024-05-15", formats)).toBe(+yuga("2024-05-15"));
    expect(+yuga("15/05/2024", formats)).toBe(+yuga("2024-05-15"));
    expect(+yuga("2024-05-15", formats)).toBe(day("2024-05-15", formats));
    expect(+yuga("15/05/2024", formats)).toBe(day("15/05/2024", formats));
    // NOTE: Both match, the first wins.
    expect(+yuga("12/11/2024", ["DD/MM/YYYY", "MM/DD/YYYY"])).toBe(+yuga("2024-11-12"));
    expect(+yuga("12/11/2024", ["MM/DD/YYYY", "DD/MM/YYYY"])).toBe(+yuga("2024-12-11"));
  });

  it("should be invalid when none match", () => {
    expect(yuga("nope", ["DD/MM/YYYY", "YYYY-MM-DD"]).isValid()).toBe(false);
    expect(day("nope", ["DD/MM/YYYY", "YYYY-MM-DD"])).toBeNaN();
    expect(yuga("2024-05-15", []).isValid()).toBe(false);
  });

  it("should take a locale and strict", () => {
    const formats = ["D MMMM YYYY", "YYYY-MM-DD"];

    expect(yuga("15 mai 2024", formats, "fr").localeName).toBe("fr");
    expect(+yuga("15 mai 2024", formats, "fr")).toBe(+yuga("2024-05-15"));
    expect(+yuga("2024-02-30", formats, "fr")).toBe(+yuga("2024-03-01"));
    expect(yuga("2024-02-30", formats, true).isValid()).toBe(false);
    expect(yuga("2024-02-30", formats, "fr", true).isValid()).toBe(false);
    expect(+yuga("2024-20-02", ["YYYY-MM-DD", "YYYY-DD-MM"], true)).toBe(+yuga("2024-02-20"));
    expect(day("2024-02-30", formats, true)).toBeNaN();
  });

  it("should not read an array as options", () => {
    expect(yuga("2024-05-15", ["YYYY-MM-DD"]).year).toBe(2024);
    expect(yuga("15/05/2024", ["YYYY-MM-DD", "DD/MM/YYYY"]).month).toBe(5);
  });
});

describe("added tokens", () => {
  it("should parse tenths and hundredths of a second (S, SS)", () => {
    for (const [value, format] of [
      ["2024-05-15 10:20:30.5", "YYYY-MM-DD HH:mm:ss.S"],
      ["2024-05-15 10:20:30.05", "YYYY-MM-DD HH:mm:ss.SS"],
      ["2024-05-15 10:20:30.005", "YYYY-MM-DD HH:mm:ss.SSS"],
      ["2024-05-15 10:20:30.99", "YYYY-MM-DD HH:mm:ss.SS"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(true);
      expect(+yuga(value, format)).toBe(day(value, format));
      // NOTE: Day.js's strict check can't format `S` and `SS`, they are always invalid there.
      expect(+yuga(value, format, true)).toBe(+yuga(value, format));
    }

    expect(yuga("2024-05-15 10:20:30.5", "YYYY-MM-DD HH:mm:ss.S", true).millisecond).toBe(500);
    expect(yuga("2024-05-15 10:20:30.5 x", "YYYY-MM-DD HH:mm:ss.S", true).isValid()).toBe(false);
    expect(yuga("2024-02-30 10:20:30.5", "YYYY-MM-DD HH:mm:ss.S", true).isValid()).toBe(false);
    expect(yuga("10:20:30.5", "HH:mm:ss.S").millisecond).toBe(500);
    expect(yuga("10:20:30.5", "HH:mm:ss.S").millisecond).toBe(500);
    expect(yuga("10:20:30.05", "HH:mm:ss.SS").millisecond).toBe(50);
  });

  it("should parse a signed year of any length (Y)", () => {
    for (const [value, format] of [
      ["2024-05-15", "Y-MM-DD"],
      ["12345-05-15", "Y-MM-DD"],
      ["+2024-05-15", "Y-MM-DD"],
      ["1999", "Y"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(true);
      expect(+yuga(value, format)).toBe(day(value, format));
    }

    expect(yuga("12345-05-15", "Y-MM-DD", true).year).toBe(12345);
    expect(yuga("+2024-05-15", "Y-MM-DD", true).year).toBe(2024);
    expect(yuga("2024-02-30", "Y-MM-DD", true).isValid()).toBe(false);
    expect(yuga("1700000000", "X", true).valueOf()).toBe(1.7e12);
    expect(yuga("1700000000 x", "X", true).isValid()).toBe(false);
    expect(yuga("-2024-05-15", "Y-MM-DD").year).toBe(-2024);
    expect(yuga("12345-05-15", "Y-MM-DD").year).toBe(12345);
  });

  // NOTE: `yugajs/addons/weeks` parses them (see `weeks.test.ts`), without it `w` is literal
  // text, the same as Day.js without its `weekOfYear` plugin.
  it("should read w and ww as literal text", () => {
    expect(yuga("2024 20", "YYYY w").isValid()).toBe(false);
    expect(+yuga("2024 w", "YYYY w")).toBe(+new Date(2024, 0, 1));
    expect(+yuga("2024 ww", "YYYY ww")).toBe(+new Date(2024, 0, 1));
  });

  it("should parse an offset with hours only (Z, ZZ)", () => {
    for (const [value, format] of [
      ["2024-05-15 10:20 +05", "YYYY-MM-DD HH:mm Z"],
      ["2024-05-15 10:20 -08", "YYYY-MM-DD HH:mm ZZ"],
      ["2024-05-15 10:20 +05:30", "YYYY-MM-DD HH:mm Z"],
      ["2024-05-15 10:20 -0800", "YYYY-MM-DD HH:mm Z"],
      ["2024-05-15 10:20 Z", "YYYY-MM-DD HH:mm Z"],
    ] as const) {
      expect(+yuga(value, format)).toBe(day(value, format));
    }

    expect(+yuga("2024-05-15 10:20 +05", "YYYY-MM-DD HH:mm Z")).toBe(Date.UTC(2024, 4, 15, 5, 20));
  });
});

const pivot = (input: string) => +input + (+input > 50 ? 1900 : 2000);

describe("parseTwoDigitYear", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should use Day.js's pivot by default", () => {
    expect(yuga("68", "YY").year).toBe(2068);
    expect(yuga("69", "YY").year).toBe(1969);
  });

  it("should be replaceable, the same as Day.js's option", () => {
    const original = yuga.$.parseTwoDigitYear;

    try {
      yuga.$.parseTwoDigitYear = pivot;

      expect(yuga("51-05-15", "YY-MM-DD").year).toBe(1951);
      expect(yuga("50-05-15", "YY-MM-DD").year).toBe(2050);
    } finally {
      yuga.$.parseTwoDigitYear = original;
    }

    expect(yuga("51", "YY").year).toBe(2051);
  });
});

describe("strict mode gaps", () => {
  it("should check YYYY in strict mode", () => {
    expect(yuga("+002024-05-15", "YYYY-MM-DD", true).isValid()).toBe(false);
  });

  it("should accept two parse-only tokens", () => {
    expect(yuga("2024-05-15 1 23", "YYYY-MM-DD S SS", true).isValid()).toBe(true);
  });
});

describe("the factory", () => {
  it("should not change plain construction", () => {
    expect(yuga("2024-05-15", { utc: true }).$z).toBe("UTC");
    expect(yuga("2024-05-15", { format: "YYYY-MM-DD", locale: "fr" }).localeName).toBe("fr");
    expect(time(yuga(0))).toBe(0);
    expect(time(yuga(new Date(5)))).toBe(5);
  });
});
