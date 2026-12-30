import { locales as localesAddon } from "@/addons/locales/index.js";
// cspell:ignore HALFEXPAND hrs mins часов customlocale mylocalx
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { describe, expect, it, vi } from "vitest";
import { valid } from "../shared/valid.js";

const yuga = valid(core.with(localesAddon, durationFormat));

const hour = 36e5;
const day = 864e5;
// NOTE: moment-duration-format's rounding (and `Math.round`'s for a positive duration); the default
// cuts the last unit.
const near = { roundingMode: "halfExpand" } as const;

const format = (
  ms: number,
  template?: number | string | string[] | typeof bySize | yugaType.DurationFormatSettings | null,
  precision?: number | string | yugaType.DurationFormatSettings,
  settings?: yugaType.DurationFormatSettings,
  locale = "en"
) =>
  yuga
    .duration(ms)
    .locale(locale)
    .format(<never>template, <never>precision, <never>settings);

/**
 * The name of a unit `Intl` writes for a value.
 */
const unitName = (locale: string, unit: string, value: number, display: "long" | "short") =>
  new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: display })
    .formatToParts(value)
    .find((part) => part.type === "unit")!.value;

/**
 * A template by the size of the duration, a function called with the settings.
 */
function bySize(this: yugaType.DurationFormatSettings): string {
  return this.duration!.asSeconds() >= 86_400 ? "w [weeks], d [days]" : "hh:mm:ss";
}

