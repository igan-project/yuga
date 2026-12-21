import { diff } from "@/addons/diff/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

const yuga = base.with(diff, locales, format);

// NOTE: Wall-clock values in a time zone other than the system's, as the shared helper but built by
// the factory that has `diff`.
const zoned = (wall: string, zone: string) =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));
import * as arb from "./arbitraries.js";
import { unreadableValues } from "./helpers.js";

const units = ["ms", "s", "m", "h", "d", "w", "M", "Q", "y"] as const;

const system = Temporal.Now.timeZoneId();

const lengths = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 } as const;

const at = (value: string | number, zone: string = system) =>
  typeof value === "number"
    ? Temporal.Instant.fromEpochMilliseconds(value).toZonedDateTimeISO(zone)
    : Temporal.PlainDateTime.from(value).toZonedDateTime(zone);

// NOTE: Day.js's days and weeks do not count the change of offset between the dates, and it rounds
// the offset to a quarter of an hour, yuga does it on purpose (`utcOffset`), so this is API
// behaviour, not a mistake. Temporal's `until` keeps the exact offset, so for local mean time with
// seconds (Dublin was -00:25:21 until 1916) the two differ by up to 7.5 minutes, for example the days
// from 1900-01-01 to 2000-01-01 in Dublin are 36524.0032 here and exactly 36524 in `until`.
const dayOffset = (value: Temporal.ZonedDateTime) =>
  -Math.round(-value.offsetNanoseconds / 9e11) * 15 + 0;

// NOTE: Day.js's month algorithm is API behaviour too, 2024-02-29 and 2024-01-31 are 0 months in
// Day.js and 1 in Temporal's `until`, so it is repeated here over Temporal's anchors. The literals of
// `monthsExpected` and `tokyoMonthsExpected` check it is not only yuga's algorithm checked against a
// copy of itself.
/**
 * Day.js's months from its algorithm (the whole months by the fields, the fraction over the months
 * next to the anchor), with the anchors added by Temporal in the time zone, which moves a date out
 * of a DST gap or a skipped day the Temporal way.
 */
const monthsBetween = (a: Temporal.ZonedDateTime, b: Temporal.ZonedDateTime): number => {
  if (a.day < b.day) return -monthsBetween(b, a);

  const whole = (b.year - a.year) * 12 + (b.month - a.month);
  const anchor = a.add({ months: whole });
  const before = b.epochMilliseconds < anchor.epochMilliseconds;
  const other = a.add({ months: whole + (before ? -1 : 1) });
  const span = Number(
    before
      ? anchor.epochMilliseconds - other.epochMilliseconds
      : other.epochMilliseconds - anchor.epochMilliseconds
  );

  return -(whole + Number(b.epochMilliseconds - anchor.epochMilliseconds) / span) || 0;
};

/**
 * The difference `a` - `b` in Day.js's units and rounding, but with Temporal's epochs, offsets and
 * month anchors in the time zone (the system's by default). `q` reads as a quarter.
 */
const temporalDiff = (
  a: Temporal.ZonedDateTime,
  b: Temporal.ZonedDateTime,
  unit: string,
  float?: boolean
): number => {
  const key = unit === "q" ? "Q" : unit;
  let result: number;

  if (key === "ms" || key === "s" || key === "m" || key === "h") {
    result = Number(a.epochMilliseconds - b.epochMilliseconds) / lengths[key];
  } else if (key === "d" || key === "w") {
    result =
      (Number(a.epochMilliseconds - b.epochMilliseconds) - (dayOffset(b) - dayOffset(a)) * 6e4) /
      lengths[key];
  } else {
    const months = monthsBetween(a, b);

    result = key === "M" ? months : key === "Q" ? months / 3 : months / 12;
  }

  return (float ? result : Math.trunc(result)) + 0;
};

// NOTE: For the comparisons that still call Day.js. Day.js reads lowercase "q" as an unknown unit
// (milliseconds), yuga reads it as a quarter, so `q` is passed as `Q`.
const dayjsUnit = (unit: string) => (unit === "q" ? "Q" : unit) as dayjs.OpUnitType;

const exact = (a: string, b: string, unit?: base.Unit, float?: boolean) =>
  yuga(a).diff(b, unit, { exact: true, float });

/**
 * `exact` with both dates in New York, for the differences its DST changes (2024-03-10 and
 * 2024-11-03) and its offsets give.
 */
const exactInNewYork = (a: string, b: string, unit?: base.Unit, float?: boolean) =>
  yuga.tz(a, "America/New_York").diff(yuga.tz(b, "America/New_York"), unit, { exact: true, float });

/**
 * Pairs of dates, both orders are tested, in the system's time zone (New York unless `YUGA_TZ` sets
 * another, see `vitest.config.ts`).
 */
