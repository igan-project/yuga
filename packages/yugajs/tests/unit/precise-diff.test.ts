// cspell:ignore truncx xtrunc
import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { test } from "@fast-check/vitest";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
// @ts-expect-error -- The addon has no types.
import dayjsPreciseRange from "dayjs-precise-range";
import * as fc from "fast-check";
import moment from "moment";
// @ts-expect-error -- Vite's `?raw` text import has no types here.
import momentPreciseRange from "moment-precise-range-plugin/moment-precise-range.js?raw";
import { Temporal as Oracle } from "temporal-polyfill/implementation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";
import { useDateBackedZone, useSystemZone } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

// NOTE: The plugin is a script that `require`s Moment.js, in a browser the one Vite serves has no
// `fn` (see `round.test.ts`): it is run with the Moment.js the tests import.
new Function("require", <string>momentPreciseRange)(() => moment);

dayjs.extend(utc);
dayjs.extend(dayjsPreciseRange);

const yuga = valid(core.with(preciseDiff, diff, locales));

type Precise<Input> = (a: Input, b: Input, object?: boolean) => string | yugaType.PreciseDiffObject;

const moments = (<typeof moment & { preciseDiff: Precise<moment.Moment> }>moment).preciseDiff;
const dayjsPrecise = (<typeof dayjs & { preciseDiff: Precise<dayjs.Dayjs> }>dayjs).preciseDiff;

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
 * The modes that don't depend on the sign of the result (the others are checked against the
 * arithmetic of the rounding, see "rounding modes").
 */
const symmetric = ["expand", "trunc", "halfExpand", "halfTrunc", "halfEven"] as const;

/**
 * The same difference from Temporal: from the earlier instance to the later in the time zone of
 * `a`, negated when `a` is the earlier.
 */
const temporal = (
  a: yugaType.Yuga,
  b: yugaType.Yuga,
  largestUnit: string,
  smallestUnit: string,
  roundingMode: string,
  plain = false
) => {
  const id = a.toTemporal().timeZoneId;
  const [from, to] = (a.$e > b.$e ? [b, a] : [a, b]).map((x) => x.toTemporal().withTimeZone(id));
  const options = {
    largestUnit: largestUnit as Temporal.PluralizeUnit<Temporal.DateUnit>,
    // NOTE: `plain` is Temporal's `until` without rounding, see the test of fold days below.
    ...(plain
      ? {}
      : {
          smallestUnit: smallestUnit as Temporal.PluralizeUnit<
            Temporal.DateUnit | Temporal.TimeUnit
          >,
          roundingMode: roundingMode as "trunc",
        }),
  };

  try {
    const span = from!.until(to!, options);

    return a.$e > b.$e ? span : span.negated();
  } catch {
    // NOTE: Past the range of dates counting forward, back from the later one (the modes the tests
    // round by are the same both ways).
    const span = to!.until(from!, options);

    return a.$e > b.$e ? span.negated() : span;
  }
};

const parts = (span: yugaType.Duration) => {
  // NOTE: Past the range of dates the duration is invalid, like Temporal's `RangeError`.
  if (!span.isValid()) throw new RangeError("Invalid Duration");

  const { years, months, weeks, days, hours, minutes, seconds, milliseconds } = span.toTemporal()!;

  return [years, months, weeks, days, hours, minutes, seconds, milliseconds];
};

const temporalParts = (span: Temporal.Duration) => {
  const { years, months, weeks, days, hours, minutes, seconds, milliseconds } = span;

  return [years, months, weeks, days, hours, minutes, seconds, milliseconds];
};

/**
 * Whether a fall back (an offset transition backward) lies between two instants in the time zone of
 * the first, so a fold day (25 hours) does. At most 5000 transitions are looked at, a longer span
 * (hundreds of thousands of years of rules) is taken to have one.
 */
const hasFold = (a: yugaType.Yuga, b: yugaType.Yuga): boolean => {
  const [from, to] = a.$e > b.$e ? [b, a] : [a, b];
  const id = a.toTemporal().timeZoneId;
  let current = from.toTemporal().withTimeZone(id);
  const end = to.$e;

  try {
    for (let index = 0; index < 5000; index++) {
      const next = current.getTimeZoneTransition("next");

      if (!next || next.epochMilliseconds > end) return false;
      if (next.offsetNanoseconds < current.offsetNanoseconds) return true;

      current = next;
    }
  } catch {
    // NOTE: Past the range of dates, no more transitions.
    return false;
  }

  return true;
};

/**
 * The parts of Temporal's plain `until` (no rounding) for a mismatch with its rounding path to the
 * millisecond, which is nothing to round: only on a fold day (25 hours) the two differ. For 24
 * hours 59 minutes in Berlin on 2000-10-29 the rounding path has "1 day 59 minutes", `until` (and
 * yuga) the former. `null` for anything else (the error is the test's), or when Temporal can't
 * count.
 */
const foldFallback = (
  error: Error | null,
  a: yugaType.Yuga,
  b: yugaType.Yuga,
  largest: string,
  mode: string
): number[] | null => {
  if (!error || error.name !== "AssertionError" || !hasFold(a, b)) return null;

  try {
    return temporalParts(temporal(a, b, largest, "millisecond", mode, true));
  } catch (plainError) {
    if (plainError instanceof RangeError) return null;

    throw plainError;
  }
};

