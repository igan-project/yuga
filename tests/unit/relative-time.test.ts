// cspell:ignore heures heure Stunden dans mois demain hier dernier gestern Wochen
import {
  intlNameOf,
  relativeTime,
  relativeWords,
  unitWords,
  type RelativeTimeThreshold,
} from "@/extension/relative-time/index.js";
import { Yuga, yuga } from "@/index.js";
import dayjs from "dayjs";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { afterEach, describe, expect, it, vi } from "vitest";

yuga.extend(relativeTime);
dayjs.extend(dayjsRelativeTime);

const base = "2024-05-15T10:20:30";
type Unit = "second" | "minute" | "hour" | "day" | "month" | "year";

// NOTE: Every threshold boundary of Day.js (44s, 89s, 44m, 89m, 21h, 35h, 25d, 45d, 10M, 17M), its
// neighbors and some values in between.
const offsets: [number, Unit][] = [
  ...[0, 1, 30, 43, 44, 45, 46, 60, 88, 89, 90, 100, 120].map((n): [number, Unit] => [n, "second"]),
  ...[1, 2, 43, 44, 45, 46, 60, 89, 90, 120].map((n): [number, Unit] => [n, "minute"]),
  ...[1, 2, 20, 21, 22, 34, 35, 36, 48].map((n): [number, Unit] => [n, "hour"]),
  ...[1, 2, 24, 25, 26, 30, 44, 45, 46, 60, 300].map((n): [number, Unit] => [n, "day"]),
  ...[1, 2, 9, 10, 11, 16, 17, 18, 24].map((n): [number, Unit] => [n, "month"]),
  ...[1, 2, 5].map((n): [number, Unit] => [n, "year"]),
];

describe("relativeTime (en, against Day.js)", () => {
  for (const sign of [-1, 1]) {
    for (const withoutSuffix of [false, true]) {
      it(`Should match Day.js, ${sign < 0 ? "past" : "future"}, withoutSuffix ${withoutSuffix}`, () => {
        for (const [n, unit] of offsets) {
          const other = dayjs(base).add(sign * n, unit);
          const that = yuga(base).add(sign * n, unit);

          expect(yuga(base).from(that, withoutSuffix), `${sign * n} ${unit} from`).toBe(
            dayjs(base).from(other, withoutSuffix)
          );
          expect(yuga(base).to(that, withoutSuffix), `${sign * n} ${unit} to`).toBe(
            dayjs(base).to(other, withoutSuffix)
          );
        }
      });
    }
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Should be relative to now", () => {
    // NOTE: Fake timers, 90 seconds is on a rounding boundary and both libraries read the clock.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-05-15T10:20:30.250"));

    for (const ms of [0, 1e3, 3e4, 9e4, 36e5, 2e8, 4e9, 4e10, 9e10]) {
      for (const sign of [-1, 1]) {
        const at = Date.now() + sign * ms;

        expect(yuga(at).fromNow()).toBe(dayjs(at).fromNow());
        expect(yuga(at).toNow(true)).toBe(dayjs(at).toNow(true));
      }
    }
  });

  it("Should read the examples", () => {
    expect(yuga("2024-01-01").from("2024-01-03")).toBe("2 days ago");
    expect(yuga("2024-01-01").to("2024-01-03")).toBe("in 2 days");
    expect(yuga("2024-01-01").to("2024-01-03", true)).toBe("2 days");
    expect(yuga(Date.now() - 60 * 60 * 2e3).fromNow()).toBe("2 hours ago");
  });

  it("Should be the locale's invalid text for invalid dates", () => {
    expect(yuga("nope").fromNow()).toBe("Invalid Date");
    expect(yuga().from(yuga("nope"))).toBe("Invalid Date");
  });

  it("Should keep instances immutable", () => {
    const instance = yuga(base);

    instance.from("2030-01-01");
    expect(+instance).toBe(+yuga(base));
  });
});

