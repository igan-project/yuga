import { format as formatAddon } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
// cspell:ignore heures heure Stunden dans mois demain hier dernier gestern Wochen hanidec fullwide
import { relativeTime, type RelativeTimeThreshold } from "@/addons/relative-time/index.js";
import { relativeWords, unitWords, wordsOptions } from "@/shared/relative-words.js";
import { yuga as root } from "@/index.js";
import type { yuga as yugaType } from "@/index.js";
import dayjs from "dayjs";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRatio, packed } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(root.with(locales, formatAddon, relativeTime));
const Class = yuga().constructor;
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
          const that = read(yuga(base).add(sign * n, unit));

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
    const now = +new Date("2024-05-15T10:20:30.250");

    vi.useFakeTimers({ now });

    for (const ms of [0, 1e3, 3e4, 9e4, 36e5, 2e8, 4e9, 4e10, 9e10]) {
      for (const sign of [-1, 1]) {
        const at = now + sign * ms;

        expect(yuga(at).fromNow()).toBe(dayjs(at).fromNow());
        expect(yuga(at).toNow(true)).toBe(dayjs(at).toNow(true));
      }
    }
  });

  it("Should read the examples", () => {
    expect(yuga("2024-01-01").from("2024-01-03")).toBe("2 days ago");
    expect(yuga("2024-01-01").to("2024-01-03")).toBe("in 2 days");
    expect(yuga("2024-01-01").to("2024-01-03", true)).toBe("2 days");
    expect(yuga().subtract(2, "hour").fromNow()).toBe("2 hours ago");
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

describe("relativeTime thresholds without a first unit", () => {
  // NOTE: Day.js's documented thresholds, the first two steps have no `d`.
  const thresholds: RelativeTimeThreshold[] = [
    { l: "s", r: 1 },
    { l: "m", r: 1 },
    { l: "mm", r: 59, d: "minute" },
    { l: "h", r: 1 },
    { l: "hh", r: 23, d: "hour" },
    { l: "d", r: 1 },
    { l: "dd", d: "day" },
  ];
  const factory = valid(root.with(locales, formatAddon, [relativeTime, { thresholds }]));
  const start = factory.utc("2024-01-01T00:00:00Z");
  const from = (amount: number, unit: "second" | "minute" | "hour" | "day") =>
    read(start.add(amount, unit)).from(start);

  it("should read the first step with a unit", () => {
    expect([from(20, "second"), from(30, "minute"), from(1, "hour"), from(3, "day")]).toEqual([
      "in a minute",
      "in 30 minutes",
      "in an hour",
      "in 3 days",
    ]);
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

    expect(relativeWords(measure(-5), yuga.en, false, { thresholds })).toBe("a few seconds ago");
    expect(relativeWords(measure(-30), yuga.en, false, { thresholds })).toBe("a minute ago");
    expect(relativeWords(measure(-1800), yuga.en, false, { thresholds })).toBe("30 minutes ago");
    expect(relativeWords(measure(-86400 * 3), yuga.en, false, { thresholds })).toBe("72 hours ago");
  });

  it("Should use custom rounding", () => {
    expect(relativeWords(measure(7500), yuga.en, true, { rounding: Math.floor })).toBe("2 hours");
    expect(relativeWords(measure(7500), yuga.en, true, { rounding: Math.ceil })).toBe("3 hours");
    expect(relativeWords(measure(7500), yuga.en, true, {})).toBe("2 hours");
  });

  it("Should use the keys only a locale has", () => {
    yuga.define({
      locales: {
        "test-qq": <never>{
          ...yuga.en,
          name: "test-qq",
          relativeTime: { future: "in %s", past: "%s ago", qq: "%d qs" },
        },
      },
    });

    expect(
      relativeWords(measure(-30), yuga.locales["test-qq"], false, {
        thresholds: [{ l: "qq", d: "second" }],
      })
    ).toBe("30 qs ago");
  });

  it("Should end on the last custom step, and use the step before for a count of 1 or less", () => {
    const last = [{ l: "s", r: 10, d: "second" as const }];
    const two = [...last, { l: "mm", r: 5, d: "minute" as const }];

    expect(relativeWords(measure(-30), yuga.en, false, { thresholds: last })).toBe(
      "a few seconds ago"
    );
    expect(relativeWords(measure(-30), yuga.en, false, { thresholds: two })).toBe(
      "a few seconds ago"
    );
    expect(relativeWords(measure(30), yuga.en, false, { thresholds: two })).toBe(
      "in a few seconds"
    );
  });

  it("Should use rounding the addon was installed with", () => {
    relativeTime.install({ config: { rounding: Math.floor }, Class, yuga });

    try {
      expect(yuga(base).from(yuga(base).add(90, "second"))).toBe("a minute ago");
      expect(relativeWords(measure(-90), yuga.en, undefined, undefined, wordsOptions(yuga))).toBe(
        "a minute ago"
      );
    } finally {
      relativeTime.install({ config: undefined, Class, yuga });
    }

    expect(yuga(base).from(yuga(base).add(90, "second"))).toBe("2 minutes ago");
  });

  it("Should have no options for a factory without relativeTime, each factory its own", () => {
    const floor = valid(root.with([relativeTime, { rounding: Math.floor }]));

    expect(wordsOptions(root)).toEqual({});
    expect(wordsOptions(floor).rounding).toBe(Math.floor);
    expect(wordsOptions(yuga).rounding).toBeUndefined();
  });

  it("Should end a year-only step with years", () => {
    const thresholds = [{ l: "yy", d: "year" as const }];

    expect(yuga(base).from(yuga(base).add(30, "second"), <never>{ thresholds })).toBe(
      "0 years ago"
    );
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
        new Intl.NumberFormat(locale, {
          style: "unit",
          unit,
          unitDisplay: "long",
        });

      expect(at(locale).from(yuga(base).add(2, "hour"), true)).toBe(number("hour").format(2));
      expect(at(locale).to(yuga(base).add(5, "day"), true)).toBe(number("day").format(5));
      expect(at(locale).from(yuga(base).add(60, "second"), true)).toBe(number("minute").format(1));
    }

    expect(at("fr").from(yuga(base).add(2, "hour"), true)).toBe("2\u00A0heures");
  });

  // cspell:disable
  // NOTE: Chromium builds ship without the data of some locales, their text is English's.
  it
    .skipIf(!Intl.RelativeTimeFormat.supportedLocalesOf("ha").length)
    .each(["auto", "never"] as const)(
    "Should write Hausa's unit before the number without a suffix, numeric %s",
    (numeric) => {
      const start = read(root.with(locales, relativeTime)("2024-05-15")).locale("ha");

      expect(start.to("2024-05-29", true)).toBe("ranaku 14");
      expect(start.to("2024-05-29", { numeric, withoutSuffix: true })).toBe("ranaku 14");
      expect(start.to("2024-05-29", { numeric, withoutSuffix: false })).toBe(
        new Intl.RelativeTimeFormat("ha", { numeric: "auto" }).format(14, "day")
      );
    }
  );

  it.skipIf(!Intl.RelativeTimeFormat.supportedLocalesOf("ee").length)(
    "Should keep every word of Ewe's seconds without a suffix",
    () => {
      const start = read(root.with(locales, relativeTime)("2024-05-15T10:00:00")).locale("ee");

      expect(start.to("2024-05-15T10:00:14", true)).toBe("sekend 14 wo");
    }
  );
  // cspell:enable

  it("Should use a custom relativeTime object", () => {
    yuga.define({
      locales: {
        "test-rel": {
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
        },
      },
    });

    expect(at("test-rel").from(yuga(base).add(10, "second"))).toBe("il y a un instant");
    expect(at("test-rel").to(yuga(base).add(10, "minute"))).toBe("dans 10mm");
    expect(at("test-rel").to(yuga(base).add(3, "day"), true)).toBe("3 j");
    expect(at("test-rel").from(yuga(base).add(3, "hour"))).toBe("il y a 3 h");
  });

  it("Should fall back to English for locales Intl can't build", () => {
    yuga.define({
      locales: {
        x_y: {
          name: "x_y",
          months: yuga.en.months,
          weekdays: yuga.en.weekdays,
          ordinal: String,
        },
      },
    });

    expect(at("x_y").from(yuga(base).add(2, "hour"))).toBe("2 hours ago");
  });
});

const later = (n: number, unit: Unit) => read(yuga(base).add(n, unit));

/**
 * Ten minutes ago in a locale whose minutes have `count` spaces before the `%d`.
 */
const spacedWords = (count: number) => {
  const name = `test-never-spaces-${count}`;

  yuga.define({
    locales: {
      [name]: {
        name,
        months: yuga.en.months,
        weekdays: yuga.en.weekdays,
        ordinal: String,
        relativeTime: {
          future: "in %s",
          past: "%s back",
          mm: `mins${" ".repeat(count)}x %d`,
        },
      },
    },
  });

  return () => at(name).from(later(10, "minute"), { numeric: "never" });
};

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
    yuga.define({
      locales: {
        "test-numeric": {
          name: "test-numeric",
          months: yuga.en.months,
          weekdays: yuga.en.weekdays,
          ordinal: String,
          relativeTime: {
            future: "in %s",
            past: "%s back",
            s: "moments",
            m: "one min",
            mm: "%d mins",
          },
        },
      },
    });

    expect(at("test-numeric").from(later(60, "second"))).toBe("one min back");
    expect(at("test-numeric").from(later(60, "second"), { numeric: "always" })).toBe("1 mins back");
    expect(at("test-numeric").from(later(10, "second"), { numeric: "always" })).toBe(
      "moments back"
    );
  });

  it("Should use the numeric relativeTime was installed with", () => {
    relativeTime.install({ config: { numeric: "always" }, Class, yuga });

    try {
      expect(at("en").from(later(60, "second"))).toBe("1 minute ago");
      expect(at("en").from(later(60, "second"), { numeric: "auto" })).toBe("a minute ago");
      expect(relativeWords(() => -60, yuga.en, undefined, undefined, wordsOptions(yuga))).toBe(
        "1 minute ago"
      );
      expect(unitWords("m", 1, false, yuga.en, undefined, undefined, wordsOptions(yuga))).toBe(
        "1 minute ago"
      );
    } finally {
      relativeTime.install({ config: undefined, Class, yuga });
    }

    relativeTime.install({ config: { numeric: "auto" }, Class, yuga });

    try {
      expect(at("fr").from(later(1, "day"))).toBe("hier");
    } finally {
      relativeTime.install({ config: undefined, Class, yuga });
    }
  });

  it("Should keep the installed thresholds when a call sets numeric", () => {
    relativeTime.install({ config: { thresholds: [{ l: "ss", d: "second" }] }, Class, yuga });

    try {
      expect(at("en").from(later(120, "second"), { numeric: "always" })).toBe("120 seconds ago");
    } finally {
      relativeTime.install({ config: undefined, Class, yuga });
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
    yuga.define({
      locales: {
        "test-never": {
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
        },
      },
    });

    expect(at("test-never").from(later(10, "minute"), { numeric: "never" })).toBe("mins back");
    expect(at("test-never").from(later(5, "hour"), { numeric: "never" })).toBe("hrs back");
    expect(at("test-never").from(later(5, "hour"))).toBe("5 hrs back");
    expect(at("test-never").from(later(60, "second"), { numeric: "never" })).toBe("one min back");
  });

  it("Should drop the %d in linear time", () => {
    // NOTE: Each space used to scan to the end of its run (`/\s*%d\s*/`), quadratic: about 30 s
    // for 100,000 spaces here, milliseconds now. 8 times the spaces took 64 times as long.
    checkRatio(spacedWords(8e3), spacedWords(1e3), 24);
    expect(spacedWords(1e5)()).toBe(`mins${" ".repeat(1e5)}x back`);
  });

  it("Should not reuse the auto words of Intl after always", () => {
    expect(at("fr").from(later(1, "day"), { numeric: "auto" })).toBe("hier");
    expect(at("fr").to(later(1, "day"), { numeric: "auto" })).toBe("demain");
    expect(at("fr").from(later(1, "day"), { numeric: "always" })).toBe("il y a 1 jour");
    expect(at("fr").to(later(1, "day"), { numeric: "always" })).toBe("dans 1 jour");
  });

  it("Should drop a %d glued to a word or in the middle of a phrase with never", () => {
    yuga.define({
      locales: {
        "test-never-glued": {
          name: "test-never-glued",
          months: yuga.en.months,
          weekdays: yuga.en.weekdays,
          ordinal: String,
          relativeTime: {
            future: "in %s",
            past: "%s back",
            mm: "%dm",
            hh: "about %d hours here",
          },
        },
      },
    });

    expect(at("test-never-glued").from(later(10, "minute"), { numeric: "never" })).toBe("m back");
    expect(at("test-never-glued").from(later(5, "hour"), { numeric: "never" })).toBe(
      "about hours here back"
    );
  });

  it("Should not use a doubled plural key for another with always", () => {
    yuga.define({
      locales: {
        "test-doubled": {
          name: "test-doubled",
          months: yuga.en.months,
          weekdays: yuga.en.weekdays,
          ordinal: String,
          relativeTime: {
            future: "in %s",
            past: "%s ago",
            m: "a minute",
            mm: "%d minutes",
            mmmm: "%d mmmm",
          },
        },
      },
    });

    expect(at("test-doubled").from(later(10, "minute"), { numeric: "always" })).toBe(
      "10 minutes ago"
    );
  });

  it("Should give the English words of a key a locale lacks", () => {
    yuga.define({
      locales: {
        "test-zz1": <never>{
          ...yuga.en,
          name: "test-zz1",
          relativeTime: { future: "in %s", past: "%s ago", s: "x", m: "y" },
        },
      },
    });

    expect(at("test-zz1").from(later(3, "hour"))).toBe("3 hours ago");
    expect(at("test-zz1").from(later(30, "second"))).toBe("x ago");
  });

  it("Should write a locale's words without future or past as they are", () => {
    yuga.define({
      locales: {
        "test-bare": <never>{
          ...yuga.en,
          name: "test-bare",
          relativeTime: <never>{ s: "x", m: "y", mm: "%d mins" },
        },
      },
    });

    expect(at("test-bare").from(later(10, "minute"))).toBe("10 mins");
    expect(at("test-bare").to(later(10, "minute"))).toBe("10 mins");
  });

  it("Should be English for an unregistered locale name", () => {
    expect(relativeWords(() => -3, undefined, false)).toBe("a few seconds ago");
  });

  it("Should have the space before a Japanese unit, whatever the number looks like", async () => {
    // NOTE: WebKit has no space between the number and the unit ("2か月"), the other engines do.
    for (const [locale, texts] of [
      ["ja", ["1.5 か月", "1,234 か月", "-1 か月", "2 か月"]],
      ["ja-u-nu-hanidec", ["一.五 か月", "一,二三四 か月", "-一 か月", "二 か月"]],
      ["ja-u-nu-fullwide", ["１.５ か月", "１,２３４ か月", "-１ か月", "２ か月"]],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop
      const factory = yuga.locale(locale, (await import("@/locale/ja.js")).default.packs);

      expect(
        [1.5, 1234, -1, 2].map((n) =>
          unitWords("MM", n, true, factory.locales[locale], true, "always")
        )
      ).toEqual(texts);
    }

    // NOTE: Chinese has no space in any engine.
    expect(
      unitWords(
        "MM",
        2,
        true,
        yuga.locale((await import("@/locale/zh.js")).default).locales["zh"],
        true,
        "always"
      )
    ).toBe("2个月");
  });

  it("Should give the words of an exact count with unitWords", async () => {
    expect(unitWords("mm", 45, false, yuga.en)).toBe("45 minutes ago");
    expect(unitWords("m", 1, true, yuga.en, true)).toBe("a minute");
    expect(unitWords("m", 1, true, yuga.en, false, "always")).toBe("in 1 minute");

    const french = yuga.locale((await import("@/locale/fr.js")).default).locales["fr"];

    expect(unitWords("ss", 10, true, french)).toBe("dans 10 secondes");
    expect(unitWords("d", 1, false, french, false, "auto")).toBe("hier");
    expect(unitWords("mm", 2, false, undefined)).toBe("2 minutes ago");
  });

  it("Should use English's first letter for a key neither the locale nor English has", () => {
    yuga.define({
      locales: {
        "test-no-m": <never>{
          ...yuga.en,
          name: "test-no-m",
          relativeTime: { future: "in %s", past: "%s ago" },
        },
      },
    });

    expect(unitWords("mx", 3, false, yuga.locales["test-no-m"])).toBe("a minute ago");
  });
});

