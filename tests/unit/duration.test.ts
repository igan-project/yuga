// cspell:ignore heures heure dans hier mylocale
import { relativeTime } from "@/extension/relative-time/index.js";
import { Yuga, yuga } from "@/index.js";
import { lengths } from "@/internal.js";
import { duration } from "@/plugin/duration/index.js";
import dayjs from "dayjs";
import dayjsDuration from "dayjs/plugin/duration.js";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { test } from "@fast-check/vitest";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { durationInput, durationObject, wallClock } from "./arbitraries.js";

yuga.plug(duration);
yuga.extend(relativeTime);
dayjs.extend(dayjsDuration);
dayjs.extend(dayjsRelativeTime);

type Input = string | number | Record<string, number>;
type Unit = yuga.DurationUnit;

// NOTE: Day.js's types are narrower than what it accepts at runtime.
const dj = (input?: Input, unit?: Unit) => dayjs.duration(<never>input, <never>unit);
const yd = (input?: Input, unit?: Unit) => yuga.duration(<never>input, unit);

const units = [
  "milliseconds",
  "seconds",
  "minutes",
  "hours",
  "days",
  "weeks",
  "months",
  "years",
] as const;
const totals = [
  "asMilliseconds",
  "asSeconds",
  "asMinutes",
  "asHours",
  "asDays",
  "asWeeks",
  "asMonths",
  "asYears",
] as const;

// NOTE: Every constructor form of Day.js: numbers (balanced), numbers of units, objects and ISO
// strings (kept as given), fractions, negatives, empty and invalid values.
const cases: [Input?, Unit?][] = [
  [0],
  [1],
  [999],
  [1000],
  [1500],
  [90_061_001],
  [-90_061_001],
  [lengths.d! * 365 + 1],
  [lengths.d! * 400.5],
  [123.456],
  [-0.5],
  [90, "minutes"],
  [90, "m"],
  [1.5, "hours"],
  [1, "month"],
  [1, "months"],
  [3, "weeks"],
  [2, "y"],
  [25, "Hours"],
  [-36, "h"],
  [5, "ms"],
  [1, "d"],
  [{ hours: 1, minutes: 30 }],
  [{ minutes: 90 }],
  [{ seconds: 3661, milliseconds: 1500 }],
  [{ years: 1, months: 14, days: 40 }],
  [{ weeks: 2, days: 3 }],
  [{ days: 1.5, hours: -3 }],
  [{ d: 2, h: 3 }],
  [{ Days: 2 }],
  [{}],
  [{ hours: 0 }],
  ["P1Y2M3DT4H5M6S"],
  ["P1D"],
  ["PT36H"],
  ["P2W"],
  ["P1W2D"],
  ["PT0.5S"],
  ["PT1.5H"],
  ["P0D"],
  ["P"],
  ["PT5M"],
  ["nonsense"],
  ["P1X"],
  [""],
  [],
];

const snapshot = (value: ReturnType<typeof dayjs.duration>) => [
  ...units.map((unit) => value[unit]()),
  ...totals.map((total) => value[total]()),
  value.valueOf(),
];

// NOTE: Day.js's type is a namespace in its declarations.
declare namespace duration {
  type Duration = ReturnType<typeof dayjs.duration>;
}

const label = ([input, unit]: [Input?, Unit?]) =>
  `${JSON.stringify(input) ?? "undefined"}${unit ? ` ${unit}` : ""}`;