const objectOf = (plugin: yugaType.PreciseDiffObject) => ({
  years: plugin.years,
  months: plugin.months,
  days: plugin.days,
  hours: plugin.hours,
  minutes: plugin.minutes,
  seconds: plugin.seconds,
  firstDateWasLater: plugin.firstDateWasLater,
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
      expect(a.preciseDiff(b, true)).toMatchObject({
        days: 1,
        hours: 0,
        firstDateWasLater: true,
      });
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

    it("should count back from the later one where Temporal can't count forward", () => {
      const first = yuga.utc(-8.64e15);
      const last = yuga.utc(8.64e15 - 1);
      const before = last.subtract(40, "d");
      const top = yuga.utc(8.64e15);

      expect(first.add(40, "d").preciseDiff(first).toISOString()).toBe("P1M10D");
      expect(first.preciseDiff(first.add(40, "d")).toISOString()).toBe("-P1M10D");
      expect(last.preciseDiff(first).asMilliseconds()).toBeGreaterThan(0);
      // NOTE: Counting from the earlier instance forward, Temporal steps past the last date.
      expect(last.preciseDiff(before).toISOString()).toBe("P1M9D");
      expect(before.preciseDiff(last).toISOString()).toBe("-P1M9D");
      expect(last.preciseDiff(before, { largest: "day" }).asDays()).toBe(40);
      expect(last.preciseDiff(before, true).days).toBe(9);
      expect(yuga.preciseDiff(last, before)).toBe("1 month 9 days");
      expect(top.preciseDiff(top.subtract(1, "y")).toISOString()).toBe("P1Y");
      expect(yuga.preciseDiff(top, top.subtract(1, "y"))).toBe("1 year");
      // NOTE: Time units are exact.
      expect(last.preciseDiff(before, { largest: "hour" }).asHours()).toBe(960);
      expect(parts(last.preciseDiff(first, { largest: "hour" }))).toEqual([
        0, 0, 0, 0, 4799999999, 59, 59, 999,
      ]);
    });

    it("should be an invalid duration for invalid options or instances", () => {
      const date = yuga.utc("2024-05-15");

      for (const options of [
        { largest: <never>"quarter" },
        { largest: "day", smallest: "year" },
        { roundingMode: <never>"up" },
      ] as const) {
        expect(yuga("nope").preciseDiff(date, options).asMilliseconds()).toBeNaN();
        expect(read(date.preciseDiff("nope", options)).asMilliseconds()).toBeNaN();
      }
    });

    it("should be antisymmetric and the same as the object and the words", () => {
      const a = yuga.utc("2025-03-31");
      const b = yuga.utc("2025-02-28");

      expect(a.preciseDiff(b).toISOString()).toBe("P1M3D");
      expect(b.preciseDiff(a).toISOString()).toBe("-P1M3D");
      expect(yuga.preciseDiff(a, b)).toBe("1 month 3 days");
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
      expect(read(yuga("2024-05-16T10:00").preciseDiff("2024-05-15T10:00")).toISOString()).toBe(
        "P1D"
      );
      expect(read(yuga("2024-05-16").preciseDiff(new Date(2024, 4, 15))).toISOString()).toBe("P1D");
    });

    it("should count a fold day as the plain until does, 24 hours and the rest", () => {
      // NOTE: Temporal's `until` is "4 days 24 hours 59 minutes 59.999 seconds" here, and its
      // rounding path (to the millisecond, a no-op) "5 days 59 minutes 59.999 seconds".
      const later = yuga.tz("2025-11-02T01:00:00-05:00", "America/New_York");
      const earlier = yuga.tz("1971-01-28T01:00:00.001-05:00", "America/New_York");

      expect(parts(later.preciseDiff(earlier, { largest: "year" }))).toEqual([
        54, 9, 0, 4, 24, 59, 59, 999,
      ]);
      expect(parts(earlier.preciseDiff(later, { largest: "year" }))).toEqual([
        -54, -9, 0, -4, -24, -59, -59, -999,
      ]);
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
      expect(read(date.preciseDiff("nope")).asMilliseconds()).toBeNaN();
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

    it("should be invalid for units Temporal doesn't have (Temporal throws)", () => {
      const date = yuga.utc("2024-05-15");

      for (const options of [
        { largest: <never>"quarter" },
        { smallest: <never>"fortnight" },
        { largest: "day", smallest: "year" },
        { roundingMode: <never>"up" },
      ] as const)
        expect(read(date.preciseDiff("2024-01-01", options)).asMilliseconds()).toBeNaN();
    });

    it("should install the duration addon", () => {
      expect(yuga.isDuration(yuga.utc("2024-05-15").preciseDiff("2024-05-14"))).toBe(true);
    });

    // NOTE: Midnight in New York is 05:00 UTC, 19 hours before the UTC midnight of 2025-03-02.
    const newYear = yuga.tz("2024-01-01", "America/New_York");

    it("should be in the instance's locale, with the parts as they are", () => {
      const span = yuga.utc("2025-03-02").locale("fr").preciseDiff(newYear, {
        largest: "month",
      });

      expect(span.localeName).toBe("fr");
      expect(span.toISOString()).toBe("P14MT19H");
      expect(read(yuga.utc("2025-03-02").preciseDiff("2024-01-01")).localeName).toBe("en");
    });

    it("should take isoWeek as the largest unit", () => {
      const date = yuga.utc("2025-03-02");

      expect(read(date.preciseDiff("2024-01-01", { largest: "isoWeek" })).weeks).toBe(60);
    });

    it("should be the object and the string of the addons down to the second", () => {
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
    test.prop([arb.epoch(), arb.epoch(), zone, range, fc.constantFrom(...symmetric)], {
      numRuns: 2000,
    })(
      "should be ZonedDateTime#until from the earlier instance, negated",
      (first, second, tz, [largest, smallest], mode) => {
        const a = at(first, tz);
        const b = at(second, tz === "UTC" ? undefined : tz);
        const span = a.preciseDiff(b, {
          largest,
          smallest,
          roundingMode: mode,
        });

        try {
          try {
            expect(parts(span)).toEqual(temporalParts(temporal(a, b, largest, smallest, mode)));
          } catch (error) {
            // NOTE: Dates have whole milliseconds, there is nothing to round to the millisecond,
            // but on a fold day (see `foldFallback`) the plain `until` is the oracle.
            const plain =
              smallest === "millisecond"
                ? foldFallback(error instanceof Error ? error : null, a, b, largest, mode)
                : null;

            if (!plain) throw error;

            expect(parts(span)).toEqual(plain);
          }
        } catch (error) {
          // NOTE: Near the ends of the range Temporal can't count the calendar units, and the
          // duration is invalid.
          if (!(error instanceof RangeError)) throw error;

          expect(span.asMilliseconds()).toBeNaN();
        }
      },
      30_000
    );

    // NOTE: Without rounding (to the millisecond, the default) the parts are computed rather than
    // Temporal's: pairs anywhere, close ones (hours to months apart, on DST days and month ends)
    // and at the ends of the range, in DST zones and in the system's.
    const pair = fc.oneof(
      fc.tuple(arb.epoch(), arb.epoch()),
      fc
        .tuple(
          arb.epoch({ edges: false }),
          fc.oneof(
            fc.integer({ min: -864e5 * 3, max: 864e5 * 3 }),
            fc.integer({ min: -864e5 * 800, max: 864e5 * 800 }),
            fc.constantFrom(0, 1, -1, 36e5, -36e5, 864e5, -864e5)
          )
        )
        .map(([epoch, delta]) => [epoch, epoch + delta] as const),
      fc
        .tuple(arb.edge, fc.integer({ min: -864e5 * 400, max: 864e5 * 400 }))
        .map(
          ([edge, delta]) => [edge, Math.max(-8.64e15, Math.min(8.64e15, edge + delta))] as const
        )
    );
    const dstZone = fc.constantFrom(
      undefined,
      "UTC",
      "America/New_York",
      "Australia/Lord_Howe",
      "Pacific/Apia",
      "Europe/Dublin",
      "America/Sao_Paulo"
    );

    test.prop(
      [pair, fc.oneof(dstZone, zone), fc.constantFrom(...unitNames), fc.constantFrom(...modes)],
      {
        numRuns: 3000,
        examples: [[[33872400001, 2077146000000], "Antarctica/Troll", "year", "ceil"]],
      }
    )(
      "should be Temporal's duration to the millisecond, and its parts to the second",
      ([first, second], tz, largest, mode) => {
        const a = at(first, tz);
        const b = at(second, tz);
        let expected: number[] | undefined;

        try {
          expected = temporalParts(temporal(a, b, largest, "millisecond", mode));
        } catch {
          // NOTE: Temporal steps past the range of dates.
        }

        if (expected) {
          try {
            expect(parts(a.preciseDiff(b, { largest, roundingMode: mode }))).toEqual(expected);
          } catch (error) {
            // NOTE: Nothing is rounded to the millisecond, but on a fold day the plain `until` is
            // the oracle (see `foldFallback`): from 1971-01-28 01:00:00.001 to 2025-11-02 01:00
            // (the second one, in New York) the rounding path has "54 years 9 months 5 days 59
            // minutes 59.999 seconds", `until` (and yuga) "4 days 24 hours 59 minutes 59.999
            // seconds".
            const plain = foldFallback(error instanceof Error ? error : null, a, b, largest, mode);

            if (!plain || plain.join() === expected.join()) throw error;

            expect(parts(a.preciseDiff(b, { largest, roundingMode: mode }))).toEqual(plain);
          }
        } else {
          expect(a.preciseDiff(b, { largest, roundingMode: mode }).asMilliseconds()).toBeNaN();
        }

        if (largest !== "year") return;

        // NOTE: The object, to the second (truncated) and without a sign.
        const object = a.preciseDiff(b, true);
        const secondsOf = (plain: boolean): number[] => {
          try {
            const span = temporal(a, b, "year", "second", "trunc", plain).abs();

            return [span.years, span.months, span.days, span.hours, span.minutes, span.seconds];
          } catch {
            // NOTE: Every part is `NaN`.
            return [NaN, NaN, NaN, NaN, NaN, NaN];
          }
        };
        const counted = [
          object.years,
          object.months,
          object.days,
          object.hours,
          object.minutes,
          object.seconds,
        ];

        try {
          expect(counted).toEqual(secondsOf(false));
        } catch (error) {
          // NOTE: On a fold day the rounding path to the second differs from `until` as well (see
          // `foldFallback`): in Troll, whose clocks go back two hours, to 2035-10-28 01:00 (the
          // second one) it has "64 years 9 months".
          if (!hasFold(a, b)) throw error;

          expect(counted).toEqual(secondsOf(true));
        }
      }
    );

    const rounders = {
      trunc: Math.trunc,
      expand: (q: number) => Math.sign(q) * Math.ceil(Math.abs(q)),
      ceil: Math.ceil,
      floor: Math.floor,
    };

    // NOTE: The arithmetic of each mode, on exact time (hours, minutes and seconds), without
    // Temporal. Ties are half of the unit.
    test.prop(
      [
        fc.constantFrom(...modes),
        fc.constantFrom(["hour", 36e5], ["minute", 6e4], ["second", 1e3]),
        fc.integer({ min: -50, max: 50 }),
        fc.constantFrom(0, 0, 1, -1, 17),
      ],
      { numRuns: 1000 }
    )("should round by the signed difference", (mode, [smallest, size], halves, extra) => {
      const difference = (halves * size) / 2 + extra;
      const quotient = difference / size;
      const [low, high] = [Math.floor(quotient), Math.ceil(quotient)];
      const near = quotient - low < 0.5 ? low : high;
      const tie = quotient - low === 0.5;
      const expected =
        mode in rounders
          ? rounders[<keyof typeof rounders>mode](quotient)
          : !tie
            ? near
            : mode === "halfCeil"
              ? high
              : mode === "halfFloor"
                ? low
                : mode === "halfEven"
                  ? low % 2
                    ? high
                    : low
                  : (mode === "halfExpand") === quotient > 0
                    ? high
                    : low;
      const span = yuga.utc(difference).preciseDiff(yuga.utc(0), {
        largest: "hour",
        smallest,
        roundingMode: mode,
      });

      expect(span.asMilliseconds()).toBe(expected * size + 0);
      // NOTE: The other way round is the same amount, rounded toward the other side.
      expect(yuga.utc(0).preciseDiff(yuga.utc(difference)).asMilliseconds()).toBe(-difference + 0);
    });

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
      "should add to the earlier instance to give the later one with Temporal",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);
        const span = a.preciseDiff(b, { largest }).toTemporal()!;
        const [early, late] = a.$e > b.$e ? [b, a] : [a, b];

        expect(early.toTemporal().add(span.abs()).epochMilliseconds).toBe(late.$e);
      },
      30_000
    );

    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, range], {
      numRuns: 1000,
    })(
      "should be the other one negated",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);

        expect(parts(a.preciseDiff(b, { largest }))).toEqual(
          parts(b.preciseDiff(a, { largest })).map((part) => -part + 0)
        );
      },
      30_000
    );

    test.prop([arb.epoch({ edges: false }), arb.epoch({ edges: false }), zone, range], {
      numRuns: 2000,
    })(
      "should add to the earlier instance to give the later one",
      (first, second, tz, [largest]) => {
        const a = at(first, tz);
        const b = at(second, tz);
        const [early, late] = a.$e > b.$e ? [b, a] : [a, b];

        expect(
          +read(early.add(yuga.duration(a.preciseDiff(b, { largest }).toTemporal()!.abs())))
        ).toBe(+late);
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
    beforeEach(() => {
      useSystemZone("America/New_York");
    });

    // NOTE: Whole seconds (the addons compare the seconds of the clock one by one, a fraction can
    // make one of them a second more than the exact difference) in UTC (the addons read the wall
    // clock of the system's zone, DST changes it by an hour). dayjs-precise-range still reads the
    // system's zone for UTC instances, wrong in a day it skipped: in Kiritimati (1994-12-31) it
    // counts 0 days from 1971-01-28 to 1995-01-01, Moment.js's plugin and yugajs 3. The system's
    // zone is New York (a browser can't change its own), which skipped none.
    const seconds = arb.epoch({ edges: false }).map((epoch) => Math.floor(epoch / 1e3) * 1e3);

    test.prop([seconds, seconds], { numRuns: 5000 })(
      "should be the plugins' object unless a month end is passed",
      (first, second) => {
        const ours = yuga.utc(first).preciseDiff(yuga.utc(second), true);
        const momentObject = <yugaType.PreciseDiffObject>(
          moments(moment.utc(first), moment.utc(second), true)
        );
        const days = <yugaType.PreciseDiffObject>(
          dayjsPrecise(dayjs.utc(first), dayjs.utc(second), true)
        );

        // NOTE: The two addons are the same algorithm.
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
    // the earlier day past the end of the month before the later date. The addons count the days
    // from the end of the month before, Temporal adds the months to the earlier date (a day too
    // far there is the end of the month) and counts the days that are left: 2001-10-31 plus 9 years
    // and 7 months is 2011-05-31, plus 30 days is 2011-06-30, where the addons say 8 months and no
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

        expect(+read(yuga.utc(early).subtract(read(span)))).toBe(+yuga.utc(late));
      }
    });

    it("should count January 31 to March 1 the same as the addons", () => {
      expect(yuga.preciseDiff("2025-01-31", "2025-03-01")).toBe("1 month 1 day");
      expect(moments(moment.utc("2025-03-01"), moment.utc("2025-01-31"))).toBe("1 month 1 day");
    });
  });
});

