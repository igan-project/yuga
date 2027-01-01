import { locales } from "@/addons/locales/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
// cspell:ignore heures dans hier
import { relativeTime } from "@/addons/relative-time/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { lengths } from "@/internal.js";
import { duration } from "@/addons/duration/index.js";
import { setters } from "@/addons/setters/index.js";
import { conversions } from "@/addons/conversions/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { customChronology } from "@/addons/custom-chronology/index.js";
import dayjs from "dayjs";
import dayjsDuration from "dayjs/plugin/duration.js";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { beforeAll, afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { inspect, packed, isNode } from "./helpers.js";
import { durationInput, durationObject, wallClock } from "./arbitraries.js";
import { checkRatio } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(core.with(duration, relativeTime, chronology, get, zoneNames));
dayjs.extend(dayjsDuration);
dayjs.extend(dayjsRelativeTime);

// NOTE: The thresholds of `relativeTime` are shared by every factory, the default ones are set again
// by installing it with no config in a factory that hasn't it.
const withThresholds = <T>(
  config: NonNullable<Parameters<typeof relativeTime.install>[0]["config"]>,
  run: (custom: typeof yuga) => T
): T => {
  try {
    return run(valid(yuga.with([relativeTime, config])));
  } finally {
    core.with(relativeTime);
  }
};

type Input = string | number | Record<string, number>;
type Unit = yugaType.DurationUnit;

// NOTE: Day.js's types are narrower than what it accepts at runtime.
const dj = (input?: Input, unit?: Unit) => dayjs.duration(<never>input, <never>unit);
const yd = (input?: Input, unit?: Unit) => yuga.duration(input, unit);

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
// strings (kept as given), fractions, negatives and empty values. Input it can't read is invalid
// here, a zero duration in Day.js (see "invalid durations").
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
  [],
];

// NOTE: To the nanosecond, Day.js keeps the fraction of a millisecond in `milliseconds()`.
const millisecondsOf = (value: number) => Math.round(value * 1e6) / 1e6 + 0;

const rest = units.slice(1);

const snapshot = (value: ReturnType<typeof dayjs.duration>) => [
  millisecondsOf(value.milliseconds()),
  ...rest.map((unit) => value[unit]()),
  ...totals.map((total) => value[total]()),
  value.valueOf(),
];

const ourSnapshot = (value: yugaType.Duration) => [
  millisecondsOf(value.milliseconds + value.microseconds / 1e3 + value.nanoseconds / 1e6),
  ...rest.map((unit) => value[unit]),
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
      expect(ourSnapshot(yd(...item))).toEqual(snapshot(dj(...item)));
    });
  }

  test.prop([durationInput], { numRuns: 400 })(
    "Should match Day.js for any number, object and ISO string",
    (input) => {
      expect(ourSnapshot(<never>yuga.duration(input))).toEqual(snapshot(dj(input)));
    }
  );

  it("Should keep every number of the same unit the same as Day.js", () => {
    for (const unit of ["ms", "s", "m", "h", "d", "w", "M", "y"] as const) {
      for (const value of [0, 1, 2.5, 59, 60, 61, 100, 1000, -3]) {
        expect(ourSnapshot(<never>yuga.duration(value, unit))).toEqual(snapshot(dj(value, unit)));
      }
    }
  });

  it("Should balance numbers and keep objects (the documented shape)", () => {
    expect(yuga.duration(90, "minutes").hours).toBe(1);
    expect(yuga.duration(90, "minutes").minutes).toBe(30);
    expect(yuga.duration({ minutes: 90 }).minutes).toBe(90);
    expect(yuga.duration({ minutes: 90 }).hours).toBe(0);
    expect(yuga.duration(1, "month").asDays()).toBeCloseTo(30.4167, 4);
    expect(yuga.duration(2, "weeks").days).toBe(14);
    expect(yuga.duration(2, "weeks").weeks).toBe(2);
    expect(yuga.duration(1500).milliseconds).toBe(500);
  });

  it("Should take a duration, a Temporal.Duration and compare with isDuration", () => {
    const one = yuga.duration({ hours: 2, minutes: 5 });
    const clone = yuga.duration(one);

    expect(clone).not.toBe(one);
    expect(clone.minutes).toBe(5);
    expect(clone.hours).toBe(2);
    expect(one.clone().asMinutes()).toBe(125);

    const temporal = yuga.duration(Temporal.Duration.from({ days: 1, hours: 36, milliseconds: 5 }));
    expect(temporal.days).toBe(1);
    expect(temporal.hours).toBe(36);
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
      expect(value.hours).toBeNaN();
      expect(value.toISOString()).toBe("Invalid Duration");
    }
  });

  it("Should count the quarter and the date, which Day.js gives NaN for", () => {
    // NOTE: A difference from Day.js: a quarter is three months.
    for (const [unit, same] of [
      ["quarter", { months: 3 }],
      ["q", { months: 3 }],
    ] as const) {
      expect(dayjs.duration(1, <never>unit).asMilliseconds()).toBeNaN();
      expect(yuga.duration(1, unit).toISOString()).toBe(yuga.duration(same).toISOString());
    }
  });

  it("Should truncate weeks() and use the modulo for milliseconds() (the same as Day.js)", () => {
    expect(yuga.duration({ days: 13 }).weeks).toBe(1);
    expect(yuga.duration({ days: -13 }).weeks).toBe(-1);
    expect(yuga.duration({ milliseconds: 2500 }).milliseconds).toBe(500);
  });
});