describe("duration format", () => {
  it("Should write the documented examples", () => {
    expect(format(3_661_000, "h [hrs], m [min]")).toBe("1 hr, 1 min");
    expect(format(7_380_000, "h [hrs], m [min]")).toBe("2 hrs, 3 mins");
    expect(format(7_380_000, "h [hrs]", 2)).toBe("2.05 hrs");
    expect(format(2 * hour, "m")).toBe("120");
    expect(format(7_380_000)).toBe("2:03:00");
    expect(format(7_380_000, "h:mm")).toBe("2:03");
    expect(format(15_000, "sss [s]")).toBe("015 s");
    expect(format(100 * 365 * (day / 12))).toBe("8 years, 4 months");
  });

  it("Should write the unit names in the locale with Intl", () => {
    for (const locale of ["en", "fr", "de", "ja", "ru", "ar", "pl"]) {
      // NOTE: Arabic's own digits are Latin in CLDR, not in WebKit on Linux.
      const numbers = new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-latn" : locale);

      for (const hours of [1, 2, 5, 21]) {
        expect(format(hours * hour, "h __", 0, undefined, locale)).toBe(
          `${numbers.format(hours)} ${unitName(locale, "hour", hours, "long")}`
        );
        expect(format(hours * hour, "h _", 0, undefined, locale)).toBe(
          `${numbers.format(hours)} ${unitName(locale, "hour", hours, "short")}`.replace(
            /[, :.]+$/,
            ""
          )
        );
      }
    }

    // NOTE: Not English, written by `Intl`, not by this addon.
    expect(format(2 * hour, "h __", 0, undefined, "fr")).toBe("2 heures");
    expect(format(hour, "h __", 0, undefined, "fr")).toBe("1 heure");
    expect(format(5 * hour, "h __", 0, undefined, "ru")).toBe("5 часов");
  });

  it("Should write the plural of a fraction and of a fixed number of decimals", () => {
    expect(format(90 * 6e4, "h __", 1)).toBe("1.5 hours");
    // NOTE: "1.0" is plural for `Intl` (and moment-duration-format).
    expect(format(hour, "h __", 1)).toBe("1.0 hours");
    expect(format(hour, "h __")).toBe("1 hour");
    expect(format(hour, "h [hours]", 1)).toBe("1.0 hours");
    expect(format(hour, "h [hours]")).toBe("1 hour");
    expect(format(2 * hour, "h [hour]")).toBe("2 hours");
  });

  it("Should write numbers in the locale of the duration, or userLocale", () => {
    const seconds = 1_234_567;

    expect(format(seconds * 1000, "s", 0, undefined, "de")).toBe(
      new Intl.NumberFormat("de").format(seconds)
    );
    expect(format(seconds * 1000, "s", 0, undefined, "de")).toBe("1.234.567");
    expect(format(seconds * 1000, "s", 0, undefined, "fr")).toBe(
      new Intl.NumberFormat("fr").format(seconds)
    );
    expect(format(seconds * 1000, "s", 0, { userLocale: "de-DE" })).toBe("1.234.567");
    expect(
      format(seconds * 1000, "s", 0, {
        userLocale: "de-DE",
        useGrouping: false,
      })
    ).toBe("1234567");
    expect(format(7_380_000, "h [hrs]", 2, undefined, "de")).toBe("2,05 hrs");
    expect(format(100_000_100, "s", 2, { userLocale: "de-DE" })).toBe("100.000,10");
    // NOTE: The unit names follow it too.
    expect(format(hour, "h __", 0, { userLocale: "fr" })).toBe("1 heure");
  });

  it("Should use English for a locale Intl can't take", () => {
    expect(format(hour, "h __", 0, { userLocale: "x_y" })).toBe("1 hour");
    expect(format(1234 * 1000, "s", 0, { userLocale: "x_y" })).toBe("1,234");
  });

  it("Should take the arguments in any order and the settings first", () => {
    expect(format(7_380_000, { template: "h [hrs]", precision: 1 })).toBe("2.0 hrs");
    expect(format(7_380_000, 1, "h [hrs]")).toBe("2.0 hrs");
    expect(format(7_380_000, 1, "h [hrs]", near)).toBe("2.1 hrs");
    expect(format(7_380_000, "h [hrs]", { precision: 2 })).toBe("2.05 hrs");
    expect(format(2 * day + 3 * hour, { trim: false })).toBe("0 weeks, 2 days, 3 hours");
    expect(format(7_380_000, undefined, undefined, { trim: "both" })).toBe("2:03");
    expect(format(7_380_000, null, 1)).toBe("2:03:00.0");
  });

  it("Should call a template function with the settings and the duration", () => {
    expect(format(65_000, bySize, undefined, { trim: false })).toBe("00:01:05");
    expect(format(1_347_840_000, bySize, undefined, { trim: false })).toBe("2 weeks, 1 day");
    expect(format(65_000, undefined, undefined, { template: bySize })).toBe("01:05");
  });

  it("Should write text without tokens as it is", () => {
    expect(format(hour, "")).toBe("");
    expect(format(hour, "[h]")).toBe("h");
    expect(format(hour, "[[a]]")).toBe("[a]");
    expect(format(hour, "[abc")).toBe("[abc");
    expect(format(hour, "a, b")).toBe("a, b");
    expect(format(hour, "[x] ")).toBe("x ");
  });

  it("Should write an invalid or infinite duration as Invalid Duration", () => {
    // NOTE: Not moment-duration-format's zero: an invalid duration has no size, `format()` of the
    // duration addon says the same.
    expect(yuga.duration(Number.NaN).format()).toBe("Invalid Duration");
    expect(yuga.duration("nonsense").format("h:mm", undefined, { trim: false })).toBe(
      "Invalid Duration"
    );
    expect(yuga.duration(Infinity).format("s", undefined, { minValue: 1 })).toBe(
      "Invalid Duration"
    );
    expect(yuga.duration(Number.NaN).format("s [s]", undefined, { minValue: 1 })).toBe(
      "Invalid Duration"
    );
  });

  it("Should write a negative duration with one sign", () => {
    expect(format(-hour - 6e4, "h [h] m [m]")).toBe("-1 h 1 m");
    expect(format(-6e4, "h [h] m [m]")).toBe("-1 m");
    expect(format(-hour, "h [h] m [m]", undefined, { trim: false })).toBe("-1 h 0 m");
    expect(format(-0.4, "s [s]")).toBe("0 s");
    expect(format(-hour, "h [h]", undefined, { minValue: 2 })).toBe("> -2 h");
    expect(format(-90 * hour, "h [h]", undefined, { maxValue: 2 })).toBe("< -2 h");
  });

  it("Should write the default template by the size of the duration", () => {
    expect(format(100)).toBe("100 milliseconds");
    expect(format(1)).toBe("1 millisecond");
    expect(format(0)).toBe("0 seconds");
    expect(format(30_000)).toBe("0:30");
    expect(format(100_000)).toBe("1:40");
    expect(format(hour)).toBe("1:00:00");
    expect(format(3 * day)).toBe("3 days");
    expect(format(10 * day)).toBe("10 days");
    expect(format(10 * day + hour)).toBe("1 week, 3 days, 1 hour");
    expect(format(36 * hour)).toBe("1 day, 12 hours");
    expect(format(100 * day)).toBe("3 months, 8 days");
    expect(format(100 * day, undefined, undefined, near)).toBe("3 months, 9 days");
    expect(format(30 * day)).toBe("30 days");
    expect(format(365 * day)).toBe("1 year");
    expect(format(400 * day)).toBe("1 year, 1 month, 4 days");
    expect(format(400 * day, undefined, undefined, near)).toBe("1 year, 1 month, 5 days");
    expect(format(31 * 365 * (day / 12))).toBe("2 years, 7 months");
    expect(format(100 * 365 * (day / 12) + 1)).toBe("8 years, 4 months");
  });

  it("Should trim", () => {
    const template = "d [d] h [h] m [m] s [s]";
    const duration = 2 * day + 5 * 6e4;
    const trim = (value: yugaType.DurationFormatSettings["trim"]) =>
      format(duration, template, undefined, { trim: value });

    expect(trim(undefined)).toBe("2 d 0 h 5 m 0 s");
    expect(trim("large")).toBe("2 d 0 h 5 m 0 s");
    expect(trim(true)).toBe("2 d 0 h 5 m 0 s");
    expect(trim(false)).toBe("2 d 0 h 5 m 0 s");
    expect(trim("small")).toBe("2 d 0 h 5 m");
    expect(trim("both")).toBe("2 d 0 h 5 m");
    expect(trim("mid")).toBe("2 d 5 m 0 s");
    expect(trim("all")).toBe("2 d 5 m");
    expect(trim("large mid")).toBe("2 d 5 m 0 s");
    expect(trim(["small", "mid"])).toBe("2 d 5 m");
    expect(format(6e4, template, undefined, { trim: "final" })).toBe("0 d 0 h 1 m 0 s");
    expect(format(0, "m [m]", undefined, { trim: "final" })).toBe("");
    expect(format(0, "h [h] m [m]", undefined, { trim: "all" })).toBe("");
    expect(format(6e4, template, undefined, { trim: "small", stopTrim: "s" })).toBe(
      "0 d 0 h 1 m 0 s"
    );
    expect(format(6e4, "d [d] h [h] m [m] *s [s]", undefined, { trim: "small" })).toBe(
      "0 d 0 h 1 m 0 s"
    );
    expect(format(6e4, template, undefined, { trim: "both", stopTrim: ["d", "m"] })).toBe(
      "0 d 0 h 1 m"
    );
    expect(format(6e4, "*h [h] m [m]")).toBe("0 h 1 m");
  });

  it("Should show the largest units only", () => {
    expect(
      format(2 * day + 3 * hour + 4 * 6e4, "d [d] h [h] m [m]", undefined, {
        largest: 2,
      })
    ).toBe("2 d 3 h");
    expect(format(0, "d [d] h [h] m [m]", undefined, { largest: 2 })).toBe("");
    expect(
      format(2 * day, "d [d] h [h] m [m]", undefined, {
        largest: 5,
        trim: false,
      })
    ).toBe("2 d 0 h 0 m");
  });

  it("Should show a duration out of the limits as the limit", () => {
    expect(format(30_000, "m [min]", undefined, { minValue: 1 })).toBe("< 1 min");
    expect(format(30_000, "m [min]", undefined, { minValue: 1, ...near })).toBe("< 1 min");
    expect(format(3 * hour, "h [hrs]", undefined, { maxValue: 2 })).toBe("> 2 hrs");
    expect(format(2 * hour, "h [hrs]", undefined, { maxValue: 2 })).toBe("2 hrs");
    expect(format(90_000, "m [m] s [s]", undefined, { minValue: 1 })).toBe("1 m 30 s");
    expect(format(3 * hour + 6e4, "h [h] m [m]", undefined, { maxValue: 2 })).toBe("> 2 h");
  });

  it("Should cut the last unit by default and round it with roundingMode", () => {
    expect(format(59_600, "s [s]")).toBe("59 s");
    expect(format(59_600, "s [s]", 0, near)).toBe("60 s");
    expect(format(1500, "s [s]", 1)).toBe("1.5 s");
    expect(format(1555, "s [s]", 2)).toBe("1.55 s");
    expect(format(1555, "s [s]", 2, near)).toBe("1.56 s");
    // NOTE: A rounded value that is a whole of the larger unit goes into it.
    expect(format(59_600, "m [m] s [s]")).toBe("59 s");
    expect(format(59_600, "m [m] s [s]", near)).toBe("1 m 0 s");
    expect(format(3_599_600, "h [h] m [m] s [s]", near)).toBe("1 h 0 m 0 s");
    expect(format(3_599_600, "h [h] s [s]", near)).toBe("1 h 0 s");
    expect(format(86_399_600, "d [d] h [h]", near)).toBe("1 d 0 h");
  });

  it("Should pad", () => {
    expect(format(15_000, "ssss sss ss s")).toBe("0015 0015 0015 0015");
    expect(format(15_000, "s ss sss ssss")).toBe("15 15 15 15");
    expect(format(123_000, "h:mm:ss")).toBe("2:03");
    expect(format(123_000, "hh:mm:ss")).toBe("02:03");
    expect(format(123_000, "h:mm:ss", undefined, { forceLength: true })).toBe("02:03");
    expect(format(123_000, "hh:mm:ss", undefined, { forceLength: false })).toBe("2:03");
    expect(format(3_723_000, "h:mm:ss", undefined, { forceLength: false })).toBe("1:02:03");
    expect(format(9, "mm:ss:SS", undefined, { trim: false })).toBe("00:00:00");
    expect(format(999, "mm:ss:SS", undefined, { trim: false })).toBe("00:00:99");
    expect(format(1011, "mm:ss:SS", undefined, { trim: false })).toBe("00:01:01");
    expect(format(1011, "ss:SSS", undefined, { trim: false })).toBe("01:011");
  });

  it("Should write the unit before the number with useLeftUnits", () => {
    expect(
      format(7322_000, "[hours:] h [minutes:] m [seconds:] s", undefined, {
        useLeftUnits: true,
      })
    ).toBe("hours: 2 minutes: 2 seconds: 2");
    expect(
      format(7322_000, "[hrs] h, [mins] m, [secs] s", undefined, {
        useLeftUnits: true,
      })
    ).toBe("hrs 2, mins 2, secs 2");
    expect(format(hour, "x h", undefined, { useLeftUnits: true })).toBe("x 1");
    expect(format(hour, "[hour ]h y", undefined, { useLeftUnits: true })).toBe("hour 1");
    expect(
      format(60_000, "[hr ]h [min ]m", undefined, {
        useLeftUnits: true,
        usePlural: true,
      })
    ).toBe("min 1");
  });

  it("Should agree the unit names of the template with the value", () => {
    expect(format(hour, "h [hrs]")).toBe("1 hr");
    expect(format(2 * hour, "h [hr]")).toBe("2 hrs");
    expect(format(hour, "h [hours]")).toBe("1 hour");
    expect(format(2 * hour, "h [hour]")).toBe("2 hours");
    expect(format(hour, "h [hrs]", undefined, { usePlural: false })).toBe("1 hrs");
    expect(format(2 * hour, "h [hour]", undefined, { usePlural: false })).toBe("2 hour");
    expect(format(2 * 6e4, "m [mins]")).toBe("2 mins");
    expect(format(6e4, "m [mins]")).toBe("1 min");
    expect(format(6e4, "m [minutes] s [secs]", undefined, { trim: false })).toBe("1 minute 0 secs");
    // NOTE: The name of another unit is left.
    expect(format(2 * hour, "h [mins]")).toBe("2 mins");
    expect(format(2 * day, "d [dys]")).toBe("2 dys");
    expect(format(day, "d [dys]")).toBe("1 dy");
    expect(format(2 * 6048e5, "w [wks]")).toBe("2 wks");
    expect(format(2000, "s [secs]")).toBe("2 secs");
    expect(format(1, "S [msec]")).toBe("1 msec");
    expect(format(2, "S [msec]")).toBe("2 msecs");
    expect(format(2 * 365 * day, "y [yrs]")).toBe("2 yrs");
    expect(format(2 * 365 * (day / 12), "M [mos]")).toBe("2 mos");
  });

  it("Should write the time templates", () => {
    expect(format(3_661_000, "_HMS_")).toBe("1:01:01");
    expect(format(3_660_000, "_HM_")).toBe("1:01");
    expect(format(61_000, "_MS_")).toBe("1:01");
    expect(format(3_661_000, "_MS_ __")).toBe("61:01 second");
    expect(format(61_000, "_MS_ _MS_")).toBe("1:01 1:01");
  });

  it("Should cache and bound the templates and number formats", () => {
    for (let index = 0; index < 300; index++) {
      expect(format(hour, `h [t${index}]`, 0, { userLocale: `en-x-t${index}` })).toBe(
        `1 t${index}`
      );
    }

    expect(format(hour, "h [hrs]")).toBe("1 hr");
    expect(format(hour, "h [hrs]")).toBe("1 hr");
  });

  it("Should use English for a well-formed locale Intl has no data for", () => {
    // NOTE: Not the host's, the formatter is made for "en" (`Intl` takes the host's for "custom").
    const original = Intl.NumberFormat;
    const tags: (string | string[] | undefined)[] = [];
    const spy = vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
      this: Intl.NumberFormat,
      locales?: string | string[],
      options?: Intl.NumberFormatOptions
    ) {
      tags.push(locales);

      return new original(locales, options);
    } as never);

    try {
      expect(format(1_234_567_000, "s", 0, { userLocale: "customlocale" })).toBe("1,234,567");
      expect(format(2 * hour, "h __", 0, { userLocale: "mylocalx" })).toBe("2 hours");
    } finally {
      spy.mockRestore();
    }

    expect(tags).not.toContain("customlocale");
    expect(tags).not.toContain("mylocalx");
    expect(tags).toContain("en");
  });

  it("Should cut and round the decimals exactly", () => {
    expect(format(4.35 * hour, "h", 2)).toBe("4.35");
    expect(format(1001, "s [s]", 3)).toBe("1.001 s");
    expect(format(4.35 * hour, "h", 1)).toBe("4.3");
    expect(format(4.35 * hour, "h", 1, near)).toBe("4.4");
    expect(format(2 * hour + 3 * 6e4 + 30_500, "h m", 2, { trim: false })).toBe("2 3.50");
  });

  it("Should trim by the value that is printed", () => {
    expect(format(50 * 6e4, "h [h]", 0, { ...near, trim: "final" })).toBe("1 h");
    expect(format(50 * 6e4, "h [h]", 0, { trim: "final" })).toBe("");
    expect(
      format(2 * day + 0.6 * hour, "d [d] h [h]", 0, {
        ...near,
        trim: "small",
      })
    ).toBe("2 d 1 h");
    expect(format(2 * day + 0.6 * hour, "d [d] h [h]", 0, { ...near, trim: "both" })).toBe(
      "2 d 1 h"
    );
    expect(format(2 * day + 0.6 * hour, "d [d] h [h]", 0, { ...near, trim: "all" })).toBe(
      "2 d 1 h"
    );
    expect(format(2 * day + 0.4 * hour, "d [d] h [h]", 0, { trim: "all" })).toBe("2 d");
    expect(format(0.4 * hour, "h [h]", 0, { trim: "final" })).toBe("");
    expect(format(0.0004 * hour, "h [h]", 2, { trim: "final" })).toBe("");
    // NOTE: No sign for a zero that is printed.
    expect(format(-1, "h", 1)).toBe("0.0");
  });

  it("Should carry the milliseconds", () => {
    expect(format(1999.6, "s.SSS")).toBe("1.999");
    expect(format(1999.6, "s.SSS", near)).toBe("2.000");
    expect(format(59_999.6, "m:ss.SSS", undefined, { ...near, trim: false })).toBe("1:00.000");
    expect(format(1999.6, "s S", near)).toBe("2 0");
  });

  it("Should skip a setting that is undefined", () => {
    expect(format(hour, { template: undefined, precision: 1 })).toBe("1:00:00.0");
    expect(format(2 * hour, "h [hrs]", undefined, { usePlural: undefined })).toBe("2 hrs");
    expect(format(hour, "h [hrs]", undefined, { usePlural: undefined })).toBe("1 hr");
    expect(
      format(hour, "h [h]", undefined, {
        precision: undefined,
        userLocale: undefined,
      })
    ).toBe("1 h");
  });

  it("Should write every unit name with __ and _", () => {
    expect(format(2 * hour, "h __ (__)")).toBe("2 hours (hours)");
    expect(format(2 * hour, "h __ _ _")).toBe(
      `2 hours ${unitName("en", "hour", 2, "short")} ${unitName("en", "hour", 2, "short")}`
    );
    expect(format(2 * hour, "h ___")).toBe(`2 hours${unitName("en", "hour", 2, "short")}`);
  });

  it("Should not change the duration", () => {
    const one = yuga.duration(7_380_000);

    expect(one.format("h [hrs]")).toBe("2 hrs");
    expect(one.valueOf()).toBe(7_380_000);
    expect(one.format()).toBe("2:03:00");
  });

  describe("carries and edges (mutation gaps)", () => {
    it("Should carry a rounding as a whole value", () => {
      const d = yuga.duration(9999);

      expect(d.format("s", near)).toBe("10");
      expect(d.format("s", 2, near)).toBe("10.00");
      expect(d.format("s", 2)).toBe("9.99");
      expect(d.format("s", 2, { roundingMode: "ceil" })).toBe("10.00");
      expect(d.format("ss SSS", near)).toBe("09 999");
      expect(d.format("h:mm:ss.SSS", { ...near, trim: false })).toBe("0:00:09.999");
      expect(format(59_600, "h:mm:ss", undefined, near)).toBe("1:00");
    });

    it("Should round the total once, only the last unit has a fraction", () => {
      const minute = yuga.duration(59_600);
      const full = yuga.duration(3_599_600);

      expect(minute.format("h:mm:ss", near)).toBe("1:00");
      expect(minute.format("h:mm:ss", { ...near, trim: false })).toBe("0:01:00");
      expect(minute.format("h:mm:ss", 1)).toBe("59.6");
      expect(minute.format("h:mm:ss", { precision: 1, trim: false })).toBe("0:00:59.6");
      expect(yuga.duration(9999).format("h:mm:ss", { ...near, trim: false })).toBe("0:00:10");
      expect(full.format("h:mm:ss", { ...near, trim: false })).toBe("1:00:00");
      expect(full.format("h:mm:ss", { trim: false })).toBe("0:59:59");
    });

    it("Should read the left and right units apart from the plain template", () => {
      const d = yuga.duration(2 * hour);

      d.format("h");
      expect(d.format(">h", { useLeftUnits: true })).toBe(">2");
      expect(d.format("<h", { useLeftUnits: true })).toBe("<2");
    });

    it("Should keep a literal star before a starred token", () => {
      expect(yuga.duration(5_400_000).format("**h m")).toBe("*1 30");
    });

    it("Should write a whole month by default", () => {
      expect(yuga.duration(2628e6).format()).toBe("1 month");
    });

    it("Should stop trimming at years", () => {
      expect(
        yuga.duration(5_400_000).format("y M w d h m s S", { stopTrim: "y", trim: "all" })
      ).toBe("0 1 30");
    });

    it("Should trim with maxValue", () => {
      expect(yuga.duration(5_400_000).format("m", { maxValue: 3 })).toBe("> 3");
    });

    it("Should show fraction digits under maxValue", () => {
      expect(yuga.duration(5_400_000).format("h m", { maxValue: 0.5, trim: "final" })).toBe(
        "> 0.5 0"
      );
    });

    it("Should group a value as long as its padding", () => {
      expect(yuga.duration(1234).format("SSSS")).toBe("1,234");
    });

    it("Should carry into a unit the template lacks, or into years", () => {
      const year = yuga.duration(31_535_999_999);

      expect(year.format("h:mm:ss", 2)).toBe("8,759:59:59.99");
      expect(year.format("h:mm:ss", 2, near)).toBe("8,760:00:00.00");
      expect(year.format("y M", 2)).toBe("11.99");
      expect(year.format("y M", 2, near)).toBe("1 0.00");
    });
  });

  describe("roundingMode and precision", () => {
    // NOTE: Temporal's rounding of the size at 0 decimals (a negative duration's floor is toward
    // -Infinity): 0.4, 0.5, 0.6, 1.5 and 2.5 seconds, and the same negative.
    const seconds = [400, 500, 600, 1500, 2500];
    const modes: Record<string, [number[], number[]]> = {
      ceil: [
        [1, 1, 1, 2, 3],
        [0, 0, 0, -1, -2],
      ],
      floor: [
        [0, 0, 0, 1, 2],
        [-1, -1, -1, -2, -3],
      ],
      expand: [
        [1, 1, 1, 2, 3],
        [-1, -1, -1, -2, -3],
      ],
      trunc: [
        [0, 0, 0, 1, 2],
        [0, 0, 0, -1, -2],
      ],
      halfCeil: [
        [0, 1, 1, 2, 3],
        [0, 0, -1, -1, -2],
      ],
      halfFloor: [
        [0, 0, 1, 1, 2],
        [0, -1, -1, -2, -3],
      ],
      halfExpand: [
        [0, 1, 1, 2, 3],
        [0, -1, -1, -2, -3],
      ],
      halfTrunc: [
        [0, 0, 1, 1, 2],
        [0, 0, -1, -1, -2],
      ],
      halfEven: [
        [0, 0, 1, 2, 2],
        [0, 0, -1, -2, -2],
      ],
    };

    it.each(<[yugaType.DurationFormatSettings["roundingMode"], number[][]][]>Object.entries(modes))(
      "Should round with %s",
      (roundingMode, [up, down]) => {
        expect(seconds.map((ms) => format(ms, "s", 0, { roundingMode }))).toEqual(up!.map(String));
        expect(seconds.map((ms) => format(-ms, "s", 0, { roundingMode }))).toEqual(
          down!.map(String)
        );
      }
    );

    it("Should round the decimals with the mode", () => {
      expect(format(1250, "s", 1, { roundingMode: "halfEven" })).toBe("1.2");
      expect(format(1250, "s", 1, { roundingMode: "halfExpand" })).toBe("1.3");
      expect(format(-1250, "s", 1, { roundingMode: "halfCeil" })).toBe("-1.2");
      expect(format(-1250, "s", 1, { roundingMode: "halfFloor" })).toBe("-1.3");
      expect(format(1251, "s", 1, { roundingMode: "ceil" })).toBe("1.3");
      expect(format(-1251, "s", 1, { roundingMode: "ceil" })).toBe("-1.2");
      expect(format(4.35 * hour, "h", 1, { roundingMode: "floor" })).toBe("4.3");
    });

    it("Should cut the last unit by default", () => {
      expect(format(59_600, "m:ss", undefined, { trim: false })).toBe("0:59");
      expect(format(59_600, "*m:ss")).toBe("0:59");
      expect(format(59_600, "m:ss", 1, { trim: false })).toBe("0:59.6");
      expect(format(59_600, "m:ss", undefined, { trim: false, roundingMode: "trunc" })).toBe(
        "0:59"
      );
      expect(format(-59_600, "m:ss", undefined, { trim: false })).toBe("-0:59");
      expect(format(3_599_600, "h:mm:ss", undefined, { trim: false })).toBe("0:59:59");
      expect(format(1999, "s.SSS", undefined, { trim: false })).toBe("1.999");
    });

    it("Should carry a rounding into the higher units", () => {
      for (const roundingMode of <const>["halfExpand", "ceil", "expand", "halfEven", "halfCeil"]) {
        expect(format(59_600, "m:ss", undefined, { trim: false, roundingMode })).toBe("1:00");
        expect(format(3_599_600, "h:mm:ss", undefined, { trim: false, roundingMode })).toBe(
          "1:00:00"
        );
      }

      expect(format(59_600, "m:ss", undefined, { trim: false, roundingMode: "floor" })).toBe(
        "0:59"
      );
      expect(format(-59_600, "m:ss", undefined, { trim: false, roundingMode: "floor" })).toBe(
        "-1:00"
      );
      expect(format(-59_600, "m:ss", undefined, { trim: false, roundingMode: "ceil" })).toBe(
        "-0:59"
      );
      expect(
        format(-3_599_600, "h:mm:ss", undefined, { trim: false, roundingMode: "expand" })
      ).toBe("-1:00:00");
      expect(format(59_960, "m:ss", 1, { trim: false, roundingMode: "halfExpand" })).toBe("1:00.0");
    });

    it("Should take a precision from 0 to 9", () => {
      for (let precision = 0; precision <= 9; precision++) {
        const fraction = precision ? `.${"3".repeat(precision)}` : "";

        expect(format(1000 / 3, "S [ms]", precision)).toBe(`333${fraction} ms`);
      }
    });

    it("Should take the default for a precision that is not an integer from 0 to 9", () => {
      const expected = format(1500, "s");

      for (const precision of [-1, 10, 1.5, Number.NaN, Infinity, -Infinity, 100, 1e21, null])
        // @ts-expect-error null is not a precision
        expect(format(1500, "s", precision)).toBe(expected);

      for (const precision of [-1, 10, 1.5, Number.NaN, Infinity])
        expect(format(1500, "s", undefined, { precision })).toBe(expected);

      expect(format(1500, "s", 1)).toBe("1.5");
    });

    it("Should take the default for a rounding mode that is not one", () => {
      const expected = format(59_600, "m:ss", undefined, { trim: false });

      expect(expected).toBe("0:59");

      for (const roundingMode of ["", "round", "HALFEXPAND", "half-expand", 1, null, {}, []])
        // @ts-expect-error not rounding modes
        expect(format(59_600, "m:ss", undefined, { trim: false, roundingMode })).toBe(expected);
    });
  });
});