describe("preciseDiff, edge cases", () => {
  it("should return NaN for an unknown rounding mode", () => {
    for (const roundingMode of ["truncx", "xtrunc", "bogus"]) {
      expect(
        read(
          yuga("2025-03-01").preciseDiff("2024-01-31", { roundingMode: <never>roundingMode })
        ).asMilliseconds()
      ).toBeNaN();
    }
  });

  it("should step back twice when the earlier time of day falls in a DST gap", () => {
    useSystemZone("America/New_York");

    expect(read(yuga("2026-03-08T03:10").preciseDiff("2026-03-07T02:30")).toISOString()).toBe(
      "PT23H40M"
    );
  });

  it("should be NaN in the object form when the span is out of range", () => {
    expect(yuga.utc(-8.64e15).preciseDiff(yuga.utc(8.64e15), true).years).toBeNaN();
  });
});

describe("preciseDiff, near the ends of the range", () => {
  // NOTE: Pairs within 460 days of the end of the range, where the calendar arithmetic reads dates
  // past the range of dates and Temporal is asked instead (found by comparing with the arithmetic
  // alone, which gives other parts for them).
  const pairs: [string | undefined, number, number, "year" | "month"][] = [
    [undefined, 8_639_999_990_802_153, 8_004_677_268_661_454, "month"],
    ["UTC", 8_639_999_997_846_210, 8_416_943_251_665_110, "year"],
    [undefined, 8_639_999_995_701_301, 8_639_925_014_608_144, "year"],
    ["America/New_York", 8_639_999_945_543_738, 8_167_575_279_612_126, "month"],
    ["UTC", 8_639_999_952_024_049, 7_858_302_826_384_283, "year"],
    ["UTC", 8_639_999_986_908_712, 8_639_943_635_391_514, "month"],
    ["America/New_York", 8_639_999_993_522_114, 7_806_604_615_323_640, "year"],
    ["America/New_York", 8_639_999_990_442_146, 8_639_956_220_271_793, "month"],
    [undefined, 8_639_999_997_571_176, 7_819_709_684_003_210, "year"],
    ["America/New_York", 8_639_999_980_038_341, 8_267_772_681_476_858, "month"],
  ];

  beforeEach(() => {
    useSystemZone("America/New_York");
  });

  it.each(pairs)(
    "should be Temporal's duration (%s, %d to %d, by %s)",
    (tz, first, second, largest) => {
      for (const [x, y] of [
        [first, second],
        [second, first],
      ] as const) {
        const a = at(x, tz);
        const b = at(y, tz);

        expect(parts(a.preciseDiff(b, { largest }))).toEqual(
          temporalParts(temporal(a, b, largest, "millisecond", "trunc"))
        );
      }
    }
  );

  it.each(pairs)("should be Temporal's parts in the object form (%s, %d to %d)", (tz, a, b) => {
    const first = at(a, tz);
    const second = at(b, tz);
    const span = temporal(first, second, "year", "second", "trunc").abs();
    const object = first.preciseDiff(second, true);

    expect([
      object.years,
      object.months,
      object.days,
      object.hours,
      object.minutes,
      object.seconds,
    ]).toEqual([span.years, span.months, span.days, span.hours, span.minutes, span.seconds]);
  });
});