describe("duration fields of a negative duration", () => {
  it("should have no -0", () => {
    for (const one of [
      yuga.duration(-1, "second"),
      yuga.duration(-1, "year"),
      yuga.duration(-1000),
    ]) {
      const fields = [
        one.years,
        one.months,
        one.weeks,
        one.days,
        one.hours,
        one.minutes,
        one.seconds,
        one.milliseconds,
        one.microseconds,
        one.nanoseconds,
      ];

      expect(fields.filter((value) => Object.is(value, -0))).toEqual([]);
    }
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
        expect(ourSnapshot(<never>yugaBase.add(value as never, unit))).toEqual(
          snapshot(dayjsBase.add(<never>value, <never>unit))
        );
        expect(ourSnapshot(<never>yugaBase.subtract(value as never, unit))).toEqual(
          snapshot(dayjsBase.subtract(<never>value, <never>unit))
        );
      }

      expect(ourSnapshot(<never>read(yugaBase.add(yuga.duration(5000))))).toEqual(
        snapshot(dayjsBase.add(dj(5000)))
      );
      expect(ourSnapshot(<never>read(yugaBase.subtract(yuga.duration(5000))))).toEqual(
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
    const differing = cases
      .map((item) => [yd(...item).toISOString(), dj(...item).toISOString()])
      .filter(([text, other]) => text !== other);

    // NOTE: Differs from Day.js on purpose below a millisecond, which it rounds off, and for parts of
    // different signs, see below.
    expect(differing).toEqual([
      ["PT0.123456S", "PT0.123S"],
      ["-PT0.0005S", "P0D"],
      ["P1.5DT-3H", "-P1.5DT3H"],
    ]);
  });

  // NOTE: Differs from Day.js on purpose for parts of different signs: it drops each part's own sign
  // and leads with "-", so `{ months: 1, days: -1 }` reads back as -1 month and -1 day.
  it("should write parts of different signs each with its own sign", () => {
    for (const [input, text] of <const>[
      [{ months: 1, days: -1 }, "P1M-1D"],
      [{ months: -1, days: 1 }, "P-1M1D"],
      [{ days: 1, hours: -1 }, "P1DT-1H"],
      [{ hours: 1, minutes: -30 }, "PT1H-30M"],
      [{ minutes: 1, seconds: -1, milliseconds: -500 }, "PT1M-1.5S"],
      [{ weeks: 1, days: -7, hours: 1 }, "PT1H"],
      [{ weeks: -1, days: 1, seconds: 1, milliseconds: -2000 }, "-P6DT1S"],
    ]) {
      const value = yuga.duration(input);

      expect(value.toISOString()).toBe(text);
      expect(yuga.duration(text).asMilliseconds()).toBeCloseTo(value.asMilliseconds(), 6);
    }
  });

  const part = fc.integer({ min: -100, max: 100 });

  test.prop([
    fc.record({
      years: part,
      months: part,
      weeks: part,
      days: part,
      hours: part,
      minutes: part,
      seconds: part,
      milliseconds: fc.integer({ min: -5000, max: 5000 }),
    }),
  ])("should read its ISO text back as the same parts", (input) => {
    const value = yuga.duration(input);
    const back = yuga.duration(value.toISOString());
    const seconds = Math.round(input.seconds * 1e3 + input.milliseconds) / 1e3;

    expect(back.years).toBeCloseTo(input.years, 9);
    expect(back.months).toBeCloseTo(input.months, 9);
    expect(back.days).toBeCloseTo(input.weeks * 7 + input.days, 9);
    expect(back.hours).toBeCloseTo(input.hours, 9);
    expect(back.minutes).toBeCloseTo(input.minutes, 9);
    // NOTE: Read from text, the seconds hold their fraction.
    expect(back.seconds).toBeCloseTo(seconds, 9);
    expect(back.asMilliseconds()).toBeCloseTo(value.asMilliseconds(), 3);
    expect(back.toISOString()).toBe(value.toISOString());
  });

  test.prop([durationInput])("should read the ISO text of any input back", (input) => {
    const value = yuga.duration(input);

    fc.pre(value.isValid());

    const back = yuga.duration(value.toISOString());

    expect(back.toISOString()).toBe(value.toISOString());
    expect(Math.abs(back.asMilliseconds() - value.asMilliseconds())).toBeLessThanOrEqual(1);
  });

  // NOTE: `1.005 * 1000` is `1004.9999999999999`, a fraction read or given is snapped back.
  it("should read the ISO text of every whole number of milliseconds back exactly", () => {
    const sizes = [1, 1e3, 6e4, 36e5, 864e5] as const;
    const names = ["ms", "s", "m", "h", "d"] as const;
    const wrong: (number | string)[] = [];

    for (let index = 0; index < 100_000; index++) {
      // NOTE: Every one up to 20 seconds, then spread up to years, one in three negative.
      const size = index < 20_000 ? index : (index * 7_368_787) % 4e10;
      const ms = index % 3 ? size : -size;
      const text = yuga.duration(ms).toISOString();
      const unit = index % names.length;
      // NOTE: The same length as a number of another unit, and as seconds with a fraction of text.
      const found = [
        yuga.duration(text).asMilliseconds(),
        yuga.duration(ms / sizes[unit]!, names[unit]).asMilliseconds(),
        yuga.duration({ seconds: ms / 1e3 }).asMilliseconds(),
        yuga.duration(`PT${ms / 1e3}S`).asMilliseconds(),
      ];

      if (found.some((value) => value !== ms)) wrong.push(ms);
    }

    expect(wrong.slice(0, 10)).toEqual([]);
  });

  it("should add a fraction of a second of text to an instance without losing a millisecond", () => {
    const start = yuga(0);

    expect([
      read(start.add(yuga.duration("PT1.005S"))).valueOf(),
      read(start.subtract(yuga.duration("PT1.005S"))).valueOf(),
      read(start.add(yuga.duration(1.005, "seconds"))).valueOf(),
      yuga.duration("PT1.005S").milliseconds,
    ]).toEqual([1005, -1005, 1005, 5]);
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

const carried = (ms: number) => {
  const one = yuga.duration(ms).toTemporal()!;

  return [one.days, one.hours, one.minutes, one.seconds, one.milliseconds].join(",");
};

const isoOf = (input: Record<string, number | string>) =>
  yuga.duration(input).toTemporal()?.toString();

describe("duration toTemporal", () => {
  it("Should have the parts of the duration", () => {
    expect(yuga.duration({ years: 1, days: 2, hours: 3 }).toTemporal()!.toString()).toBe(
      "P1Y2DT3H"
    );
    expect(yuga.duration({ weeks: 2 }).toTemporal()!.weeks).toBe(2);
    expect(yuga.duration("P1Y2M3W4DT5H6M7S").toTemporal()!.toString()).toBe("P1Y2M3W4DT5H6M7S");
  });

  it("Should keep numbers balanced, positive or negative", () => {
    expect(yuga.duration(90_061_001).toTemporal()!.toString()).toBe("P1DT1H1M1.001S");
    expect(yuga.duration(-90_061_001).toTemporal()!.toString()).toBe("-P1DT1H1M1.001S");
    expect(yuga.duration(1, "month").toTemporal()!.toString()).toBe("P1M");
  });

  it("Should read a fraction of a nanosecond as the nearest whole one", () => {
    const one = yuga.duration(27_901.329_999_999_998);

    expect([one.milliseconds, one.microseconds, one.nanoseconds]).toEqual([901, 330, 0]);
  });

  it("Should carry the sub-millisecond parts in whole nanoseconds", () => {
    const samples: [number, string][] = [
      [8_572_678.37, "PT2H22M52.67837S"],
      [1.001, "PT0.001001S"],
      [0.29, "PT0.00029S"],
      [-8_572_678.37, "-PT2H22M52.67837S"],
      [4.35, "PT0.00435S"],
    ];

    for (const [ms, iso] of samples) expect(yuga.duration(ms).toTemporal()!.toString()).toBe(iso);

    const one = yuga.duration(8_572_678.37).toTemporal()!;

    expect([one.milliseconds, one.microseconds, one.nanoseconds]).toEqual([678, 370, 0]);
  });

  it("Should carry a rounded fraction of an object's parts", () => {
    expect(isoOf({ milliseconds: 1569.9999996 })).toBe("PT1.57S");
    expect(isoOf({ milliseconds: -1569.9999996 })).toBe("-PT1.57S");
    expect(isoOf({ hours: 11, milliseconds: 1869.9999999 })).toBe("PT11H1.87S");
    expect(isoOf({ hours: 23, minutes: 59, seconds: 59, milliseconds: 999.9999999 })).toBe("P1D");
    expect(isoOf({ hours: -23, minutes: -59, seconds: -59, milliseconds: -999.9999999 })).toBe(
      "-P1D"
    );
    expect(isoOf({ hours: "23", minutes: 59, seconds: 59, milliseconds: 999.9999999 })).toBe("P1D");
  });

  it("Should carry a rounded fraction up the parts it fills", () => {
    expect(carried(7999.9999999)).toBe("0,0,0,8,0");
    expect(carried(-4999.9999999)).toBe("0,0,0,-5,0");
    expect(carried(59_999.9999996)).toBe("0,0,1,0,0");
    expect(carried(999.9999996)).toBe("0,0,0,1,0");
    expect(carried(86_399_999.9999996)).toBe("1,0,0,0,0");
    expect(yuga.duration({ minutes: 90, milliseconds: 999.9999999 }).toTemporal()!.toString()).toBe(
      "PT90M1S"
    );
  });

  it("Should never leave a field of 1000 or more below the milliseconds", () => {
    for (let index = 0; index < 20_000; index++) {
      const ms =
        index * 7919 +
        (index % 997) / 1e3 +
        (index % 13) / 100 +
        (index % 2 ? 0.9999999 : 0.9999996);
      const one = yuga.duration(ms).toTemporal()!;

      expect(Math.abs(one.microseconds)).toBeLessThan(1000);
      expect(Math.abs(one.nanoseconds)).toBeLessThan(1000);
      expect(Math.abs(one.milliseconds)).toBeLessThan(1000);
    }
  });

  it("Should spill fractions of the time parts into smaller parts", () => {
    const temporal = yuga.duration({ hours: 1.5, seconds: 0.25 }).toTemporal()!;

    expect(temporal.hours).toBe(1);
    expect(temporal.minutes).toBe(30);
    expect(temporal.milliseconds).toBe(250);
    expect(yuga.duration(1.5).toTemporal()!.microseconds).toBe(500);
  });

  it("Should round trip a Temporal.Duration", () => {
    const original = Temporal.Duration.from({ days: 3, hours: 5, milliseconds: 20 });

    expect(Temporal.Duration.compare(yuga.duration(original).toTemporal()!, original)).toBe(0);
  });

  // NOTE: A string part was concatenated with the spill (`{ hours: "1" }` was `PT10H`).
  it("Should read string parts as numbers", () => {
    expect(
      yd(<never>{ hours: "1", minutes: "30" })
        .toTemporal()!
        .toString()
    ).toBe("PT1H30M");
    expect(
      yd(<never>{ seconds: "1.5" })
        .toTemporal()!
        .toString()
    ).toBe("PT1.5S");
  });

  it("Should be null for fractions Temporal can't hold", () => {
    expect(yuga.duration({ days: 1.5 }).toTemporal()).toBeNull();
    expect(yuga.duration({ days: 1, hours: -1 }).toTemporal()).toBeNull();
    expect(yuga.duration(1e21).toTemporal()).toBeNull();
    expect(yuga.duration("nonsense").toTemporal()).toBeNull();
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
    expect(yuga.duration(50, "minutes").humanize()).toBe("an hour");
    expect(
      withThresholds({ thresholds: [...thresholds] }, (custom) =>
        custom.duration(50, "minutes").humanize()
      )
    ).toBe("50 minutes");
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
  it.each(["auto", "never"] as const)(
    "Should write the counts of the word packs with numeric %s",
    async (numeric) => {
      const humanize = async (tag: string, iso: string) =>
        read(
          (await packed(<yugaType.Factory<"duration" | "locales">>(<object>yuga), tag)).duration(
            iso
          )
        )
          .locale(tag)
          .humanize({ withSuffix: true, numeric });

      expect(await humanize("zh-TW", "P3D")).toBe("3 天後");
      // cspell:disable-next-line
      expect(await humanize("he", "P3D")).toBe("בעוד 3 ימים");
      expect(await humanize("nb", "P3D")).toBe("om 3 døgn");
    }
  );

  // NOTE: Chromium builds ship without Hausa's data, its text is English's.
  it
    .skipIf(!Intl.RelativeTimeFormat.supportedLocalesOf("ha").length)
    .each(["auto", "never"] as const)(
    "Should write Hausa's unit before the number without a suffix, numeric %s",
    (numeric) => {
      const days = valid(yuga.with(locales)).duration("P14D").locale("ha");

      // cspell:disable
      expect(days.humanize({ round: false, numeric })).toBe("ranaku 14");
      expect(days.humanize({ round: false, numeric, withSuffix: true })).toBe(
        new Intl.RelativeTimeFormat("ha", { numeric: "auto" }).format(14, "day")
      );
      // cspell:enable
    }
  );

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

    expect(one.localeName).toBe("en");
    expect(french.localeName).toBe("fr");
    expect(french).not.toBe(one);
    expect(french.asMinutes()).toBe(5);
    expect(one.clone().localeName).toBe("en");
    expect(french.clone().localeName).toBe("fr");
    expect(french.add(1, "minute").localeName).toBe("fr");
  });

  it("Should keep every part on clone, locale and a copy of another factory (#794)", async () => {
    const french = await yuga.locale("fr");

    for (const text of [
      "PT24H",
      "PT36H",
      "P45D",
      "PT90M",
      "-PT90M",
      "-P1DT48H",
      "PT1.5H",
      "P1.5Y2.5W",
      "PT90.0000000015S",
      "P1W400D",
      "PT3600000000.000000001S",
    ]) {
      const one = read(yuga.duration(text));
      const parts = (of: typeof one) => [
        text,
        of.toISOString(),
        of.valueOf(),
        of.format("Y M D H m s"),
        ...(<const>["y", "M", "d", "h", "m", "s", "ms", "us", "ns"]).map((unit) => of.get(unit)),
        of.toTemporal()?.toString(),
      ];

      for (const copy of [
        one.clone(),
        one.locale("fr"),
        one.locale("fr").locale("en"),
        yuga.duration(one),
        french.duration(one),
        read(french.duration(text)),
        read(french.duration(text)).clone(),
      ])
        expect(parts(copy)).toEqual(parts(one));

      // NOTE: Temporal takes no fraction of its own.
      expect([text, one.locale("fr").toTemporal()?.toString()]).toEqual([
        text,
        text.includes(".") ? one.toTemporal()?.toString() : Temporal.Duration.from(text).toString(),
      ]);
    }

    expect(read(yuga.duration("PT24H")).locale("fr").hours).toBe(24);
    expect(read(yuga.duration("PT90M")).locale("fr").minutes).toBe(90);
  });

  it("Should keep an invalid duration's reason on clone and locale", () => {
    for (const value of ["?", NaN]) {
      const one = <yugaType.Duration<"duration">>(<object>yuga.duration(<never>value));

      for (const copy of [one.clone(), one.locale("fr")]) {
        expect(copy.isValid()).toBe(false);
        expect(reasonOf(copy)).toBe(reasonOf(one));
      }
    }
  });

  it("Should keep the factory's locale for its durations", async () => {
    const german = await yuga.locale("de");

    expect(german.duration(1).localeName).toBe("de");
    expect(yuga.duration(1).localeName).toBe("en");
  });
});

/**
 * Whether the system's time zone has no transition within a day of any of the instants.
 */
const noTransition = (...epochs: number[]) => {
  const first = Math.min(...epochs) - 864e5;
  const next = Temporal.Instant.fromEpochMilliseconds(first)
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .getTimeZoneTransition("next");

  return !next || next.epochMilliseconds > Math.max(...epochs) + 864e5;
};

/**
 * An instant in a time zone, Temporal's.
 */
const zoned = (epoch: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);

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
        // NOTE: Day.js clamps after the years and again after the months (tested below).
        const parts = yuga.duration(input);
        if (base.startsWith("2020-02-29") && parts.years && parts.months) continue;

        const one = yuga(base);
        const other = dayjs(base);

        // NOTE: A date on the way of a DST change of New York (2024-03-10, 2024-11-03): the system's
        // zone is Temporal's to say, not Day.js's (it adds each part, and reads a repeated hour once).
        const crosses =
          (base === "2024-03-09T12:00:00" &&
            (input === "PT36H" ||
              (typeof input === "object" && input["days"] === 40 && input["hours"] === 30))) ||
          (base === "2024-11-02T01:30:00" && typeof input === "object" && input["days"] === 1);
        // NOTE: The epoch from Temporal, or the formatted time from Day.js.
        const expected = (sign: 1 | -1) => {
          if (!crosses) {
            const day = sign === 1 ? other.add(dj(input)) : other.subtract(dj(input));

            return day.format("YYYY-MM-DDTHH:mm:ss.SSS Z");
          }

          const start = Temporal.PlainDateTime.from(base).toZonedDateTime(
            Temporal.Now.timeZoneId()
          );
          const span = Temporal.Duration.from(input);

          return (sign === 1 ? start.add(span) : start.subtract(span)).epochMilliseconds;
        };
        const view = (date: yugaType.Yuga<"format">) =>
          crosses ? +date : date.format("YYYY-MM-DDTHH:mm:ss.SSS Z");

        expect(view(read(one.add(yuga.duration(input))))).toBe(expected(1));
        expect(view(read(one.subtract(yuga.duration(input))))).toBe(expected(-1));
      }
    });
  }

  // NOTE: Spans of a few months (no years, Day.js clamps the end of a month after them too, tested
  // below) where the system's time zone has no transition: Day.js's parts one at a time are the
  // same as one resolve there.
  test.prop(
    [
      fc.record({
        months: fc.integer({ min: -3, max: 3 }),
        weeks: fc.integer({ min: -4, max: 4 }),
        days: fc.integer({ min: -40, max: 40 }),
        hours: fc.integer({ min: -48, max: 48 }),
        minutes: fc.integer({ min: -90, max: 90 }),
      }),
      wallClock({ minYear: 2010, maxYear: 2029, maxDay: 28 }),
    ],
    { numRuns: 300 }
  )("Should match Day.js for a duration without a DST transition", (input, wall) => {
    const [year, month, day, hour, minute] = wall;
    const base = new Temporal.PlainDateTime(year, month + 1, day, hour, minute).toString();
    // NOTE: Day.js drops the weeks of a duration (tested below), they're days here.
    const days = { ...input, weeks: 0, days: input.days + input.weeks * 7 };
    const added = dayjs(base).add(dj(days));
    const subtracted = dayjs(base).subtract(dj(days));

    // NOTE: And none on the way: the months move first, through the 1st of the month (Day.js sets
    // the month there), the days after them.
    const steps = [
      dayjs(base),
      dayjs(base).add(input.months, "M"),
      dayjs(base).subtract(input.months, "M"),
      added,
      subtracted,
    ];

    fc.pre(noTransition(...steps.flatMap((step) => [+step, +step.startOf("M")])));

    expect(read(yuga(base).add(yuga.duration(days))).format()).toBe(added.format());
    expect(read(yuga(base).subtract(yuga.duration(days))).format()).toBe(subtracted.format());
  });

  // NOTE: Days up to the 28th and half past the hour, the same wall clock in every month. Day.js
  // adds the parts one at a time, a date on the way whose time a DST gap skips moves its wall clock
  // for the parts after it (see below). yugajs resolves the wall clock once at the new date
  // (Temporal's `add`): the oracle moves the plain date with Temporal, reads the wall clock of the
  // instance (a base in a DST gap is read later, Dublin's 01:30 on 2010-03-28 is 02:30), resolves
  // it at the new date in the system's time zone, then adds the time.
  test.prop([durationObject, wallClock({ minYear: 2010, maxYear: 2029, maxDay: 28 })], {
    numRuns: 300,
  })("Should move the date as Temporal, the wall clock read once", (input, wall) => {
    const [year, month, day, hour] = wall;
    const zone = Temporal.Now.timeZoneId();
    // NOTE: "2024-05-15T10:30:00".
    const base = new Temporal.PlainDateTime(year, month + 1, day, hour, 30);
    const { hours = 0, minutes = 0, seconds = 0, years = 0, months = 0, days = 0 } = input;
    const time = (hours * 3600 + minutes * 60 + seconds) * 1000;
    const clock = base.toZonedDateTime(zone).toPlainTime();
    // NOTE: A duration here can mix signs ({ years: 1, months: -5, days: 3 }) where Temporal's can't:
    // years and months are summed into months (the day is at most the 28th, so no month clamps the
    // day and it's the same as moving them one after the other), then the days, Temporal's order.
    // The time is signed milliseconds.
    const at = (sign: 1 | -1) =>
      base
        .toPlainDate()
        .add({ months: sign * (years * 12 + months) })
        .add({ days: sign * days })
        .toPlainDateTime(clock)
        .toZonedDateTime(zone);

    expect(+read(yuga(base.toString()).add(yuga.duration(input)))).toBe(
      at(1).add({ milliseconds: time }).epochMilliseconds
    );
    expect(+read(yuga(base.toString()).subtract(yuga.duration(input)))).toBe(
      at(-1).subtract({ milliseconds: time }).epochMilliseconds
    );
  });

  it("Should resolve the wall clock once, at the new date, as Temporal", () => {
    // NOTE: Santiago skipped 1973-09-30 00:00 (to 01:00), on the way from 1971-01-30 to 1973-10-28.
    const zone = "America/Santiago";
    const start = yuga.tz("1971-01-30T00:00", zone);
    const parts = { years: 2, months: 8, days: 28 };

    expect(read(start.add(yuga.duration(parts))).format()).toBe("1973-10-28T00:00:00-03:00");
    expect(+read(start.add(yuga.duration(parts)))).toBe(
      Temporal.ZonedDateTime.from("1971-01-30T00:00[America/Santiago]").add(parts).epochMilliseconds
    );
    // NOTE: Adding each part, 1973-09-30 00:00 is 01:00, and so is the 28th.
    expect(start.add(2, "y").add(8, "M").add(28, "d").format()).toBe("1973-10-28T01:00:00-03:00");
    // NOTE: A new date the gap skips moves forward, the same as Temporal.
    expect(read(start.add(yuga.duration({ years: 2, months: 8 }))).format()).toBe(
      "1973-09-30T01:00:00-03:00"
    );
    // NOTE: Back from the 28th: 1971-02-28 less 28 days (Temporal's order, the largest part first).
    expect(read(yuga.tz("1973-10-28T00:00", zone).subtract(yuga.duration(parts))).format()).toBe(
      Temporal.ZonedDateTime.from("1973-10-28T00:00[America/Santiago]")
        .subtract(parts)
        .toString({ timeZoneName: "never" })
    );
  });

  it("Should stay valid near the ends of the range, where the wall clock in UTC isn't", () => {
    // NOTE: Tokyo's wall clock of the last instant is 9 hours past the range, New York's of the
    // first one 5 hours before it.
    const last = yuga(8.64e15).tz("Asia/Tokyo");
    const first = yuga(-8.64e15).tz("America/New_York");

    expect(+read(last.subtract(yuga.duration({ years: 1, days: 1 })))).toBe(
      zoned(8.64e15, "Asia/Tokyo").subtract({ years: 1, days: 1 }).epochMilliseconds
    );
    expect(+read(first.add(yuga.duration({ months: 1, days: 1 })))).toBe(
      zoned(-8.64e15, "America/New_York").add({ months: 1, days: 1 }).epochMilliseconds
    );
    expect(+read(first.add(yuga.duration({ years: 1, months: 1, days: 1 })))).toBe(
      zoned(-8.64e15, "America/New_York").add({ years: 1, months: 1, days: 1 }).epochMilliseconds
    );
  });

  it("Should move the years and months of another calendar's date in that calendar, as Temporal", () => {
    // NOTE: Hebrew months (a leap year has 13), and the end of a Japanese month clamped once.
    const calendars = [
      ["hebrew", "2024-05-15T10:00", { years: 1, months: 2, days: 3 }],
      ["hebrew", "2024-02-09T10:00", { years: 1, months: 1 }],
      ["japanese", "2024-01-31T10:00", { years: 1, months: 1, days: 1 }],
      ["islamic-umalqura", "2024-05-15T10:00", { years: -1, months: -5, days: -2 }],
    ] as const;

    for (const [id, base, parts] of calendars) {
      const date = yuga.tz(base, "UTC").chronology(id);

      expect([id, base, +read(date.add(yuga.duration(parts)))]).toEqual([
        id,
        base,
        Temporal.ZonedDateTime.from(`${base}[UTC][u-ca=${id}]`).add(parts).epochMilliseconds,
      ]);
    }
  });

  it("Should clamp the end of a month once, after the years and the months, as Temporal", () => {
    const clamps: [string, Input, string][] = [
      ["1976-02-29", { years: -5, months: -1 }, "1971-01-29"],
      ["2020-02-29", { years: 1, months: 1 }, "2021-03-29"],
      ["2020-02-29", { years: 1, months: 14, days: 40 }, "2022-06-08"],
      ["2024-01-31", { years: 1, months: 1 }, "2025-02-28"],
      ["2020-02-29", { years: 1 }, "2021-02-28"],
    ];

    for (const [base, input, expected] of clamps) {
      expect([
        base,
        input,
        read(yuga.utc(base).add(yuga.duration(input))).format("YYYY-MM-DD"),
      ]).toEqual([base, input, expected]);
    }

    expect(
      read(
        yuga.utc("1976-02-29T10:20:30").subtract(yuga.duration({ years: 5, months: 1 }))
      ).format()
    ).toBe("1971-01-29T10:20:30Z");
  });

  // NOTE: Temporal needs every part with the same sign.
  test.prop(
    [
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
      fc.boolean(),
      fc.record({
        years: fc.nat(60),
        months: fc.nat(40),
        weeks: fc.nat(10),
        days: fc.nat(60),
        hours: fc.nat(48),
        minutes: fc.nat(120),
      }),
    ],
    { numRuns: 500 }
  )("Should add any duration the way Temporal does in UTC", (epoch, negative, parts) => {
    const sign = negative ? -1 : 1;
    const input = Object.fromEntries(
      Object.entries(parts).map(([key, value]) => [key, value * sign + 0])
    );
    const expected = Temporal.Instant.fromEpochMilliseconds(epoch)
      .toZonedDateTimeISO("UTC")
      .add(input).epochMilliseconds;

    expect(+read(yuga.utc(epoch).add(yuga.duration(input)))).toBe(expected);
  });

  it("Should be immutable and keep the zone and locale", () => {
    const base = yuga.tz("2024-03-09T12:00:00", "Europe/Paris").locale("fr");
    const result = read(base.add(yuga.duration({ days: 1 })));

    expect(result.localeName).toBe("fr");
    expect(result.timeZoneId).toBe("Europe/Paris");
    expect(base.format("YYYY-MM-DD")).toBe("2024-03-09");
  });

  it("Should keep the wall clock for days across DST", () => {
    // NOTE: New York's DST started on 2024-03-10.
    const base = yuga.tz("2024-03-09T12:00:00", "America/New_York");

    expect(read(base.add(yuga.duration({ days: 1 }))).format("HH:mm")).toBe("12:00");
    expect(read(base.add(yuga.duration({ hours: 24 }))).format("HH:mm")).toBe("13:00");
  });

  // NOTE: The documented bug fix: Day.js's `add(duration({ weeks: 1 }))` adds nothing.
  it("Should add the weeks of a duration", () => {
    const base = "2024-01-01T00:00:00";

    expect(
      dayjs(base)
        .add(dj({ weeks: 1 }))
        .format("YYYY-MM-DD")
    ).toBe("2024-01-01");
    expect(read(yuga(base).add(yuga.duration({ weeks: 1 }))).format("YYYY-MM-DD")).toBe(
      "2024-01-08"
    );
    expect(read(yuga(base).add(yuga.duration("P2W"))).format("YYYY-MM-DD")).toBe("2024-01-15");
    expect(
      read(yuga(base).subtract(yuga.duration({ weeks: 1, days: 1 }))).format("YYYY-MM-DD")
    ).toBe("2023-12-24");
    // NOTE: The weeks of a duration made of days aren't added twice.
    expect(read(yuga(base).add(yuga.duration({ days: 10 }))).format("YYYY-MM-DD")).toBe(
      "2024-01-11"
    );
    expect(read(yuga(base).add(yuga.duration(14, "days"))).format("YYYY-MM-DD")).toBe("2024-01-15");
  });

  // NOTE: Day.js adds the seconds and then the total's milliseconds, `{ seconds: 0.5 }` is a second
  // there and `{ milliseconds: 2500 }` is 500 ms.
  it("Should add every part once", () => {
    const base = yuga("2024-01-01T00:00:00");

    expect(read(base.add(yuga.duration({ milliseconds: 2500 }))).format("ss.SSS")).toBe("02.500");
    expect(read(base.add(yuga.duration({ seconds: 0.5 }))).format("ss.SSS")).toBe("00.500");
    expect(read(base.add(yuga.duration({ seconds: 1, milliseconds: 1500 }))).format("ss.SSS")).toBe(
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
    expect(read(yuga("invalid").add(yuga.duration(1000))).isValid()).toBe(false);
  });
});

