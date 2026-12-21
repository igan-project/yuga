import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The options of `diff`, a boolean is the same as `{ float }` (Day.js's third argument).
     */
    export interface DiffOptions {
      /**
       * Keep the fraction instead of truncating toward zero.
       */
      float?: boolean;
      /**
       * Use Temporal's calendar arithmetic (`ZonedDateTime#until` totaled in the unit) instead of
       * Day.js's algorithm: Jan 31 to Feb 29 is exactly 1 month.
       */
      exact?: boolean;
    }

    /**
     * What the diff addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      diff: {
        Yuga: {
          /**
           * The difference from a parsable (now when omitted) to the instance in a unit,
           * milliseconds by default. `NaN` when either is invalid (for every unit, Day.js gives `0`
           * for months) and for an unknown unit (Day.js gives milliseconds).
           *
           * By default it matches Day.js: months, quarters and years use Moment.js's month
           * difference (`2024-05-15` to `2024-01-31` is 3.48 months), days and weeks discount the
           * change of the UTC offset, and the result is truncated toward zero.
           *
           * NOTE: The parsable is compared in the instance's time zone, the same as Moment.js.
           *
           * @example
           *   yuga("2024-05-15").diff("2024-01-31", "month", true); // 3.48…
           *
           * @param options - `true` keeps the fraction (Day.js's `float`), see `DiffOptions`.
           */
          diff(
            that?: yuga.Parsable<Ids>,
            unit?: yuga.Unit,
            options?: boolean | yuga.DiffOptions
          ): number;
        };
      };
    }
  }
}

/**
 * The wall clock of `yuga.$.isoWallOf`.
 */
type Wall = [number, number, number, number, number, number, number];

/**
 * Milliseconds in each unit of a fixed length, the units `diff` measures in elapsed time.
 */
const lengths: Partial<Record<yuga.Unit.Short, number>> = {
  ms: 1,
  s: 1e3,
  m: 6e4,
  h: 36e5,
  d: 864e5,
  w: 6048e5,
};

/**
 * Temporal's names of the calendar units (the quarter is counted in months).
 */
const temporalUnits: Partial<Record<yuga.Unit.Short, string>> = {
  d: "day",
  w: "week",
  M: "month",
  q: "month",
  y: "year",
};

/**
 * Adds `diff()`, Day.js's difference between two instances, with the `exact` option.
 * `yugajs/addons/diff`.
 */