describe("duration constructors, getters and totals (against Day.js)", () => {
  for (const item of cases) {
    it(`Should match Day.js for ${label(item)}`, () => {
      expect(snapshot(<never>yd(...item))).toEqual(snapshot(dj(...item)));
    });
  }

  test.prop([durationInput], { numRuns: 400 })(
    "Should match Day.js for any number, object and ISO string",
    (input) => {
      expect(snapshot(<never>yuga.duration(input))).toEqual(snapshot(dj(input)));
    }
  );

  it("Should keep every number of the same unit the same as Day.js", () => {
    for (const unit of ["ms", "s", "m", "h", "d", "w", "M", "y"] as const) {
      for (const value of [0, 1, 2.5, 59, 60, 61, 100, 1000, -3]) {
        expect(snapshot(<never>yuga.duration(value, unit))).toEqual(snapshot(dj(value, unit)));
      }
    }
  });

  it("Should balance numbers and keep objects (the documented shape)", () => {
    expect(yuga.duration(90, "minutes").hours()).toBe(1);
    expect(yuga.duration(90, "minutes").minutes()).toBe(30);
    expect(yuga.duration({ minutes: 90 }).minutes()).toBe(90);
    expect(yuga.duration({ minutes: 90 }).hours()).toBe(0);
    expect(yuga.duration(1, "month").asDays()).toBeCloseTo(30.4167, 4);
    expect(yuga.duration(2, "weeks").days()).toBe(14);
    expect(yuga.duration(2, "weeks").weeks()).toBe(2);
    expect(yuga.duration(1500).milliseconds()).toBe(500);
  });

  it("Should take a duration, a Temporal.Duration and compare with isDuration", () => {
    const one = yuga.duration({ hours: 2, minutes: 5 });
    const clone = yuga.duration(one);

    expect(clone).not.toBe(one);
    expect(clone.minutes()).toBe(5);
    expect(clone.hours()).toBe(2);
    expect(one.clone().asMinutes()).toBe(125);

    const temporal = yuga.duration(Temporal.Duration.from({ days: 1, hours: 36, milliseconds: 5 }));
    expect(temporal.days()).toBe(1);
    expect(temporal.hours()).toBe(36);
    expect(temporal.asMilliseconds()).toBe(lengths.d! + 36 * lengths.h! + 5);

    expect(yuga.isDuration(one)).toBe(true);
    expect(yuga.isDuration(dj(1))).toBe(false);
    expect(yuga.isDuration(1)).toBe(false);
    expect(yuga.isDuration(yuga())).toBe(false);
    expect(yuga.isDuration(null)).toBe(false);
  });

  it("Should be an invalid duration for values that aren't a duration", () => {
    for (const bad of [null, true, "nonsense"] as never[]) {
      const value = yuga.duration(bad);

      expect(value.asMilliseconds()).toBeNaN();
      expect(value.hours()).toBe(0);
      expect(value.toISOString()).toBe("P0D");
    }
  });

  it("Should be NaN for the quarter and the date, which have no length (the same as Day.js)", () => {
    // NOTE: The types leave these units out (`yuga.DurationUnit`), the runtime stays Day.js's.
    for (const unit of ["quarter", "quarters", "q", "Q", "date", "dates", "D"] as never[]) {
      expect(yuga.duration(1, unit).asMilliseconds()).toBeNaN();
      expect(dayjs.duration(1, unit).asMilliseconds()).toBeNaN();
      expect(yuga.duration({ [<string>unit]: 1 }).asMilliseconds()).toBeNaN();
      expect(dayjs.duration({ [<string>unit]: 1 }).asMilliseconds()).toBeNaN();
      expect(yuga.duration(1, "hour").as(unit)).toBeNaN();
      expect(dayjs.duration(1, "hour").as(unit)).toBeNaN();
      expect(yuga.duration(1, "hour").add(1, unit).asMilliseconds()).toBeNaN();
      expect(dayjs.duration(1, "hour").add(1, unit).asMilliseconds()).toBeNaN();
      expect(yuga.duration(1, "hour").subtract(1, unit).asMilliseconds()).toBeNaN();
      expect(dayjs.duration(1, "hour").subtract(1, unit).asMilliseconds()).toBeNaN();
      // NOTE: `get` isn't `NaN`: a duration has no such part.
      expect(yuga.duration(1, "day").get(unit)).toBe(0);
      expect(dayjs.duration(1, "day").get(unit)).toBe(0);
    }
  });

  it("Should truncate weeks() and use the modulo for milliseconds() (the same as Day.js)", () => {
    expect(yuga.duration({ days: 13 }).weeks()).toBe(1);
    expect(yuga.duration({ days: -13 }).weeks()).toBe(-1);
    expect(yuga.duration({ milliseconds: 2500 }).milliseconds()).toBe(500);
  });
});

describe("duration add / subtract (against Day.js)", () => {
  const values: [Input, Unit?][] = [
    [1000],
    [90, "minutes"],
    [2, "days"],
    [-5, "h"],
    [1, "month"],
    [{ hours: 2 }],
    [{ days: 1, hours: 12 }],
    ["PT15M"],
    ["P1DT2H"],
  ];

  for (const base of cases.slice(0, 31)) {
    it(`Should match Day.js for ${label(base)}`, () => {
      const yugaBase = yd(...base);
      const dayjsBase = dj(...base);

      for (const [value, unit] of values) {
        // NOTE: Day.js's `add(string)` of an object or string goes through its constructor, as here.
        expect(snapshot(<never>yugaBase.add(value as never, unit))).toEqual(
          snapshot(dayjsBase.add(<never>value, <never>unit))
        );
        expect(snapshot(<never>yugaBase.subtract(value as never, unit))).toEqual(
          snapshot(dayjsBase.subtract(<never>value, <never>unit))
        );
      }

      expect(snapshot(<never>yugaBase.add(yuga.duration(5000)))).toEqual(
        snapshot(dayjsBase.add(dj(5000)))
      );
      expect(snapshot(<never>yugaBase.subtract(yuga.duration(5000)))).toEqual(
        snapshot(dayjsBase.subtract(dj(5000)))
      );
    });
  }

  it("Should not change the duration", () => {
    const one = yuga.duration({ hours: 1 });

    one.add(5, "minutes");
    expect(one.asMinutes()).toBe(60);
  });
});