const pairs: [string, string][] = [
  ["2024-05-15", "2024-01-31"],
  ["2024-05-15 10:20:30.040", "2024-05-15 10:20:30.039"],
  ["2024-05-15 10:20", "2023-05-15 10:20"],
  ["2024-03-31", "2024-02-29"],
  ["2024-02-29", "2024-01-31"],
  ["2025-02-28", "2024-02-29"],
  ["2024-03-01", "2023-01-31"],
  ["2024-12-31 23:59:59.999", "2024-01-01"],
  ["2023-03-31 12:00", "2023-02-28 13:00"],
  // NOTE: DST starts on 2024-03-10 and ends on 2024-11-03 in New York.
  ["2024-03-11", "2024-03-09"],
  ["2024-03-10 03:30", "2024-03-10 01:30"],
  ["2024-11-04", "2024-11-02"],
  ["2024-11-03 01:30", "2024-11-02 23:30"],
  ["2024-04-10 12:00", "2024-03-10 00:00"],
  ["1969-12-31 23:59:59.500", "1970-01-01"],
  ["2000-01-01", "1900-01-01"],
];

/**
 * `[M, Q, y]` as `[integer, float]` for each pair of `pairs` as `[a, b]` and `[b, a]`, from Day.js
 * in America/New_York (not from yuga). The pairs with a DST change are not symmetric, as in
 * Day.js.
 */
const monthsExpected: [number, number][][][] = [
  [
    [
      [3, 3.4838709677419355],
      [1, 1.1612903225806452],
      [0, 0.2903225806451613],
    ],
    [
      [-3, -3.4838709677419355],
      [-1, -1.1612903225806452],
      [0, -0.2903225806451613],
    ],
  ],
  [
    [
      [0, 3.858024691358025e-10],
      [0, 1.286008230452675e-10],
      [0, 3.2150205761316875e-11],
    ],
    [
      [0, -3.7335722819593786e-10],
      [0, -1.2445240939864595e-10],
      [0, -3.111310234966149e-11],
    ],
  ],
  [
    [
      [12, 12],
      [4, 4],
      [1, 1],
    ],
    [
      [-12, -12],
      [-4, -4],
      [-1, -1],
    ],
  ],
  [
    [
      [1, 1],
      [0, 0.3333333333333333],
      [0, 0.08333333333333333],
    ],
    [
      [-1, -1],
      [0, -0.3333333333333333],
      [0, -0.08333333333333333],
    ],
  ],
  [
    [
      [1, 1],
      [0, 0.3333333333333333],
      [0, 0.08333333333333333],
    ],
    [
      [-1, -1],
      [0, -0.3333333333333333],
      [0, -0.08333333333333333],
    ],
  ],
  [
    [
      [12, 12],
      [4, 4],
      [1, 1],
    ],
    [
      [-12, -12],
      [-4, -4],
      [-1, -1],
    ],
  ],
  [
    [
      [13, 13.032301480484522],
      [4, 4.344100493494841],
      [1, 1.0860251233737102],
    ],
    [
      [-13, -13.032301480484522],
      [-4, -4.344100493494841],
      [-1, -1.0860251233737102],
    ],
  ],
  [
    [
      [11, 11.999999999626644],
      [3, 3.999999999875548],
      [0, 0.999999999968887],
    ],
    [
      [-11, -11.999999999626644],
      [-3, -3.999999999875548],
      [0, -0.999999999968887],
    ],
  ],
  [
    [
      [0, 0.9986541049798116],
      [0, 0.33288470165993717],
      [0, 0.08322117541498429],
    ],
    [
      [0, -0.9986541049798116],
      [0, -0.33288470165993717],
      [0, -0.08322117541498429],
    ],
  ],
  [
    [
      [0, 0.06762589928057554],
      [0, 0.022541966426858514],
      [0, 0.0056354916067146285],
    ],
    [
      [0, -0.06762589928057554],
      [0, -0.022541966426858514],
      [0, -0.0056354916067146285],
    ],
  ],
  [
    [
      [0, 0.0014388489208633094],
      [0, 0.00047961630695443646],
      [0, 0.00011990407673860912],
    ],
    [
      [0, -0.0013458950201884253],
      [0, -0.00044863167339614175],
      [0, -0.00011215791834903544],
    ],
  ],
  [
    [
      [0, 0.06577181208053691],
      [0, 0.02192393736017897],
      [0, 0.005480984340044743],
    ],
    [
      [0, -0.06577181208053691],
      [0, -0.02192393736017897],
      [0, -0.005480984340044743],
    ],
  ],
  [
    [
      [0, 0.002688172043010753],
      [0, 0.000896057347670251],
      [0, 0.00022401433691756275],
    ],
    [
      [0, -0.002688172043010753],
      [0, -0.000896057347670251],
      [0, -0.00022401433691756275],
    ],
  ],
  [
    [
      [1, 1.0158273381294964],
      [0, 0.3386091127098321],
      [0, 0.08465227817745803],
    ],
    [
      [-1, -1.0166666666666666],
      [0, -0.33888888888888885],
      [0, -0.08472222222222221],
    ],
  ],
  [
    [
      [0, -1.8667861412247078e-7],
      [0, -6.222620470749025e-8],
      [0, -1.5556551176872564e-8],
    ],
    [
      [0, 1.8667861412247078e-7],
      [0, 6.222620470749025e-8],
      [0, 1.5556551176872564e-8],
    ],
  ],
  [
    [
      [1200, 1200],
      [400, 400],
      [100, 100],
    ],
    [
      [-1200, -1200],
      [-400, -400],
      [-100, -100],
    ],
  ],
];

