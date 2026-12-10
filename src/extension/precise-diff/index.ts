import type { yuga } from "yugajs";
import { duration } from "yugajs/plugin/duration";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The options of `preciseDiff`.
     */
    export interface PreciseDiffOptions {
      /**
       * The largest unit of the duration, `"year"` by default: any spelling of a unit (`"M"`,
       * `"months"`) but the quarter, which Temporal doesn't have.
       */
      largest?: yuga.Unit;

      /**
       * The smallest unit, `"millisecond"` by default: the rest is rounded by `roundingMode`
       * (`"day"` for "1 year 2 months 3 days").
       */
      smallest?: yuga.Unit;

      /**
       * How the smallest unit is rounded, Temporal's rounding modes of the signed duration:
       * `"trunc"` (toward zero) by default, `"ceil"` is toward the later of the two.
       */
      roundingMode?:
        | "ceil"
        | "floor"
        | "expand"
        | "trunc"
        | "halfCeil"
        | "halfFloor"
        | "halfExpand"
        | "halfTrunc"
        | "halfEven";
    }

    /**
     * The parts of `preciseDiff(other, true)`, moment-precise-range-plugin's object. A part is
     * never negative, `NaN` when an instance is invalid.
     */
    export interface PreciseDiffObject {
      years: number;
      months: number;
      days: number;
      hours: number;
      minutes: number;
      seconds: number;
      /**
       * Whether the instance is after `other`.
       */
      firstDateWasLater: boolean;
    }

    export interface Factory {
      /**
       * The difference between two parsables in words, "1 year 2 months 3 days" (the English
       * strings of moment-precise-range-plugin's `moment.preciseDiff`, the `precise-diff`
       * extension): years down to seconds, the parts that are 0 left out, and `""` when they are
       * all 0 (or invalid). The sign is dropped, see `preciseDiff`.
       *
       * NOTE: For other locales, `preciseDiff(...).toLocaleString()` of the `duration-format`
       * plugin writes the duration.
       *
       * @example
       *   yuga.preciseDiff("2024-01-31", "2025-03-01"); // "1 year 1 month 1 day"
       */
      preciseDiff(a: yuga.Parsable, b: yuga.Parsable): string;
    }

    export interface Yuga {
      /**
       * The difference from `other` as a duration of years, months, days and the time (the
       * `duration` plugin is installed by the `precise-diff` extension), calendar aware: from
       * January 31 to March 1, 2025 is 1 month and 1 day. Signed like `diff`: negative when the
       * instance is before `other`.
       *
       * Calendar units are measured on the wall clock in the instance's time zone (`other` is moved
       * into it), from the earlier of the two, time units are exact. A month end follows Temporal
       * (January 31 plus 1 month is the last day of February, the same as `add`): the earlier
       * instance plus the duration is the later, and `a.preciseDiff(b)` is `b.preciseDiff(a)`
       * negated. (The `duration` plugin's `add` clamps the years and then the months, which differs
       * from Temporal for a day past the 28th.) Invalid instances give an invalid duration, and so
       * do valid ones when Temporal can't count calendar units without leaving the range of dates
       * (`largest: "hour"` or less always can, the same as `diff` gives `NaN`).
       *
       * @example
       *   yuga("2025-03-01").preciseDiff("2024-01-31", { smallest: "day" }); // 1 year 1 month 1 day
       *
       * @throws { RangeError } When a unit is unknown or the smallest is larger than the largest,
       *   or the rounding mode is unknown, even for invalid instances.
       */
      preciseDiff(other: yuga.Parsable, options?: yuga.PreciseDiffOptions): yuga.Duration;

      /**
       * Moment-precise-range-plugin's object: the difference in years, months, days, hours, minutes
       * and seconds (the rest is cut off), none of them negative, and whether the instance is after
       * `other`.
       *
       * NOTE: The parts are measured from the earlier of the two, the same as the plugin: they can
       * differ from the duration's at a month end (Temporal's, see the plugin's disagreements in
       * the tests).
       */
      preciseDiff(other: yuga.Parsable, object: true): yuga.PreciseDiffObject;
    }
  }
}