describe("duration format and toISOString (against Day.js)", () => {
  // NOTE: Day.js prints "undefined" for a part an object doesn't have, those are tested below.
  const complete: Input[] = [
    0,
    1500,
    90_061_001,
    -90_061_001,
    lengths.d! * 800 + 5,
    "P1Y2M3W4DT5H6M7S",
    "P1D",
    "PT0.5S",
    "P0D",
    { years: 1, months: 2, days: 3, hours: 4, minutes: 5, seconds: 6, milliseconds: 7 },
  ];
  const templates = [
    undefined,
    "YYYY-MM-DDTHH:mm:ss",
    "Y YY YYYY M MM D DD H HH m mm s ss",
    "HH:mm:ss",
    "[Y] YYYY [HH:mm] mm",
    "D [days] H [hours]",
    "mm:ss",
    "",
  ];

  for (const input of complete) {
    it(`Should match Day.js for ${label([input])}`, () => {
      const one = yuga.duration(input);
      const other = dj(input);

      for (const template of templates) {
        expect(one.format(template)).toBe(other.format(template));
      }

      expect(one.toISOString()).toBe(other.toISOString());
      expect(one.toJSON()).toBe(other.toJSON());
      expect(JSON.stringify({ one })).toBe(JSON.stringify({ one: other }));
    });
  }

  it("Should match Day.js's toISOString for every case", () => {
    for (const item of cases) {
      expect(yd(...item).toISOString()).toBe(dj(...item).toISOString());
    }
  });

  // NOTE: The documented bug fix: a missing part is 0 (Day.js: `"undefined:90"`).
  it("Should print 0 for a part the object doesn't have", () => {
    expect(yuga.duration({ minutes: 90 }).format("HH:mm")).toBe("00:90");
    expect(dj({ minutes: 90 }).format("HH:mm")).toBe("undefined:90");
    expect(yuga.duration({ hours: 2 }).format("Y M D H m s SSS")).toBe("0 0 0 2 0 0 000");
    expect(yuga.duration({ days: 5 }).format("YYYY-MM-DD")).toBe("0000-00-05");
  });

  it("Should write ISO 8601 durations", () => {
    expect(yuga.duration({ hours: 1, minutes: 30 }).toISOString()).toBe("PT1H30M");
    expect(yuga.duration({ weeks: 1, days: 1 }).toISOString()).toBe("P8D");
    expect(yuga.duration(-90_000).toISOString()).toBe("-PT1M30S");
    expect(yuga.duration(0).toISOString()).toBe("P0D");
  });

  it("Should read a negative ISO string (Day.js ignores the sign)", () => {
    expect(yuga.duration("-P1DT2H").asHours()).toBe(-26);
    expect(yuga.duration("+P1D").asHours()).toBe(24);
    expect(yuga.duration("-P1D").toISOString()).toBe("-P1D");
  });
});

describe("duration toTemporal", () => {
  it("Should have the parts of the duration", () => {
    expect(yuga.duration({ years: 1, days: 2, hours: 3 }).toTemporal().toString()).toBe("P1Y2DT3H");
    expect(yuga.duration({ weeks: 2 }).toTemporal().weeks).toBe(2);
    expect(yuga.duration("P1Y2M3W4DT5H6M7S").toTemporal().toString()).toBe("P1Y2M3W4DT5H6M7S");
  });

  it("Should keep numbers balanced, positive or negative", () => {
    expect(yuga.duration(90_061_001).toTemporal().toString()).toBe("P1DT1H1M1.001S");
    expect(yuga.duration(-90_061_001).toTemporal().toString()).toBe("-P1DT1H1M1.001S");
    expect(yuga.duration(1, "month").toTemporal().toString()).toBe("P1M");
  });

  it("Should spill fractions of the time parts into smaller parts", () => {
    const temporal = yuga.duration({ hours: 1.5, seconds: 0.25 }).toTemporal();

    expect(temporal.hours).toBe(1);
    expect(temporal.minutes).toBe(30);
    expect(temporal.milliseconds).toBe(250);
    expect(yuga.duration(1.5).toTemporal().microseconds).toBe(500);
  });

  it("Should round trip a Temporal.Duration", () => {
    const original = Temporal.Duration.from({ days: 3, hours: 5, milliseconds: 20 });

    expect(Temporal.Duration.compare(yuga.duration(original).toTemporal(), original)).toBe(0);
  });

  it("Should throw what Temporal throws for fractions it can't hold", () => {
    expect(() => yuga.duration({ days: 1.5 }).toTemporal()).toThrow(RangeError);
    expect(yuga.duration("nonsense").toTemporal().toString()).toBe("PT0S");
  });
});