// NOTE: Duration inputs of every invalid kind of the declared types.
const badInputs = [
  0n,
  10n ** 30n,
  undefined,
  NaN,
  Infinity,
  -Infinity,
  1e21,
  8.64e15,
  -8.64e15,
  "x".repeat(1e6),
  "P".repeat(1e5),
  {},
  { hours: NaN },
  yuga.duration(1, "hour"),
  yuga.duration(NaN),
];

// NOTE: Strings (a unit, a locale, a template) of every invalid kind.
const badStrings = ["", "x", "bogus", "x".repeat(1e6), "P".repeat(1e5), "en-", "\0"];

type BadInput = (typeof badInputs)[number];

/**
 * Every way a duration input reaches a method of a duration (or `yuga.duration`).
 */
const inputCallsOf = (
  subject: Exclude<ReturnType<typeof yuga.duration>, yugaType.InvalidBrand>
): ((value: BadInput) => void)[] => [
  (value) => yuga.duration(<never>value),
  (value) => yuga.duration(<never>value, "day"),
  (value) => subject.add(<never>value),
  (value) => subject.add(<never>value, "hour"),
  (value) => subject.subtract(<never>value, "hour"),
];

/**
 * Every way a string reaches a method of a duration (or `yuga.duration`).
 */
const stringCallsOf = (
  subject: Exclude<ReturnType<typeof yuga.duration>, yugaType.InvalidBrand>
): ((value: BadInput) => void)[] => [
  (value) => yuga.duration(1, <never>value),
  (value) => yuga.duration("2020-01-01", <never>value),
  (value) => subject.add(1, <never>value),
  (value) => subject.as(<never>value),
  (value) => subject.get(<never>value),
  (value) => subject.locale(<never>value),
  (value) => subject.format(<never>value),
];

const callsOf = (
  subject: Exclude<ReturnType<typeof yuga.duration>, yugaType.InvalidBrand>
): ((value: BadInput) => void)[] => [...inputCallsOf(subject), ...stringCallsOf(subject)];

/**
 * The methods of a duration that take no argument, and `add` of it to a date.
 */
