import { defineAddon, type yuga, type Addon } from "yugajs";
import { utcOffsetOf } from "../../shared/utc-offset.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The options of `diff`, a boolean is the same as `{ float }` (Day.js's third argument).
     */
    export interface DiffOptions {
      /**
       * Keep the fraction instead of truncating toward zero.
       */
      float?: boolean | undefined;
    }

    /**
     * What the diff addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      diff: {
        Yuga: {
          /**
           * The difference from a parsable (now when omitted) to the instance in a unit,
           * milliseconds by default, days for `"D"`, which reads as `"d"` (Day.js gives
           * milliseconds). `NaN` when either is invalid (for every unit, Day.js gives `0` for
           * months) and for an unknown unit (Day.js gives milliseconds).
           *
           * By default it matches Day.js: months, quarters and years use Moment.js's month
           * difference (`2024-05-15` to `2024-01-31` is 3.48 months), days and weeks discount the
           * change of the UTC offset, and the result is truncated toward zero.
           *
           * For the parts of the time between (years, months, days...), `until` and `since` of
           * `yugajs/addons/duration` give a duration: `until` has the opposite sign of `diff`.
           *
           * NOTE: The parsable is compared in the instance's time zone, the same as Moment.js.
           * Temporal's arithmetic (`{ exact: true }`) is the `precise-diff` addon's: `diff` takes
           * the option with that addon only.
           *
           * @example
           *   yuga("2024-05-15").or(null)?.diff("2024-01-31", "month", true); // 3.48…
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
 * A difference of milliseconds and the nanoseconds past them in a unit of exact time, `size`
 * milliseconds long, or in microseconds or nanoseconds.
 */
const finerDiff = (
  gap: number,
  rest: number,
  size: number,
  unit: string | undefined,
  float: boolean | undefined
): number => {
  const per = unit === "us" ? 1e3 : unit === "ns" ? 1e6 : 0;

  // NOTE: One sign for both, so the parts truncate on their own.
  if (gap > 0 && rest < 0) {
    gap--;
    rest += 1e6;
  } else if (gap < 0 && rest > 0) {
    gap++;
    rest -= 1e6;
  }

  // NOTE: The whole part is taken before the parts are added, adding them rounds a large one.
  if (per) return gap * per + (float ? rest / (1e6 / per) : Math.trunc(rest / (1e6 / per)));

  return float ? (gap + rest / 1e6) / size : gap / size;
};

/**
 * - `yugajs/addons/diff`.
 */
export const diff: Addon<undefined, "diff"> = defineAddon<undefined, "diff">({
  id: "diff",
  install({ Class, yuga: factory }) {
    const { unit: shortUnit, valueOfAdd, calendar } = factory.$;

    /**
     * Moment's (and Day.js's) month difference: whole months from `a` to `b` plus the fraction of
     * the month around `b`, months are added with the date clamped (Jan 31 + 1 month is Feb 29).
     */
    const monthDiff = (a: yuga.Yuga, b: yuga.Yuga): number => {
      if (a.day < b.day) return -monthDiff(b, a);

      const whole = calendar.months?.(a, b) ?? (b.year - a.year) * 12 + (b.month - a.month);
      const anchorOf = (months: number) => valueOfAdd(a, months, "M");
      let anchor = anchorOf(whole);
      const gap = b.$e - anchor;
      // NOTE: The anchors keep the microseconds and nanoseconds of `a`, this is what `b` has past them,
      // in milliseconds.
      const past = (b.$n - a.$n) / 1e6;

      // NOTE: `b` in the second pass of a repeated hour at the anchor's wall time is the anchor, the
      // gap between them is the change of offset. Not with no whole month: the anchor is then `a`, and
      // `b` is later, not equal to it. perf, only an instant within 2 hours after it.
      if (
        whole &&
        gap > 0 &&
        gap <= 72e5 &&
        gap === (utcOffsetOf(Class.create(anchor, b.$z)) - utcOffsetOf(b)) * 6e4
      )
        anchor = b.$e;

      const rest = b.$e - anchor + past;
      const behind = rest < 0;
      const anchor2 = anchorOf(whole + (behind ? -1 : 1));
      let result = -(whole + rest / (behind ? anchor - anchor2 : anchor2 - anchor)) + 0;

      // NOTE: Nanoseconds short of the next whole number of months round to it (`endOf("year")` is 12
      // months past `startOf("year")` as a float, 11 truncated), keep it under. The exact difference is
      // between `whole` and the month `rest` goes to: only the one of the two further from zero is
      // wrong truncated. perf, only for dates with nanoseconds.
      if (
        past &&
        rest &&
        Math.abs(rest) < Math.abs(anchor - anchor2) &&
        Math.abs(result) === Math.abs(whole) + (whole && rest < 0 === whole > 0 ? 0 : 1)
      )
        result *= 1 - Number.EPSILON;

      if (result === result) return result;

      // NOTE: An anchor past an end of the range (#122), `b` is near that end. The months from `a` are
      // `edge`, the anchor in the range next to `b` (`anchor`, or the one before it), plus the part of
      // the month toward the end, which can't be read past the range: it is measured over the longer of
      // the two months before `edge`, kept inside a month (the whole months are exact, a valid pair has
      // a number, and it grows with `b`). perf, only when it's `NaN`.
      const out = b.$e > 0 ? 1 : -1;
      const edge = anchor === anchor ? whole : whole - out;
      const [at, next, last] = [0, 1, 2].map((months) => anchorOf(edge - months * out));
      const part =
        (out * (b.$e - at! + past)) / Math.max(out * (at! - next!), out * (next! - last!));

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
        const gap =
          instance.$e -
          other.$e -
          (unit === "d" || unit === "w" ? (utcOffsetOf(other) - utcOffsetOf(instance)) * 6e4 : 0);
        const size = (unit && lengths[unit]) || 1;

        // NOTE: perf, dates with the same microseconds and nanoseconds are a difference of
        // milliseconds.
        result =
          instance.$n === other.$n && unit !== "us" && unit !== "ns"
            ? gap / size
            : finerDiff(gap, instance.$n - other.$n, size, unit, float);
      }

      return (float ? result : Math.trunc(result)) + 0;
    };

    Class.prototype.diff = function (
      this: yuga.Yuga,
      that?: yuga.Parsable,
      unit?: yuga.Unit,
      options?: boolean | yuga.DiffOptions
    ): number {
      // NOTE: An instance of an older copy of the library has no `$n`, the factory gives it one.
      const other = factory.isYuga(that) && that.$n !== undefined ? that : <yuga.Yuga>factory(that);

      // NOTE: In the zone and chronology of this one.
      return between(
        this,
        other.$z === this.$z && other.$k === this.$k
          ? other
          : Class.create(other.$e, this.$z, this.$l, this.$k, other.$n),
        unit,
        options
      );
    };
  },
});