describe("relativeTime thresholds and rounding", () => {
  const sizes: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    month: 2592000,
    year: 31536000,
  };
  const measure = (seconds: number) => (unit: string) => seconds / sizes[unit]!;

  it("Should use custom thresholds", () => {
    const thresholds = [
      { l: "s", r: 9, d: "second" as const },
      { l: "m", r: 59 },
      { l: "mm", r: 59, d: "minute" as const },
      { l: "h", r: 23 },
      { l: "hh", d: "hour" as const },
    ];

    expect(relativeWords(measure(-5), "en", false, { thresholds })).toBe("a few seconds ago");
    expect(relativeWords(measure(-30), "en", false, { thresholds })).toBe("a minute ago");
    expect(relativeWords(measure(-1800), "en", false, { thresholds })).toBe("30 minutes ago");
    expect(relativeWords(measure(-86400 * 3), "en", false, { thresholds })).toBe("72 hours ago");
  });

  it("Should use custom rounding", () => {
    expect(relativeWords(measure(7500), "en", true, { rounding: Math.floor })).toBe("2 hours");
    expect(relativeWords(measure(7500), "en", true, { rounding: Math.ceil })).toBe("3 hours");
    expect(relativeWords(measure(7500), "en", true, {})).toBe("2 hours");
  });
});

const at = (locale: string) => yuga(base).locale(locale);

describe("relativeTime other locales", () => {
  it("Should use Intl.RelativeTimeFormat", () => {
    for (const locale of ["fr", "de", "he", "ru", "ja", "en-gb"]) {
      const format = new Intl.RelativeTimeFormat(locale, { numeric: "always" });

      expect(at(locale).from(yuga(base).add(2, "hour"))).toBe(format.format(-2, "hour"));
      expect(at(locale).to(yuga(base).add(3, "day"))).toBe(format.format(3, "day"));
      expect(at(locale).from(yuga(base).add(60, "second"))).toBe(format.format(-1, "minute"));
      expect(at(locale).from(yuga(base).add(10, "second"))).toBe(format.format(-10, "second"));
      expect(at(locale).from(yuga(base).add(3, "month"))).toBe(format.format(-3, "month"));
      expect(at(locale).from(yuga(base).add(2, "year"))).toBe(format.format(-2, "year"));
    }

    expect(at("fr").from(yuga(base).add(2, "hour"))).toBe("il y a 2 heures");
    expect(at("de").from(yuga(base).add(2, "hour"))).toBe("vor 2 Stunden");
  });

  it("Should use Intl.NumberFormat without the suffix", () => {
    for (const locale of ["fr", "de", "ru"]) {
      const number = (unit: string) =>
        new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" });

      expect(at(locale).from(yuga(base).add(2, "hour"), true)).toBe(number("hour").format(2));
      expect(at(locale).to(yuga(base).add(5, "day"), true)).toBe(number("day").format(5));
      expect(at(locale).from(yuga(base).add(60, "second"), true)).toBe(number("minute").format(1));
    }

    expect(at("fr").from(yuga(base).add(2, "hour"), true)).toBe("2\u00A0heures");
  });

  it("Should use a custom relativeTime object", () => {
    yuga.locale({
      name: "test-rel",
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: String,
      relativeTime: {
        future: "dans %s",
        past: (words) => `il y a ${words}`,
        s: "un instant",
        m: "une minute",
        mm: (count, _, key) => `${count}${key}`,
        h: "une heure",
        hh: "%d h",
        d: "un jour",
        dd: "%d j",
        M: "un mois",
        MM: "%d mois",
        y: "un an",
        yy: "%d ans",
      },
    });

    expect(at("test-rel").from(yuga(base).add(10, "second"))).toBe("il y a un instant");
    expect(at("test-rel").to(yuga(base).add(10, "minute"))).toBe("dans 10mm");
    expect(at("test-rel").to(yuga(base).add(3, "day"), true)).toBe("3 j");
    expect(at("test-rel").from(yuga(base).add(3, "hour"))).toBe("il y a 3 h");
  });

  it("Should fall back to English for locales Intl can't build", () => {
    yuga.locale({
      name: "x_y",
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: String,
    });

    expect(at("x_y").from(yuga(base).add(2, "hour"))).toBe("2 hours ago");
  });
});

