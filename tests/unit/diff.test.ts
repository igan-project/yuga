import { Yuga, yuga } from "@/index.js";
import dayjs from "dayjs";
import moment from "moment";
import { test } from "@fast-check/vitest";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { offsetHasSeconds, zoned } from "./helpers.js";

const units = ["ms", "s", "m", "h", "d", "w", "M", "Q", "y"] as const;

const lengthOf: Record<string, number> = { ms: 1, s: 1e3, m: 6e4, h: 36e5 };

// NOTE: Day.js reads lowercase "q" as an unknown unit (milliseconds), yuga reads it as a quarter.
const dayjsUnit = (unit: string) => (unit === "q" ? "Q" : unit) as dayjs.OpUnitType;

const exact = (a: string, b: string, unit?: yuga.Unit, float?: boolean) =>
  yuga(a).diff(b, unit, { exact: true, float });

/**
 * `exact` with both dates in New York, for the differences its DST changes (2024-03-10 and
 * 2024-11-03) and its offsets give.
 */
const exactInNewYork = (a: string, b: string, unit?: yuga.Unit, float?: boolean) =>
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

describe("diff", () => {
  describe("Day.js parity", () => {
    describe.each(pairs)("%s and %s", (a, b) => {
      it.each(units)("should diff in %s", (unit) => {
        // NOTE: Day.js's day and week diffs take out the difference of its offsets, which are off
        // where the system zone's has seconds (see `offsetHasSeconds`).
        if (
          (unit === "d" || unit === "w") &&
          [a, b].some((value) => offsetHasSeconds(+dayjs(value)))
        ) {
          return;
        }

        for (const [x, y] of [
          [a, b],
          [b, a],
        ]) {
          expect(yuga(x).diff(y, unit)).toBe(dayjs(x).diff(y, unit));
          expect(yuga(x).diff(y, unit, true)).toBe(dayjs(x).diff(y, unit, true));
          expect(yuga(x).diff(y, unit, { float: true })).toBe(dayjs(x).diff(y, unit, true));
        }
      });
    });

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

        expect(yuga(a).diff(b, unit as yuga.Unit, true)).toBe(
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
    // NOTE: Neither Tokyo nor New York (in winter) change offsets in these ranges, so the walls
    // diff the same as Day.js does in the system's time zone (its month anchors too).
    const walls: [string, string][] = [
      ["2024-02-29T10:00", "2024-01-31T12:00"],
      ["2023-11-30T00:00", "2024-01-15T23:59:59.999"],
      ["2024-02-01T00:00", "2024-01-01T00:00"],
    ];

    it.each(walls)("should diff %s and %s in Asia/Tokyo", (a, b) => {
      for (const unit of units) {
        expect(zoned(a, "Asia/Tokyo").diff(zoned(b, "Asia/Tokyo"), unit, true)).toBe(
          dayjs(a).diff(b, unit, true)
        );
        expect(zoned(a, "Asia/Tokyo").diff(zoned(b, "Asia/Tokyo"), unit)).toBe(
          dayjs(a).diff(b, unit)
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

    it("should match Day.js for time units", () => {
      for (const [a, b] of pairs) {
        for (const unit of ["ms", "s", "m", "h"] as const) {
          expect(exact(a, b, unit, true)).toBe(dayjs(a).diff(b, unit, true));
          expect(exact(a, b, unit)).toBe(dayjs(a).diff(b, unit));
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
        const a = Yuga.create(epoch, zone);
        const b = Yuga.create(other, zone);
        const start = b.$T as Temporal.ZonedDateTime;
        const end = a.$T as Temporal.ZonedDateTime;

        for (const [unit, temporalUnit] of Object.entries(temporalUnits)) {
          const total = start
            .until(end, { largestUnit: temporalUnit })
            .total({ unit: temporalUnit, relativeTo: start });

          expect(a.diff(b, unit as yuga.Unit, { exact: true, float: true })).toBe(total + 0);
          expect(a.diff(b, unit as yuga.Unit, { exact: true })).toBe(Math.trunc(total) + 0);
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
        const a = Yuga.create(epoch, zone);
        const b = Yuga.create(other, zone);
        const start = b.$T as Temporal.ZonedDateTime;
        const end = a.$T as Temporal.ZonedDateTime;
        const temporalUnit = temporalUnits[unit === "Q" ? "M" : unit];

        // NOTE: Time units are exact time, they never use Temporal (and always have a number).
        if (["ms", "s", "m", "h"].includes(unit)) {
          expect(a.diff(b, unit, { exact: true, float: true })).toBe(
            (epoch - other) / lengthOf[unit]!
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
      expect(exact("2024-05-15", "2024-05-14", "foo" as yuga.Unit)).toBeNaN();
      expect(yuga("2024-05-15").diff("2024-05-14", "foo" as yuga.Unit)).toBeNaN();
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
      for (const unit of [undefined, ...units, "q", "D", "foo"] as (yuga.Unit | undefined)[]) {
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
      // NOTE: Day.js core doesn't add quarters, and its months move a time out of a DST gap on
      // the 1st of the target month (see manipulate.test.ts), Moment adds them the same as yuga.
      const expected =
        unit === "M" || unit === "q" || unit === "y"
          ? moment(epoch).add(amount, unit === "q" ? "Q" : unit)
          : dayjs(epoch).add(amount, unit);

      // NOTE: Day.js's month difference anchors on its own `add`, so it inherits the DST gap too.
      const reference = (a: number, b: number) =>
        unit === "M" || unit === "q" || unit === "y"
          ? moment(a).diff(b, unit === "q" ? "Q" : unit)
          : dayjs(a).diff(b, unit);

      // NOTE: A date that lands in a DST gap moves out of it (00:00 is 01:00 on the day Santiago
      // skips midnight): less than the whole amount is then between them, the same as Temporal's
      // `since`. Only a wall clock the add keeps is the amount back.
      // NOTE: A start in the repeated hour of a DST end (Dublin, 1972-10-29 02:00 the second time,
      // epoch 89172000000) keeps its wall clock a year later, but the anchor one year back is the
      // first 02:00, an hour earlier: 1 year less an hour is between them (0.9999 years, and 0 whole
      // ones, the same in Moment.js and Temporal's `since`). Only a start whose wall clock reads
      // back as itself is the amount back.
      const whole =
        /^(ms|s|m|h)$/.test(unit) ||
        (added.format("HH:mm:ss.SSS") === instance.format("HH:mm:ss.SSS") &&
          +yuga(instance.format("YYYY-MM-DDTHH:mm:ss.SSS")) === epoch);

      expect(+added).toBe(+expected);
      if (whole) expect(added.diff(instance, unit)).toBe(amount);
      expect(added.diff(instance, unit)).toBe(reference(+added, epoch));
      expect(instance.diff(added, unit)).toBe(reference(epoch, +added));
      if (whole) expect(instance.diff(added, unit)).toBe(-amount);
    });

    // NOTE: From the edges of the range (±8.64e15), Day.js (and Moment.js) give 0 months, quarters
    // and years in New York, which are out of the range of their anchors, yugajs Temporal's (see
    // below).
    const inRange = arb.epoch({ edges: false });

    // NOTE: Day.js's month anchors are its own `add`, which is wrong in a day the system's time zone
    // skipped (in Kiritimati, 1971-01-31 + 287 months is 1994-12-01, 1994-12-31 was skipped), Moment
    // anchors the same way with its `add`, which isn't: it's the reference for months. It's wrong
    // in New York too, when the 1st of the anchor's month is the day DST starts (2001-04-01): its
    // 2001-04-29 02:00 is 03:00, 1 hour (0.0013 of a month) off.
    test.prop([inRange, inRange], {
      numRuns: 400,
      examples: [
        [786_189_660_000, 34_166_400_000],
        // NOTE: Day.js anchors 1971-01-29 02:00 + 363 months on 2001-04-29 03:00, not 02:00.
        [988_430_400_000, 33_980_400_000],
        // NOTE: Day.js's anchors, 1 hour off, make the fraction differ in the 13th digit.
        [33_894_000_000, 638_607_600_001],
      ],
    })("should match Day.js on any pair (Moment.js for months)", (a, b) => {
      for (const unit of [...units, "q"] as const) {
        const reference = (float?: boolean) =>
          unit === "M" || unit === "Q" || unit === "q" || unit === "y"
            ? moment(a).diff(b, unit === "q" ? "Q" : unit, float)
            : dayjs(a).diff(b, dayjsUnit(unit), float);

        expect(yuga(a).diff(b, unit, true)).toBe(reference(true));
        expect(yuga(a).diff(b, unit)).toBe(reference());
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