describe("relativeTime never throws", () => {
  const start = yuga("2024-05-15T10:20:30");
  const after = start.add(2, "hour");
  const expected = start.from(after);

  afterEach(() => {
    relativeTime.install({ config: undefined, Class, yuga });
  });

  it("Should use the default thresholds and rounding for ones that aren't", () => {
    for (const thresholds of [[], [{ l: "x" }], [{ l: "ww", d: "week" }]]) {
      const options = <never>{ thresholds };

      expect(start.from(after, options)).toBe(expected);
      expect(start.to(after, options)).toBe(after.from(start));
      expect(typeof start.fromNow(options)).toBe("string");
      expect(typeof start.toNow(options)).toBe("string");
    }
  });

  it("Should be invalid when a rounding makes the difference finite", () => {
    expect(
      yuga("invalid").from(yuga("2024-01-01"), <never>{
        rounding: (n: number) => n | 0,
      })
    ).toBe("Invalid Date");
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
    yuga.define({
      locales: {
        "en-weeks": <never>{
          ...yuga.en,
          name: "en-weeks",
          relativeTime: {
            future: "in %s",
            past: "%s ago",
            w: "a week",
            ww: "%d weeks",
          },
        },
      },
    });
    const from = yuga("2024-05-01").locale("en-weeks");

    expect(from.from(yuga("2024-05-22"), <never>{ thresholds })).toBe("3 weeks ago");
    expect(from.from(yuga("2024-05-09"), <never>{ thresholds })).toBe("a week ago");
    // NOTE: Installed, and with Intl's words (a locale without its own).
    relativeTime.install({ config: { thresholds }, Class, yuga });

    expect(from.from(yuga("2024-05-22"))).toBe("3 weeks ago");
    expect(yuga("2024-05-01").locale("de").from(yuga("2024-05-22"))).toBe("vor 3 Wochen");
    // NOTE: English has no week words, its steps are the defaults.
    expect(yuga("2024-05-01").from(yuga("2024-05-22"))).toMatch(/^21 days/);
  });
});