describe("duration humanize (against Day.js)", () => {
  afterEach(() => vi.useRealTimers());

  // NOTE: Day.js measures months and years from today, yugajs uses the fixed lengths. Away from the
  // thresholds both agree, so they are compared at a fixed "now".
  const humanized: [Input, Unit?][] = [
    [0],
    [1000],
    [30, "s"],
    [44, "s"],
    [45, "s"],
    [89, "s"],
    [90, "s"],
    [5, "m"],
    [44, "m"],
    [45, "m"],
    [89, "m"],
    [90, "m"],
    [3, "h"],
    [21, "h"],
    [22, "h"],
    [35, "h"],
    [36, "h"],
    [3, "d"],
    [24, "d"],
    [26, "d"],
    [{ hours: 2, minutes: 10 }],
    ["P2D"],
    ["PT5H"],
    [-5, "m"],
    [-3, "h"],
    [-2, "d"],
    [60, "d"],
    [{ months: 3 }],
    [{ months: 8 }],
    [{ months: 14 }],
    [{ years: 2 }],
    [5, "y"],
    [-4, "months"],
  ];

  for (const item of humanized) {
    it(`Should match Day.js for ${label(item)}`, () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2024-05-15T10:20:30"));

      for (const withSuffix of [undefined, false, true]) {
        expect(yd(...item).humanize(withSuffix)).toBe(dj(...item).humanize(withSuffix));
      }
    });
  }

  it("Should use the thresholds relativeTime was installed with", () => {
    const thresholds = [
      { l: "s", r: 44, d: "second" },
      { l: "m", r: 89 },
      { l: "mm", r: 59, d: "minute" },
      { l: "h", r: 89 },
      { l: "hh", r: 21, d: "hour" },
      { l: "d", r: 35 },
      { l: "dd", r: 25, d: "day" },
      { l: "M", r: 45 },
      { l: "MM", r: 10, d: "month" },
      { l: "y", r: 17 },
      { l: "yy", d: "year" },
    ] as const;
    const value = yuga.duration(50, "minutes");

    expect(value.humanize()).toBe("an hour");

    relativeTime({ thresholds: [...thresholds] }, Yuga, yuga);

    try {
      expect(value.humanize()).toBe("50 minutes");
    } finally {
      relativeTime(undefined, Yuga, yuga);
    }
  });

  it("Should use the locale of the duration", () => {
    expect(yuga.duration(2, "hours").locale("fr").humanize().replace(/\s/g, " ")).toBe("2 heures");
    expect(yuga.duration(2, "hours").locale("fr").humanize(true)).toBe("dans 2 heures");
    expect(yuga.duration(-2, "hours").locale("fr").humanize(true)).toBe("il y a 2 heures");
    expect(yuga.duration(2, "hours").humanize(true)).toBe("in 2 hours");
    // NOTE: Day.js gives "a month" for an invalid duration.
    expect(yuga.duration("nonsense").humanize()).toBe("Invalid Date");
  });
});

describe("duration humanize options", () => {
  it("Should take the suffix from an options object", () => {
    expect(yd(2, "h").humanize({ withSuffix: true })).toBe("in 2 hours");
    expect(yd(-2, "h").humanize({ withSuffix: true })).toBe("2 hours ago");
    expect(yd(2, "h").humanize({})).toBe("2 hours");
  });

  it("Should count a single unit with numeric always", () => {
    expect(yd(1, "m").humanize({ numeric: "always" })).toBe("1 minute");
    expect(yd(1, "d").humanize({ withSuffix: true, numeric: "always" })).toBe("in 1 day");
    expect(yd(1, "m").humanize({ numeric: "auto" })).toBe("a minute");
    expect(yd(-1, "d").locale("fr").humanize({ withSuffix: true, numeric: "auto" })).toBe("hier");
    expect(yd(5, "h").humanize({ numeric: "never" })).toBe("hours");
    expect(yd({ minutes: 45 }).humanize({ round: false, withSuffix: true, numeric: "never" })).toBe(
      "in minutes"
    );
  });

  // NOTE: The cases of Day.js's pull request 2973 (`round: false`).
  it("Should give the largest whole unit without rounding", () => {
    const exact = { round: false } as const;

    expect(yd({ minutes: 45 }).humanize(exact)).toBe("45 minutes");
    expect(yd({ seconds: 10 }).humanize(exact)).toBe("10 seconds");
    expect(yd({ seconds: 1 }).humanize(exact)).toBe("a few seconds");
    expect(yd({ minutes: 1 }).humanize(exact)).toBe("a minute");
    expect(yd({ hours: 2 }).humanize(exact)).toBe("2 hours");
    expect(yd({ years: 1 }).humanize(exact)).toBe("a year");
    expect(yd({ minutes: 45 }).humanize()).toBe("an hour");
    expect(yd({ minutes: 45 }).humanize({ round: false, withSuffix: true })).toBe("in 45 minutes");
    expect(yd({ minutes: 45 }).humanize(true)).toBe("in an hour");
    expect(yd({ minutes: -45 }).humanize({ round: false, withSuffix: true })).toBe(
      "45 minutes ago"
    );
    expect(yd({ milliseconds: 100 }).humanize(exact)).toBe("a few seconds");
    expect(yd({ milliseconds: 200 }).humanize({ round: false, withSuffix: true })).toBe(
      "in a few seconds"
    );
  });

  it("Should take the balanced largest unit without rounding", () => {
    const exact = { round: false } as const;

    expect(yd({ hours: 1, minutes: 30 }).humanize(exact)).toBe("an hour");
    expect(yd({ minutes: 90 }).humanize(exact)).toBe("an hour");
    expect(yd({ weeks: 2 }).humanize(exact)).toBe("14 days");
    expect(yd({ months: 14 }).humanize(exact)).toBe("a year");
    expect(yd({ seconds: 1 }).humanize({ round: false, numeric: "always" })).toBe("1 second");
    expect(yd({ minutes: 45 }).locale("fr").humanize({ round: false, withSuffix: true })).toBe(
      "dans 45 minutes"
    );
    expect(yd("nonsense").humanize(exact)).toBe("Invalid Date");
  });
});