const later = (n: number, unit: Unit) => yuga(base).add(n, unit);

describe("relativeTime numeric", () => {
  it("Should keep each locale's own wording without numeric", () => {
    expect(at("en").from(later(60, "second"))).toBe("a minute ago");
    expect(at("en").from(later(60, "second"), {})).toBe("a minute ago");
    expect(at("fr").to(later(1, "day"), {})).toBe("dans 1 jour");
  });

  it("Should count a single unit with always", () => {
    const always = { numeric: "always" } as const;

    expect(at("en").from(later(60, "second"), always)).toBe("1 minute ago");
    expect(at("en").from(later(10, "second"), always)).toBe("10 seconds ago");
    expect(at("en").to(later(1, "day"), always)).toBe("in 1 day");
    expect(at("en").to(later(3, "day"), always)).toBe("in 3 days");
    expect(at("en").from(later(1, "hour"), { ...always, withoutSuffix: true })).toBe("1 hour");
    expect(at("en").from(later(1, "year"), always)).toBe("1 year ago");
    expect(at("fr").to(later(1, "day"), always)).toBe("dans 1 jour");
  });

  it("Should use Intl's words with auto", () => {
    const auto = { numeric: "auto" } as const;

    for (const locale of ["fr", "de", "he", "ja", "en-gb"]) {
      const format = new Intl.RelativeTimeFormat(locale, auto);

      expect(at(locale).to(later(1, "day"), auto)).toBe(format.format(1, "day"));
      expect(at(locale).from(later(1, "month"), auto)).toBe(format.format(-1, "month"));
      expect(at(locale).from(later(1, "year"), auto)).toBe(format.format(-1, "year"));
      expect(at(locale).from(later(60, "second"), auto)).toBe(format.format(-1, "minute"));
    }

    expect(at("fr").to(later(1, "day"), auto)).toBe("demain");
    expect(at("de").from(later(1, "day"), auto)).toBe("gestern");
    expect(at("en").from(later(60, "second"), auto)).toBe("a minute ago");
    // NOTE: Intl has no words without the suffix, it stays a count.
    expect(at("fr").to(later(1, "day"), { ...auto, withoutSuffix: true })).toBe("1\u00A0jour");
  });

  it("Should use the plural key of a custom locale with always, the singular one without it", () => {
    yuga.locale({
      name: "test-numeric",
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: String,
      relativeTime: { future: "in %s", past: "%s back", s: "moments", m: "one min", mm: "%d mins" },
    });

    expect(at("test-numeric").from(later(60, "second"))).toBe("one min back");
    expect(at("test-numeric").from(later(60, "second"), { numeric: "always" })).toBe("1 mins back");
    expect(at("test-numeric").from(later(10, "second"), { numeric: "always" })).toBe(
      "moments back"
    );
  });

  it("Should use the numeric relativeTime was installed with", () => {
    relativeTime({ numeric: "always" }, Yuga, yuga);

    try {
      expect(at("en").from(later(60, "second"))).toBe("1 minute ago");
      expect(at("en").from(later(60, "second"), { numeric: "auto" })).toBe("a minute ago");
      expect(relativeWords(() => -60, "en")).toBe("1 minute ago");
      expect(unitWords("m", 1, false, "en")).toBe("1 minute ago");
    } finally {
      relativeTime(undefined, Yuga, yuga);
    }

    relativeTime({ numeric: "auto" }, Yuga, yuga);

    try {
      expect(at("fr").from(later(1, "day"))).toBe("hier");
    } finally {
      relativeTime(undefined, Yuga, yuga);
    }
  });

  it("Should keep the installed thresholds when a call sets numeric", () => {
    relativeTime({ thresholds: [{ l: "ss", d: "second" }] }, Yuga, yuga);

    try {
      expect(at("en").from(later(120, "second"), { numeric: "always" })).toBe("120 seconds ago");
    } finally {
      relativeTime(undefined, Yuga, yuga);
    }
  });

  it("Should drop the counts with never", () => {
    const never = { numeric: "never" } as const;

    expect(at("en").from(later(60, "second"), never)).toBe("a minute ago");
    expect(at("en").from(later(10, "minute"), never)).toBe("minutes ago");
    expect(at("en").to(later(3, "day"), never)).toBe("in days");
    expect(at("en").from(later(5, "hour"), { ...never, withoutSuffix: true })).toBe("hours");
    expect(at("en").from(later(2, "year"), never)).toBe("years ago");
    expect(at("en").from(later(10, "second"), never)).toBe("a few seconds ago");
    // NOTE: Intl can't name a unit without its count, its locales are "auto".
    expect(at("fr").to(later(1, "day"), never)).toBe("demain");
    expect(at("fr").to(later(3, "day"), never)).toBe("dans 3 jours");
  });

  it("Should drop the %d of a custom locale with never, and tell its functions", () => {
    yuga.locale({
      name: "test-never",
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: String,
      relativeTime: {
        future: "in %s",
        past: "%s back",
        s: "moments",
        m: "one min",
        mm: "%d mins",
        h: "one hr",
        hh: (count, _, __, ___, numeric) => (numeric === "never" ? "hrs" : `${count} hrs`),
      },
    });

    expect(at("test-never").from(later(10, "minute"), { numeric: "never" })).toBe("mins back");
    expect(at("test-never").from(later(5, "hour"), { numeric: "never" })).toBe("hrs back");
    expect(at("test-never").from(later(5, "hour"))).toBe("5 hrs back");
    expect(at("test-never").from(later(60, "second"), { numeric: "never" })).toBe("one min back");
  });

  it("Should drop the %d and read locale names in linear time", () => {
    const spaces = " ".repeat(1e5);

    // NOTE: Each space used to scan to the end of its run (`/\s*%d\s*/`), and each `-u` to the
    // end of the name (any part before `-ca`), quadratic: about 30 s here, milliseconds now.
    yuga.locale({
      name: "test-never-spaces",
      months: yuga.en.months,
      weekdays: yuga.en.weekdays,
      ordinal: String,
      relativeTime: { future: "in %s", past: "%s back", mm: `mins${spaces}x %d` },
    });

    const start = performance.now();

    expect(at("test-never-spaces").from(later(10, "minute"), { numeric: "never" })).toBe(
      `mins${spaces}x back`
    );
    expect(intlNameOf(`en${"-u".repeat(1e5)}`)).toBe("en");
    expect(performance.now() - start).toBeLessThan(1000);
    expect(intlNameOf("de-u-nu-latn-ca-hebrew")).toBe(yuga.$.intlName("de-u-nu-latn"));
    // NOTE: A part of 1 character ends the `-u` extension, its `-ca` isn't the calendar.
    expect(intlNameOf("de-u-nu-latn-x-ca-hebrew")).toBe(
      yuga.$.intlName("de-u-nu-latn-x-ca-hebrew")
    );
  });

  it("Should drop the calendar of a locale name, not its private use part", () => {
    // NOTE: A `-u` left without keys, and a `-u-ca` after `-x-` (private use, not an extension),
    // used to leave a name `Intl` rejects ("de-u-x-foo", "de-x"), so English.
    expect(intlNameOf("de-u-ca-hebrew-x-foo")).toBe("de-x-foo");
    expect(intlNameOf("de-x-u-ca-hebrew")).toBe("de-x-u-ca-hebrew");
    expect(intlNameOf("de-u-ca-hebrew-t-en")).toBe("de-t-en");
    expect(intlNameOf("de-CH-u-nu-latn-ca-hebrew-x-ca-foo")).toBe("de-CH-u-nu-latn-x-ca-foo");
  });

  it("Should give the words of an exact count with unitWords", () => {
    expect(unitWords("mm", 45, false, "en")).toBe("45 minutes ago");
    expect(unitWords("m", 1, true, "en", true)).toBe("a minute");
    expect(unitWords("m", 1, true, "en", false, "always")).toBe("in 1 minute");
    expect(unitWords("ss", 10, true, "fr")).toBe("dans 10 secondes");
    expect(unitWords("d", 1, false, "fr", false, "auto")).toBe("hier");
    expect(unitWords("mm", 2, false, "nope")).toBe("2 minutes ago");
  });
});