describe("the diff addon", () => {
  it("should leave a factory without it with no diff", () => {
    expect("diff" in base(0)).toBe(false);
    expect("diff" in base.with(locales)(0)).toBe(false);
  });

  it("should give the factory that has it diff", () => {
    const withDiff = base.with(diff);

    expect("diff" in withDiff(0)).toBe(true);
    expect(withDiff("2024-05-15").diff("2024-05-14", "day")).toBe(1);
  });
});

describe("diff", () => {
  describe("Day.js units over Temporal's zones", () => {
    // NOTE: The zone-dependent differences (offsets, DST changes, local mean time) are Temporal's in
    // the system's time zone, the units and rounding are Day.js's.
    describe.each(pairs)("%s and %s", (a, b) => {
      it.each(units)("should diff in %s", (unit) => {
        for (const [x, y] of [
          [a, b],
          [b, a],
        ] as [string, string][]) {
          const [from, to] = [at(x), at(y)];

          expect(yuga(x).diff(y, unit)).toBe(temporalDiff(from, to, unit));
          expect(yuga(x).diff(y, unit, true)).toBe(temporalDiff(from, to, unit, true));
          expect(yuga(x).diff(y, unit, { float: true })).toBe(temporalDiff(from, to, unit, true));
        }
      });
    });

    it.runIf(system === "America/New_York").each(pairs.map((pair, i) => [...pair, i] as const))(
      "should diff %s and %s in months, quarters and years as Day.js does",
      (a, b, i) => {
        [
          [a, b],
          [b, a],
        ].forEach(([x, y], order) => {
          (["M", "Q", "y"] as const).forEach((unit, k) => {
            const [whole, float] = monthsExpected[i]![order]![k]!;

            expect(yuga(x!).diff(y!, unit)).toBe(whole);
            expect(yuga(x!).diff(y!, unit, true)).toBe(float);
          });
        });
      }
    );

    it("should diff 2024-05-15 and 2024-01-31 by 3.48 months", () => {
      expect(yuga("2024-05-15").diff("2024-01-31", "M", true)).toBeCloseTo(3.48, 2);
      expect(yuga("2024-05-15").diff("2024-01-31", "M")).toBe(3);
      expect(yuga("2024-01-31").diff("2024-05-15", "M")).toBe(-3);
    });

    it("should default to milliseconds", () => {
      const [a, b] = ["2024-05-15 10:20", "2024-05-14 09:10:05"];

      expect(yuga(a).diff(b)).toBe(dayjs(a).diff(b));
      // NOTE: "D" (date) is not a diff unit in Day.js (nor Moment), it is milliseconds.
      expect(yuga(a).diff(b, "D")).toBe(dayjs(a).diff(b, "D"));
    });

    it.each(["Year", "MONTHS", "quarters", "Q", "q", "Days", "WEEK", "hours", "Minute", "seconds"])(
      "should accept the %s unit",
      (unit) => {
        const [a, b] = ["2024-05-15 10:20", "2023-01-31 09:10:05"];

        expect(yuga(a).diff(b, unit as base.Unit, true)).toBe(
          dayjs(a).diff(b, dayjsUnit(unit), true)
        );
      }
    );

    it("should diff from now when the date is omitted", () => {
      const instance = yuga("2020-01-01");

      expect(instance.diff(undefined, "d")).toBe(dayjs("2020-01-01").diff(undefined, "d"));
      expect(instance.diff()).toBeLessThan(0);
    });

    it("should parse every kind of parsable", () => {
      const instance = yuga("2024-05-15 10:20");
      const expected = dayjs("2024-05-15 10:20");
      const date = new Date(2024, 0, 31, 8);

      for (const unit of units) {
        expect(instance.diff("2024-01-31 08:00", unit, true)).toBe(
          expected.diff("2024-01-31 08:00", unit, true)
        );
        expect(instance.diff(date, unit, true)).toBe(expected.diff(date, unit, true));
        expect(instance.diff(+date, unit, true)).toBe(expected.diff(+date, unit, true));
        expect(instance.diff(yuga(date), unit, true)).toBe(expected.diff(dayjs(date), unit, true));
      }
    });

    it("should be NaN when invalid", () => {
      for (const unit of units) {
        expect(yuga(null).diff("2024-01-01", unit)).toBeNaN();
        expect(yuga("2024-01-01").diff(null, unit, true)).toBeNaN();
        expect(yuga("2024-01-01").diff("nope", unit, { exact: true })).toBeNaN();
      }
      // NOTE: Day.js gives `0` for months, quarters and years (its month difference ends in `|| 0`).
      expect(dayjs(null).diff("2024-01-01", "M")).toBe(0);
      expect(dayjs(null).diff("2024-01-01", "d")).toBeNaN();
    });

    it("should never return -0", () => {
      expect(Object.is(yuga("2024-01-01").diff("2024-01-01 00:00:00.001", "s"), 0)).toBe(true);
      expect(Object.is(yuga("2024-01-15").diff("2024-01-15", "M", true), 0)).toBe(true);
    });
  });

  describe("Time zones", () => {
    // NOTE: Tokyo doesn't change offsets in these ranges.
    const walls: [string, string][] = [
      ["2024-02-29T10:00", "2024-01-31T12:00"],
      ["2023-11-30T00:00", "2024-01-15T23:59:59.999"],
      ["2024-02-01T00:00", "2024-01-01T00:00"],
    ];

    // NOTE: `[M, Q, y]` as `[integer, float]` for `[a, b]` and `[b, a]`, from Day.js in Asia/Tokyo.
    const expected: [number, number][][][] = [
      [
        [
          [0, 0.9971264367816092],
          [0, 0.33237547892720304],
          [0, 0.08309386973180076],
        ],
        [
          [0, -0.9971264367816092],
          [0, -0.33237547892720304],
          [0, -0.08309386973180076],
        ],
      ],
      [
        [
          [-1, -1.5483870964008364],
          [0, -0.5161290321336122],
          [0, -0.12903225803340304],
        ],
        [
          [1, 1.5483870964008364],
          [0, 0.5161290321336122],
          [0, 0.12903225803340304],
        ],
      ],
      [
        [
          [1, 1],
          [0, 0.3333333333333333],
          [0, 0.08333333333333333],
        ],
        [
          [-1, -1],
          [0, -0.3333333333333333],
          [0, -0.08333333333333333],
        ],
      ],
    ];

    it.each(walls.map((wall, i) => [...wall, i] as const))(
      "should diff %s and %s in Asia/Tokyo",
      (a, b, i) => {
        [
          [a, b],
          [b, a],
        ].forEach(([x, y], order) => {
          (["M", "Q", "y"] as const).forEach((unit, k) => {
            const [whole, float] = expected[i]![order]![k]!;

            expect(zoned(x!, "Asia/Tokyo").diff(zoned(y!, "Asia/Tokyo"), unit)).toBe(whole);
            expect(zoned(x!, "Asia/Tokyo").diff(zoned(y!, "Asia/Tokyo"), unit, true)).toBe(float);
          });
        });
      }
    );

    it.each(walls)("should diff %s and %s in Asia/Tokyo like Temporal", (a, b) => {
      for (const unit of units) {
        const [from, to] = [at(a, "Asia/Tokyo"), at(b, "Asia/Tokyo")];

        expect(zoned(a, "Asia/Tokyo").diff(zoned(b, "Asia/Tokyo"), unit, true)).toBe(
          temporalDiff(from, to, unit, true)
        );
        expect(zoned(a, "Asia/Tokyo").diff(zoned(b, "Asia/Tokyo"), unit)).toBe(
          temporalDiff(from, to, unit)
        );
      }
    });

    it("should discount DST changes of other time zones from days and weeks", () => {
      // NOTE: DST starts on 2024-03-31 in London, the day is 23 hours long.
      const a = zoned("2024-04-01T12:00", "Europe/London");
      const b = zoned("2024-03-30T12:00", "Europe/London");

      expect(a.diff(b, "h")).toBe(47);
      expect(a.diff(b, "d")).toBe(2);
      expect(a.diff(b, "d", true)).toBe(2);
      expect(a.diff(b, "w", true)).toBe(2 / 7);
      expect(b.diff(a, "d")).toBe(-2);
    });

    it("should diff days in the years 0 to 99", () => {
      expect(
        zoned("0050-03-01T00:00", "UTC").diff(zoned("0050-02-01T12:00", "UTC"), "d", true)
      ).toBe(27.5);
      expect(
        zoned("0050-03-01T00:00", "Asia/Tokyo").diff(zoned("0049-03-01T00:00", "Asia/Tokyo"), "d")
      ).toBe(365);
    });

    it("should compare in the instance's time zone", () => {
      // NOTE: Jan 31 22:00 in New York is Feb 1 12:00 in Tokyo.
      const tokyo = zoned("2024-03-01T12:00", "Asia/Tokyo");
      const newYork = zoned("2024-01-31T22:00", "America/New_York");

      expect(tokyo.diff(newYork, "M", true)).toBe(1);
      expect(tokyo.diff(newYork, "d")).toBe(29);
      expect(tokyo.diff(newYork)).toBe(+tokyo - +newYork);
    });
  });

  describe("Exact", () => {
    it("should diff calendar months", () => {
      // NOTE: Jan 31 + 1 month is Feb 29.
      expect(exactInNewYork("2024-02-29", "2024-01-31", "M", true)).toBe(1);
      // NOTE: Feb 29 + 1 month is Mar 29, 2 days short of Mar 31 (of the 31 days to Apr 29, no DST
      // change in New York). Day.js anchors on Mar 31 - 1 month (Feb 29) instead and gives exactly 1.
      expect(exactInNewYork("2024-03-31", "2024-02-29", "M", true)).toBe(1 + 2 / 31);
      expect(yuga("2024-03-31").diff("2024-02-29", "M", true)).toBe(1);
      expect(exactInNewYork("2024-02-28", "2024-01-31", "M")).toBe(0);
      expect(exactInNewYork("2024-05-15", "2024-01-31", "M")).toBe(3);
      expect(exactInNewYork("2024-05-15", "2024-01-31", "M", true)).toBeCloseTo(3 + 15 / 31, 10);
      expect(exactInNewYork("2024-01-31", "2024-05-15", "M")).toBe(-3);
    });

    it("should diff calendar years and quarters", () => {
      expect(exactInNewYork("2025-02-28", "2024-02-29", "y", true)).toBe(1);
      expect(exactInNewYork("2024-02-29", "2023-02-28", "y", true)).toBeCloseTo(1 + 1 / 366, 10);
      expect(exactInNewYork("2024-07-31", "2024-01-31", "Q", true)).toBe(2);
      expect(exactInNewYork("2024-07-30", "2024-01-31", "quarter")).toBe(1);
    });

    it("should diff calendar days and weeks across DST", () => {
      // NOTE: 2024-03-10 is 23 hours long in New York.
      expect(exactInNewYork("2024-03-11", "2024-03-10", "d", true)).toBe(1);
      expect(exactInNewYork("2024-03-11 12:00", "2024-03-10", "d", true)).toBe(1.5);
      expect(exactInNewYork("2024-03-17", "2024-03-10", "w", true)).toBe(1);
      expect(exactInNewYork("2024-03-11", "2024-03-10", "h")).toBe(23);
    });

    it("should match the epoch difference for time units", () => {
      for (const [a, b] of pairs) {
        for (const unit of ["ms", "s", "m", "h"] as const) {
          expect(exact(a, b, unit, true)).toBe(temporalDiff(at(a), at(b), unit, true));
          expect(exact(a, b, unit)).toBe(temporalDiff(at(a), at(b), unit));
        }
      }
    });

    it("should default to milliseconds", () => {
      expect(exact("2024-05-15 10:20", "2024-05-15 10:19:59.999")).toBe(1);
    });

    it("should diff instances in different time zones", () => {
      const tokyo = zoned("2024-03-01T12:00", "Asia/Tokyo");

      expect(tokyo.diff(zoned("2024-01-31T22:00", "America/New_York"), "M", { exact: true })).toBe(
        1
      );
    });
  });

  describe("Exact against Temporal", () => {
    const zones = [undefined, "UTC", "Asia/Tokyo", "Europe/London", "America/Santiago"];
    const temporalUnits = {
      ms: "millisecond",
      s: "second",
      m: "minute",
      h: "hour",
      d: "day",
      w: "week",
      M: "month",
      y: "year",
    } as const;

    // NOTE: Temporal can't total the units of days and longer from the edges of the range
    // (±8.64e15), see below.
    const inRange = arb.epoch({ edges: false });

    test.prop([inRange, inRange, fc.constantFrom(...zones)], { numRuns: 150 })(
      "should be Temporal's `until` totaled in the unit in any time zone",
      (epoch, other, zone) => {
        const a = yuga.tz(epoch, zone);
        const b = yuga.tz(other, zone);
        const start = b.$T as Temporal.ZonedDateTime;
        const end = a.$T as Temporal.ZonedDateTime;

        for (const [unit, temporalUnit] of Object.entries(temporalUnits)) {
          const total = start
            .until(end, { largestUnit: temporalUnit })
            .total({ unit: temporalUnit, relativeTo: start });

          expect(a.diff(b, unit as base.Unit, { exact: true, float: true })).toBe(total + 0);
          expect(a.diff(b, unit as base.Unit, { exact: true })).toBe(Math.trunc(total) + 0);
        }

        const months = start.until(end, { largestUnit: "month" }).total({
          unit: "month",
          relativeTo: start,
        });

        expect(a.diff(b, "Q", { exact: true, float: true })).toBe(months / 3 + 0);
        expect(a.diff(b, "q", { exact: true })).toBe(Math.trunc(months / 3) + 0);
      }
    );

    // NOTE: From the edges of the range, the unit after the whole ones can end past it and
    // Temporal's `total` throws, the exact difference is `NaN` there (#122), never a throw.
    test.prop([arb.edge, arb.epoch(), arb.unit(units), fc.constantFrom(...zones)], {
      numRuns: 200,
      examples: [
        // NOTE: The shrunk counterexample (seed 20261202, path "0"), it threw "epoch days exceed
        // maximum range".
        [8.64e15, -8.64e15, "w", undefined],
        [-8.64e15, 0, "d", undefined],
      ],
    })(
      "should diff exactly from the edges of the range as Temporal, or NaN where it throws",
      (epoch, other, unit, zone) => {
        const a = yuga.tz(epoch, zone);
        const b = yuga.tz(other, zone);
        const start = b.$T as Temporal.ZonedDateTime;
        const end = a.$T as Temporal.ZonedDateTime;
        const temporalUnit = temporalUnits[unit === "Q" ? "M" : unit];

        // NOTE: Time units are exact time, they never use Temporal (and always have a number).
        if (["ms", "s", "m", "h"].includes(unit)) {
          expect(a.diff(b, unit, { exact: true, float: true })).toBe(
            (epoch - other) / lengths[unit as "ms" | "s" | "m" | "h"]
          );

          return;
        }

        let total = Number.NaN;

        try {
          total = start.until(end).total({ unit: temporalUnit, relativeTo: start });
        } catch {
          // NOTE: Past the range of Temporal, `NaN`.
        }

        const expected = (unit === "Q" ? total / 3 : total) + 0;

        expect(a.diff(b, unit, { exact: true, float: true })).toBe(expected);
        expect(a.diff(b, unit, { exact: true })).toBe(Math.trunc(expected) + 0);
      }
    );

    it("should diff exactly from the edges of the range", () => {
      // NOTE: The counterexamples, Temporal can't total them.
      expect(yuga(8.64e15).diff(-8.64e15, "w", { exact: true })).toBeNaN();
      expect(yuga(-8.64e15).diff(0, "d", { exact: true, float: true })).toBeNaN();
      expect(yuga.utc(8.64e15).diff(yuga.utc(0), "M", { exact: true })).toBeNaN();
      // NOTE: From the edge back to the epoch, Temporal's own total (New York's local mean time
      // was -04:56:02 at the edge).
      expect(
        yuga.tz(0, "America/New_York").diff(-8.64e15, "d", { exact: true, float: true })
      ).toBeCloseTo(99_999_999 + 86_162 / 86_400, 6);
      expect(yuga.utc(0).diff(yuga.utc(8.64e15), "M", { exact: true })).toBe(-3_285_488);
      // NOTE: Time units are exact time.
      expect(yuga(8.64e15).diff(-8.64e15, "h", { exact: true })).toBe(4_800_000_000);
    });

    it("should diff the instance's time zone against another one's", () => {
      // NOTE: `that` is moved into the instance's time zone first, the same as the default mode.
      const tokyo = zoned("2024-03-31T12:00", "Asia/Tokyo");
      const newYork = zoned("2024-02-29T22:00", "America/New_York");
      const start = Temporal.ZonedDateTime.from("2024-02-29T22:00[America/New_York]").withTimeZone(
        "Asia/Tokyo"
      );
      const end = Temporal.ZonedDateTime.from("2024-03-31T12:00[Asia/Tokyo]");

      for (const unit of ["d", "M", "y"] as const) {
        expect(tokyo.diff(newYork, unit, { exact: true, float: true })).toBe(
          start
            .until(end, { largestUnit: unit === "d" ? "day" : unit === "M" ? "month" : "year" })
            .total({
              unit: unit === "d" ? "day" : unit === "M" ? "month" : "year",
              relativeTo: start,
            })
        );
      }
      // NOTE: Mar 1 12:00 to Mar 31 12:00 in Tokyo.
      expect(tokyo.diff(newYork, "d", { exact: true })).toBe(30);
      expect(tokyo.diff(newYork.$e, "M", { exact: true, float: true })).toBe(30 / 31);
    });

    it("should diff dates in milliseconds, unknown units are NaN", () => {
      // NOTE: "D" (date) isn't a Temporal unit, it falls back to milliseconds the same as the
      // default mode. An unknown unit is `NaN` in both.
      expect(exact("2024-05-15", "2024-05-14", "D")).toBe(864e5);
      expect(exact("2024-05-15", "2024-05-14", "foo" as base.Unit)).toBeNaN();
      expect(yuga("2024-05-15").diff("2024-05-14", "foo" as base.Unit)).toBeNaN();
      expect(exactInNewYork("2024-03-11", "2024-03-10", "D")).toBe(23 * 36e5);
      expect(exact("2024-05-15", "2024-05-14", undefined, true)).toBe(864e5);
    });

    it("should only read float and exact from the options", () => {
      expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", {})).toBe(0);
      expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { float: true })).toBe(0.5);
      expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", false)).toBe(0);
      expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { exact: false, float: true })).toBe(
        0.5
      );
    });
  });

  describe("Intentional deviations", () => {
    it("should read lowercase q as quarters", () => {
      // NOTE: Neither Day.js nor Moment has a lowercase "q" alias, both diff it in milliseconds.
      expect(dayjs("2024-05-15").diff("2024-01-31", "q" as dayjs.OpUnitType)).toBe(
        +dayjs("2024-05-15") - +dayjs("2024-01-31")
      );
      expect(yuga("2024-05-15").diff("2024-01-31", "q")).toBe(1);
      // NOTE: 3 months from Jan 31 is Apr 30, plus 15 days of the 31 to May 31.
      expect(yuga("2024-05-15").diff("2024-01-31", "q", true)).toBeCloseTo((3 + 15 / 31) / 3, 12);
      expect(yuga("2024-01-31").diff("2024-05-15", "q")).toBe(-1);
      expect(yuga("2024-07-31").diff("2024-01-31", "q", { exact: true })).toBe(2);
    });

    it("should keep years 0-99 as written", () => {
      // NOTE: Day.js reads "0050" as 1950, so the same strings diff 1900 years apart there.
      expect(yuga("0050-01-01").diff("1950-01-01", "y")).toBe(-1900);
      expect(dayjs("0050-01-01").diff("1950-01-01", "y")).toBe(0);
      expect(yuga("0050-03-01").diff("0049-03-01", "M")).toBe(12);
      expect(yuga("0050-03-01").diff("0049-03-01", "d")).toBe(365);
      expect(yuga("0004-03-01").diff("0004-02-01", "d")).toBe(29);
      expect(yuga("0100-01-01").diff("0099-12-31", "h")).toBe(24);
    });

    it("should be NaN for every unit and mode when invalid", () => {
      // NOTE: Day.js gives `0` for invalid months, quarters and years, yuga (like Moment) `NaN`.
      for (const unit of [undefined, ...units, "q", "D", "foo"] as (base.Unit | undefined)[]) {
        for (const options of [
          undefined,
          false,
          true,
          { exact: true },
          { exact: true, float: true },
        ]) {
          expect(yuga(null).diff("2024-01-01", unit, options)).toBeNaN();
          expect(yuga("2024-01-01").diff(new Date(Number.NaN), unit, options)).toBeNaN();
          expect(yuga(Number.NaN).diff(Number.NaN, unit, options)).toBeNaN();
        }
      }
      for (const unit of ["M", "Q", "y"] as const) {
        expect(dayjs(null).diff("2024-01-01", unit)).toBe(0);
      }
    });
  });

  describe("Properties", () => {
    const propertyUnits = ["ms", "s", "m", "h", "d", "w", "M", "q", "y"] as const;

    // NOTE: Adding moves the edges of the range (±8.64e15) out of it.
    test.prop([arb.epoch({ edges: false }), arb.amount, arb.unit(propertyUnits)], {
      numRuns: 1500,
    })("should diff an added amount of any unit back to the amount", (epoch, amount, unit) => {
      const instance = yuga(epoch);
      const added = instance.add(amount, unit);
      const duration = {
        ms: { milliseconds: amount },
        s: { seconds: amount },
        m: { minutes: amount },
        h: { hours: amount },
        d: { days: amount },
        w: { weeks: amount },
        M: { months: amount },
        q: { months: amount * 3 },
        y: { years: amount },
      }[unit];
      const expected = at(epoch).add(duration);

      const reference = (a: number, b: number) => temporalDiff(at(a), at(b), unit);

      // NOTE: A date that lands in a DST gap moves out of it (00:00 is 01:00 on the day Santiago
      // skips midnight): less than the whole amount is then between them, the same as Temporal's
      // `since`. Only a wall clock the add keeps is the amount back.
      // NOTE: A start in the repeated hour of a DST end (Dublin, 1972-10-29 02:00 the second time,
      // epoch 89172000000) keeps its wall clock a year later, but the anchor one year back is the
      // first 02:00, an hour earlier: 1 year less an hour is between them (0.9999 years, and 0 whole
      // ones, the same in Temporal's `since`). Only a start whose wall clock reads
      // back as itself is the amount back.
      // NOTE: A target date the zone skipped (Kiritimati never had 1994-12-31, Apia 2011-12-30,
      // Kwajalein 1993-08-21) resolves to the next day: 1994-11-21 plus 40 days is 1995-01-01,
      // 41 days on. Only a target whose wall date exists is the amount back.
      const whole =
        /^(ms|s|m|h)$/.test(unit) ||
        (at(+added).toPlainDate().equals(at(epoch).toPlainDate().add(duration)) &&
          added.format("HH:mm:ss.SSS") === instance.format("HH:mm:ss.SSS") &&
          +yuga(instance.format("YYYY-MM-DDTHH:mm:ss.SSS")) === epoch);

      expect(+added).toBe(Number(expected.epochMilliseconds));
      if (whole) expect(added.diff(instance, unit)).toBe(amount);
      expect(added.diff(instance, unit)).toBe(reference(+added, epoch));
      expect(instance.diff(added, unit)).toBe(reference(epoch, +added));
      if (whole) expect(instance.diff(added, unit)).toBe(-amount);
    });

    // NOTE: From the edges of the range (±8.64e15) the month anchors are out of the range, yugajs
    // uses Temporal's (see below).
    const inRange = arb.epoch({ edges: false });

    // NOTE: The anchors are Temporal's `add` in the system's time zone, which moves a date out of a
    // day the zone skipped (in Kiritimati, 1971-01-31 + 287 months is 1994-12-01, 1994-12-31 was
    // skipped) or a DST gap (2001-04-29 02:00 in New York) the Temporal way.
    test.prop([inRange, inRange], {
      numRuns: 400,
      examples: [
        [786_189_660_000, 34_166_400_000],
        [988_430_400_000, 33_980_400_000],
        [33_894_000_000, 638_607_600_001],
      ],
    })("should match Temporal's anchors on any pair", (a, b) => {
      for (const unit of [...units, "q"] as const) {
        expect(yuga(a).diff(b, unit, true)).toBe(temporalDiff(at(a), at(b), unit, true));
        expect(yuga(a).diff(b, unit)).toBe(temporalDiff(at(a), at(b), unit));
      }
    });

    it("should diff months, quarters and years from the edges of the range", () => {
      // NOTE: A month anchor past the range can't be built (#122): the whole months are Temporal's,
      // and the part of the month past the range is measured over the months next to it.
      expect(yuga(8.64e15).diff(0, "M")).toBe(3_285_488);
      expect(yuga(-8.64e15).diff(0, "M")).toBe(-3_285_488);
      expect(yuga(8.64e15).diff(-8.64e15, "M")).toBe(6_570_976);
      expect(yuga(-8.64e15).diff(8.64e15, "q")).toBe(-2_190_325);
      expect(yuga(0).diff(8.64e15, "y")).toBe(-273_790);

      // NOTE: The fraction is inside its month, a valid pair is never `NaN`.
      for (const [a, b] of [
        [8.64e15, 0],
        [0, 8.64e15],
        [-8.64e15, 0],
        [0, -8.64e15],
        [8.64e15, -8.64e15],
      ]) {
        const months = yuga(a).diff(b, "M", true);

        expect(Math.trunc(months)).toBe(yuga(a).diff(b, "M"));
        expect(Math.abs(months % 1)).toBeGreaterThan(0);
      }

      // NOTE: Anchors in the range have a number.
      expect(yuga(8.64e15).diff(8.64e15 - 864e5, "M", true)).toBeGreaterThan(0);
    });
  });
});