/**
 * Temporal's names of the units by short unit (`yuga.$.unit`), the date is a day.
 */
const names: Partial<Record<yuga.Unit.Short, string>> = {
  y: "year",
  M: "month",
  w: "week",
  d: "day",
  D: "day",
  h: "hour",
  m: "minute",
  s: "second",
  ms: "millisecond",
};

/**
 * The modes of the other direction, the duration is the difference from the instance to `other`
 * negated.
 */
const reverse: Record<string, string> = {
  ceil: "floor",
  floor: "ceil",
  halfCeil: "halfFloor",
  halfFloor: "halfCeil",
};

/**
 * Adds `preciseDiff()` and `yuga.preciseDiff()`. `yugajs/extension/precise-diff`.
 *
 * NOTE: Installs the `duration` plugin (`yugajs/plugin/duration`) for durations.
 */
export const preciseDiff: yuga.Extension<undefined> = (_, { prototype }, factory) => {
  factory.plug(duration);

  const named = (unit: yuga.Unit): string => {
    const name = names[<yuga.Unit.Short>factory.$.unit(unit)];

    if (!name) throw new RangeError("Invalid unit");

    return name;
  };

  /**
   * Temporal's duration from `b` to `a` (negative when `a` is the earlier), counted from the
   * earlier of the two in the time zone of `a` and negated when needed. `undefined` when either is
   * invalid, or when Temporal can't count the calendar units without leaving the range of dates.
   *
   * NOTE: The options are checked first, for invalid instances too: a zero difference throws the
   * same `RangeError`s (an unknown unit, a smallest unit larger than the largest, an unknown mode).
   * The mode is the one of the sign of the result, so it is reversed for a negated one.
   * `withTimeZone` keeps the exact instant, milliseconds between the instances would round near the
   * ends of the range.
   */
  const until = (
    a: yuga.Yuga,
    b: yuga.Yuga,
    { largest = "year", smallest = "millisecond", roundingMode = "trunc" }: yuga.PreciseDiffOptions
  ): Temporal.Duration | undefined => {
    const later = a.$e > b.$e;
    const options = {
      largestUnit: <"year">named(largest),
      smallestUnit: <"year">named(smallest),
      roundingMode: <yuga.PreciseDiffOptions["roundingMode"]>(
        ((!later && reverse[roundingMode]) || roundingMode)
      ),
    };
    const zero = new Temporal.ZonedDateTime(0n, "UTC");
    const id = a.$T?.timeZoneId;

    zero.until(zero, options);

    if (!id || !b.$T) return;

    const [from, to] = later ? [b, a] : [a, b];

    try {
      const span = from.$T!.withTimeZone(id).until(to.$T!.withTimeZone(id), options);

      return later ? span : span.negated();
    } catch {
      // NOTE: Temporal steps past the range of dates to count the calendar units (`diff` is `NaN`
      // there too).
      return;
    }
  };

  prototype.preciseDiff = function (
    this: yuga.Yuga,
    other: yuga.Parsable,
    options: yuga.PreciseDiffOptions | true = {}
  ): never {
    const that = factory(other);

    // NOTE: `never` for both overloads.
    if (options !== true) return <never>factory.duration(until(this, that, options) ?? NaN);

    const {
      years = NaN,
      months = NaN,
      days = NaN,
      hours = NaN,
      minutes = NaN,
      seconds = NaN,
    } = until(this, that, { smallest: "s" })?.abs() ?? {};

    return <never>{
      years,
      months,
      days,
      hours,
      minutes,
      seconds,
      firstDateWasLater: this.$e > that.$e,
    };
  };

  factory.preciseDiff = (a, b) =>
    Object.entries(factory(a).preciseDiff(b, true))
      // NOTE: The parts in order, the last entry is `firstDateWasLater`.
      .slice(0, 6)
      .filter(([, count]) => count)
      .map(([unit, count]) => `${count} ${count === 1 ? unit.slice(0, -1) : unit}`)
      .join(" ");
};