const readsOf = (
  subject: Exclude<ReturnType<typeof yuga.duration>, yugaType.InvalidBrand>
): (() => void)[] => [
  () => subject.toTemporal(),
  () => subject.toISOString(),
  () => subject.toJSON(),
  () => read(yuga().add(subject)),
];

describe("duration never throws", () => {
  const subjects = [yuga.duration(5_400_000), yuga.duration(NaN), yuga.duration(1e21)];
  const [base] = subjects;

  // NOTE: One test per argument. Measuring them all takes up to 5 seconds on CI, so each has 20: what
  // is slow fails by its ratio, not by the timeout. No call throws (`checkRatio`
  // runs each one) or takes much longer than every
  // call with an ordinary argument (`1`) on an ordinary duration (90 minutes): a loop as long as the
  // argument or the duration (1e21) takes many times as long. A long string is compared with itself
  // on the ordinary duration (its length is `linear in the length` below).
  it.each(
    [
      ...badInputs.map((value) => ["input", value, inputCallsOf] as const),
      ...badStrings.map((value) => ["string", value, stringCallsOf] as const),
    ].map((item, index) => ({ index, item }))
  )(
    "Should not throw, or take long, for any argument of any method ($index)",
    ({ item: [kind, value, of] }) => {
      const ordinary =
        typeof value === "string" && value.length > 1000 ? value : kind === "input" ? 1 : "hour";
      const runs = [
        ...subjects.flatMap((subject) => of(subject).map((call) => () => call(value))),
        ...subjects.slice(1).flatMap(readsOf),
      ];

      checkRatio(
        runs,
        () => {
          for (const call of of(base!)) call(ordinary);
          for (const one of readsOf(base!)) one();
        },
        5
      );
    },
    20_000
  );

  // NOTE: One test per call, each in the default timeout.
  it.each(callsOf(yuga.duration(5_400_000)).map((call, index) => [index, call] as const))(
    "Should take time linear in the length of a string argument (call %i)",
    (_, call) => {
      // NOTE: A string 8 times as long takes 8 times as long, a scan from each character 64.
      for (const unit of ["x", "P", "1"])
        checkRatio(
          (index) => call(unit.repeat(8e3) + index),
          (index) => call(unit.repeat(1e3) + index),
          24
        );
    }
  );

  it("Should be an invalid duration for an empty unit", () => {
    for (const one of [yuga.duration(1, <never>""), yuga.duration(1, "hour").add(1, <never>"")]) {
      expect(one.valueOf()).toBeNaN();
      expect(one.toJSON()).toBeNull();
    }
  });

  it("Should read a bigint as its number", () => {
    expect(yuga.duration(<never>5n).valueOf()).toBe(5);
    expect(yuga.duration(<never>2n, "hour").as("hours")).toBe(2);
    expect(yuga.duration(<never>{ hours: 2n }).as("hours")).toBe(2);
    expect(
      yuga
        .duration(1, "hour")
        .add(<never>1n, "hour")
        .as("hours")
    ).toBe(2);
  });

  it("Should be NaN or invalid for an unknown unit", () => {
    const one = yuga.duration(1, "hour");

    expect(yuga.duration(1, <never>"bogus").valueOf()).toBeNaN();
    expect(one.as(<never>"bogus")).toBeNaN();
    expect(one.get(<never>"bogus")).toBeNaN();
    expect(one.add(1, <never>"bogus").valueOf()).toBeNaN();
    expect(one.subtract(1, <never>"bogus").valueOf()).toBeNaN();
    // NOTE: An ISO week is a week.
    expect(yuga.duration(1, "isoWeek").as("days")).toBe(7);
    expect(one.add(1, "isoWeeks").as("hours")).toBe(169);
  });

  it("Should humanize an invalid or a huge duration", () => {
    expect(yuga.duration(NaN).humanize()).toBe("Invalid Date");
    expect(yuga.duration(Infinity).humanize()).toBe("Invalid Date");
    expect(typeof yuga.duration(1e21).humanize(true)).toBe("string");
  });
});

describe.runIf(inspect)("inspect", () => {
  it.each([
    [() => yuga.duration({ hours: 1, minutes: 30 }), "Duration<PT1H30M>"],
    [() => yuga.duration(-90, "minutes"), "Duration<-PT1H30M>"],
    [() => yuga.duration(1500), "Duration<PT1.5S>"],
    [() => yuga.duration("P1Y2M3W"), "Duration<P1Y2M21D>"],
    [() => yuga.duration(0), "Duration<P0D>"],
    // NOTE: Its `toISOString` is "P0D" (Day.js's), inspecting tells it from an empty one.
    [() => yuga.duration(1, <never>"bogus"), "Duration<Invalid Duration>"],
    [() => yuga.duration(NaN), "Duration<Invalid Duration>"],
    // NOTE: Invalid for `humanize` too, its `toISOString` is "PInfinityY".
    [() => yuga.duration(Infinity), "Duration<Invalid Duration>"],
    [() => yuga.duration(-Infinity, "days"), "Duration<Invalid Duration>"],
  ])("should inspect %s as %s", (create, expected) => {
    expect(inspect!(create())).toBe(expected);
  });

  it("should inspect in English whatever the locale, and nested", () => {
    expect(inspect!(yuga.duration(5000).locale("fr"))).toBe("Duration<PT5S>");
    expect(inspect!({ wait: yuga.duration(5000) })).toBe("{ wait: Duration<PT5S> }");
  });
});

const humanizeWith = (d: string) =>
  withThresholds({ thresholds: [{ l: "dd", d: <yugaType.Unit>d }] }, (custom) =>
    custom.duration(21, "days").humanize()
  );

describe("duration humanize thresholds name their unit in any spelling", () => {
  it.each([
    ["day", ["day", "days", "d"]],
    ["week", ["week", "weeks", "w"]],
  ] as const)("Should read every spelling of %s like its long singular name", (name, spellings) => {
    const expected = humanizeWith(name);
    expect(expected).toBe(name === "day" ? "21 days" : "3 days");
    for (const spelling of spellings) {
      expect(humanizeWith(spelling)).toBe(expected);
    }
  });

  it("Should read a week and a millisecond threshold", () => {
    expect(humanizeWith("week")).toBe("3 days");
    expect(
      withThresholds(
        {
          thresholds: [
            { l: "ss", r: 0.5, d: "millisecond" },
            { l: "s", d: "second" },
          ],
        },
        (custom) => custom.duration(0).humanize()
      )
    ).toBe("0 seconds");
  });
});

const totalMs = (parts: Record<string, number>) =>
  yuga.duration(parts).toTemporal()!.total({ unit: "milliseconds", relativeTo: "2024-01-01" });

const temporalParts = (input: Record<string, number>) => {
  const { days, hours, minutes, seconds, milliseconds } = yuga.duration(input).toTemporal()!;

  return { days, hours, minutes, seconds, milliseconds };
};

describe("duration mutation gaps", () => {
  it("Should format SSS with milliseconds", () => {
    expect(yuga.duration(1234).format("SSS")).toBe("234");
  });

  it("Should parse ISO strings strictly and with signs on every part", () => {
    expect(yuga.duration("xP1D").asMilliseconds()).toBeNaN();
    expect(yuga.duration("P10Y").years).toBe(10);
    expect(yuga.duration("P-1Y-1W-1DT-1H-1M-1S").toISOString()).toBe("-P1Y8DT1H1M1S");
  });

  it("Should print seconds with more than 3 decimals and the sign of a single part", () => {
    expect(yuga.duration({ seconds: 1.0005 }).toISOString()).toBe("PT1.0005S");
    expect(yuga.duration({ years: -1 }).toISOString()).toBe("-P1Y");
    expect(yuga.duration({ months: -1 }).toISOString()).toBe("-P1M");
    expect(yuga.duration({ minutes: -1 }).toISOString()).toBe("-PT1M");
    expect(yuga.duration({ seconds: -1 }).toISOString()).toBe("-PT1S");
  });

  it("Should give the suffix of a duration under a second without rounding", () => {
    expect(yuga.duration(-500).humanize({ round: false, withSuffix: true })).toBe(
      "a few seconds ago"
    );
    expect(yuga.duration(0).humanize({ round: false, withSuffix: true })).toBe("a few seconds ago");
  });

  it("Should round nanoseconds in toTemporal and read them from a Temporal.Duration", () => {
    expect(yuga.duration({ milliseconds: 0.0000016 }).toTemporal()!.nanoseconds).toBe(2);
    expect(yuga.duration(Temporal.Duration.from({ nanoseconds: 2e6 })).asMilliseconds()).toBe(2);
  });

  it("Should be invalid for an object with an unknown key", () => {
    expect(yuga.duration({ bogus: 1, hours: 1 } as never).asMilliseconds()).toBeNaN();
  });

  it("Should fall back to 0 for an undefined part", () => {
    expect(yuga.duration({ hours: undefined, minutes: 5 }).format("H:m")).toBe("0:5");
  });

  it("Should format with the default for a template that isn't a non-empty string", () => {
    for (const template of ["", undefined]) {
      expect(yuga.duration(5000).format(<never>template)).toBe("0000-00-00T00:00:05");
    }
  });

  it("Should give the invalid text for an invalid duration, rounded or not", () => {
    const invalid = yuga.duration(NaN);

    expect(invalid.humanize({ round: false })).toBe(invalid.humanize());
    expect(invalid.humanize({ round: false, withSuffix: true })).toBe(invalid.humanize(true));
  });

  it("Should not read milliseconds that fill the rounding as a carry", () => {
    // NOTE: The seconds' fraction rounds to 1000 milliseconds, nothing to carry up.
    expect(yuga.duration({ seconds: 0.9999999996 }).toTemporal()!.total("seconds")).toBeCloseTo(
      1,
      9
    );
  });

  it("Should stop a carry at a part given past its size", () => {
    expect(totalMs({ seconds: -61, milliseconds: 999.9999999 })).toBeCloseTo(-60000, 3);
  });

  it("Should carry a rounded fraction up through the parts and into the days", () => {
    const zero = { days: 0, hours: 0, minutes: 0, seconds: 0, milliseconds: 0 };

    expect(
      temporalParts({ hours: 23, minutes: 59, seconds: 59, milliseconds: 999.9999999 })
    ).toEqual({
      ...zero,
      days: 1,
    });
    expect(
      temporalParts({ days: 2, hours: 23, minutes: 59, seconds: 59, milliseconds: 999.9999999 })
    ).toEqual({ ...zero, days: 3 });
    expect(
      temporalParts({ hours: 5, minutes: 59, seconds: 59, milliseconds: 999.9999999 })
    ).toEqual({
      ...zero,
      hours: 6,
    });
    expect(temporalParts({ hours: 5, milliseconds: 999.9999999 })).toEqual({
      ...zero,
      hours: 5,
      seconds: 1,
    });
    expect(
      temporalParts({ hours: -25, minutes: 59, seconds: 59, milliseconds: 999.9999999 })
    ).toEqual({
      ...zero,
      hours: -24,
    });
  });

  it("Should clamp a date of another calendar once, in any zone", () => {
    const parts = { years: 1, months: 1, days: 1 };

    for (const [base, zone] of [
      ["2024-02-29T10:00", "UTC"],
      ["2024-02-29T01:00", "Pacific/Auckland"],
      ["2024-02-29T23:00", "America/Los_Angeles"],
    ] as const) {
      expect([
        base,
        zone,
        +read(yuga.tz(base, zone).chronology("japanese").add(yuga.duration(parts))),
      ]).toEqual([
        base,
        zone,
        Temporal.ZonedDateTime.from(`${base}[${zone}][u-ca=japanese]`).add(parts).epochMilliseconds,
      ]);
    }
  });
});

describe("duration isolation between factories", () => {
  it("gives each factory its own durations, still durations to every factory", () => {
    const first = valid(core.with([duration, <never>undefined]));
    const second = valid(core.with([duration, <never>undefined]));
    const made = first.duration(90_000);

    expect(second.isDuration(made)).toBe(true);
    expect(first.isDuration(second.duration(1))).toBe(true);
    expect(made.add(1_000).asMilliseconds()).toBe(91_000);
    expect(made.subtract(1_000).locale("fr").asMilliseconds()).toBe(89_000);
    expect(made.clone().asMilliseconds()).toBe(90_000);
  });

  it("does not move what one factory adds to its durations to another", () => {
    const first = valid(core.with(duration, chronology));
    const second = valid(core.with(duration, relativeTime));

    (<Record<string, () => string>>first.duration(1).constructor.prototype)["extra"] = () =>
      "first";

    expect("extra" in first.duration(1).add(1)).toBe(true);
    expect("extra" in first.duration(1).clone()).toBe(true);
    expect("extra" in second.duration(1)).toBe(false);
    expect("extra" in core.with([duration, <never>undefined]).duration(1)).toBe(false);
  });
});