describe("preciseDiff, fold days and zeros", () => {
  beforeEach(() => {
    useSystemZone("America/New_York");
  });

  it("should count from the instant of the earlier in the fold of a day (the second 01:30)", () => {
    // NOTE: 01:30 EST (06:30 UTC) is the second 01:30 of the day, the first is an hour before.
    const a = yuga("2025-11-02T06:30:00Z");
    const b = yuga("2025-11-02T08:00:00Z");

    expect(a.preciseDiff(b).toISOString()).toBe("-PT1H30M");
    expect(b.preciseDiff(a).toISOString()).toBe("PT1H30M");
    expect(b.preciseDiff(a, { largest: "day" }).toISOString()).toBe("PT1H30M");
    expect(b.preciseDiff(a, true)).toMatchObject({ days: 0, hours: 1, minutes: 30 });
  });

  it("should count a fold day the same in two time zones as in one (the CI counterexample)", () => {
    // NOTE: Berlin fell back on 1999-10-31: the later instant is the second 02:00:00 (01:00 UTC),
    // a millisecond before the wall clock of the earlier one. Temporal's `until` counts "2 days 24
    // hours" there, the same whether the other instance is in Berlin or in UTC.
    const a = yuga.tz(941331600000, "Europe/Berlin");
    const b = yuga.tz(33872400001, "Europe/Berlin");
    const span = a.preciseDiff(b);

    expect(parts(span)).toEqual([28, 9, 0, 2, 24, 59, 59, 999]);
    expect(parts(span)).toEqual(
      temporalParts(temporal(a, b, "year", "millisecond", "trunc", true))
    );
    expect(parts(a.preciseDiff(yuga(33872400001)))).toEqual(parts(span));
  });
});

