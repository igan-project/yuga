import { defineAddon, type yuga, type Addon } from "yugajs";

/**
 * Every spelling of the date unit.
 */
type DateSpelling =
  | "D"
  | "date"
  | "dates"
  | Capitalize<"date" | "dates">
  | Uppercase<"date" | "dates">;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The unit of `diff` and of an interval's `length`: a unit written as one that spells the date
     * (`"date"`, `"D"`), which they measure in milliseconds as Day.js does, is refused. A value of
     * type `yuga.Unit` isn't.
     */
    export type DiffUnit<U extends yuga.Unit> = [U] extends [DateSpelling]
      ? Exclude<yuga.Unit, DateSpelling>
      : U;

    /**
     * The options of `diff`, a boolean is the same as `{ float }` (Day.js's third argument).
     */
    export interface DiffOptions {
      /**
       * Keep the fraction instead of truncating toward zero.
       */
      float?: boolean;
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
           * Temporal's arithmetic (`{ exact: true }`) is the `precise-diff` addon's: `diff` takes
           * the option with that addon only.
           *
           * @example
           *   yuga("2024-05-15").diff("2024-01-31", "month", true); // 3.48…
           *
           * @param options - `true` keeps the fraction (Day.js's `float`), see `DiffOptions`.
           */
          diff<U extends yuga.Unit>(
            that?: yuga.Parsable<Ids>,
            unit?: yuga.DiffUnit<U>,
            options?: boolean | yuga.DiffOptions
          ): number;
        };
      };
    }
  }
}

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
 * - `yugajs/addons/diff`.
 */
export const diff: Addon<undefined, "diff"> = defineAddon<undefined, "diff">(
  (_, Class, factory) => {
    const { unit: shortUnit, valueOfAdd, calendar } = factory.$;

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

      ({ float } = options && typeof options === "object" ? options : { float: options });
      // NOTE: perf, a missing unit isn't looked up.
      const unit = uglyUnit == null ? undefined : shortUnit(uglyUnit);
      let result: number;

      // NOTE: An unknown unit is `NaN`, a missing one milliseconds.
      if (!instance.$v || !other.$v || unit === null) return NaN;

      if (unit === "M" || unit === "q" || unit === "y") {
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