describe("durations across factories", () => {
  const first = valid(core.with(duration));
  const second = valid(core.with([duration, <never>undefined]));

  it("should move an instance by a duration of another factory like by its own months", () => {
    const date = second("2024-01-31T10:00:00Z", { utc: true });

    expect(read(date.add(first.duration({ months: 1 }))).toISOString()).toBe(
      date.add(1, "month").toISOString()
    );
    expect(read(date.add(first.duration({ months: 1 }))).toISOString()).toBe(
      "2024-02-29T10:00:00.000Z"
    );
    expect(read(date.add(first.duration({ years: 1, months: 1 }))).toISOString()).toBe(
      "2025-02-28T10:00:00.000Z"
    );
  });

  it("should subtract a duration of another factory like its own months", () => {
    const date = second("2024-05-31T10:00:00Z", { utc: true });

    expect(read(date.subtract(first.duration({ months: 1 }))).toISOString()).toBe(
      date.subtract(1, "month").toISOString()
    );
    expect(read(date.subtract(first.duration({ months: 1 }))).toISOString()).toBe(
      "2024-04-30T10:00:00.000Z"
    );
  });

  it("should add and subtract a duration of another factory in a duration, as its own class", () => {
    const sum = read(second.duration({ months: 1 }).add(first.duration({ months: 2 })));
    const difference = read(second.duration({ months: 3 }).subtract(first.duration({ months: 1 })));

    expect(sum.months).toBe(3);
    expect(difference.months).toBe(2);
    expect(sum.constructor).toBe(second.duration(1).constructor);
    expect(difference.constructor).toBe(second.duration(1).constructor);
  });
});

describe("durations as data", () => {
  const first = valid(core.with(duration));
  const second = valid(core.with([duration, <never>undefined]));

  it("should be cloned by structuredClone", () => {
    const value = first.duration({ months: 1, hours: 2 });

    expect(() => structuredClone(value)).not.toThrow();
    expect((<typeof value & { $ms: number }>structuredClone(value)).$ms).toBe(
      (<typeof value & { $ms: number }>value).$ms
    );
  });

  it("should never throw for a value made from a duration, or a Duration without parts", () => {
    const date = second("2024-01-31T10:00:00Z");
    const made = Object.create(first.duration({ months: 1 }));
    const empty = Object.create(Object.getPrototypeOf(first.duration(1)));

    expect(read(date.add(made)).toISOString()).toBe(date.add(1, "month").toISOString());
    expect(date.add(empty).isValid()).toBe(false);
    expect(date.subtract(empty).isValid()).toBe(false);
  });
});

describe("humanize options", () => {
  it("are honoured on a prototype", () => {
    const hour = yuga.duration({ hours: 1 });

    expect(hour.humanize(Object.create({ withSuffix: true }))).toBe(hour.humanize(true));
  });
});

describe("invalid durations (#495)", () => {
  // NOTE: Input it can't read: Day.js gives a zero duration for the text and the empty ones, yugajs
  // keeps a typo from becoming zero.
  const unreadable: [string, () => ReturnType<typeof yuga.duration>][] = [
    ["an unparsable string", () => yuga.duration("x")],
    ["an ISO string with an unknown part", () => yuga.duration("P1X")],
    ["an empty string", () => yuga.duration("")],
    ["an object with an unknown key", () => yuga.duration(<never>{ bogus: 1 })],
    ["an object with a NaN part", () => yuga.duration({ hours: NaN })],
    ["an object with an infinite part", () => yuga.duration({ hours: Infinity })],
    ["an object with a negative infinite part", () => yuga.duration({ days: -Infinity })],
    ["a NaN number", () => yuga.duration(NaN)],
    ["an infinite number", () => yuga.duration(Infinity)],
    ["a number of an unknown unit", () => yuga.duration(1, <never>"bogus")],
    ["a number of a fortnight", () => yuga.duration(1, "fortnight" as never)],
    ["null", () => yuga.duration(<never>null)],
    ["a boolean", () => yuga.duration(<never>true)],
    ["null with a unit", () => yuga.duration(<never>null, "days")],
    ["true with a unit", () => yuga.duration(<never>true, "days")],
    ["false with a unit", () => yuga.duration(<never>false, "days")],
  ];

  it.each(unreadable)("Should be invalid for %s", (_, make) => {
    const invalid = make();

    expect(invalid.isValid()).toBe(false);
    expect(invalid.valueOf()).toBeNaN();
  });

  it("Should keep a zero duration valid, and every readable input", () => {
    for (const value of [0, "P0D", "P", {}, { hours: 0 }, undefined, 1500, "PT1H", { hours: 1 }]) {
      expect(yuga.duration(<never>value).isValid()).toBe(true);
    }

    expect(yuga.duration({ hours: undefined }).isValid()).toBe(true);
    expect(yuga.duration(Temporal.Duration.from("PT1H")).isValid()).toBe(true);
    expect(yuga.duration(yuga.duration(5)).isValid()).toBe(true);
    expect(yuga.duration(yuga.duration("x")).isValid()).toBe(false);
  });

  it("Should give NaN for every getter and total of an invalid duration", () => {
    const invalid = yuga.duration("x");

    for (const name of units) expect(invalid[name]).toBeNaN();
    for (const name of totals) expect(invalid[name]()).toBeNaN();

    expect(invalid.get("hours")).toBeNaN();
    expect(invalid.get("ms")).toBeNaN();
    expect(invalid.as("days")).toBeNaN();
    expect(invalid.valueOf()).toBeNaN();
    expect(yuga.duration(Infinity).hours).toBeNaN();
    expect(yuga.duration(Infinity).asHours()).toBeNaN();
  });

  it("Should give the invalid text, null JSON and no Temporal for an invalid duration", () => {
    for (const invalid of [yuga.duration("x"), yuga.duration(NaN), yuga.duration(Infinity)]) {
      expect(invalid.toISOString()).toBe("Invalid Duration");
      expect(invalid.format()).toBe("Invalid Duration");
      expect(invalid.format("HH:mm")).toBe("Invalid Duration");
      expect(invalid.toJSON()).toBeNull();
      expect(JSON.stringify({ invalid })).toBe('{"invalid":null}');
      expect(invalid.toTemporal()).toBeNull();
      expect(invalid.humanize()).toBe("Invalid Date");
      expect(invalid.humanize({ withSuffix: true, round: false })).toBe("Invalid Date");
    }
  });

  it("Should humanize a rounding that isn't finite as invalid, a valid duration (#495)", () => {
    const custom = valid(core.with(duration, [relativeTime, { rounding: () => Infinity }]));
    const value = custom.duration(1000);

    expect(value.isValid()).toBe(true);
    expect(value.humanize()).toBe("Invalid Date");
  });

  it("Should keep the locale of an invalid duration through locale and clone", () => {
    const invalid = yuga.duration("x");

    expect(invalid.clone().isValid()).toBe(false);
    expect(invalid.locale("fr").isValid()).toBe(false);
    expect(invalid.locale("fr").localeName).toBeNull();
    expect(invalid.clone().localeName).toBeNull();
  });

  it("Should give an invalid duration for arithmetic with an invalid one", () => {
    const invalid = yuga.duration("x");
    const counted = yuga.duration({ hours: 1 });

    expect(read(counted.add(invalid)).isValid()).toBe(false);
    expect(read(counted.subtract(invalid)).isValid()).toBe(false);
    expect(read(invalid.add(counted)).isValid()).toBe(false);
    expect(invalid.subtract(1, "hour").isValid()).toBe(false);
    expect(counted.add("x").isValid()).toBe(false);
    expect(read(counted.add({ hours: NaN })).isValid()).toBe(false);
    expect(read(counted.add(yuga.duration(Infinity))).isValid()).toBe(false);
    expect(read(counted.add(counted)).isValid()).toBe(true);
  });

  it("Should give an invalid date for a date moved by an invalid duration", () => {
    const date = yuga("2024-01-31T10:00:00Z");

    for (const invalid of [
      yuga.duration("x"),
      yuga.duration({ hours: NaN }),
      yuga.duration(Infinity),
    ]) {
      expect(read(date.add(invalid)).isValid()).toBe(false);
      expect(read(date.subtract(invalid)).isValid()).toBe(false);
      expect(read(date.add(invalid)).valueOf()).toBeNaN();
    }

    // NOTE: A duration with a NaN part next to a valid one still moves nothing.
    expect(read(date.add(yuga.duration({ days: 1, hours: NaN }))).isValid()).toBe(false);
    expect(read(date.add(yuga.duration({ days: 1 }))).toISOString()).toBe(
      "2024-02-01T10:00:00.000Z"
    );
  });

  it("Should give an invalid date for a duration of another factory that is invalid", () => {
    const other = read(core.with([duration, <never>undefined]).duration("x"));

    expect(read(yuga("2024-01-31T10:00:00Z").add(other)).isValid()).toBe(false);
  });

  it("Should narrow isValid like an interval's and a date's, and never throw", () => {
    const value = yuga.duration("PT1H");

    const json: string | undefined = value.isValid() ? value.toJSON() : undefined;

    expect(json).toBe("PT1H");

    expect(() => {
      for (const make of unreadable) {
        const invalid = read(make[1]());

        invalid.isValid();
        invalid.toISOString();
        invalid.humanize();
      }
    }).not.toThrow();
  });
});

describe("word packs of relative words in humanize (#444)", () => {
  // cspell:disable
  // NOTE: Chromium builds ship without the data of some locales (Nynorsk's), their text is English's.
  it.skipIf(Intl.RelativeTimeFormat.supportedLocalesOf("nn").length === 0)(
    "should write CLDR's words of Nynorsk's days",
    async () => {
      const nn = valid(
        await packed(<yugaType.Factory<"duration" | "locales">>(<object>yuga), "nn")
      );

      expect(nn.duration("P3D").locale("nn").humanize(true)).toBe("om 3 døgn");
      expect(nn.duration("P3D").locale("nn").humanize()).toBe("3 døgn");
    }
  );
  // cspell:enable
});

describe("Duration addon without setters", () => {
  it("should not give instances `set`", () => {
    const alone = core.with(duration).utc("2024-01-31T10:20");

    expect("set" in alone).toBe(false);
  });

  it("should set fields when setters is added with duration", () => {
    const both = read(core.with(duration, setters).utc("2024-01-31T10:20"));

    expect(both.set("month", 2).toISOString()).toBe("2024-02-29T10:20:00.000Z");
    expect(both.set("month", 6).add(1, "month").month).toBe(7);
  });
});

// NOTE: Node only, `vi.resetModules` loads no second copy in browser mode.
describe.runIf(isNode)("durations of another copy of yugajs", () => {
  const here = valid(core.with(duration));
  let there: typeof here;

  beforeAll(async () => {
    vi.resetModules();
    const [{ yuga: otherCore }, { duration: otherDuration }] = await Promise.all([
      import("@/index.js"),
      import("@/addons/duration/index.js"),
    ]);

    there = valid(otherCore.with(otherDuration));
    vi.resetModules();
  });

  it("should recognize, copy and add a duration of another copy", () => {
    const other = there.duration({ months: 1, days: 2 });

    expect(here.isDuration(other)).toBe(true);
    expect(here.duration(other).toISOString()).toBe("P1M2D");
    expect(read(here.duration({ days: 1 }).add(other)).toISOString()).toBe("P1M3D");
    expect(read(here("2024-01-01T00:00:00Z").utc().add(other)).toISOString()).toBe(
      "2024-02-03T00:00:00.000Z"
    );
  });

  it("should not take a lookalike or a hostile object as a duration", () => {
    const revoked = Proxy.revocable({}, {});

    revoked.revoke();

    for (const value of [
      { $ms: 1, $n: 0, $d: {} },
      { ...there.duration(1) },
      Object.create(null),
      revoked.proxy,
      new Proxy(
        {},
        {
          get: () => {
            throw new Error("hostile");
          },
        }
      ),
      null,
      5,
    ])
      expect(here.isDuration(value)).toBe(false);
  });
});