describe("relative time with instances of another factory", () => {
  const first = valid(root.with(relativeTime));
  const second = valid(root.with([relativeTime, <never>undefined]));

  it("words the time to an instance of another factory", () => {
    const from = first("2024-01-01T00:00Z");
    const other = second("2024-01-03T00:00Z");

    expect(from.to(other)).toBe("in 2 days");
    expect(from.from(other)).toBe("2 days ago");
    expect(other.constructor).toBe(second().constructor);
  });
});

describe("options on a prototype", () => {
  it("are honoured, the same as own ones", () => {
    const early = yuga("2024-05-15T10:00:00Z");
    const other = yuga("2024-05-15T12:00:00Z");
    const options = Object.create({ withoutSuffix: true });

    expect(early.from(other, options)).toBe(early.from(other, true));
    expect(early.from(other, options)).not.toBe(early.from(other));
  });
});

// NOTE: With the word packs of the locale loaded, the text is CLDR's, the same in every engine
// (#444): Safari on macOS has Apple's data, Safari on Linux older data.
const from = async (
  name: string,
  count: number,
  unit: "second" | "minute" | "day" | "month" | "year",
  bare?: boolean,
  numeric?: "auto" | "never"
) =>
  read((await packed(root.with(locales, formatAddon, relativeTime), name))("2024-01-01"))
    .locale(name)
    .from(read(read(root("2024-01-01")).add(count, unit)), { withoutSuffix: bare, numeric });