describe("duration locale and clone", () => {
  it("Should have the global locale, and a copy for another", () => {
    const one = yuga.duration(5, "minutes");
    const french = one.locale("fr");

    expect(one.locale()).toBe("en");
    expect(french.locale()).toBe("fr");
    expect(french).not.toBe(one);
    expect(french.asMinutes()).toBe(5);
    expect(one.clone().locale()).toBe("en");
    expect(french.clone().locale()).toBe("fr");
    expect(french.add(1, "minute").locale()).toBe("fr");
  });

  it("Should rebalance from the milliseconds on clone and locale (the same as Day.js)", () => {
    for (const item of cases) {
      const one = yd(...item);
      const other = dj(...item);

      // NOTE: Day.js's clone of an invalid duration is a zero one, here it stays invalid.
      if (Number.isNaN(one.valueOf())) continue;

      expect(snapshot(<never>one.clone())).toEqual(snapshot(other.clone()));
      expect(snapshot(<never>one.locale("fr"))).toEqual(snapshot(other.locale("fr")));
    }

    expect(yd({ minutes: 90 }).clone().hours()).toBe(1);
  });

  it("Should keep the global locale when it is registered later", () => {
    yuga.locale("de");

    try {
      expect(yuga.duration(1).locale()).toBe("de");
    } finally {
      yuga.locale("en");
    }
  });
});

describe("instance add / subtract with a duration (against Day.js)", () => {
  const bases = [
    "2024-01-31T10:20:30.123",
    "2024-03-09T12:00:00",
    "2024-11-02T01:30:00",
    "2023-12-31T23:59:59.999",
    "2020-02-29T00:00:00",
  ];
  // NOTE: No weeks, Day.js drops them (tested below).
  const inputs: Input[] = [
    0,
    1000,
    90_061_001,
    -90_061_001,
    { hours: 1, minutes: 30 },
    { minutes: 90 },
    { days: 1 },
    { days: 40, hours: 30 },
    { months: 1 },
    { years: 1, months: 14, days: 40 },
    { months: 1.5 },
    { hours: -5, minutes: -10, seconds: -15 },
    { years: -1, days: -3 },
    "P1Y2M3DT4H5M6S",
    "PT36H",
    "P1M",
    { milliseconds: 750 },
  ];

  for (const input of inputs) {
    it(`Should match Day.js for ${label([input])}`, () => {
      for (const base of bases) {
        const one = yuga(base);
        const other = dayjs(base);

        expect(one.add(yuga.duration(input)).format("YYYY-MM-DDTHH:mm:ss.SSS Z")).toBe(
          other.add(dj(input)).format("YYYY-MM-DDTHH:mm:ss.SSS Z")
        );
        expect(one.subtract(yuga.duration(input)).format("YYYY-MM-DDTHH:mm:ss.SSS Z")).toBe(
          other.subtract(dj(input)).format("YYYY-MM-DDTHH:mm:ss.SSS Z")
        );
      }
    });
  }

  // NOTE: Days up to the 28th and half past the hour, the same wall clock in every month.
  test.prop([durationObject, wallClock({ minYear: 2010, maxYear: 2029, maxDay: 28 })], {
    numRuns: 300,
  })("Should match Day.js for any duration", (input, [year, month, day, hour]) => {
    // NOTE: "2024-05-15T10:30:00".
    const base = new Temporal.PlainDateTime(year, month + 1, day, hour, 30).toString();

    expect(yuga(base).add(yuga.duration(input)).format()).toBe(dayjs(base).add(dj(input)).format());
    expect(yuga(base).subtract(yuga.duration(input)).format()).toBe(
      dayjs(base).subtract(dj(input)).format()
    );
  });

  it("Should be immutable and keep the zone and locale", () => {
    const base = yuga.tz("2024-03-09T12:00:00", "Europe/Paris").locale("fr");
    const result = base.add(yuga.duration({ days: 1 }));

    expect(result.locale()).toBe("fr");
    expect(result.tz()).toBe("Europe/Paris");
    expect(base.format("YYYY-MM-DD")).toBe("2024-03-09");
  });

  it("Should keep the wall clock for days across DST", () => {
    expect(
      yuga("2024-03-09T12:00:00")
        .add(yuga.duration({ days: 1 }))
        .format("HH:mm")
    ).toBe("12:00");
    expect(
      yuga("2024-03-09T12:00:00")
        .add(yuga.duration({ hours: 24 }))
        .format("HH:mm")
    ).toBe("13:00");
  });

  // NOTE: The documented bug fix: Day.js's `add(duration({ weeks: 1 }))` adds nothing.
  it("Should add the weeks of a duration", () => {
    const base = "2024-01-01T00:00:00";

    expect(
      dayjs(base)
        .add(dj({ weeks: 1 }))
        .format("YYYY-MM-DD")
    ).toBe("2024-01-01");
    expect(
      yuga(base)
        .add(yuga.duration({ weeks: 1 }))
        .format("YYYY-MM-DD")
    ).toBe("2024-01-08");
    expect(yuga(base).add(yuga.duration("P2W")).format("YYYY-MM-DD")).toBe("2024-01-15");
    expect(
      yuga(base)
        .subtract(yuga.duration({ weeks: 1, days: 1 }))
        .format("YYYY-MM-DD")
    ).toBe("2023-12-24");
    // NOTE: The weeks of a duration made of days aren't added twice.
    expect(
      yuga(base)
        .add(yuga.duration({ days: 10 }))
        .format("YYYY-MM-DD")
    ).toBe("2024-01-11");
    expect(yuga(base).add(yuga.duration(14, "days")).format("YYYY-MM-DD")).toBe("2024-01-15");
  });

  // NOTE: Day.js adds the seconds and then the total's milliseconds, `{ seconds: 0.5 }` is a second
  // there and `{ milliseconds: 2500 }` is 500 ms.
  it("Should add every part once", () => {
    const base = yuga("2024-01-01T00:00:00");

    expect(base.add(yuga.duration({ milliseconds: 2500 })).format("ss.SSS")).toBe("02.500");
    expect(base.add(yuga.duration({ seconds: 0.5 })).format("ss.SSS")).toBe("00.500");
    expect(base.add(yuga.duration({ seconds: 1, milliseconds: 1500 })).format("ss.SSS")).toBe(
      "02.500"
    );
  });

  it("Should delegate everything else to the previous add / subtract", () => {
    const base = yuga("2024-01-31T10:00:00");

    expect(base.add(1, "month").format("YYYY-MM-DD")).toBe("2024-02-29");
    expect(base.add(90, "minutes").format("HH:mm")).toBe("11:30");
    expect(base.add(5).valueOf()).toBe(base.valueOf() + 5);
    expect(base.subtract(1, "day").format("YYYY-MM-DD")).toBe("2024-01-30");
    expect(base.subtract(2).valueOf()).toBe(base.valueOf() - 2);
    expect(yuga("invalid").add(yuga.duration(1000)).isValid()).toBe(false);
  });

  it("Should install once", () => {
    const add = yuga("2024-01-01").add;

    yuga.plug(duration);
    expect(yuga("2024-01-01").add).toBe(add);
  });
});

