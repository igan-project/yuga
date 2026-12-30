import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";

const yuga = valid(base.with(diff, locales, format));

// NOTE: Wall-clock values in a time zone other than the system's, as the shared helper but built by
// the factory that has `diff`.
const zoned = (wall: string, zone: string) =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));
import * as arb from "./arbitraries.js";
import { valid, read } from "../shared/valid.js";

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
 * of a DST gap or a skipped day the Temporal way. A `b` in the second pass of a repeated hour, at
 * the wall time of the anchor (in the first pass), is the anchor: a whole month, as Temporal's
 * `until` counts from that side. Not with no whole month, the anchor is then `a` itself.
 */
const monthsBetween = (a: Temporal.ZonedDateTime, b: Temporal.ZonedDateTime): number => {
  if (a.day < b.day) return -monthsBetween(b, a);

  const whole = (b.year - a.year) * 12 + (b.month - a.month);
  let anchor = a.add({ months: whole });

  if (
    whole !== 0 &&
    b.epochMilliseconds > anchor.epochMilliseconds &&
    b.toPlainDateTime().equals(anchor.toPlainDateTime())
  )
    anchor = b;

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
    const withDiff = valid(base.with(diff));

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

    it.runIf(system === "America/New_York").each(pairs.map(([a, b], i) => [a, b, i] as const))(
      "should diff %s and %s in months, quarters and years as Day.js does",
      (a, b, i) => {
        [
          [a, b],
          [b, a],
        ].forEach(([x, y], order) => {
          (["M", "Q", "y"] as const).forEach((unit, k) => {
            const [whole, float] = monthsExpected[i]![order]![k]!;

            expect(yuga(x).diff(y, unit)).toBe(whole);
            expect(yuga(x).diff(y, unit, true)).toBe(float);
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
    });

    it.each(["date", "dates", "Date", "DATE"])("should be NaN for %s", (unit) => {
      expect(yuga("2024-05-15").diff(yuga("2024-05-01"), <never>unit)).toBeNaN();
    });

    // NOTE: `"date"` and `"D"` aren't units, `"D"` reads as `"d"` (case doesn't matter).
    it.each(["D", "d", "days", "DAYS"] as const)("should count days for the %s unit", (unit) => {
      const dates = [
        [yuga("2024-05-15 10:20"), yuga("2024-05-01 23:00")],
        // NOTE: Across both changes of the offset, where elapsed days and the wall clock's differ.
        [
          zoned("2024-03-11T00:00", "America/New_York"),
          zoned("2024-03-10T00:00", "America/New_York"),
        ],
        [
          zoned("2024-11-03T00:00", "America/New_York"),
          zoned("2024-11-04T00:00", "America/New_York"),
        ],
        [zoned("2024-01-01T00:00", "Asia/Tokyo"), yuga("2023-01-01T00:00:00Z")],
      ] as const;

      for (const [a, b] of dates) {
        expect(a.diff(b, unit)).toBe(a.diff(b, "day"));
        expect(a.diff(b, unit, true)).toBe(a.diff(b, "day", true));
        expect(b.diff(a, unit, { float: true })).toBe(b.diff(a, "day", true));
      }

      expect(yuga("2024-03-11").diff("2024-03-01", unit)).toBe(10);
      expect(yuga("x").diff("2024-03-01", unit)).toBeNaN();
      expect(yuga("2024-03-01").diff("x", unit)).toBeNaN();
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
        for (const options of [undefined, false, true, { float: true }]) {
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
    // NOTE: The examples start in the second pass of a repeated hour of the zone named (#689, #690).
    test.prop([arb.epoch({ edges: false }), arb.amount, arb.unit(propertyUnits)], {
      numRuns: 1500,
      examples: [
        // Europe/Dublin and Antarctica/Troll, 2011-10-30
        [1_319_936_400_000, 1, "y"],
        // Europe/Dublin, 2000-10-29
        [972_781_200_000, 5, "M"],
        // Pacific/Chatham, 1978-03-05
        [257_868_000_000, 1, "M"],
      ],
    })("should diff an added amount of any unit back to the amount", (epoch, amount, unit) => {
      const instance = yuga(epoch);
      const added = read(instance.add(amount, unit));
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
      // NOTE: A start in the repeated hour of a DST end keeps its wall clock too, and is a whole
      // month, quarter or year before the same wall time (the anchor back is the first pass).
      // NOTE: A target date the zone skipped (Kiritimati never had 1994-12-31, Apia 2011-12-30,
      // Kwajalein 1993-08-21) resolves to the next day: 1994-11-21 plus 40 days is 1995-01-01,
      // 41 days on. Only a target whose wall date exists is the amount back.
      const whole =
        /^(ms|s|m|h)$/.test(unit) ||
        (at(+added).toPlainDate().equals(at(epoch).toPlainDate().add(duration)) &&
          added.format("HH:mm:ss.SSS") === instance.format("HH:mm:ss.SSS"));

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

describe("diff without the precise-diff addon", () => {
  it("should ignore the exact option", () => {
    const a = yuga("2024-03-31");
    const b = yuga("2024-02-29");

    for (const unit of ["d", "w", "M", "q", "y", "h"] as const) {
      // @ts-expect-error -- the types take `exact` with the precise-diff addon only.
      expect(a.diff(b, unit, { exact: true })).toBe(a.diff(b, unit));
      // @ts-expect-error -- the types take `exact` with the precise-diff addon only.
      expect(a.diff(b, unit, { exact: true, float: true })).toBe(a.diff(b, unit, true));
    }

    // NOTE: Day.js's month anchors, the exact difference is 1 + 2 / 31.
    // @ts-expect-error -- the types take `exact` with the precise-diff addon only.
    expect(a.diff(b, "M", { exact: true, float: true })).toBe(1);
  });

  it("should read float from the options", () => {
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", {})).toBe(0);
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { float: true })).toBe(0.5);
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", false)).toBe(0);
  });
});

describe("diff options", () => {
  it("honours options on a prototype", () => {
    const a = yuga("2024-05-15T10:00:00Z");
    const b = yuga("2024-01-01T00:00:00Z");

    expect(a.diff(b, "day", Object.create({ float: true }))).toBe(a.diff(b, "day", true));
  });
});

// NOTE: The starts of #689 and #690, in the second pass of a repeated hour, in their zones (the
// property only has them as examples in the zone of the run).
describe("an added amount from a repeated hour", () => {
  it.each([
    ["Europe/Dublin", 1_319_936_400_000, 1, "year"],
    ["Antarctica/Troll", 1_319_936_400_000, 1, "year"],
    ["Europe/Dublin", 972_781_200_000, 5, "month"],
    ["Pacific/Chatham", 257_868_000_000, 1, "month"],
  ] as const)("should diff back in %s from %d", (zone, epoch, amount, unit) => {
    const start = yuga(Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone));
    const added = start.add(amount, unit);

    expect(added.diff(start, unit)).toBe(amount);
    expect(start.diff(added, unit)).toBe(-amount);
  });
});

// NOTE: The two passes of a repeated wall time are apart by the change of the clock (an hour here),
// a part of a month, as Temporal's `until` (`PT1H`) and Moment.js count it, not equal.
it("should count the hour between the passes of a repeated wall time as a part of a month", () => {
  const first = yuga(Temporal.ZonedDateTime.from("2017-02-18T23:59:00-02:00[America/Sao_Paulo]"));
  const second = first.add(1, "hour");

  // NOTE: The month from the first pass to 2017-03-18 23:59 is 673 hours.
  expect(first.diff(second, "month", true)).toBeCloseTo(-1 / 673, 12);
  expect(first.diff(second, "quarter", true)).toBeCloseTo(-1 / 673 / 3, 12);
  expect(first.diff(second, "year", true)).toBeCloseTo(-1 / 673 / 12, 12);
  expect(second.diff(first, "month", true)).toBeGreaterThan(0);
  expect(first.diff(second, "month")).toBe(0);
});

// NOTE: A start in the second pass of a repeated hour is a whole month, quarter or year before the
// same wall time, as for Temporal.
describe("calendar units from a repeated hour", () => {
  const cases = [
    ["America/New_York", "2026-11-01T01:30:00"],
    ["Europe/London", "2026-10-25T01:30:00"],
    ["Asia/Jerusalem", "2026-10-25T01:30:00"],
  ] as const;

  it.each(cases)("should count them in %s", (zone, wall) => {
    for (const disambiguation of ["earlier", "later"] as const) {
      const repeated = Temporal.PlainDateTime.from(wall).toZonedDateTime(zone, { disambiguation });
      const others = [{ months: 1 }, { months: 3 }, { years: 1 }, { months: -1 }, { years: -1 }];

      for (const duration of others) {
        const other = repeated.add(duration);

        for (const unit of ["month", "quarter", "year"] as const) {
          // NOTE: Temporal counts from the repeated time, the other direction is its negative.
          const months = repeated.until(other, { largestUnit: "month" }).months;
          const expected = Math.trunc(months / { month: 1, quarter: 3, year: 12 }[unit]) + 0;
          const name = `${repeated} ${other} ${unit}`;
          const forward = yuga(other).diff(yuga(repeated), unit);
          const back = yuga(repeated).diff(yuga(other), unit);

          expect([name, forward, back]).toEqual([name, expected, 0 - expected]);
        }
      }
    }
  });
});

describe("microseconds and nanoseconds", () => {
  const x = yuga.utc("2024-05-15T10:00:01.000Z");
  const w = yuga.utc("2024-05-15T10:00:00.000999999Z");

  it("should count the exact difference", () => {
    expect(x.diff(w, "s", true)).toBe(0.999_000_001);
    expect(x.diff(w, "s")).toBe(0);
    expect(x.diff(w)).toBe(999);
    expect(w.diff(x)).toBe(-999);
    expect(x.diff(w, "us")).toBe(999_000);
    expect(x.diff(w, "microsecond", true)).toBe(999_000.001);
    expect(x.diff(w, "ns")).toBe(999_000_001);
    expect(w.diff(x, "nanoseconds")).toBe(-999_000_001);
  });

  it("should not round to a whole month or year a nanosecond short of it", () => {
    const from = yuga.utc("2024-05-15T10:00:00.000000100Z");

    expect(yuga.utc("2025-05-15T10:00:00.000000099Z").diff(from, "y")).toBe(0);
    expect(yuga.utc("3024-05-15T10:00:00.000000099Z").diff(from, "M")).toBe(11_999);
    expect(yuga.utc("3024-05-15T10:00:00.000000099Z").diff(from, "y")).toBe(999);
    expect(yuga.utc("3024-05-15T10:00:00.000000100Z").diff(from, "y")).toBe(1000);
  });

  const epoch = fc.bigInt({ min: -4_000_000_000n * 10n ** 9n, max: 4_000_000_000n * 10n ** 9n });
  const zones = ["UTC", "America/New_York", "Pacific/Chatham"] as const;

  test.prop([epoch, epoch, fc.constantFrom(...zones)])(
    "should truncate as Temporal does",
    (a, b, zone) => {
      const date = (nanoseconds: bigint) =>
        new Temporal.ZonedDateTime(nanoseconds, zone, "iso8601");
      const [from, to] = [date(b), date(a)];
      const [first, second] = [yuga(from), yuga(to)];
      const exact = { largestUnit: "hour" } as const;
      const time = from.until(to, exact);

      expect(second.diff(first, "h")).toBe(time.hours + 0);
      expect(second.diff(first, "s")).toBe(Number((a - b) / 1_000_000_000n));
      expect(second.diff(first, "ms")).toBe(Number((a - b) / 1_000_000n) + 0);
    }
  );
});

describe("A difference between the start and the end of a unit", () => {
  const whole = valid(base.with(diff, bounds));
  const date = whole.utc("2024-05-15T10:20:30");

  it("should be 1 ns short of the unit, truncated to none", () => {
    for (const unit of <const>["day", "week", "month", "quarter", "year"]) {
      const start = date.startOf(unit);
      const end = date.endOf(unit);

      expect([unit, end.diff(start, unit), start.diff(end, unit)]).toEqual([unit, 0, 0]);
      expect(end.diff(start, unit, true)).toBeLessThan(1);
      expect(start.diff(end, unit, true)).toBeGreaterThan(-1);
    }

    expect(date.endOf("year").diff(date.startOf("year"), "month")).toBe(11);
    expect(date.startOf("year").diff(date.endOf("year"), "month")).toBe(-11);
    expect(date.endOf("year").add(1, "ns").diff(date.startOf("year"), "year")).toBe(1);
    expect(date.endOf("day").diff(date.startOf("day"))).toBe(86399999);
  });

  it("should count the months to a date 1 ns past a whole number of them", () => {
    const { utc } = whole;

    expect(utc("2025-01-01").diff(utc("2024-01-31").endOf("month"), "month")).toBe(11);
    expect(utc("2025-02-01").diff(utc("2024-01-31").endOf("day"), "year")).toBe(1);
    expect(utc("2022-01-01").diff(utc("2024-01-31T23:59:59.999999999"), "month")).toBe(-24);
  });

  // NOTE: A date within a millisecond of the start of a unit (the one before it ends 1 ns earlier),
  // and another one up to 40 units away.
  const offset = fc.constantFrom(-1_000_000, -1000, -1, 0, 1, 1000, 1_000_000);

  test.prop(
    [
      fc.integer({ min: 0, max: 2.5e12 }),
      fc.constantFrom("UTC", "America/New_York", "America/Havana", "Pacific/Chatham"),
      fc.constantFrom("month" as const, "quarter" as const, "year" as const),
      fc.integer({ min: -40, max: 40 }),
      offset,
      offset,
    ],
    { numRuns: 500 }
  )("should truncate near the ends of units as Temporal does", (epoch, zone, unit, k, x, y) => {
    const start = whole.tz(epoch, zone).startOf(unit);
    const first = start.add(x, "ns");
    const second = read(start.add(k, unit)).add(y, "ns");

    for (const [a, b] of [
      [first, second],
      [second, first],
    ]) {
      const [to, from] = [a!.toTemporal(), b!.toTemporal()];
      const day = Math.max(to.day, from.day);

      const by = { largestUnit: "month", smallestUnit: "month" } as const;
      const { months } = from.until(to, by);

      // NOTE: The two differ where months don't move both ways alike, and only there: Temporal adds
      // them to `b`, `diff` to the date later in its month (Day.js and Moment.js). A day that the
      // other month lacks is clamped to its last one, a whole month for `diff` only, and a wall
      // clock that a gap skips moves past the other date from one end only.
      if (day > 28 && day > Math.min(to.daysInMonth, from.daysInMonth)) continue;
      if (to.until(from, by).months + months !== 0) continue;

      for (const [name, size] of [
        ["month", 1],
        ["quarter", 3],
        ["year", 12],
      ] as const) {
        expect([name, a!.diff(b, name)]).toEqual([name, Math.trunc(months / size) + 0]);
      }
    }
  });
});

describe("an instance without nanoseconds, of an older copy of the library", () => {
  it("should count as one with none", () => {
    const older = valid(base.with(diff));
    const start = older.utc("2024-01-01T00:00:00Z");
    const later = older.utc("2024-03-02T00:00:00Z");
    const old = older.utc("2024-03-02T00:00:00Z");

    Reflect.deleteProperty(old, "$n");
    for (const unit of ["month", "day", "ms", "ns"] as const)
      expect(start.diff(old, unit, true)).toBe(start.diff(later, unit, true));
  });
});