describe("A Date-backed system time zone", () => {
  it("should count the span at the offset Date has at the instants, like a named zone", () => {
    // NOTE: Both in New York's summer, 07:15 UTC on July 1st and 04:00 UTC on June 1st: 03:15 and
    // 00:00 there, a month and 3 h 15 min. At the winter offset Date has when the test runs it is
    // 30 days.
    const [later, earlier] = [1_719_818_100_000, 1_717_214_400_000];
    // NOTE: Rounding to the minute leaves the fast path of whole milliseconds, Temporal counts.
    const options = { smallest: "minute" } as const;
    const named = yuga(later)
      .tz("America/New_York")
      .preciseDiff(yuga(earlier).tz("America/New_York"), options);

    useDateBackedZone("America/New_York");

    expect(read(yuga(later).preciseDiff(earlier, options)).toISOString()).toBe(named.toISOString());
    expect(named.toISOString()).toBe("P1MT3H15M");
    expect(read(yuga(earlier).preciseDiff(later, options)).toISOString()).toBe("-P1MT3H15M");
  });
});

describe("preciseDiff isolation between factories", () => {
  it("adds preciseDiff to its own factory only", async () => {
    const { duration } = await import("@/addons/duration/index.js");
    const earlier = valid(core.with(duration));
    const installed = valid(earlier.with(preciseDiff));
    const span = installed("2024-01-01").preciseDiff("2024-02-02");

    expect(typeof installed("2024-01-01").preciseDiff).toBe("function");
    expect("preciseDiff" in earlier("2024-01-01")).toBe(false);
    expect("preciseDiff" in core("2024-01-01")).toBe(false);
    expect(earlier.isDuration(span)).toBe(true);
    expect(read(span).toISOString()).toBe("-P1M1D");
  });
});

describe("preciseDiff with instances of another factory", () => {
  const first = valid(core.with(preciseDiff));
  const second = valid(core.with([preciseDiff, <never>undefined]));

  it("measures against an instance of another factory", () => {
    const later = first("2025-03-01T00:00Z");
    const earlier = second("2024-01-31T00:00Z");

    expect(later.preciseDiff(earlier)).toEqual(
      first("2025-03-01T00:00Z").preciseDiff(first("2024-01-31T00:00Z"))
    );
    expect(earlier.constructor).toBe(second().constructor);
  });
});

describe("options on a prototype", () => {
  it("are honoured, the same as own ones", () => {
    const a = yuga("2024-01-01T00:00:00Z");
    const b = yuga("2024-05-15T10:00:00Z");
    const options = Object.create({ smallest: "day" });

    expect(a.preciseDiff(b, options)).toEqual(a.preciseDiff(b, { smallest: "day" }));
    expect(a.preciseDiff(b, options)).not.toEqual(a.preciseDiff(b));
  });
});

const diffUnits = ["ms", "s", "m", "h", "d", "w", "M", "Q", "y"] as const;

const lengths = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 } as const;

const exactTimePairs: [string, string][] = [
  ["2024-05-15", "2024-01-31"],
  ["2024-01-31", "2024-05-15"],
  ["2024-03-10 03:30", "2024-03-10 01:30"],
  ["2024-11-03 12:00", "2024-11-02 12:00:01"],
];

// NOTE: Wall-clock values in a time zone other than the system's.
const zoned = (wall: string, timeZone: string) =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(timeZone));

const exact = (a: string, b: string, unit?: yugaType.Unit, float?: boolean) =>
  yuga(a).diff(b, unit, { exact: true, float });

/**
 * `exact` with both dates in New York, for the differences its DST changes (2024-03-10 and
 * 2024-11-03) and its offsets give.
 */
const exactInNewYork = (a: string, b: string, unit?: yugaType.Unit, float?: boolean) =>
  yuga.tz(a, "America/New_York").diff(yuga.tz(b, "America/New_York"), unit, { exact: true, float });