/**
 * The balanced parts of a number of milliseconds, from the getters (the fraction of a millisecond
 * in microseconds).
 */
const balanced = (ms: number) => {
  const one = yuga.duration(ms);

  return {
    years: one.years(),
    months: one.months(),
    days: one.days(),
    hours: one.hours(),
    minutes: one.minutes(),
    seconds: one.seconds(),
    milliseconds: Math.trunc(one.milliseconds()),
    microseconds: Math.round((one.milliseconds() % 1) * 1e3),
  };
};

describe("duration toLocaleString (against Intl.DurationFormat)", () => {
  const styles = ["long", "short", "narrow", "digital"] as const;

  /**
   * What `Intl.DurationFormat` writes for an input, its parts built here rather than by
   * `toTemporal`: an object's as given, a string's through Temporal, a number's balanced. Parts
   * `Intl` rejects (different signs) are balanced from the total.
   */
  const expected = (input: Input, locale: string, style: (typeof styles)[number]) => {
    const format = new Intl.DurationFormat(locale, { style });

    try {
      return format.format(
        typeof input === "number"
          ? balanced(input)
          : typeof input === "string"
            ? Temporal.Duration.from(input)
            : // NOTE: `Intl` needs a part, an empty object is a zero duration.
              { nanoseconds: 0, ...input }
      );
    } catch {
      return format.format(balanced(yuga.duration(input).asMilliseconds()));
    }
  };

  test.prop(
    [durationInput, fc.constantFrom("en", "fr", "de", "ja", "ar"), fc.constantFrom(...styles)],
    { numRuns: 400 }
  )("Should match Intl.DurationFormat for any duration", (input, locale, style) => {
    // NOTE: The global locale, `duration.locale(name)` balances an object's parts again.
    yuga.locale(locale);

    let one: yuga.Duration;

    try {
      one = yuga.duration(input);
    } finally {
      yuga.locale("en");
    }

    const result = expected(input, locale, style);

    expect(one.locale()).toBe(locale);

    expect(one.toLocaleString({ style })).toBe(result);
  });

  it("Should write the documented examples", () => {
    expect(yuga.duration({ hours: 1, minutes: 30 }).toLocaleString({ style: "long" })).toBe(
      "1 hour, 30 minutes"
    );
    expect(yuga.duration(5_400_000).toLocaleString({ style: "digital" })).toBe("1:30:00");
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration(90, "minutes").locale("fr").toLocaleString({ style: "long" })).toBe(
      "1 heure et 30 minutes"
    );
  });

  it("Should pass the options to Intl", () => {
    const one = yuga.duration({ hours: 1, seconds: 1, milliseconds: 500 });
    const options = <const>{ style: "long", hoursDisplay: "always", minutes: "numeric" };

    expect(one.toLocaleString({ style: "digital", fractionalDigits: 2 })).toBe("1:00:01.50");
    expect(one.toLocaleString(options)).toBe(
      new Intl.DurationFormat("en", options).format({ hours: 1, seconds: 1, milliseconds: 500 })
    );
    expect(() => one.toLocaleString({ style: <never>"bogus" })).toThrow(RangeError);
  });

  it("Should write a negative duration with one sign", () => {
    expect(yuga.duration(-5_400_000).toLocaleString({ style: "long" })).toBe("-1 hour, 30 minutes");
    expect(yuga.duration(-5_400_000).toLocaleString({ style: "digital" })).toBe("-1:30:00");
    expect(yuga.duration("-PT1H30M").toLocaleString()).toBe("-1 hr, 30 min");
  });

  it("Should write a zero duration the same as Intl", () => {
    expect(yuga.duration(0).toLocaleString()).toBe("");
    expect(yuga.duration({}).toLocaleString({ style: "long" })).toBe("");
    expect(yuga.duration(0).toLocaleString({ style: "digital" })).toBe("0:00:00");
    expect(yuga.duration(0).toLocaleString({ secondsDisplay: "always" })).toBe("0 sec");
  });

  it("Should write fractions of the time parts in the smaller parts", () => {
    expect(yuga.duration(1.5).toLocaleString()).toBe("1 ms, 500 μs");
    expect(yuga.duration({ hours: 1.5 }).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration("PT0.5S").toLocaleString({ style: "long" })).toBe("500 milliseconds");
  });

  it("Should balance the parts Temporal can't hold from the milliseconds", () => {
    const long = <const>{ style: "long" };

    // NOTE: `toTemporal` throws for these, `format` and `humanize` don't.
    expect(() => yuga.duration({ days: 1.5 }).toTemporal()).toThrow(RangeError);
    expect(yuga.duration({ days: 1.5 }).toLocaleString(long)).toBe("1 day, 12 hours");
    expect(yuga.duration("P1.5D").toLocaleString(long)).toBe("1 day, 12 hours");
    expect(yuga.duration({ weeks: 1.5 }).toLocaleString(long)).toBe("10 days, 12 hours");
    expect(yuga.duration({ hours: 1, minutes: -30 }).toLocaleString(long)).toBe("30 minutes");
    expect(yuga.duration({ hours: -1, minutes: 30 }).toLocaleString(long)).toBe("-30 minutes");
    expect(yuga.duration({ months: 1.5 }).toLocaleString(long)).toBe(
      new Intl.DurationFormat("en", long).format({ months: 1, days: 15, hours: 5 })
    );
  });

  it("Should be the locale's invalidDate for a duration out of range", () => {
    const nope = { ...yuga.en, name: "nope-range", invalidDate: "Nope" };

    for (const one of [
      yuga.duration(Infinity),
      yuga.duration(-Infinity),
      yuga.duration(2 ** 32 * 365 * 864e5),
      yuga.duration({ hours: 1e20 }),
      yuga.duration({ days: Infinity }),
    ]) {
      expect(one.toLocaleString()).toBe("Invalid Date");
      expect(one.locale(nope).toLocaleString({ style: "digital" })).toBe("Nope");
    }
  });

  it("Should read string parts as numbers", () => {
    const one = yuga.duration(<never>{ hours: "1", minutes: "30" });

    expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
    expect(one.toTemporal().toString()).toBe("PT1H30M");
    expect(
      yuga
        .duration(<never>{ hours: "1" })
        .toTemporal()
        .toString()
    ).toBe("PT1H");
  });

  it("Should keep the sub-millisecond parts of a Temporal.Duration as milliseconds", () => {
    const one = yuga.duration(Temporal.Duration.from({ microseconds: 1500 }));

    expect(one.toLocaleString()).toBe("1 ms, 500 μs");
  });

  it("Should keep the weeks of an object, a number has none", () => {
    expect(yuga.duration({ weeks: 2, days: 3 }).toLocaleString({ style: "long" })).toBe(
      "2 weeks, 3 days"
    );
    expect(yuga.duration("P2W").toLocaleString({ style: "long" })).toBe("2 weeks");
    expect(yuga.duration(14, "days").toLocaleString({ style: "long" })).toBe("14 days");
    expect(yuga.duration({ minutes: 90 }).toLocaleString()).toBe("90 min");
  });

  it("Should be the locale's invalidDate for an invalid duration", () => {
    expect(yuga.duration("nonsense").toLocaleString()).toBe("Invalid Date");
    expect(yuga.duration(1, <never>"quarter").toLocaleString()).toBe("Invalid Date");
    expect(
      yuga
        .duration("nonsense")
        .locale({ ...yuga.en, name: "nope", invalidDate: "Nope" })
        .toLocaleString()
    ).toBe("Nope");
  });

  it("Should fall back to English for locales Intl can't build", () => {
    const one = yuga.duration(5_400_000).locale({ ...yuga.en, name: "x_duration" });

    expect(one.locale()).toBe("x_duration");
    expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
  });

  it("Should fall back to English, not the host's locale, for tags Intl has no data for", () => {
    const format = Intl.DurationFormat.prototype.format;
    const resolved = Intl.DurationFormat.prototype.resolvedOptions;

    for (const name of ["custom", "mylocale"]) {
      const one = yuga.duration(5_400_000).locale({ ...yuga.en, name });

      expect(Intl.DurationFormat.supportedLocalesOf(name)).toEqual([]);
      expect(one.locale()).toBe(name);
      expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
    }

    // NOTE: The host's default locale is what `Intl` would use, checked through the formatter.
    const used: string[] = [];

    Intl.DurationFormat.prototype.format = function (this: Intl.DurationFormat, value) {
      used.push(resolved.call(this).locale);

      return format.call(this, value);
    };

    try {
      yuga
        .duration(1000)
        .locale({ ...yuga.en, name: "custom" })
        .toLocaleString({ style: "narrow" });
      yuga.duration(1000).locale("fr").toLocaleString({ style: "narrow" });
    } finally {
      Intl.DurationFormat.prototype.format = format;
    }

    expect(used).toEqual(["en", "fr"]);
  });

  describe("formatters", () => {
    const original = Intl.DurationFormat;
    let built = 0;

    beforeEach(() => {
      built = 0;
      // NOTE: Counts the formatters built, `Intl`'s own otherwise.
      Reflect.set(
        Intl,
        "DurationFormat",
        class extends original {
          constructor(...args: ConstructorParameters<typeof Intl.DurationFormat>) {
            super(...args);
            built++;
          }
        }
      );
    });

    afterEach(() => {
      Reflect.set(Intl, "DurationFormat", original);
    });

    it("Should cache a formatter per locale and options", () => {
      const one = yuga.duration(5_400_000).locale("de");

      one.toLocaleString({ style: "narrow", fractionalDigits: 3 });
      one.toLocaleString({ style: "narrow", fractionalDigits: 3 });
      one.clone().toLocaleString({ style: "narrow", fractionalDigits: 3 });
      expect(built).toBe(1);

      one.toLocaleString({ style: "narrow", fractionalDigits: 4 });
      one.locale("fr").toLocaleString({ style: "narrow", fractionalDigits: 3 });
      expect(built).toBe(3);
    });

    it("Should drop every formatter when the cache is full", () => {
      const one = yuga.duration(1000).locale("de");
      const first = <const>{ style: "long", fractionalDigits: 5 };

      one.toLocaleString(first);
      one.toLocaleString(first);
      expect(built).toBe(1);

      // NOTE: 300 other keys, the cache holds 256.
      for (let index = 0; index < 300; index++) {
        const display = (bit: number) => (Math.floor(index / 10) & bit ? "always" : "auto");

        // NOTE: Every index is another combination of the options (10 digits, 32 displays).
        one.toLocaleString({
          style: "long",
          fractionalDigits: <0>(index % 10),
          daysDisplay: display(1),
          hoursDisplay: display(2),
          minutesDisplay: display(4),
          secondsDisplay: display(8),
          monthsDisplay: display(16),
        });
      }

      expect(built).toBe(301);
      one.toLocaleString(first);
      expect(built).toBe(302);
    });

    it("Should key the options by their values, not their JSON", () => {
      const one = yuga.duration(1500).locale("de");
      const parts = { seconds: 1, milliseconds: 500 };
      const digital = new original("de", { style: "digital" }).format(parts);
      const inherited = Object.create({ style: "digital" });
      const getter = Object.defineProperty({}, "style", { get: () => "digital" });

      // NOTE: Both are `{}` to `JSON.stringify`.
      expect(one.toLocaleString({})).toBe(new original("de").format(parts));
      expect(one.toLocaleString(inherited)).toBe(digital);
      expect(one.toLocaleString(getter)).toBe(digital);
      expect(built).toBe(2);

      // NOTE: `JSON.stringify` writes `NaN` and `Infinity` as `null`, `Intl` reads `null` as 0 and
      // throws for the others.
      one.toLocaleString({ fractionalDigits: <never>null });
      expect(() => one.toLocaleString({ fractionalDigits: <never>NaN })).toThrow(RangeError);
      expect(() => one.toLocaleString({ fractionalDigits: <never>Infinity })).toThrow(RangeError);
      expect(built).toBe(3);

      // NOTE: The order of the keys doesn't matter.
      one.toLocaleString({ style: "narrow", fractionalDigits: 2 });
      one.toLocaleString({ fractionalDigits: 2, style: "narrow" });
      expect(built).toBe(4);
    });

    it("Should throw a TypeError where Intl.DurationFormat is missing", () => {
      Reflect.deleteProperty(Intl, "DurationFormat");

      expect(() => yuga.duration(1000).locale("ko").toLocaleString()).toThrow(
        new TypeError("Intl.DurationFormat is not supported")
      );
    });
  });
});