describe("duration toString", () => {
  const factory = valid(core.with(duration));

  it("should print toISOString in String and template literals, numbers unchanged", () => {
    const value = factory.duration({ days: 1, hours: 2 });

    expect(String(value)).toBe("P1DT2H");
    expect(`${value}`).toBe("P1DT2H");
    expect(value.toString()).toBe("P1DT2H");
    expect(String(factory.duration("garbage"))).toBe("Invalid Duration");
    expect(+value).toBe(936e5);
    // @ts-expect-error -- arithmetic on a duration, by `valueOf`.
    expect(value + 1).toBe(936e5 + 1);
  });
});

describe("duration passed to map", () => {
  it("should ignore the index, it is no unit", () => {
    const create = <(input: number | string) => yugaType.Duration<"duration">>yuga.duration;

    expect([1000, 2000, 3000].map(create).map((item) => item.asMilliseconds())).toEqual([
      1000, 2000, 3000,
    ]);
    expect(["P1D", "P2D"].map(create).map((item) => item.asDays())).toEqual([1, 2]);
  });
});

// NOTE: Every unit `yuga.Unit` spells that is a length, a quarter is three months.
describe("duration units that spell a day, a quarter or a week", () => {
  const quarters = ["q", "Q", "quarter", "quarters", "Quarter", "QUARTER", "QUARTERS"] as const;
  const made = yuga.duration(2, "day");

  it.each(quarters)("should read %s as three months", (unit) => {
    expect(yuga.duration(2, unit).toISOString()).toBe("P6M");
    expect(yuga.duration({ [unit]: 2, month: 1 }).toISOString()).toBe("P7M");
    expect(yuga.duration({ month: 1, [unit]: 2 }).toISOString()).toBe("P7M");
    expect(made.add(1, unit).toISOString()).toBe("P3M2D");
    expect(yuga.duration(6, "months").as(unit)).toBe(2);
    // NOTE: A duration has no quarter part.
    expect(yuga.duration(7, "months").get(<never>unit)).toBeNaN();
  });

  it.each(["MS", "S", "H", "W", "Y", "isoWeek", "isoweeks", "IsoWeek"] as const)(
    "should type and read %s",
    (unit) => {
      expect(yuga.duration(1, unit).isValid()).toBe(true);
      expect(made.add(1, unit).subtract(1, unit).as(unit)).toBeGreaterThan(0);
    }
  );
});

describe("a duration object of quarters", () => {
  it("should count them alone, and none when the value is undefined", () => {
    expect(yuga.duration({ quarter: 1 }).toISOString()).toBe("P3M");
    expect(yuga.duration({ quarter: undefined, day: 1 }).toISOString()).toBe("P1D");
  });
});

const oneDay = () => Temporal.Duration.from({ days: 1 });

describe("a Temporal.Duration with a unit", () => {
  it("should be an invalid duration, the same as an object or ISO text", () => {
    expect(yuga.duration(oneDay(), "ms").isValid()).toBe(false);
    expect(yuga.duration({ d: 1 }, "ms").isValid()).toBe(false);
  });

  it("should give an invalid duration when added or subtracted with a unit", () => {
    expect(read(yuga.duration(1, "d").add(oneDay(), "d")).isValid()).toBe(false);
    expect(read(yuga.duration(1, "d").subtract(oneDay(), "d")).isValid()).toBe(false);
  });
});

describe("fractions of calendar parts", () => {
  const negated = (parts: Record<string, number>) =>
    yuga.duration(Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, -value])));

  it.each([
    [{ days: 1.5 }, "2024-03-31T22:00:00.000Z"],
    [{ weeks: 1.5 }, "2024-04-09T22:00:00.000Z"],
    [{ months: 1.5 }, "2024-05-15T10:00:00.000Z"],
    [{ quarters: 1.5 }, "2024-08-14T10:00:00.000Z"],
    [{ years: 1.5 }, "2025-09-28T22:00:00.000Z"],
    [{ days: -1.5 }, "2024-03-28T23:00:00.000Z"],
    [{ months: 1.5, days: 0.5 }, "2024-05-15T22:00:00.000Z"],
  ])("should add %o: the whole parts on the wall clock, then the rest", (parts, end) => {
    // NOTE: Noon in Paris, the day before the clocks go forward.
    const start = yuga("2024-03-30T11:00:00Z").tz("Europe/Paris");

    expect(read(start.add(yuga.duration(parts))).toISOString()).toBe(end);
    expect(read(start.subtract(negated(parts))).toISOString()).toBe(end);
  });

  it.each([{ days: NaN }, { months: Infinity }, { years: 1e9 + 0.5 }])(
    "should give an invalid date for %o",
    (parts) => {
      expect(read(yuga("2024-05-15").add(yuga.duration(parts))).isValid()).toBe(false);
    }
  );

  it.each([
    ["36 hours", yuga.duration(36, "hours")],
    ["129600000 ms", yuga.duration(129_600_000)],
    ["1.5 days", yuga.duration(1.5, "days")],
    ["0.5 months", yuga.duration(0.5, "months")],
    ["{ hours: 1.5 }", yuga.duration({ hours: 1.5 })],
    ["PT36H", yuga.duration("PT36H")],
  ] as const)("should add %s as its milliseconds", (_, amount) => {
    const date = yuga("2024-05-15T00:00:00Z").utc();

    expect(+read(date.add(amount))).toBe(+date + amount.asMilliseconds());
  });
});

describe("toISOString without an exponent", () => {
  const values = [1e-9, 1.5e-7, 123e-12, 1e21, 2.5e22];

  it.each(
    ["years", "months", "days", "hours", "minutes", "seconds"].flatMap((part) =>
      values.flatMap((value) => [value, -value].map((signed) => [part, signed] as const))
    )
  )("should write %s: %d in plain digits and read it back", (part, value) => {
    const amount = yuga.duration({ [part]: value });
    const text = amount.toISOString();

    expect(text).not.toMatch(/e/i);
    expect(yuga.duration(text).toISOString()).toBe(text);
    expect(yuga.duration(text).asMilliseconds()).toBe(amount.asMilliseconds());
  });

  it("should write a nanosecond as Temporal", () => {
    expect(yuga.duration("PT0.000000001S").toString()).toBe(
      Temporal.Duration.from("PT0.000000001S").toString()
    );
    expect(yuga.duration("-PT0.000000001S").toString()).toBe("-PT0.000000001S");
    expect(yuga.duration({ seconds: 1e-7 }).format("s")).toBe("0.0000001");
  });
});

// NOTE: The global is gone, as without a polyfill: a stub of `undefined` would give a `TypeError`.
const withoutTemporal = () => {
  const { Temporal: temporal } = globalThis;

  Reflect.deleteProperty(globalThis, "Temporal");
  onTestFinished(() => {
    globalThis.Temporal = temporal;
  });
};

describe("toTemporal without Temporal", () => {
  it("should throw a ReferenceError", () => {
    const amount = yuga.duration(5, "day");
    const invalid = yuga.duration(NaN, "day");

    withoutTemporal();

    expect(() => amount.toTemporal()).toThrow(ReferenceError);
    expect(invalid.toTemporal()).toBeNull();
  });
});

describe("durations under a millisecond", () => {
  const nano = valid(core.with(duration));

  it("should move a date the same way forward and back", () => {
    const date = nano.utc(0);

    for (const value of [
      nano.duration(0.001, "ms"),
      nano.duration(1, "us"),
      nano.duration({ microseconds: 1 }),
    ]) {
      expect(read(date.add(value)).toISOString()).toBe("1970-01-01T00:00:00.000001Z");
      expect(read(date.subtract(value)).toISOString()).toBe("1969-12-31T23:59:59.999999Z");
    }

    expect(read(date.add(nano.duration("PT1.000000001S"))).toISOString()).toBe(
      "1970-01-01T00:00:01.000000001Z"
    );
  });
});

describe("totals and arithmetic under a millisecond", () => {
  const nano = valid(core.with(duration));

  it("should total them as Temporal", () => {
    for (const sign of [1, -1]) {
      const input = { milliseconds: sign, microseconds: 2 * sign, nanoseconds: 3 * sign };
      const value = nano.duration(input);
      const temporal = Temporal.Duration.from(input);

      for (const unit of ["microseconds", "nanoseconds"] as const)
        expect(value.as(unit)).toBe(temporal.total(unit));
      expect(value.as("us")).toBe(1002.003 * sign);
      expect(value.as("ns")).toBe(1_002_003 * sign);
    }
    expect(nano.duration(Number.NaN).as("ns")).toBeNaN();
  });

  it("should add and subtract a number of them", () => {
    const value = nano.duration(1, "ms").add(2, "us").subtract(1, "ns");

    expect(value.as("ns")).toBe(1_001_999);
    expect(read(value.subtract(Number.NaN, "ns")).isValid()).toBe(false);
  });
});

describe("toISOString and arithmetic under a millisecond", () => {
  const nano = valid(core.with(duration));

  it("should write what it was given, as Temporal", () => {
    expect(nano.duration(1.5).toISOString()).toBe("PT0.0015S");
    expect(nano.duration(500, "us").toISOString()).toBe("PT0.0005S");
    for (const input of [
      { nanoseconds: 1 },
      { milliseconds: 1, microseconds: 500 },
      { hours: -5000, nanoseconds: -1 },
      { seconds: 90, milliseconds: 1500, microseconds: 1500, nanoseconds: 1500 },
    ]) {
      const value = nano.duration(input);
      const temporal = value.toTemporal()!;

      expect(Temporal.Duration.compare(temporal, input)).toBe(0);
      expect(nano.duration(value.toISOString()).toTemporal()!.total("nanoseconds")).toBe(
        temporal.total("nanoseconds")
      );
    }
    expect(nano.duration({ hours: 5000, nanoseconds: 1 }).toISOString()).toBe(
      "PT5000H0.000000001S"
    );
    expect(nano.duration({ seconds: 1, nanoseconds: -1 }).toISOString()).toBe("PT0.999999999S");
    expect(nano.duration({ milliseconds: 1, microseconds: 500 }).milliseconds).toBe(1);
    expect(nano.duration({ milliseconds: 1, microseconds: 500 }).microseconds).toBe(500);
    expect(nano.duration({ milliseconds: 1, microseconds: 500 }).format("SSS")).toBe("001");
  });

  it("should move a date by every nanosecond of a long one", () => {
    const value = nano.duration({ milliseconds: 1e12, nanoseconds: 1 });

    expect(read(read(nano.utc(0).add(value)).subtract(value)).toISOString()).toBe(
      "1970-01-01T00:00:00.000Z"
    );
    expect(read(nano.utc(0).add(value)).nanosecond).toBe(1);
  });
});

describe("nanoseconds of a long duration", () => {
  const nano = valid(core.with(duration));
  const year = nano.duration({ years: 1 });

  it("should stay through add, clone and locale", () => {
    const value = nano.duration({ milliseconds: 31_536_000_000, nanoseconds: 1 });

    for (const copy of [
      value,
      value.clone(),
      value.locale("fr"),
      value.add(0, "ms"),
      year.add(1, "ns"),
      read(year.add(nano.duration(1, "ns"))),
    ])
      expect(copy.toISOString().replace("P1Y", "PT31536000S")).toMatch(/\.000000001S$/);
    expect(year.add(1, "ns").subtract(1, "ns").toISOString()).toBe("P1Y");
    expect(nano.duration({ years: 24 }).add(1, "us").toISOString()).toBe("P24YT0.000001S");
  });

  it("should be read from their text", () => {
    for (const text of ["PT31536000.000000001S", "PT9000000.000000001S", "-PT9000000.000000001S"]) {
      const value = nano.duration(text);
      const moved = read(nano.utc(0).add(value));

      expect(value.toISOString()).toBe(text);
      expect(moved.toTemporal().epochNanoseconds).toBe(
        Temporal.Duration.from(text).total("nanoseconds") === 0
          ? 0n
          : BigInt(text.replace(/[^-\d]/g, ""))
      );
    }
  });
});

describe("a date moved by a duration with a fraction of a millisecond", () => {
  it("should move by it", () => {
    const nano = valid(core.with(duration));

    expect(read(nano.utc(0).add(nano.duration(1.5))).toISOString()).toBe(
      "1970-01-01T00:00:00.0015Z"
    );
  });
});