export const diff: Addon<undefined, "diff"> = defineAddon<undefined, "diff">(
  (_, Class, factory) => {
    const { daysInMonth, fromWall, isoWallOf, unit: shortUnit, valueOfAdd, calendar } = factory.$;

    /**
     * Temporal's `until(…).total({ unit, relativeTo })` from `other` to `instance` in days, weeks,
     * months or years (a quarter is 3 months), on the ISO wall clock of `other`'s time zone. `NaN`
     * when an epoch it needs is out of the range (Temporal throws there, or doesn't).
     *
     * - The whole units are the dates' (Temporal's `DifferenceZonedDateTime`): from the date of
     *   `other` to the date of `instance` at the time of `other`, a day or two back toward `other`
     *   until it isn't past `instance`. A month needs the date of `other` clamped to the end of the
     *   month: Jan 31 to Feb 29, 2024 is a month, to Feb 28 none.
     * - The fraction is the part of the next unit, between the epochs of its bounds (Temporal's
     *   `NudgeToCalendarUnit`): the wall clock of `other` that many units later (the date clamped
     *   to the end of the month), `other` itself for none. A day across DST isn't 24 hours.
     *
     * NOTE: perf, Temporal took 700 ns for its objects.
     */
    const total = (instance: yuga.Yuga, other: yuga.Yuga, unit: yuga.Unit.Short): number => {
      const start = <Wall>isoWallOf(other);
      const wall = <Wall>isoWallOf(instance);
      const end = instance.$e;
      const sign = end < other.$e ? -1 : 1;
      const zone = other.$z;
      const days = unit === "w" ? 7 : unit === "d" ? 1 : 0;
      const bound = (count: number): number => {
        const moved: Wall = [...start];

        if (days) {
          moved[2] += count * days;
        } else {
          moved[unit === "y" ? 0 : 1] += count;
          moved[2] = Math.min(moved[2], daysInMonth(moved[0], moved[1]));
        }

        return count ? fromWall(moved, zone) : other.$e;
      };
      let whole = 0;
      let epoch = NaN;

      if (start[0] !== wall[0] || start[1] !== wall[1] || start[2] !== wall[2]) {
        const date: Wall = [wall[0], wall[1], wall[2], start[3], start[4], start[5], start[6]];
        let back = 0;

        do date[2] = wall[2] - back++ * sign;
        while ((end - (epoch = fromWall(date, zone))) * sign < 0);

        if (epoch !== epoch) return NaN;

        if (days) {
          whole = Math.trunc(
            (fromWall([date[0], date[1], date[2], 0, 0, 0, 0], "UTC") -
              fromWall([start[0], start[1], start[2], 0, 0, 0, 0], "UTC")) /
              864e5 /
              days
          );
        } else {
          // NOTE: The date a day or two back can be in the month before or after.
          let [year, month, day] = date;

          if (day < 1) day += daysInMonth(year, --month);
          else if (day > daysInMonth(year, month)) day -= daysInMonth(year, month++);

          // NOTE: A month less when the date of `other` (clamped to the end of the month) is past it.
          const months =
            (year - start[0]) * 12 +
            month -
            start[1] -
            ((Math.min(start[2], daysInMonth(year, month)) - day) * sign > 0 ? sign : 0);

          whole = unit === "y" ? Math.trunc(months / 12) : months;
        }
      }

      // NOTE: perf, the bound of whole days is the date found above.
      const from = unit === "d" && whole ? epoch : bound(whole);
      let span = bound(whole + sign) - from;

      // NOTE: A unit back from `from` in a day the zone skips (Apia's) is moved forward to `from`
      // itself: the unit is measured on the other side of `from` instead (#282).
      if (span === 0) span = from - bound(whole - sign);

      const exact = whole * span + sign * (end - from);

      // NOTE: Temporal's total is the exact quotient, rounded once (`whole + fraction` would round
      // twice): it is when its numerator is a safe integer (spans under 285,000 years).
      return Number.isSafeInteger(exact) ? exact / span : NaN;
    };

    /**
     * Moment's (and Day.js's) month difference: whole months from `a` to `b` plus the fraction of
     * the month around `b`, months are added with the date clamped (Jan 31 + 1 month is Feb 29).
     */
    const monthDiff = (a: yuga.Yuga, b: yuga.Yuga): number => {
      if (a.D < b.D) return -monthDiff(b, a);

      const whole = calendar.months?.(a, b) ?? (b.y - a.y) * 12 + (b.M - a.M);
      const anchorOf = (months: number) => valueOfAdd(a, months, "M");
      const anchor = anchorOf(whole);
      const behind = b.$e < anchor;
      const anchor2 = anchorOf(whole + (behind ? -1 : 1));
      const result =
        -(whole + (b.$e - anchor) / (behind ? anchor - anchor2 : anchor2 - anchor)) + 0;

      if (result === result) return result;

      // NOTE: An anchor past an end of the range (#122), `b` is near that end. The months from `a` are
      // `edge`, the anchor in the range next to `b` (`anchor`, or the one before it), plus the part of
      // the month toward the end, which can't be read past the range: it is measured over the longer of
      // the two months before `edge`, kept inside a month (the whole months are exact, a valid pair has
      // a number, and it grows with `b`). perf, only when it's `NaN`.
      const out = b.$e > 0 ? 1 : -1;
      const edge = anchor === anchor ? whole : whole - out;
      const [at, next, last] = [0, 1, 2].map((months) => anchorOf(edge - months * out));
      const part = (out * (b.$e - at!)) / Math.max(out * (at! - next!), out * (next! - last!));

      return -(edge + out * Math.min(Math.max(part, 0), 0.999_999)) + 0;
    };

    /**
     * The difference between two instances in a unit, see `Yuga#diff`.
     *
     * NOTE: `other` must be in the time zone of `instance`.
     */
    const between = (
      instance: yuga.Yuga,
      other: yuga.Yuga,
      uglyUnit?: yuga.Unit,
      options?: boolean | yuga.DiffOptions
    ): number => {
      let float: boolean | undefined;
      let exact: boolean | undefined;

      // NOTE: Options that can't be read (a revoked proxy, a trap that throws) are ignored.
      try {
        ({ float, exact } = options && typeof options === "object" ? options : { float: options });
      } catch {
        // NOTE: Nothing set.
      }
      // NOTE: perf, a missing unit isn't looked up.
      const unit = uglyUnit == null ? undefined : shortUnit(uglyUnit);
      let result: number;

      // NOTE: An unknown unit is `NaN`, a missing one milliseconds.
      if (!instance.$v || !other.$v || unit === null) return NaN;

      // NOTE: Calendar units are measured in Temporal's units (the quarter in months), time units are
      // exact time.
      if (exact && unit && "dwMqy".includes(unit)) {
        result = total(instance, other, unit);

        if (result !== result) {
          const temporalUnit = <Temporal.DateUnit>temporalUnits[unit];
          // NOTE: Both are valid, so both are built.
          const start = <Temporal.ZonedDateTime>other.$T;

          try {
            result = start.until(instance.$T!).total({ unit: temporalUnit, relativeTo: start });
          } catch {
            // NOTE: At the very ends of the range, the unit after the whole ones can end past it and
            // Temporal throws, the difference is `NaN` instead.
            return NaN;
          }
        }

        result /= unit === "q" ? 3 : 1;
      } else if (exact) {
        // NOTE: Time units (and a missing or unknown unit, milliseconds) are exact time, no Temporal needed.
        result = (instance.$e - other.$e) / ((unit && lengths[unit]) || 1);
      } else if (unit === "M" || unit === "q" || unit === "y") {
        result = monthDiff(instance, other) / (unit === "M" ? 1 : unit === "q" ? 3 : 12);
      } else {
        result =
          (instance.$e -
            other.$e -
            (unit === "d" || unit === "w" ? (other.utcOffset() - instance.utcOffset()) * 6e4 : 0)) /
          ((unit && lengths[unit]) || 1);
      }

      return (float ? result : Math.trunc(result)) + 0;
    };

    Class.prototype.diff = function (
      this: yuga.Yuga,
      that?: yuga.Parsable,
      unit?: yuga.Unit,
      options?: boolean | yuga.DiffOptions
    ): number {
      const other = factory.isYuga(that) ? that : factory(that);

      // NOTE: In the zone and chronology of this one.
      return between(
        this,
        other.$z === this.$z && other.$k === this.$k
          ? other
          : Class.create(other.$e, this.$z, this.$l, this.$k),
        unit,
        options
      );
    };
  }
);