describe("the words the same in every engine (#444)", () => {
  it("should keep a space between the number and the unit of ja, tr and zh-tw", async () => {
    expect(await from("ja", 2, "month", true)).toBe("2 か月");
    expect(await from("zh-tw", 5, "minute", true)).toBe("5 分鐘");
    expect(await from("tr", 5, "minute", true)).toBe("5 dakika");
    expect(await from("zh-tw", 1, "second")).toBe("1 秒前");
    expect(await from("zh-hk", 1, "second")).toBe("1 秒前");
    expect(await from("zh-Hant", 1, "second")).toBe("1 秒前");
    expect(await from("zh-Hant-HK", 3, "day", true)).toBe("3 日");
  });

  it("should write the number and the plural of he", async () => {
    expect(await from("he", 1, "day", true)).toBe("1 יום");
    expect(await from("he", 2, "year", true)).toBe("2 שנים");
    expect(await from("he", 3, "day", true)).toBe("3 ימים");
    expect(await from("he", 1, "year", true)).toBe("1 שנה");
  });

  it("should write the dual of he's days as CLDR does", async () => {
    // cspell:disable-next-line
    expect(await from("he", 2, "day", true)).toBe("יומיים");
  });

  it("should write Norwegian's days as døgn", async () => {
    expect(await from("nb", 1, "day")).toBe("for 1 døgn siden");
    expect(await from("nb", -5, "day")).toBe("om 5 døgn");
    expect(await from("no", -5, "day")).toBe("om 5 døgn");
  });
});