describe("the nanoseconds of a duration of any length", () => {
  const nano = valid(core.with(duration));
  const long = nano.duration("P1000DT0.000000001S");

  it("should stay when long amounts cancel", () => {
    for (const left of [
      long.subtract(1000, "day"),
      long.subtract({ days: 1000 }),
      read(long.add(nano.duration({ days: -1000 }))),
      long.clone().subtract(1000, "day"),
      long.locale("fr").subtract(1000, "day"),
    ]) {
      expect(left.toISOString()).toBe("PT0.000000001S");
      expect(left.as("ns")).toBe(1);
    }

    expect(nano.duration("P100DT0.0000001S").subtract(100, "day").toISOString()).toBe(
      "PT0.0000001S"
    );
  });

  it("should move a date by them", () => {
    for (const value of [
      nano.duration("PT100000H0.000000001S"),
      nano.duration({ hours: 100_000, nanoseconds: 1 }),
      nano.duration("PT100000H0.000000001S").clone(),
    ]) {
      expect(read(nano.utc(0).add(value)).nanosecond).toBe(1);
      expect(read(nano.utc(0).subtract(value)).nanosecond).toBe(999);
    }
  });

  // NOTE: The getters and tokens read the parts, as a number holds them.
  it("should read the parts of long seconds as before", () => {
    for (const [text, seconds] of <const>[
      ["PT1234567.123S", 1_234_567.123],
      ["PT1234567.1234S", 1_234_567.1234],
      ["-PT1234567.123456789S", -1_234_567.123_456_789],
    ]) {
      const value = nano.duration(text);

      expect(value.seconds).toBe(seconds);
      expect(value.format("s SSS")).toBe(`${seconds} 000`);
      expect(value.toISOString()).toBe(text);
      expect(value.clone().toISOString()).toContain(text.slice(text.indexOf(".")));
    }

    expect(nano.duration("PT1234567.1234S").milliseconds).toBe(123);
    expect(nano.duration("PT1234567.1234S").microseconds).toBe(400);
  });
});

const abs = (value: bigint): bigint => (value < 0n ? -value : value);

// NOTE: Whole milliseconds and nanoseconds of one sign, both exact as numbers.
const apart = (value: bigint): [number, number] => [
  Number(value / 1_000_000n),
  Number(value % 1_000_000n),
];

describe("durations against bigint nanoseconds", () => {
  const nano = valid(core.with(duration, conversions));
  const msPerDay = 86_400_000n;
  // NOTE: The fixed lengths of the parts of a duration, in nanoseconds.
  const sizes: Record<string, bigint> = {
    Y: 365n * msPerDay * 1_000_000n,
    M: 2_628_000_000n * 1_000_000n,
    D: msPerDay * 1_000_000n,
    H: 3_600_000_000_000n,
    m: 60_000_000_000n,
    S: 1_000_000_000n,
  };
  // NOTE: ISO 8601 text of one sign for all parts, or a sign per part.
  const nanosecondsOf = (text: string): bigint => {
    const [, lead, date = "", time = ""] = /^(-?)P([^T]*)(?:T(.*))?$/.exec(text)!;
    let total = 0n;

    for (const [part, unit] of [
      ...[...date.matchAll(/(-?[\d.]+)([YMD])/g)].map((match) => <const>[match[1]!, match[2]!]),
      ...[...time.matchAll(/(-?[\d.]+)([HMS])/g)].map(
        (match) => <const>[match[1]!, match[2] === "M" ? "m" : match[2]!]
      ),
    ]) {
      const [whole, fraction = ""] = part.replace("-", "").split(".");
      const value =
        BigInt(whole!) * sizes[unit]! +
        (BigInt(fraction.padEnd(9, "0")) * sizes[unit]!) / 1_000_000_000n;

      total += part.startsWith("-") ? -value : value;
    }

    return lead ? -total : total;
  };
  const text = (value: bigint): string => {
    const size = abs(value);
    const day = sizes["D"]!;

    return `${value < 0n ? "-" : ""}P${size / day}DT${(size % day) / 1_000_000_000n}.${String(
      size % 1_000_000_000n
    ).padStart(9, "0")}S`;
  };
  const century = 100n * 365n * msPerDay * 1_000_000n;
  // NOTE: From a nanosecond to 100,000 years, of either sign.
  const amount = fc
    .tuple(
      fc.constantFrom(
        1000n,
        1_000_000n,
        1_000_000_000n,
        sizes["D"]!,
        century / 100n,
        century,
        century * 1000n
      ),
      fc.bigInt({ min: -1_000_000_000_000n, max: 1_000_000_000_000n })
    )
    .map(([scale, value]) => (scale * value) / 1_000_000_000_000n);
  const made = fc
    .tuple(amount, fc.constantFrom("object", "text", "seconds"))
    .map(([value, way]) => {
      const [milliseconds, nanoseconds] = apart(value);

      if (way === "object") return <const>[value, nano.duration({ milliseconds, nanoseconds })];
      if (way === "text") return <const>[value, nano.duration(text(value))];

      const size = abs(value);
      const sign = value < 0n ? "-" : "";

      return <const>[
        value,
        nano.duration(
          `${sign}PT${size / 1_000_000_000n}.${String(size % 1_000_000_000n).padStart(9, "0")}S`
        ),
      ];
    });

  const same = (result: yugaType.Duration<"duration">, value: bigint): void => {
    expect(nanosecondsOf(result.toISOString())).toBe(value);
    expect(nanosecondsOf(result.toJSON())).toBe(value);
    expect(nanosecondsOf(nano.duration(result.toISOString()).toISOString())).toBe(value);
    expect(nanosecondsOf(result.clone().locale("fr").toISOString())).toBe(value);

    for (const [unit, size] of <const>[
      ["ns", 1],
      ["us", 1e3],
      ["ms", 1e6],
      ["d", 864e11],
    ]) {
      const expected = Number(value) / size;

      expect(Math.abs(result.as(unit) - expected)).toBeLessThanOrEqual(Math.abs(expected) * 1e-14);
    }
  };

  test.prop([made, made], { numRuns: 500 })(
    "should add, subtract and compare exactly",
    ([a, first], [b, second]) => {
      same(first, a);
      same(read(first.add(second)), a + b);
      same(read(first.subtract(second)), a - b);
      same(read(read(first.add(second)).subtract(first)), b);
      same(read(read(first.subtract(first)).add(second)), b);

      const [milliseconds, nanoseconds] = apart(b);

      same(read(first.add({ milliseconds, nanoseconds })), a + b);
      same(read(read(first.add(nanoseconds, "ns")).add(milliseconds, "ms")), a + b);
      expect(
        first.valueOf() < second.valueOf() ? a <= b : first.valueOf() === second.valueOf() || a >= b
      ).toBe(true);
    }
  );

  test.prop([made], { numRuns: 500 })("should move a date exactly", ([value, span]) => {
    const start = nano.utc(0);

    expect(read(start.add(span)).toInstant().epochNanoseconds).toBe(value);
    expect(read(start.subtract(span)).toInstant().epochNanoseconds).toBe(-value);
  });
});

describe("nanoseconds added to a number with a fraction", () => {
  const exact = valid(core.with(duration));

  it("should keep them from either side", () => {
    // NOTE: 116 days, a number of milliseconds doesn't hold its nanoseconds.
    const long = exact.duration(1e10);
    const short = exact.duration(1.000001);

    expect(read(long.add(short)).toISOString()).toBe("P3M24DT11H46M40.001000001S");
    expect(read(short.add(long)).toISOString()).toBe("P3M24DT11H46M40.001000001S");
    expect(short.clone().as("ns")).toBe(1000001);
  });
});

describe("microseconds and nanoseconds of every kind of input", () => {
  const exact = valid(core.with(duration)).duration;
  const inputs = [
    0,
    5,
    -5,
    1.5,
    NaN,
    Infinity,
    5n,
    "5",
    "-1.5",
    "",
    "x",
    "PT1S",
    null,
    true,
    false,
    undefined,
    {},
    { seconds: 1 },
    Temporal.Duration.from("PT1S"),
    exact(5),
  ];

  it("should be valid and invalid the same as milliseconds", () => {
    for (const input of inputs) {
      for (const [unit, size] of [
        ["us", 1e3],
        ["ns", 1e6],
      ] as const) {
        const value = <number>(<yugaType.DurationInput>input);
        const ms = exact(value, "ms").as("ms");
        const expected = [ms / size, (7 + ms / size) * 1, 7 - ms / size];
        const actual = [
          exact(value, unit).as("ms"),
          read(exact(7).add(value, unit)).as("ms"),
          read(exact(7).subtract(value, unit)).as("ms"),
        ];

        expect([input, unit, actual.map((n) => n.toFixed(5))]).toEqual([
          input,
          unit,
          expected.map((n) => n.toFixed(5)),
        ]);
      }
    }
  });
});

describe("half nanoseconds of durations", () => {
  const exact = valid(core.with(duration));

  it("should round away from zero", () => {
    for (const sign of [1, -1]) {
      expect(exact.duration(2.5 * sign, "ns").as("ns")).toBe(3 * sign);
      expect(exact.duration({ nanoseconds: 2.5 * sign }).as("ns")).toBe(3 * sign);
      expect(exact.duration(1.0005 * sign, "us").as("ns")).toBe(
        Math.sign(sign) * Math.round(1.0005 * 1000)
      );
    }
  });
});

describe("duration fields", () => {
  const names = <const>[
    "years",
    "months",
    "weeks",
    "days",
    "hours",
    "minutes",
    "seconds",
    "milliseconds",
    "microseconds",
    "nanoseconds",
  ];

  it("should split below a second as Temporal's", () => {
    const one = core.with(duration, get).duration(1.5);
    // NOTE: 1.5 ms is 1,500,000 ns, Temporal balances them up to seconds.
    const temporal = Temporal.Duration.from({ nanoseconds: 1_500_000 }).round({
      largestUnit: "seconds",
    });

    expect([one.milliseconds, one.microseconds, one.nanoseconds]).toEqual([
      temporal.milliseconds,
      temporal.microseconds,
      temporal.nanoseconds,
    ]);
    expect([one.get("ms"), one.get("us"), one.get("ns")]).toEqual([1, 500, 0]);
  });

  it("should be NaN when invalid", () => {
    const invalid = yuga.duration(Number.NaN);

    for (const name of names) expect([name, invalid[name]]).toEqual([name, Number.NaN]);
    expect(invalid.localeName).toBeNull();
  });

  it("should be read-only", () => {
    const one = yuga.duration(1, "day");

    for (const name of [...names, "localeName"])
      expect(() => Object.assign(one, { [name]: 2 })).toThrow(TypeError);
    expect(one.asDays()).toBe(1);
  });
});

const reasonOf = (value: yugaType.Duration | yugaType.Duration.Invalid) =>
  (<yugaType.Duration.Invalid>value).reason;

describe("Invalid durations", () => {
  const factory = core.with(duration);
  type Made = yugaType.Duration<"duration"> | yugaType.Duration.Invalid;
  const long = 9e307;
  const invalid: [string, () => Made, yugaType.Duration.Reason][] = [
    ["text that isn't a duration", () => factory.duration("nope"), "unreadable"],
    ["NaN", () => factory.duration(Number.NaN), "out-of-range"],
    ["a part that is NaN", () => factory.duration({ days: Number.NaN }), "out-of-range"],
    ["an unknown unit", () => factory.duration(1, <never>"fortnights"), "unreadable"],
    ["an infinite number", () => factory.duration(Infinity), "out-of-range"],
    ["too many of a unit", () => factory.duration(long, "year"), "out-of-range"],
    ["an object too large", () => factory.duration({ years: long }), "out-of-range"],
    ["text too large", () => factory.duration(`P${"9".repeat(400)}Y`), "out-of-range"],
    ["adding too much", () => factory.duration(1e308).add(1e308), "out-of-range"],
    ["adding too many of a unit", () => factory.duration(1).add(long, "year"), "out-of-range"],
    ["adding unreadable text", () => factory.duration(1).add("nope"), "unreadable"],
    ["adding NaN", () => read(factory.duration(1).subtract(Number.NaN, "day")), "unreadable"],
  ];

  it.each(invalid)("should say why: %s", (_, make, reason) => {
    const made = make();

    expect(made.isValid()).toBe(false);
    expect(reasonOf(made)).toBe(reason);
  });

  it.each(invalid)("should keep the reason through the methods: %s", (_, make, reason) => {
    const made = <yugaType.Duration<"duration">>make();
    const results = [
      made.clone(),
      made.add(1, "day"),
      read(made.add(Infinity)),
      made.subtract({ hours: 1 }),
      made.locale("fr"),
      factory.duration(made),
      read(factory.duration(1).add(made)),
    ];

    for (const result of results) expect(reasonOf(result)).toBe(reason);
  });

  it("should have no reason on a valid duration", () => {
    expect(reasonOf(factory.duration(1))).toBeNull();
  });

  it("should give the duration or the fallback", () => {
    const length = factory.duration(1);
    const fallback = factory.duration(2);
    const unreadable = factory.duration("nope");

    expect(length.or(fallback)).toBe(length);
    expect(unreadable.or(fallback)).toBe(fallback);
    expect(unreadable.or(null)).toBeNull();
  });
});