describe("diff with the exact option", () => {
  describe("diff with exact", () => {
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
      for (const [a, b] of exactTimePairs) {
        for (const unit of ["ms", "s", "m", "h"] as const) {
          const gap = (+yuga(a) - +yuga(b)) / lengths[unit];

          expect(exact(a, b, unit, true)).toBe(gap);
          expect(exact(a, b, unit)).toBe(Math.trunc(gap) + 0);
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

  describe("diff with exact against Temporal", () => {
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
      (epoch, other, timeZone) => {
        const a = yuga.tz(epoch, timeZone);
        const b = yuga.tz(other, timeZone);
        // NOTE: Uses the pure polyfill, because Node's native Temporal throws an internal error
        // from `Duration.total(relativeTo)` in days when the pair spans a spring-forward gap,
        // counted back from the later instant (1987-01-28T01:00:00.001 to 1986-03-30T02:00 in
        // London).
        const id = timeZone ?? Temporal.Now.timeZoneId();
        const start = Oracle.Instant.fromEpochMilliseconds(other).toZonedDateTimeISO(id);
        const end = Oracle.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(id);

        for (const [unit, temporalUnit] of Object.entries(temporalUnits)) {
          const total = start
            .until(end, { largestUnit: temporalUnit })
            .total({ unit: temporalUnit, relativeTo: start });

          expect(a.diff(b, unit as yugaType.Unit, { exact: true, float: true })).toBe(total + 0);
          expect(a.diff(b, unit as yugaType.Unit, { exact: true })).toBe(Math.trunc(total) + 0);
        }

        const months = start.until(end, { largestUnit: "month" }).total({
          unit: "month",
          relativeTo: start,
        });

        expect(a.diff(b, "Q", { exact: true, float: true })).toBe(months / 3 + 0);
        expect(a.diff(b, "q", { exact: true })).toBe(Math.trunc(months / 3) + 0);
      }
    );

    it("should total days counted back across a spring-forward gap exactly", () => {
      // NOTE: The counterexample (seed 2027041101, Europe/London): Node's native Temporal throws
      // here, the polyfill totals 304 days and 1 ms.
      const later = yuga.tz(538_794_000_001, "Europe/London");
      const earlier = yuga.tz(512_528_400_000, "Europe/London");

      expect(earlier.diff(later, "d", { exact: true, float: true })).toBeCloseTo(
        -(304 + 1 / 86_400_000),
        9
      );
      expect(earlier.diff(later, "d", { exact: true })).toBe(-304);
    });

    // NOTE: From the edges of the range, the unit after the whole ones can end past it and
    // Temporal's `total` throws, the exact difference is `NaN` there (#122), never a throw.
    test.prop([arb.edge, arb.epoch(), arb.unit(diffUnits), fc.constantFrom(...zones)], {
      numRuns: 200,
      examples: [
        // NOTE: The shrunk counterexample (seed 20261202, path "0"), it threw "epoch days exceed
        // maximum range".
        [8.64e15, -8.64e15, "w", undefined],
        [-8.64e15, 0, "d", undefined],
      ],
    })(
      "should diff exactly from the edges of the range as Temporal, or NaN where it throws",
      (epoch, other, unit, timeZone) => {
        const a = yuga.tz(epoch, timeZone);
        const b = yuga.tz(other, timeZone);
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
      // NOTE: "D" (date) counts days in both modes (Day.js's `diff` gives milliseconds). An unknown
      // unit is `NaN` in both.
      expect(exact("2024-05-15", "2024-05-14", "D")).toBe(1);
      expect(exact("2024-05-15", "2024-05-14", "foo" as yugaType.Unit)).toBeNaN();
      expect(yuga("2024-05-15").diff("2024-05-14", "foo" as yugaType.Unit)).toBeNaN();
      expect(exactInNewYork("2024-03-11", "2024-03-10", "D")).toBe(1);
      expect(exactInNewYork("2024-03-11", "2024-03-10", "D", true)).toBe(
        exactInNewYork("2024-03-11", "2024-03-10", "day", true)
      );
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
});

describe("diff with exact, more", () => {
  it("should read float and exact from the options", () => {
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { exact: false, float: true })).toBe(
      0.5
    );
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { exact: true })).toBe(0);
    expect(yuga("2024-05-15").diff("2024-05-14 12:00", "d", { exact: true, float: true })).toBe(
      0.5
    );
  });

  it("should count exact quarters in months", () => {
    expect(yuga("2024-07-31").diff("2024-01-31", "q", { exact: true })).toBe(2);
  });

  it("should be NaN for an invalid date or any unit in exact mode", () => {
    for (const unit of [undefined, ...diffUnits, "q", "D", "foo"] as (
      | yugaType.Unit
      | undefined
    )[]) {
      for (const options of [{ exact: true }, { exact: true, float: true }]) {
        expect(yuga(null).diff("2024-01-01", unit, options)).toBeNaN();
        expect(yuga("2024-01-01").diff(new Date(Number.NaN), unit, options)).toBeNaN();
        expect(yuga(Number.NaN).diff(Number.NaN, unit, options)).toBeNaN();
      }
    }

    expect(yuga("2024-01-01").diff("nope", "d", { exact: true })).toBeNaN();
  });
});

// NOTE: `diff(…, { exact: true })` in days, weeks, months, quarters and years against Temporal's
// `until(…).total({ unit, relativeTo })`, the oracle: random pairs of epochs anywhere in the range,
// pairs a few days or months apart, DST days, month ends, and the ends of the range.
const exactYuga = valid(core.with(preciseDiff, diff, chronology));
const exactUnits = ["day", "week", "month", "quarter", "year"] as const;

/**
 * Temporal's total, `NaN` where it throws (a bound past the range). It uses the pure polyfill, as
 * Node 26's native Temporal throws an internal error from `Duration.total(relativeTo)` when the end
 * is in a repeated hour (1971-01-28 to 2017-10-29T02:00 in Africa/Casablanca).
 */
const exactOracle = (a: number, b: number, id: string, unit: (typeof exactUnits)[number]) => {
  const start = Oracle.Instant.fromEpochMilliseconds(b).toZonedDateTimeISO(id);
  const end = Oracle.Instant.fromEpochMilliseconds(a).toZonedDateTimeISO(id);

  try {
    return (
      start.until(end).total({ unit: unit === "quarter" ? "month" : unit, relativeTo: start }) /
      (unit === "quarter" ? 3 : 1)
    );
  } catch {
    return NaN;
  }
};

/**
 * Whether Temporal has no total although there is one: at the ends of the range it throws for the
 * unit after the whole ones, which ends past it, and `diff` may still know the number. Then its
 * whole units from `b` reach `a` or stop short of it, and one more is past `a` (or past the
 * range).
 */
const knowsMore = (
  total: number,
  value: number,
  [a, b]: [ReturnType<typeof exactYuga.utc>, ReturnType<typeof exactYuga.utc>],
  unit: (typeof exactUnits)[number]
) => {
  if (!Number.isNaN(total) || Number.isNaN(value)) return false;

  const whole = read(a).diff(read(b), unit, { exact: true });
  const sign = Math.sign(read(a).valueOf() - read(b).valueOf());
  const left = (count: number) =>
    (read(a).valueOf() - read(read(b).add(count, unit)).valueOf()) * sign;

  expect(left(whole)).toBeGreaterThanOrEqual(0);
  expect(left(whole + sign) >= 0).toBe(false);
  expect(Math.trunc(value) + 0).toBe(whole);
  if (left(whole) === 0) expect(value).toBe(whole);

  return true;
};

/**
 * The zones of the properties: the system's (`undefined`, `Temporal.Now.timeZoneId()`), UTC, and
 * DST zones with odd transitions: Lord Howe's 30 minutes, the day Apia skipped, Dublin's negative
 * DST.
 */
const exactZones = [
  undefined,
  "UTC",
  "America/New_York",
  "Australia/Lord_Howe",
  "Pacific/Apia",
  "Europe/Dublin",
  "America/Sao_Paulo",
  "Pacific/Chatham",
  "Africa/Casablanca",
];
const exactZone = fc.oneof(fc.constantFrom(...exactZones), arb.zone);

/**
 * A pair of epochs: anywhere, close (hours to months apart, on DST days and month ends), and at the
 * ends of the range.
 */
const exactPair = fc.oneof(
  fc.tuple(
    fc.integer({ min: -8.64e15, max: 8.64e15 }),
    fc.integer({ min: -8.64e15, max: 8.64e15 })
  ),
  fc.tuple(arb.epoch(), arb.epoch()),
  fc
    .tuple(
      arb.epoch({ edges: false }),
      fc.oneof(
        fc.integer({ min: -864e5 * 3, max: 864e5 * 3 }),
        fc.integer({ min: -864e5 * 400, max: 864e5 * 400 }),
        fc.constantFrom(0, 1, -1, 36e5, -36e5, 864e5, -864e5, 6048e5, -6048e5)
      )
    )
    .map(([a, delta]) => [a, a + delta] as [number, number]),
  fc
    .tuple(arb.edge, fc.integer({ min: -864e5 * 800, max: 864e5 * 800 }))
    .map(
      ([edge, delta]) =>
        [edge, Math.max(-8.64e15, Math.min(8.64e15, edge - delta))] as [number, number]
    )
);

describe("diff(…, { exact: true }) against Temporal's total", () => {
  test.prop([exactPair, exactZone, fc.constantFrom(...exactUnits)], { numRuns: 3000 })(
    "should be Temporal's total, to the last bit",
    ([a, b], id, unit) => {
      const of = (epoch: number) => (id ? exactYuga.tz(epoch, id) : exactYuga(epoch));
      const total = exactOracle(a, b, id ?? Temporal.Now.timeZoneId(), unit);

      const float = of(a).diff(of(b), unit, { exact: true, float: true });

      if (knowsMore(total, float, [of(a), of(b)], unit)) return;

      expect(float).toBe(total + 0);
      expect(of(a).diff(of(b), unit, { exact: true })).toBe(Math.trunc(total) + 0);
    }
  );

  it("should count DST days and month ends the same as Temporal", () => {
    const cases: [string, string, string][] = [
      ["2024-03-10T12:00", "2024-03-09T12:00", "America/New_York"],
      ["2024-03-11T01:30", "2024-03-10T01:30", "America/New_York"],
      ["2024-11-03T01:30", "2024-11-02T01:30", "America/New_York"],
      ["2024-11-04T00:30", "2024-11-03T01:30", "America/New_York"],
      ["2024-03-31T23:00", "2024-01-31T23:00", "Europe/Dublin"],
      ["2011-12-31T12:00", "2011-12-29T12:00", "Pacific/Apia"],
      ["2024-04-07T01:45", "2024-04-06T01:45", "Australia/Lord_Howe"],
      ["2024-02-29T00:00", "2023-02-28T00:00", "UTC"],
      ["2023-02-28T00:00", "2024-02-29T00:00", "UTC"],
    ];

    for (const [a, b, timeZone] of cases)
      for (const unit of exactUnits) {
        const epoch = (text: string) =>
          Temporal.PlainDateTime.from(text).toZonedDateTime(timeZone).epochMilliseconds;

        expect([
          a,
          b,
          unit,
          exactYuga
            .tz(epoch(a), timeZone)
            .diff(exactYuga.tz(epoch(b), timeZone), unit, { exact: true, float: true }),
        ]).toEqual([a, b, unit, exactOracle(epoch(a), epoch(b), timeZone, unit)]);
      }
  });

  test.prop(
    [
      exactPair,
      exactZone,
      fc.constantFrom(...exactUnits),
      fc.constantFrom("persian", "hebrew", "chinese"),
    ],
    {
      numRuns: 300,
    }
  )("should count ISO units for an instance in another calendar", ([a, b], id, unit, calendar) => {
    const iso = (epoch: number) => (id ? exactYuga.tz(epoch, id) : exactYuga(epoch));
    const of = (epoch: number) => iso(epoch).chronology(calendar);

    const total = exactOracle(a, b, id ?? Temporal.Now.timeZoneId(), unit);

    const float = of(a).diff(of(b), unit, { exact: true, float: true });

    if (knowsMore(total, float, [iso(a), iso(b)], unit)) return;

    expect(float).toBe(total + 0);
  });

  it("should count months up to the first date there is", () => {
    const start = exactYuga.utc(-59869756800001);

    expect(start.subtract(3_262_721, "month").valueOf()).toBe(-8639997408000001);
    // NOTE: A millisecond more is 3.9e-10 of the 30 days from April 19.
    for (const [first, months] of [
      [-8639997408000001, -3_262_721],
      [-8639997408000002, -(3_262_721 + 1 / (30 * 864e5))],
    ] as const)
      expect(exactYuga.utc(first).diff(start, "month", { exact: true, float: true })).toBe(months);
  });

  it("should measure a day over the day after when a day back is in a day the zone skips (#282)", () => {
    const apia = "Pacific/Apia";
    const a = exactYuga(1325239200000).tz(apia); // 2011-12-31T00:00:00+14:00, after the skipped 12-30
    const later = (ms: number) => exactYuga(1325239200000 + ms).tz(apia);

    expect(a.diff(later(1), "d", { exact: true })).toBe(0);
    expect(a.diff(later(1), "d", { exact: true, float: true })).toBe(-1.1574074074074074e-8);
    expect(a.diff(later(36e5), "d", { exact: true })).toBe(0);
    expect(a.diff(later(36e5), "d", { exact: true, float: true })).toBe(-0.041666666666666664);
  });

  it("should not jump by a day around the day Apia skipped (#282)", () => {
    const apia = "Pacific/Apia";
    const a = exactYuga(1325239200000).tz(apia);
    let last = 0;

    for (const k of [1, 2, 1000, 36e5, 432e5, 864e5 - 1, 864e5, 864e5 + 1, 9e7]) {
      const value = a.diff(exactYuga(1325239200000 + k).tz(apia), "d", {
        exact: true,
        float: true,
      });

      expect(Math.abs(value)).toBeGreaterThanOrEqual(last);
      expect(Math.abs(value) - last).toBeLessThan(1);
      last = Math.abs(value);
    }
  });

  it("should divide by a 24-hour day across a skipped wall time (#283)", () => {
    const a = exactYuga(1710054000000).tz("America/New_York"); // 2024-03-10T03:00 EDT
    const b = a.add(94608000007);

    expect(a.diff(b, "d", { exact: true, float: true })).toBe(-1095.0000000810185);
    expect(a.diff(b, "d", { exact: true })).toBe(-1095);
  });

  it("should not call Temporal's until (#297)", () => {
    const spy = vi.spyOn(Temporal.ZonedDateTime.prototype, "until");

    try {
      const a = exactYuga("2024-01-15T10:00:00").tz("America/New_York");
      const b = exactYuga("2024-03-20T08:00:00").tz("America/New_York");

      for (const unit of ["d", "w", "M", "y"] as const) {
        a.diff(b, unit, { exact: true });
        b.diff(a, unit, { exact: true });
      }

      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});

describe("microseconds and nanoseconds", () => {
  const a = yuga.utc("2024-05-15T10:00:00.000Z");
  const b = yuga.utc("2024-05-15T10:00:01.000000001Z");

  it("should round them by the rounding mode, not drop them", () => {
    const milliseconds = (roundingMode: "ceil" | "trunc") =>
      b.preciseDiff(a, { smallest: "millisecond", roundingMode }).as("ms");

    expect(milliseconds("ceil")).toBe(1001);
    expect(milliseconds("trunc")).toBe(1000);
    expect(b.preciseDiff(a, { smallest: "second", roundingMode: "ceil" }).as("ms")).toBe(2000);
  });

  it("should give whole seconds of the exact difference in the object", () => {
    const x = yuga.utc("2024-05-15T10:00:01.000Z");
    const w = yuga.utc("2024-05-15T10:00:00.000999999Z");

    expect(x.preciseDiff(w, true)).toMatchObject({ seconds: 0, firstDateWasLater: true });
    expect(w.preciseDiff(x, true)).toMatchObject({ seconds: 0, firstDateWasLater: false });
  });

  it("should count whole days and months to the nanosecond in the exact diff", () => {
    const from = yuga.utc("2024-05-15T10:00:00.000000100Z");
    const short = yuga.utc("3024-05-15T10:00:00.000000099Z");

    expect(short.diff(from, "M", { exact: true })).toBe(11_999);
    expect(from.add(3, "d").subtract(1, "ns").diff(from, "d", { exact: true })).toBe(2);
    expect(from.add(3, "d").diff(from, "d", { exact: true })).toBe(3);
    expect(from.subtract(1, "ns").diff(from, "d", { exact: true, float: true })).toBeLessThan(0);
  });

  it("should print as Temporal and add back exactly", () => {
    const from = core.with(preciseDiff).utc("2024-01-31T10:00:00.123456789Z");
    const to = core.with(preciseDiff).utc("2026-03-01T09:00:00.000000001Z");

    for (const largest of <const>[
      "year",
      "day",
      "hour",
      "second",
      "millisecond",
      "microsecond",
      "nanosecond",
    ]) {
      const difference = read(to).preciseDiff(read(from), { largest });
      // NOTE: Temporal rounds a count of nanoseconds this large, microseconds give the exact text.
      const oracle = Oracle.Instant.from(read(from).toISOString())
        .toZonedDateTimeISO("UTC")
        .until(Oracle.Instant.from(read(to).toISOString()).toZonedDateTimeISO("UTC"), {
          largestUnit: largest === "nanosecond" ? "microsecond" : largest,
        });

      expect(difference.toISOString()).toBe(oracle.toString());
      expect(difference.toJSON()).toBe(oracle.toString());
      expect(read(read(from).add(difference)).toISOString()).toBe(read(to).toISOString());
    }
  });
});

describe("an instance without nanoseconds, of an older copy of the library", () => {
  it("should count as one with none", () => {
    const older = valid(core.with(preciseDiff));
    const start = older.utc("2024-01-01T00:00:00Z");
    const old = older.utc("2024-03-02T00:00:00Z");

    Reflect.deleteProperty(old, "$n");
    expect(start.diff(old, "month", { exact: true, float: true })).toBeCloseTo(-2.03, 1);
    expect(old.preciseDiff(start).toISOString()).toBe("P2M1D");
  });
});

describe("Reasons of precise-diff (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { preciseDiff: addon } = await import("@/addons/precise-diff/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[[factory().preciseDiff("nope"), "unreadable"]])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