describe("the words of the packs with numeric auto and never (#444)", () => {
  // NOTE: A count is written as the pack's text, the words `Intl` has for a count stay the
  // engine's ("yesterday").
  it.each(["auto", "never"] as const)(
    "should keep the spaces of the counts with %s",
    async (numeric) => {
      expect(await from("zh-tw", 3, "day", false, numeric)).toBe("3 天前");
      expect(await from("zh-hk", -3, "day", false, numeric)).toBe("3 日後");
      expect(await from("zh-Hant", 5, "minute", false, numeric)).toBe("5 分鐘前");
      expect(await from("ja", 2, "month", true, numeric)).toBe("2 か月");
      expect(await from("tr", 5, "minute", true, numeric)).toBe("5 dakika");
    }
  );

  it.each(["auto", "never"] as const)("should write the plurals of he with %s", async (numeric) => {
    // cspell:disable
    expect(await from("he", 3, "day", false, numeric)).toBe("לפני 3 ימים");
    expect(await from("he", -3, "day", false, numeric)).toBe("בעוד 3 ימים");
    expect(await from("he", 3, "year", false, numeric)).toBe("לפני 3 שנים");
    expect(await from("he", 2, "year", false, numeric)).toBe("לפני שנתיים");
    // cspell:enable
  });

  it.each(["auto", "never"] as const)(
    "should write Norwegian's days as døgn with %s",
    async (numeric) => {
      expect(await from("nb", 3, "day", false, numeric)).toBe("for 3 døgn siden");
      expect(await from("no", -3, "day", false, numeric)).toBe("om 3 døgn");
    }
  );

  it.each(["auto", "never"] as const)(
    "should keep the words the engine has for a day with %s",
    async (numeric) => {
      expect(await from("zh-tw", 1, "day", false, numeric)).toBe("昨天");
      expect(await from("nb", 1, "day", false, numeric)).toBe("i går");
    }
  );
});