const differences = valid(core.with(duration, chronology, conversions));
const custom = valid(core.with(chronology, customChronology, duration));
const zonedOf = (text: string) => Temporal.ZonedDateTime.from(text);
const temporalUnits = [
  "year",
  "month",
  "week",
  "day",
  "hour",
  "minute",
  "second",
  "millisecond",
  "microsecond",
  "nanosecond",
];
const roundingModes = [
  "ceil",
  "floor",
  "expand",
  "trunc",
  "halfCeil",
  "halfFloor",
  "halfExpand",
  "halfTrunc",
  "halfEven",
];
const diffZones = [
  "UTC",
  "+05:45",
  "America/New_York",
  "Europe/London",
  "Asia/Kolkata",
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "Pacific/Apia",
  "America/Havana",
  "Africa/Casablanca",
  "America/St_Johns",
  "Europe/Dublin",
];
const dayPairs = (zone: string): [string, string][] => [
  // DST days.
  [`2024-03-09T12:00[${zone}]`, `2024-03-10T12:00[${zone}]`],
  [`2024-03-30T01:30[${zone}]`, `2024-10-27T01:30[${zone}]`],
  // Nanoseconds, month ends, years.
  [`2020-01-31T23:59:59.999999999[${zone}]`, `2024-02-29T00:00:00.000000001[${zone}]`],
  [`2011-12-29T12:00[${zone}]`, `2012-01-01T12:00[${zone}]`],
  [`1890-05-05T05:05:05[${zone}]`, `2024-11-03T01:30[${zone}]`],
];

/**
 * The same text of the two, `"Invalid Duration"` where Temporal throws.
 */
const temporalText = (
  name: "until" | "since",
  a: Temporal.ZonedDateTime,
  b: Temporal.ZonedDateTime,
  options?: object
) => {
  try {
    return a[name](b, options).toString();
  } catch {
    return "Invalid Duration";
  }
};
const yugaText = (
  name: "until" | "since",
  a: Temporal.ZonedDateTime,
  b: Temporal.ZonedDateTime,
  options?: object
) => {
  const result = differences(a)[name](differences(b), options);

  return result.isValid() ? result.toTemporal()!.toString() : "Invalid Duration";
};
const checkDifference = (a: string, b: string, options?: object) => {
  for (const name of <const>["until", "since"])
    for (const [x, y] of [
      [a, b],
      [b, a],
    ])
      expect(
        yugaText(name, zonedOf(x!), zonedOf(y!), options),
        `${x} ${name} ${y} ${JSON.stringify(options)}`
      ).toBe(temporalText(name, zonedOf(x!), zonedOf(y!), options));
};

describe("until and since", () => {
  const yg = differences;
  it("should give Temporal's results in many zones", () => {
    for (const zone of diffZones)
      for (const [a, b] of dayPairs(zone)) {
        checkDifference(a, b);

        for (const largestUnit of temporalUnits) checkDifference(a, b, { largestUnit });
      }
  });

  it("should round the same as Temporal, every pair of temporalUnits and every mode", () => {
    const pairs = [
      dayPairs("America/New_York")[0]!,
      dayPairs("Australia/Lord_Howe")[1]!,
      dayPairs("Asia/Kolkata")[2]!,
    ];

    for (const [a, b] of pairs)
      for (const largestUnit of temporalUnits)
        for (const smallestUnit of temporalUnits)
          for (const roundingMode of roundingModes)
            checkDifference(a, b, { largestUnit, smallestUnit, roundingMode });
  });

  it("should round to increments the same as Temporal", () => {
    const [a, b] = dayPairs("America/New_York")[2]!;

    for (const smallestUnit of temporalUnits)
      for (const roundingIncrement of [1, 2, 7, 8, 12, 15, 24, 60, 500, 1000, 1.5, 0, -1, NaN])
        checkDifference(a, b, { smallestUnit, roundingIncrement, roundingMode: "halfExpand" });
  });

  it("should count both passes of a repeated hour", () => {
    const first = "2024-11-03T01:30-04:00[America/New_York]";
    const second = "2024-11-03T01:30-05:00[America/New_York]";

    expect(read(read(yg(zonedOf(first))).until(read(yg(zonedOf(second))))).toISOString()).toBe(
      "PT1H"
    );

    for (const largestUnit of temporalUnits) checkDifference(first, second, { largestUnit });
  });

  it("should work at the ends of the range", () => {
    const first = "-271821-04-20T00:00Z[UTC]";
    const last = "+275760-09-13T00:00Z[UTC]";

    for (const largestUnit of temporalUnits) checkDifference(first, last, { largestUnit });
  });

  it("should keep every millisecond of centuries in nanoseconds", () => {
    const start = "1970-01-01T00:00Z[UTC]";

    for (const [seconds, nanoseconds] of [
      [8993732204n, 890999808n],
      [9007199254n, 999999999n],
      [315537897599n, 999999999n],
      [1n, 999999n],
    ]) {
      const end = new Temporal.ZonedDateTime(
        seconds! * 1_000_000_000n + nanoseconds!,
        "UTC"
      ).toString();

      for (const largestUnit of ["nanosecond", "microsecond", "millisecond"])
        checkDifference(start, end, { largestUnit });
    }
  });

  it("should count in the calendar of the date", () => {
    for (const calendar of ["hebrew", "chinese", "japanese", "islamic-umalqura", "gregory"])
      for (const largestUnit of ["year", "month", "day"]) {
        const a = `2023-01-15T10:00[Asia/Tokyo][u-ca=${calendar}]`;
        const b = `2025-03-20T12:30[Asia/Tokyo][u-ca=${calendar}]`;
        const date = (text: string) =>
          yg(zonedOf(text).withCalendar("iso8601")).chronology(<"hebrew">calendar);

        expect(
          read(read(date(a)).until(read(date(b)), { largestUnit })).toISOString(),
          `${calendar} ${largestUnit}`
        ).toBe(
          zonedOf(a)
            .until(zonedOf(b), { largestUnit: <"year">largestUnit })
            .toString()
        );
      }
  });

  it("should count only days and shorter in a calendar Temporal hasn't", () => {
    custom.define({
      calendars: {
        "until-calendar": {
          fieldsOf: (iso) => iso,
          isoOf: (date) => date,
          addMonths: ({ year, month, day }, by) => ({ year, month: month + by, day }),
          daysInMonth: () => 30,
          monthsInYear: () => 12,
          names: () => ({ months: Array.from({ length: 12 }, (_, at) => `Month ${at + 1}`) }),
        },
      },
    });

    const a = read(custom("2024-01-01T00:00:00Z").chronology(<never>"until-calendar"));
    const b = read(a.add(40, "day"));

    expect(a.calendarId).toBe("until-calendar");
    expect(read(a.until(b)).toISOString()).toBe("PT960H");
    expect(read(a.until(b, { largestUnit: "day" })).toISOString()).toBe("P40D");
    expect(a.until(b, { largestUnit: "month" }).isValid()).toBe(false);
    expect(a.until(b, { smallestUnit: "years" }).isValid()).toBe(false);
    expect(a.until(custom("2024-02-01")).isValid()).toBe(false);
  });

  it("should not count in Temporal's calendar for a custom one of a built-in id", () => {
    custom.define({
      calendars: {
        indian: {
          fieldsOf: (iso) => iso,
          isoOf: (date) => date,
          // NOTE: A month of this calendar is two ISO months.
          addMonths: ({ year, month, day }, by) => ({ year, month: month + 2 * by, day }),
          daysInMonth: () => 60,
          monthsInYear: () => 6,
        },
      },
    });

    const a = read(custom("2024-01-15T00:00:00Z").chronology("indian"));
    const b = read(a.add(2, "month"));

    const iso = (largestUnit: "hour" | "week") =>
      a
        .toTemporal()
        .withCalendar("iso8601")
        .until(b.toTemporal().withCalendar("iso8601"), { largestUnit })
        .toString();

    for (const other of [b, b.toTemporal(), b.valueOf()]) {
      expect(read(a.until(other)).toISOString()).toBe(iso("hour"));
      expect(read(a.until(other, { largestUnit: "week" })).as("weeks")).toBeCloseTo(121 / 7, 1);
      expect(a.until(other, { largestUnit: "month" }).isValid()).toBe(false);
      expect(a.since(other, { smallestUnit: "year" }).isValid()).toBe(false);
    }
  });

  it("should count an ISO Temporal value in the calendar of the date", () => {
    const earlier = zonedOf("2024-01-15T10:00[Asia/Tokyo]");
    const later = zonedOf("2025-03-20T12:30[Asia/Tokyo]");
    const hebrew = yg(earlier).chronology("hebrew");
    const expected = earlier
      .withCalendar("hebrew")
      .until(later.withCalendar("hebrew"), { largestUnit: "year" })
      .toString();

    for (const other of [later, later.withCalendar("hebrew")])
      expect(read(hebrew.until(other, { largestUnit: "year" })).toISOString()).toBe(expected);

    expect(read(hebrew.until(hebrew.toTemporal(), { largestUnit: "year" })).toISOString()).toBe(
      "P0D"
    );
    expect(hebrew.until(later.withCalendar("chinese")).isValid()).toBe(false);
  });

  it("should count a moment in the zone and calendar of the date", () => {
    const date = yg(zonedOf("2024-01-01T00:00[Asia/Tokyo]")).chronology("hebrew");
    const later = "2024-03-01T00:00:00+09:00";

    for (const other of [later, Date.parse(later), new Date(later), Temporal.Instant.from(later)])
      expect(read(read(date).until(other, { largestUnit: "day" })).toISOString()).toBe("P60D");
  });

  it("should be invalid for two calendars, and for two diffZones with a calendar unit", () => {
    const tokyo = yg(zonedOf("2024-01-01T00:00[Asia/Tokyo]"));
    const paris = yg(zonedOf("2024-03-01T00:00[Europe/Paris]"));

    expect(tokyo.until(paris).isValid()).toBe(true);
    expect(reasonOf(tokyo.until(paris, { largestUnit: "day" }))).toBe("out-of-range");
    expect(tokyo.until(zonedOf("2024-03-01T00:00[Europe/Paris]")).isValid()).toBe(true);
    expect(reasonOf(tokyo.until(read(paris.chronology("hebrew"))))).toBe("out-of-range");
    expect(tokyo.until(zonedOf("2024-03-01T00:00[Asia/Tokyo][u-ca=hebrew]")).isValid()).toBe(false);
  });

  it("should give an invalid duration for invalid input, never throw", () => {
    const date = yg("2024-01-01");

    for (const other of ["no date", NaN, new Date(NaN)])
      expect(date.until(other).isValid()).toBe(false);

    expect(reasonOf(date.until("no date"))).toBe("unreadable");
    const broken = <yugaType.Yuga<"duration">>(<object>yg("no date"));

    expect(reasonOf(broken.since(date))).toBe("unreadable");

    for (const options of [
      { largestUnit: "second", smallestUnit: "hour" },
      { largestUnit: "quarter" },
      { smallestUnit: "M" },
      { roundingMode: "up" },
      { smallestUnit: "minute", roundingIncrement: 7 },
      {
        get largestUnit(): string {
          throw new Error("hostile");
        },
      },
      null,
      5,
    ])
      expect(date.until("2025-01-01", <never>options).isValid()).toBe(false);
  });

  it("should give the duration the locale of the date", () => {
    const factory = valid(core.with(duration, locales));
    const date = read(factory("2024-01-01"));

    expect(read(date.until("2024-01-02")).localeName).toBe(date.localeName);
  });
});
