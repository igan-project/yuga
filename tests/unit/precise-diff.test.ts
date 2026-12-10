import { preciseDiff } from "@/extension/precise-diff/index.js";
import { yuga } from "@/index.js";
import { test } from "@fast-check/vitest";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
// @ts-expect-error -- The plugin has no types.
import dayjsPreciseRange from "dayjs-precise-range";
import fc from "fast-check";
import moment from "moment";
import "moment-precise-range-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";

dayjs.extend(utc);
dayjs.extend(dayjsPreciseRange);

beforeAll(() => {
  yuga.extend(preciseDiff);
});

const moments = <(a: unknown, b: unknown, object?: boolean) => unknown>(
  (<{ preciseDiff: unknown }>(<unknown>moment)).preciseDiff
);
const dayjsPrecise = <(a: unknown, b: unknown, object?: boolean) => unknown>(
  (<{ preciseDiff: unknown }>(<unknown>dayjs)).preciseDiff
);

const unitNames = [
  "year",
  "month",
  "week",
  "day",
  "hour",
  "minute",
  "second",
  "millisecond",
] as const;
const modes = [
  "ceil",
  "floor",
  "expand",
  "trunc",
  "halfCeil",
  "halfFloor",
  "halfExpand",
  "halfTrunc",
  "halfEven",
] as const;

/**
 * Two ranges of units, the larger first.
 */
const range = fc
  .tuple(fc.integer({ min: 0, max: 7 }), fc.integer({ min: 0, max: 7 }))
  .map(([a, b]) => [unitNames[Math.min(a, b)]!, unitNames[Math.max(a, b)]!] as const);

const zone = fc.option(arb.zone, { nil: undefined });

const at = (epoch: number, tz?: string) => (tz ? yuga.tz(epoch, tz) : yuga(epoch));

/**
 * The same difference from Temporal: `from.until(to)` negated, its rounding mode the other way.
 */
const temporal = (
  a: yuga.Yuga,
  b: yuga.Yuga,
  largestUnit: string,
  smallestUnit: string,
  roundingMode: string
) => {
  const reverse: Record<string, string> = {
    ceil: "floor",
    floor: "ceil",
    halfCeil: "halfFloor",
    halfFloor: "halfCeil",
  };
  const from = a.toTemporal();

  return from
    .until(b.toTemporal().withTimeZone(from.timeZoneId), {
      largestUnit: largestUnit as Temporal.PluralizeUnit<Temporal.DateUnit>,
      smallestUnit: smallestUnit as Temporal.PluralizeUnit<Temporal.DateUnit | Temporal.TimeUnit>,
      roundingMode: (reverse[roundingMode] ?? roundingMode) as "trunc",
    })
    .negated();
};

const parts = (span: yuga.Duration) => {
  const { years, months, weeks, days, hours, minutes, seconds, milliseconds } = span.toTemporal();

  return [years, months, weeks, days, hours, minutes, seconds, milliseconds];
};

const temporalParts = (span: Temporal.Duration) => {
  const { years, months, weeks, days, hours, minutes, seconds, milliseconds } = span;

  return [years, months, weeks, days, hours, minutes, seconds, milliseconds];
};

const objectOf = (plugin: Record<string, unknown>) => ({
  years: plugin["years"],
  months: plugin["months"],
  days: plugin["days"],
  hours: plugin["hours"],
  minutes: plugin["minutes"],
  seconds: plugin["seconds"],
  firstDateWasLater: plugin["firstDateWasLater"],
});

/**
 * Whether the earlier day of the month is past the end of the month before the later date's: where
 * the plugins borrow the days of that month, and Temporal doesn't.
 */
const clamped = (first: number, second: number) => {
  const early = new Date(Math.min(first, second));
  const late = new Date(Math.max(first, second));
  const before = new Date(Date.UTC(late.getUTCFullYear(), late.getUTCMonth(), 0));

  return early.getUTCDate() > before.getUTCDate();
};

