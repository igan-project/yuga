import type { yuga } from "yugajs";
import { duration } from "yugajs/plugin/duration";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The options of `preciseDiff`.
     */
    export interface PreciseDiffOptions {
      /**
       * The largest unit of the duration, `"year"` by default (Temporal's names, `"month"` or
       * `"months"`, there is no quarter).
       */
      largest?: "auto" | Temporal.PluralizeUnit<Temporal.DateUnit | Temporal.TimeUnit>;

      /**
       * The smallest unit, `"millisecond"` by default: the rest is rounded by `roundingMode`
       * (`"day"` for "1 year 2 months 3 days").
       */
      smallest?: Temporal.PluralizeUnit<Temporal.DateUnit | Temporal.TimeUnit>;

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
       * into it), time units are exact. A month end follows Temporal (January 31 plus 1 month is
       * the last day of February, the same as `add`), so `a.subtract(a.preciseDiff(b))` is `b` when
       * nothing is rounded. Invalid instances give an invalid duration.
       *
       * @example
       *   yuga("2025-03-01").preciseDiff("2024-01-31", { smallest: "day" }); // 1 year 1 month 1 day
       *
       * @throws { RangeError } When a unit is unknown or the smallest is larger than the largest.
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
 * The options of the plugins' object, down to the second.
 */
const second: yuga.PreciseDiffOptions = { smallest: "second" };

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
 * Temporal's duration from `from` to `to`, measured in the time zone of `from`, `undefined` when
 * either is invalid. Temporal throws a `RangeError` for a unit it doesn't know.
 *
 * NOTE: `to` is `from` moved by the exact time between them: the same instant in its zone.
 */
const until = (
  from: yuga.Yuga,
  to: yuga.Yuga,
  { largest = "year", smallest = "millisecond", roundingMode = "trunc" }: yuga.PreciseDiffOptions,
  negate?: boolean
): Temporal.Duration | undefined => {
  const start = from.$T;

  if (!start || !to.$T) return;

  const result = start.until(start.add({ milliseconds: to.$e - from.$e }), {
    largestUnit: largest,
    smallestUnit: smallest,
    roundingMode: <yuga.PreciseDiffOptions["roundingMode"]>(
      ((negate && reverse[roundingMode]) || roundingMode)
    ),
  });

  return negate ? result.negated() : result;
};

/**
 * Adds `preciseDiff()` and `yuga.preciseDiff()`. `yugajs/extension/precise-diff`.
 *
 * NOTE: Installs the `duration` plugin (`yugajs/plugin/duration`) for durations.
 */
export const preciseDiff: yuga.Extension<undefined> = (_, { prototype }, factory) => {
  factory.plug(duration);

  prototype.preciseDiff = function (
    this: yuga.Yuga,
    other: yuga.Parsable,
    options: yuga.PreciseDiffOptions | true = {}
  ): never {
    const that = factory(other);

    // NOTE: `never` for both overloads.
    if (options === true) {
      const firstDateWasLater = this.$e > that.$e;
      // NOTE: Measured from the earlier of the two, the same as the plugin.
      const {
        years = NaN,
        months = NaN,
        days = NaN,
        hours = NaN,
        minutes = NaN,
        seconds = NaN,
      } = (firstDateWasLater ? until(that, this, second) : until(this, that, second)) ?? {};

      return <never>{ years, months, days, hours, minutes, seconds, firstDateWasLater };
    }

    return <never>factory.duration(until(this, that, options, true) ?? NaN);
  };

  factory.preciseDiff = (a, b) =>
    Object.entries(factory(a).preciseDiff(b, true))
      // NOTE: The parts in order, the last entry is `firstDateWasLater`.
      .slice(0, 6)
      .filter(([, count]) => count)
      .map(([unit, count]) => `${count} ${count === 1 ? unit.slice(0, -1) : unit}`)
      .join(" ");
};