// cspell:disable
describe("digits of the same text in every engine", () => {
  it.each([
    ["bn", "১২ দিন আগে"],
    ["mr", "१२ दिवसांपूर्वी"],
    ["ur-IN", "۱۲ دنوں پہلے"],
  ])("should write the count of %s in its own digits", (name, expected) => {
    expect(yuga("2024-01-13").locale(name).from("2024-01-25")).toBe(expected);
    expect(yuga("2024-01-25").locale("en").from("2024-01-13")).toBe("in 12 days");
  });
});
// cspell:enable

describe("word packs of relative words (#444)", () => {
  const intl = valid(root.with(locales, formatAddon, relativeTime));
  // cspell:disable
  // NOTE: Chromium builds ship without the data of some locales (Nynorsk's), their text is English's.
  const nn = Intl.RelativeTimeFormat.supportedLocalesOf("nn").length > 0;

  it.skipIf(!nn)(
    "should write CLDR's words of Nynorsk's day, in the past, the future and alone",
    async () => {
      const loaded = intl.locale((await import("@/locale/nn.js")).default);

      expect(read(loaded("2024-01-13")).locale("nn").from("2024-01-14")).toBe("for 1 døgn sidan");
      expect(read(loaded("2024-01-13")).locale("nn").to("2024-01-15")).toBe("om 2 døgn");
      expect(read(loaded("2024-01-13")).locale("nn").from("2024-01-15", true)).toBe("2 døgn");
    }
  );

  it("should pick the words by the plural category of the count", async () => {
    const loaded = intl.locale((await import("@/locale/ta.js")).default);

    expect(read(loaded("2024-01-13T10:00:00")).locale("ta").from("2024-01-13T10:01:00")).toBe(
      "1 நிமிடத்திற்கு முன்"
    );
    expect(read(loaded("2024-01-13T10:00:00")).locale("ta").from("2024-01-13T10:05:00")).toBe(
      "5 நிமிடங்களுக்கு முன்"
    );
    expect(read(loaded("2024-01-13T10:00:00")).locale("ta").from("2024-01-13T11:00:00", true)).toBe(
      "1 ம."
    );
  });

  it("should use the words of the other category when the pack leaves out one", async () => {
    const loaded = intl.locale((await import("@/locale/pl.js")).default);

    expect(read(loaded("2024-01-13")).locale("pl").from("2024-01-14", true)).toBe("1 dzień");
    expect(read(loaded("2024-01-13")).locale("pl").from("2024-01-15", true)).toBe("2 dni");
  });
  // cspell:enable

  it.skipIf(!nn)(
    "should leave the units a pack has no words for, and `numeric: auto`, to the engine",
    async () => {
      const loaded = intl.locale((await import("@/locale/nn.js")).default);

      expect(read(loaded("2024-01-13T10:00:00")).locale("nn").from("2024-01-13T10:05:00")).toBe(
        new Intl.RelativeTimeFormat("nn", { numeric: "always" }).format(-5, "minute")
      );
      expect(
        read(loaded("2024-01-13"))
          .locale("nn")
          .from("2024-01-14", { numeric: "auto", withoutSuffix: false })
      ).toBe(new Intl.RelativeTimeFormat("nn", { numeric: "auto" }).format(-1, "day"));
    }
  );

  // NOTE: A pack as `word-packs:update` writes it for an engine without a locale's data, its texts
  // unlike any engine's.
  const named: yugaType.WordsPack = {
    kind: "words",
    tag: "fr",
    relativeWords: {
      year: { named: { "-1": "l'an passé" } },
      day: { past: { two: "deux: {0}", other: "{0}" }, named: {}, plurals: "ar" },
    },
  };

  it.each(["auto", "never"] as const)(
    "should write a pack's named words and counts with %s",
    (numeric) => {
      const loaded = intl.locale("fr", [named]);
      const now = loaded("2024-06-13");

      expect(read(now).locale("fr").from("2025-06-13", { numeric })).toBe("l'an passé");
      // NOTE: A count without a word is the count, in a unit of named words.
      expect(read(now).locale("fr").from("2021-06-13", { numeric })).toBe(
        new Intl.RelativeTimeFormat("fr").format(3, "year")
      );
      expect(read(now).locale("fr").from("2024-06-14", { numeric })).toBe("1");
    }
  );

  it("should pick the words by the plural rules a pack names", () => {
    const loaded = intl.locale("fr", [named]);

    expect(read(loaded("2024-06-13")).locale("fr").from("2024-06-15")).toBe("deux: 2");
    expect(read(loaded("2024-06-13")).locale("fr").from("2025-06-13", { numeric: "always" })).toBe(
      new Intl.RelativeTimeFormat("fr").format(-1, "year")
    );
  });

  it.each(["auto", "never"] as const)(
    "should write CLDR's words of last year from the Swedish pack with %s",
    async (numeric) => {
      const loaded = intl.locale((await import("@/locale/sv.js")).default);

      // cspell:disable
      expect(read(loaded("2024-06-13")).locale("sv").from("2025-06-13", { numeric })).toBe(
        "förra året"
      );
      // cspell:enable
    }
  );
});

describe("nanoseconds in relative time", () => {
  const nano = valid(root.with(relativeTime));

  it("should tell the past from the future within a millisecond", () => {
    const date = nano.utc("2024-05-15T10:00:00.000000500Z");

    expect(date.from("2024-05-15T10:00:00Z")).toBe("in a few seconds");
    expect(nano.utc("2024-05-15T10:00:00Z").from(date)).toBe("a few seconds ago");
  });
});

describe("an instance without nanoseconds, of an older copy of the library", () => {
  it("should count as one with none", () => {
    const older = valid(root.with(relativeTime));
    const now = older.utc("2024-01-01T00:00:00Z");
    const old = older.utc("2024-01-01T00:00:00Z");

    Reflect.deleteProperty(old, "$n");
    expect(now.add(1, "ns").from(old)).toBe("in a few seconds");
    expect(now.subtract(1, "ns").from(old)).toBe("a few seconds ago");
  });
});