describe("preciseDiff", () => {
  describe("examples", () => {
    it("should count a month end the way Temporal does", () => {
      const start = yuga.utc("2025-01-31");
      const end = yuga.utc("2025-03-01");

      expect(end.preciseDiff(start, { smallest: "day" }).toISOString()).toBe("P1M1D");
      expect(start.preciseDiff(end, { smallest: "day" }).toISOString()).toBe("-P1M1D");
      expect(yuga.preciseDiff(start, end)).toBe("1 month 1 day");
    });

    it("should default to years down to milliseconds, truncated", () => {
      const span = yuga.utc("2025-03-02T01:02:03.456").preciseDiff(yuga.utc("2024-01-01"));

      expect(span.toISOString()).toBe("P1Y2M1DT1H2M3.456S");
      expect(parts(span)).toEqual([1, 2, 0, 1, 1, 2, 3, 456]);
    });

    it("should honour the largest and the smallest units", () => {
      const a = yuga.utc("2025-03-02T13:45:00");
      const b = yuga.utc("2024-01-01T00:00:00");

      expect(parts(a.preciseDiff(b, { largest: "month", smallest: "day" }))).toEqual([
        0, 14, 0, 1, 0, 0, 0, 0,
      ]);
      expect(parts(a.preciseDiff(b, { largest: "week", smallest: "day" }))).toEqual([
        0, 0, 60, 6, 0, 0, 0, 0,
      ]);
      expect(a.preciseDiff(b, { largest: "hours", smallest: "minutes" }).toISOString()).toBe(
        "PT10237H45M"
      );
      expect(a.preciseDiff(b, { largest: "hour", smallest: "hour" }).toISOString()).toBe(
        "PT10237H"
      );
    });

    it("should round the smallest unit, signed", () => {
      const a = yuga.utc("2024-05-15T10:40");
      const b = yuga.utc("2024-05-15T08:00");

      expect(a.preciseDiff(b, { smallest: "hour" }).toISOString()).toBe("PT2H");
      expect(a.preciseDiff(b, { smallest: "hour", roundingMode: "ceil" }).toISOString()).toBe(
        "PT3H"
      );
      expect(a.preciseDiff(b, { smallest: "hour", roundingMode: "halfExpand" }).toISOString()).toBe(
        "PT3H"
      );
      // NOTE: Negative, toward the later of the two is `ceil`.
      expect(b.preciseDiff(a, { smallest: "hour", roundingMode: "ceil" }).toISOString()).toBe(
        "-PT2H"
      );
      expect(b.preciseDiff(a, { smallest: "hour", roundingMode: "floor" }).toISOString()).toBe(
        "-PT3H"
      );
    });

    it("should measure the wall clock of the first instance's zone", () => {
      // NOTE: Berlin springs forward on 2024-03-31: a day of 23 hours.
      const a = yuga.tz("2024-04-01T00:00", "Europe/Berlin");
      const b = yuga.tz("2024-03-31T00:00", "Europe/Berlin");

      expect(a.preciseDiff(b).toISOString()).toBe("P1D");
      expect(a.preciseDiff(b, { largest: "hour" }).toISOString()).toBe("PT23H");
      // NOTE: `other` is moved into the zone of the first instance.
      expect(a.preciseDiff(yuga.utc("2024-03-30T23:00")).toISOString()).toBe("P1D");
      expect(yuga.utc("2024-03-30T23:00").preciseDiff(a).toISOString()).toBe("-PT23H");
    });

    it("should count calendar units in the first instance's zone in every form", () => {
      const a = yuga.tz("2024-04-01T00:00", "Europe/Berlin");
      const b = yuga.utc("2024-03-30T23:00");

      expect(a.preciseDiff(b).toISOString()).toBe("P1D");
      expect(a.preciseDiff(b, true)).toMatchObject({ days: 1, hours: 0, firstDateWasLater: true });
      expect(yuga.preciseDiff(a, b)).toBe("1 day");
      expect(yuga.preciseDiff(b, a)).toBe("23 hours");
      expect(b.preciseDiff(a, true)).toMatchObject({
        days: 0,
        hours: 23,
        firstDateWasLater: false,
      });
    });

    it("should be exact at the ends of the range", () => {
      const first = yuga.utc(-8.64e15);
      const last = yuga.utc(8.64e15 - 1);
      const span = last.preciseDiff(first, { largest: "hour" });

      expect(parts(span)).toEqual([0, 0, 0, 0, 4799999999, 59, 59, 999]);
      expect(parts(first.preciseDiff(last, { largest: "hour" }))).toEqual(
        parts(span).map((part) => -part + 0)
      );
    });

    it("should accept the spellings of units of the rest of yuga", () => {
      const a = yuga.utc("2025-03-02T13:45:30.500");
      const b = yuga.utc("2024-01-01");
      const longer = a.preciseDiff(b, { largest: "years", smallest: "second" });

      for (const [largest, smallest] of [
        ["y", "s"],
        ["Years", "Seconds"],
        ["YEAR" as "year", "SECOND" as "second"],
      ] as const)
        expect(parts(a.preciseDiff(b, { largest, smallest }))).toEqual(parts(longer));

      expect(a.preciseDiff(b, { largest: "M", smallest: "d" }).toISOString()).toBe("P14M1D");
      expect(parts(a.preciseDiff(b, { largest: "w", smallest: "D" }))).toEqual([
        0, 0, 60, 6, 0, 0, 0, 0,
      ]);
      expect(a.preciseDiff(b, { largest: "h", smallest: "m" }).toISOString()).toBe("PT10237H45M");
      expect(a.preciseDiff(b, { largest: "s", smallest: "ms" }).asMilliseconds()).toBe(+a - +b);
    });

    it("should accept parsables and an instance in the system's zone", () => {
      expect(yuga("2024-05-16T10:00").preciseDiff("2024-05-15T10:00").toISOString()).toBe("P1D");
      expect(
        yuga("2024-05-16")
          .preciseDiff(new Date(2024, 4, 15))
          .toISOString()
      ).toBe("P1D");
    });

    it("should be zero for the same instant", () => {
      const date = yuga.utc("2024-05-15");

      expect(date.preciseDiff(date).asMilliseconds()).toBe(0);
      expect(yuga.preciseDiff(date, date)).toBe("");
      expect(date.preciseDiff(date, true)).toEqual({
        years: 0,
        months: 0,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        firstDateWasLater: false,
      });
    });

    it("should give an invalid duration for an invalid instance", () => {
      const date = yuga.utc("2024-05-15");

      expect(yuga("nope").preciseDiff(date).asMilliseconds()).toBeNaN();
      expect(date.preciseDiff("nope").asMilliseconds()).toBeNaN();
      expect(yuga("nope").preciseDiff(yuga("nope")).asMilliseconds()).toBeNaN();
      expect(yuga.preciseDiff("nope", date)).toBe("");
      expect(Object.values(date.preciseDiff("nope", true))).toEqual([
        NaN,
        NaN,
        NaN,
        NaN,
        NaN,
        NaN,
        false,
      ]);
    });

    it("should throw for units Temporal doesn't have", () => {
      const date = yuga.utc("2024-05-15");

      expect(() => date.preciseDiff("2024-01-01", { largest: <never>"quarter" })).toThrow(
        RangeError
      );
      expect(() => date.preciseDiff("2024-01-01", { smallest: <never>"fortnight" })).toThrow(
        RangeError
      );
      expect(() => date.preciseDiff("2024-01-01", { largest: "day", smallest: "year" })).toThrow(
        RangeError
      );
      expect(() => date.preciseDiff("2024-01-01", { roundingMode: <never>"up" })).toThrow(
        RangeError
      );
    });

    it("should install the duration plugin", () => {
      expect(yuga.isDuration(yuga.utc("2024-05-15").preciseDiff("2024-05-14"))).toBe(true);
    });

    it("should be the object and the string of the plugins down to the second", () => {
      const a = yuga.utc("2025-03-02T01:02:03.999");
      const b = yuga.utc("2024-01-01");

      expect(a.preciseDiff(b, true)).toEqual({
        years: 1,
        months: 2,
        days: 1,
        hours: 1,
        minutes: 2,
        seconds: 3,
        firstDateWasLater: true,
      });
      expect(b.preciseDiff(a, true).firstDateWasLater).toBe(false);
      expect(yuga.preciseDiff(a, b)).toBe("1 year 2 months 1 day 1 hour 2 minutes 3 seconds");
      expect(yuga.preciseDiff(b, a)).toBe(yuga.preciseDiff(a, b));
    });
  });

  describe("against Temporal", () => {
    test.prop([arb.epoch(), arb.epoch(), zone, range, fc.constantFrom(...modes)], {
      numRuns: 2000,
    })(
      "should be ZonedDateTime#until, negated",
      (first, second, tz, [largest, smallest], mode) => {
        const a = at(first, tz);
        const b = at(second, tz === "UTC" ? undefined : tz);
        const options = { largest, smallest, roundingMode: mode };
        let expected: Temporal.Duration | undefined;

        try {
          expected = temporal(a, b, largest, smallest, mode);
        } catch {
          // NOTE: The range of dates (Temporal throws, yugajs's instances are invalid there).
        }

        if (!expected) return;

        expect(parts(a.preciseDiff(b, options))).toEqual(temporalParts(expected));
      },
      30_000
    );

    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, arb.zone], {
      numRuns: 1000,
    })(
      "should move other into the zone of the first instance",
      (first, second, tz, other) => {
        const a = at(first, tz);
        const b = yuga.tz(second, other);

        expect(parts(a.preciseDiff(b))).toEqual(parts(a.preciseDiff(yuga(second))));
      },
      30_000
    );
  });

  describe("round trip", () => {
    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, range], {
      numRuns: 2000,
    })(
      "should add back to the other instance with Temporal",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);
        const span = a.preciseDiff(b, { largest }).toTemporal();

        expect(a.toTemporal().subtract(span).epochMilliseconds).toBe(b.$e);
      },
      30_000
    );

    // NOTE: The duration plugin adds the years, then the months, each clamped to the end of the
    // month: from February 29 minus 5 years and 1 month it is January 28, Temporal's one step is
    // January 29. Without a day past the 28th, they are the same.
    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, range], {
      numRuns: 2000,
    })(
      "should subtract back to the other instance when no day is past the 28th",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);

        fc.pre(a.date() <= 28);
        expect(+a.subtract(a.preciseDiff(b, { largest }))).toBe(+b);
      },
      30_000
    );

    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, range], {
      numRuns: 1000,
    })(
      "should be signed like diff",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);
        const span = a.preciseDiff(b, { largest });

        expect(Math.sign(span.asMilliseconds())).toBe(Math.sign(a.diff(b)));
        // NOTE: Time units are exact.
        expect(a.preciseDiff(b, { largest: "millisecond" }).asMilliseconds()).toBe(a.diff(b));
      },
      30_000
    );
  });

  describe("against moment-precise-range-plugin and dayjs-precise-range", () => {
    // NOTE: Whole seconds (the plugins compare the seconds of the clock one by one, a fraction can
    // make one of them a second more than the exact difference) in UTC (the plugins read the wall
    // clock of the system's zone, DST changes it by an hour).
    const seconds = arb.epoch({ edges: false }).map((epoch) => Math.floor(epoch / 1e3) * 1e3);

    test.prop([seconds, seconds], { numRuns: 5000 })(
      "should be the plugins' object unless a month end is passed",
      (first, second) => {
        const ours = yuga.utc(first).preciseDiff(yuga.utc(second), true);
        const momentObject = <Record<string, unknown>>(
          moments(moment.utc(first), moment.utc(second), true)
        );
        const days = <Record<string, unknown>>(
          dayjsPrecise((<typeof dayjs>(<unknown>dayjs)).utc(first), dayjs.utc(second), true)
        );

        // NOTE: The two plugins are the same algorithm.
        expect(objectOf(days)).toEqual(objectOf(momentObject));

        if (!clamped(first, second)) expect(ours).toEqual(objectOf(momentObject));
        else expect(ours.firstDateWasLater).toBe(first > second);
      },
      30_000
    );

    test.prop([seconds, seconds], { numRuns: 2000 })(
      "should be the plugins' words unless a month end is passed",
      (first, second) => {
        if (clamped(first, second)) return;

        expect(yuga.preciseDiff(yuga.utc(first), yuga.utc(second))).toBe(
          <string>moments(moment.utc(first), moment.utc(second))
        );
        expect(yuga.preciseDiff(yuga.utc(first), yuga.utc(second))).toBe(
          <string>dayjsPrecise(dayjs.utc(first), dayjs.utc(second))
        );
      },
      30_000
    );

    // NOTE: Found by comparing 300,000 random pairs of seconds: 58 of them differ, all of them with
    // the earlier day past the end of the month before the later date. The plugins count the days
    // from the end of the month before, Temporal adds the months to the earlier date (a day too
    // far there is the end of the month) and counts the days that are left: 2001-10-31 plus 9 years
    // and 7 months is 2011-05-31, plus 30 days is 2011-06-30, where the plugins say 8 months and no
    // days, which is the end of June as well.
    it("should list where the plugins differ from Temporal at month ends", () => {
      const cases = [
        [
          "2001-10-31T04:53:52Z",
          "2011-07-01T03:49:18Z",
          "9 years 8 months 22 hours 55 minutes 26 seconds",
          "9 years 7 months 30 days 22 hours 55 minutes 26 seconds",
        ],
        [
          "2006-05-29T18:27:23Z",
          "2014-03-01T08:21:16Z",
          "7 years 9 months 13 hours 53 minutes 53 seconds",
          "7 years 8 months 30 days 13 hours 53 minutes 53 seconds",
        ],
        [
          "2009-05-30T06:00:25Z",
          "2013-03-01T01:20:54Z",
          "3 years 9 months 19 hours 20 minutes 29 seconds",
          "3 years 8 months 29 days 19 hours 20 minutes 29 seconds",
        ],
      ] as const;

      for (const [early, late, plugin, ours] of cases) {
        expect(moments(moment.utc(late), moment.utc(early))).toBe(plugin);
        expect(dayjsPrecise(dayjs.utc(late), dayjs.utc(early))).toBe(plugin);
        expect(yuga.preciseDiff(yuga.utc(late), yuga.utc(early))).toBe(ours);
        // NOTE: Both add back to the same instant from the earlier date.
        const span = yuga.utc(early).preciseDiff(late, { smallest: "second" });

        expect(+yuga.utc(early).subtract(span)).toBe(+yuga.utc(late));
      }
    });

    it("should count January 31 to March 1 the same as the plugins", () => {
      expect(yuga.preciseDiff("2025-01-31", "2025-03-01")).toBe("1 month 1 day");
      expect(moments(moment.utc("2025-03-01"), moment.utc("2025-01-31"))).toBe("1 month 1 day");
    });
  });
});