describe("relativeTime never throws", () => {
  const start = yuga("2024-05-15T10:20:30");
  const after = start.add(2, "hour");
  const expected = start.from(after);

  afterEach(() => {
    relativeTime(undefined, Yuga, yuga);
  });

  it("Should use the default thresholds and rounding for ones that aren't", () => {
    for (const thresholds of [{}, [], [{ l: "x" }], [{ l: "ww", d: "week" }], null, 1, Symbol()]) {
      const options = <never>{ thresholds, rounding: thresholds };

      expect(start.from(after, options)).toBe(expected);
      expect(start.to(after, options)).toBe(after.from(start));
      expect(typeof start.fromNow(options)).toBe("string");
      expect(typeof start.toNow(options)).toBe("string");
    }
  });

  it("Should be invalid for a step in a unit that isn't one", () => {
    expect(start.from(after, <never>{ thresholds: [{ l: "s", d: "bogus" }] })).toBe("Invalid Date");
  });

  it("Should use the steps of the keys a locale has, weeks too", () => {
    const thresholds: RelativeTimeThreshold[] = [
      { l: "s", r: 44, d: "second" },
      { l: "m", r: 89 },
      { l: "mm", r: 44, d: "minute" },
      { l: "h", r: 89 },
      { l: "hh", r: 21, d: "hour" },
      { l: "d", r: 35 },
      { l: "dd", r: 6, d: "day" },
      { l: "w", r: 10 },
      { l: "ww", r: 4, d: "week" },
      { l: "M", r: 45, d: "day" },
      { l: "MM", r: 10, d: "month" },
      { l: "y", r: 17 },
      { l: "yy", d: "year" },
    ];
    const weeks = yuga.locale(
      {
        ...yuga.en,
        name: "en-weeks",
        relativeTime: { future: "in %s", past: "%s ago", w: "a week", ww: "%d weeks" },
      },
      undefined,
      true
    )!;
    const from = yuga("2024-05-01").locale(weeks);

    expect(from.from(yuga("2024-05-22"), <never>{ thresholds })).toBe("3 weeks ago");
    expect(from.from(yuga("2024-05-09"), <never>{ thresholds })).toBe("a week ago");
    // NOTE: Installed, and with Intl's words (a locale without its own).
    relativeTime({ thresholds }, Yuga, yuga);

    expect(from.from(yuga("2024-05-22"))).toBe("3 weeks ago");
    expect(yuga("2024-05-01").locale("de").from(yuga("2024-05-22"))).toBe("vor 3 Wochen");
    // NOTE: English has no week words, its steps are the defaults.
    expect(yuga("2024-05-01").from(yuga("2024-05-22"))).toMatch(/^21 days/);
  });

  it("Should use the defaults when installed with ones that aren't", () => {
    relativeTime(<never>{ thresholds: {}, rounding: 1 }, Yuga, yuga);

    expect(start.from(after)).toBe(expected);
  });
});