describe("diff with a value that can't be read", () => {
  it("is NaN and never throws, in any unit", () => {
    const anchor = yuga("2024-05-15T10:00:00Z");

    for (const value of unreadableValues() as never[]) {
      expect(anchor.diff(value)).toBeNaN();
      expect(anchor.diff(value, "month", true)).toBeNaN();
    }
  });
});

describe("diff options that can't be read", () => {
  it("are ignored, and options on a prototype are honoured", () => {
    const a = yuga("2024-05-15T10:00:00Z");
    const b = yuga("2024-01-01T00:00:00Z");

    // NOTE: A function is no options object, it is a truthy `float` as it was.
    for (const value of unreadableValues() as never[]) {
      expect(() => a.diff(b, "day", value)).not.toThrow();
    }

    for (const value of (unreadableValues() as never[]).filter(
      (item) => typeof item === "object"
    )) {
      expect(a.diff(b, "day", value)).toBe(a.diff(b, "day"));
    }

    expect(a.diff(b, "day", Object.create({ float: true }))).toBe(a.diff(b, "day", true));
  });
});

describe("diff options that throw on one key", () => {
  it("are ignored", () => {
    const a = yuga("2024-05-15T10:00:00Z");
    const b = yuga("2024-01-01T00:00:00Z");
    const options = new Proxy(
      {},
      {
        get() {
          throw new Error("float");
        },
      }
    );

    expect(a.diff(b, "day", options)).toBe(a.diff(b, "day"));
  });
});
