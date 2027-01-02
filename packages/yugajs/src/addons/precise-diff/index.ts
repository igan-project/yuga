import { defineAddon, type yuga, type Addon } from "yugajs";
import { diff } from "yugajs/addons/diff";
import { duration } from "yugajs/addons/duration";

declare module "yugajs" {
  export namespace yuga {
    export interface PreciseDiffExactOptions extends DiffOptions {
      /**
       * Use Temporal's calendar arithmetic (`ZonedDateTime#until` totaled in the unit) instead of
       * Day.js's algorithm: Jan 31 to Feb 29 is exactly 1 month. It is the `precise-diff` addon's,
       * `diff` takes it with the addon only.
       */
      exact?: boolean | undefined;
    }

    /**
     * The units `preciseDiff`'s `largest` and `smallest` take, in every spelling (`"M"`,
     * `"months"`, `"DAYS"`, `"isoWeek"`): every unit but the quarter, which Temporal doesn't have
     * (`"quarter"` is an invalid duration). The week is rounded to or counted in days.
     */
    export type PreciseUnit = Exclude<
      yuga.Unit,
      | "q"
      | "Q"
      | "quarter"
      | "quarters"
      | Capitalize<"quarter" | "quarters">
      | Uppercase<"quarter" | "quarters">
    >;

    /**
     * The options of `preciseDiff`.
     */
    export interface PreciseDiffOptions {
      /**
       * The largest unit of the duration, `"year"` by default: any spelling of a unit (`"M"`,
       * `"months"`), see `PreciseUnit`.
       */
      largest?: yuga.PreciseUnit | undefined;

      /**
       * The smallest unit, `"nanosecond"` by default: the rest is rounded by `roundingMode`
       * (`"day"` for "1 year 2 months 3 days").
       */
      smallest?: yuga.PreciseUnit | undefined;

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
        | "halfEven"
        | undefined;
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

    /**
     * What the preciseDiff addon adds to the types of a factory that has it (it installs the
     * duration addon).
     */
    export interface AddonKinds<Ids extends string> {
      preciseDiff: {
        Requires: Id;
        Factory: {
          /**
           * The difference between two parsables in words, "1 year 2 months 3 days" (the English
           * strings of moment-precise-range-plugin's `moment.preciseDiff`, the `precise-diff`
           * addon): years down to seconds, the parts that are 0 left out, and `""` when they are
           * all 0 (or invalid). The sign is dropped, see `preciseDiff`.
           *
           * NOTE: For other locales, `preciseDiff(...).toLocaleString()` of the `duration-format`
           * addon writes the duration.
           *
           * @example
           *   yuga.preciseDiff("2024-01-31", "2025-03-01"); // "1 year 1 month 1 day"
           */
          preciseDiff(a: yuga.Parsable<Ids>, b: yuga.Parsable<Ids>): string;
        };
        Yuga: {
          /**
           * The difference from `other` as a duration of years, months, days and the time (the
           * `duration` addon is installed by the `precise-diff` addon), calendar aware: from
           * January 31 to March 1, 2025 is 1 month and 1 day. Signed like `diff`: negative when the
           * instance is before `other`.
           *
           * Calendar units are measured on the wall clock in the instance's time zone (`other` is
           * moved into it), from the earlier of the two, time units are exact. A month end follows
           * Temporal (January 31 plus 1 month is the last day of February, the same as `add`): the
           * earlier instance plus the duration is the later, and `a.preciseDiff(b)` is
           * `b.preciseDiff(a)` negated. Invalid instances give an invalid duration, and so do valid
           * ones when Temporal can't count calendar units without leaving the range of dates
           * (`largest: "hour"` or less always can, the same as `diff` gives `NaN`).
           *
           * On an instance of another calendar (the `chronology` addon) it counts ISO months, as
           * `diff`'s `exact: true` does, and the earlier instance plus the duration, added in that
           * calendar, need not be the later.
           *
           * The duration is in the instance's locale (`toLocaleString()` of `duration-format`).
           * Near the end of the range of dates, where Temporal can't count forward from the earlier
           * one, the duration is counted back from the later one.
           *
           * NOTE: An unknown unit (the quarter too), a smallest unit larger than the largest or an
           * unknown rounding mode is an invalid duration (Temporal throws a `RangeError`). `null`
           * options are the defaults.
           *
           * @example
           *   yuga("2025-03-01").or(null)?.preciseDiff("2024-01-31", { smallest: "day" }); // 1 year 1 month 1 day
           */
          preciseDiff(
            other: yuga.Known<Ids>,
            options?: yuga.PreciseDiffOptions
          ): yuga.Duration<Ids>;

          /**
           * Moment-precise-range-plugin's object: the difference in years, months, days, hours,
           * minutes and seconds (the rest is cut off), none of them negative, and whether the
           * instance is after `other`.
           *
           * NOTE: The parts are measured from the earlier of the two, the same as the plugin: they
           * can differ from the duration's at a month end (Temporal's, see the plugin's
           * disagreements in the tests).
           */
          preciseDiff(other: yuga.Parsable<Ids>, object: true): yuga.PreciseDiffObject;

          // NOTE: Text and the rest may not be a date.
          preciseDiff(
            other: yuga.Parsable<Ids>,
            options?: yuga.PreciseDiffOptions
          ): yuga.Duration.Unchecked<Ids>;

          /**
           * `diff` with the `exact` option: Temporal's calendar arithmetic, Jan 31 to Feb 29 is
           * exactly 1 month. Without the addon `diff` doesn't take `exact`.
           *
           * @example
           *   yuga("2024-02-29").or(null)?.diff("2024-01-31", "month", { exact: true }); // 1
           */
          diff(
            that?: yuga.Parsable<Ids>,
            unit?: yuga.Unit,
            options?: boolean | yuga.PreciseDiffExactOptions
          ): number;
        };
      };
    }
  }
}

/**
 * Temporal's names of the units by short unit (`yuga.$.unit`), the date is a day, from the largest.
 */
const names: Partial<Record<yuga.Unit.Short, string>> = {
  y: "year",
  M: "month",
  w: "week",
  d: "day",
  h: "hour",
  m: "minute",
  s: "second",
  ms: "millisecond",
  us: "microsecond",
  ns: "nanosecond",
};

/**
 * The units from the largest, a smaller one is later in it.
 */
const order = Object.values(names);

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
 * Temporal's rounding modes, any of them leaves whole nanoseconds as they are.
 */
const modes = /^(ceil|floor|expand|trunc|half(Ceil|Floor|Expand|Trunc|Even))$/;

/**
 * The time units of a duration (Temporal's names) and their milliseconds.
 */
const timeUnits = ["hour", "minute", "second", "millisecond"];
const sizes = [36e5, 6e4, 1e3, 1];

/**
 * The wall clock of `yuga.$.isoWallOf`.
 */
type Wall = [number, number, number, number, number, number, number];

/**
 * Temporal's names of the calendar units of `diff` (the quarter is counted in months).
 */
const temporalUnits: Partial<Record<yuga.Unit.Short, Temporal.DateUnit>> = {
  d: "day",
  w: "week",
  M: "month",
  q: "month",
  y: "year",
};

/**
 * The time of the day of a wall clock in milliseconds.
 *
 * NOTE: The same as `timeOf` of `yugajs/addons/bounds`: a shared module made this addon 52 B of
 * brotli bigger and bounds 39 B.
 */
const timeOf = (wall: number[]): number =>
  ((wall[3]! * 60 + wall[4]!) * 60 + wall[5]!) * 1e3 + wall[6]!;

type Id = "preciseDiff" | "diff" | "duration" | "locales";

/**
 * Adds `preciseDiff()` and `yuga.preciseDiff()`. `yugajs/addons/precise-diff`.
 *
 * NOTE: Installs the `duration` addon (`yugajs/addons/duration`) for durations, and the `diff`
 * addon, whose `exact` option it adds.
 */
export const preciseDiff: Addon<undefined, "preciseDiff" | "diff" | "duration" | "locales"> =
  defineAddon<undefined, Id>({
    id: "preciseDiff",
    requires: [diff, duration],
    install({ Class, yuga: factory }) {
      const { prototype } = Class;
      const { fromWall, isoWallOf, daysInMonth, previous, unit: shortUnit, calendar } = factory.$;

      /**
       * The epoch milliseconds of a date in UTC (`fromWall` has the years 0-99, and overflows).
       */
      const utc = (year: number, month: number, date: number): number =>
        fromWall([year, month, date, 0, 0, 0, 0], "UTC");

      /**
       * The duration from the earlier of `a` and `b` to the later in parts, `[years, months, weeks,
       * days, hours, minutes, seconds, milliseconds]` up to the largest unit (Temporal's name), the
       * same as Temporal's `until` to the millisecond (both in one time zone). `undefined` near the
       * ends of the range (Temporal is asked instead).
       *
       * - The date part is Temporal's `DifferenceZonedDateTime`: from the date of the earlier to the
       *   date of the later at the time of the earlier, a day back (two in a DST change) while that
       *   is past the later. A month needs the date of the earlier as it is (Jan 31 to Apr 30 is 2
       *   months and 30 days), the days are counted from the months added to it (clamped to the end
       *   of the month: from Jan 31, 2025 to Mar 1 is 1 month, to Feb 28, and 1 day).
       * - The time part is exact time, from that wall clock to the later.
       *
       * NOTE: perf, Temporal took 2 µs for its objects.
       */
      const parts = (a: yuga.Yuga, b: yuga.Yuga, largest: string): number[] | undefined => {
        const [from, to] = a.$e > b.$e ? [b, a] : [a, b];
        const result = [0, 0, 0, 0, 0, 0, 0, 0];
        let time = to.$e - from.$e;

        // NOTE: Milliseconds past 2^53 (across most of the range) aren't exact.
        if (!Number.isSafeInteger(time)) return undefined;

        if (!timeUnits.includes(largest)) {
          const start = isoWallOf(from);
          const wall = isoWallOf(to);
          // NOTE: Within 460 days of the ends of the range of epochs, a date it reads can be past the
          // range of dates (Temporal throws there, the arithmetic doesn't).
          const edge = Math.abs(from.$e) > 8.6e15 || Math.abs(to.$e) > 8.6e15;

          const date = [...start];

          if (start[0] !== wall[0] || start[1] !== wall[1] || start[2] !== wall[2]) {
            date[0] = wall[0]!;
            date[1] = wall[1]!;

            let back = timeOf(wall) < timeOf(start) ? 1 : 0;
            let epoch;

            do date[2] = wall[2]! - back++;
            while (to.$e < (epoch = fromWall(date, from.$z)));

            // NOTE: A day or two back can be in the month before (`month` overflows).
            let [year, month, day] = <[number, number, number]>date;

            if (day < 1) day += daysInMonth(year, --month);

            let days;

            time = to.$e - epoch;

            if (largest === "week" || largest === "day") {
              days = (utc(year, month, day) - utc(start[0]!, start[1]!, start[2]!)) / 864e5;

              if (largest === "week") days -= (result[2] = Math.floor(days / 7)) * 7;
            } else {
              const months = (year - start[0]!) * 12 + month - start[1]! - +(start[2]! > day);
              // NOTE: The date of the earlier that many months later, clamped to the end of the month,
              // is in the month of the later or the one before.
              const length = daysInMonth(start[0]!, start[1]! + months);

              result[0] = largest === "year" ? Math.floor(months / 12) : 0;
              result[1] = months - result[0] * 12;
              days = start[2]! > day ? day + length - Math.min(start[2]!, length) : day - start[2]!;

              // NOTE: That month, the next one and the later start within the range of dates.
              if (
                edge &&
                Number.isNaN(
                  utc(year, month, day) +
                    utc(start[0]!, start[1]! + months, 1) +
                    utc(start[0]!, start[1]! + months + 1, 1)
                )
              )
                return undefined;
            }

            result[3] = days;
          }

          // NOTE: Temporal reads the length of the day after (to round the time, by nothing here),
          // past the range of dates it throws.
          date[2]!++;
          if (edge && Number.isNaN(fromWall(date, from.$z))) return undefined;
        }

        // NOTE: The time is balanced up to the hour, or to the largest time unit.
        for (let at = Math.max(0, timeUnits.indexOf(largest)); at < 4; at++)
          time -= (result[at + 4] = Math.floor(time / sizes[at]!)) * sizes[at]!;

        return result.every(Number.isFinite) ? result : undefined;
      };

      /**
       * Temporal's duration from `b` to `a` (negative when `a` is the earlier), counted from the
       * earlier of the two in the time zone of `a` and negated when needed: its parts (see `parts`)
       * when nothing is rounded (to the millisecond). `undefined` when either is invalid, or when
       * Temporal can't count the calendar units without leaving the range of dates.
       *
       * NOTE: Invalid options (an unknown unit, a smallest unit larger than the largest, an unknown
       * mode) are `undefined`, where Temporal throws. The mode is the one of the sign of the
       * result, so it is reversed for a negated one. `withTimeZone` keeps the exact instant,
       * milliseconds between the instances would round near the ends of the range.
       */
      const until = (
        a: yuga.Yuga,
        b: yuga.Yuga,
        { largest = "year", smallest, roundingMode = "trunc" }: yuga.PreciseDiffOptions
      ): Temporal.Duration | number[] | undefined => {
        const later = a.$e > b.$e || (a.$e === b.$e && a.$n > b.$n);
        type Mode = yuga.PreciseDiffOptions["roundingMode"];

        const largestUnit = names[factory.$.unit(largest)!]!;
        // NOTE: Nanoseconds when the dates differ in them or are counted in them, else milliseconds,
        // where `Temporal` is asked for no more than the difference has.
        const smallestUnit =
          names[
            factory.$.unit(
              smallest ??
                (a.$n !== b.$n || order.indexOf(largestUnit) > order.indexOf("millisecond")
                  ? "ns"
                  : "ms")
            )!
          ]!;
        const mode = modes.test(roundingMode) ? roundingMode : "";
        const options = {
          // NOTE: A duration's nanoseconds are one number, inexact past 104 days: they are asked for
          // in microseconds, the duration addon keeps both exact.
          largestUnit: <"year">(largestUnit === "nanosecond" ? "microsecond" : largestUnit),
          smallestUnit: <"year">smallestUnit,
          roundingMode: <Mode>((!later && reverse[mode]) || mode),
        };

        // NOTE: Where Temporal throws (an unknown unit is -1).
        if (
          !a.$v ||
          !b.$v ||
          !mode ||
          !largestUnit ||
          !(order.indexOf(largestUnit) <= order.indexOf(smallestUnit))
        )
          return undefined;

        // NOTE: perf, any rounding leaves whole milliseconds as they are.
        // NOTE: The parts are whole milliseconds. They are exact when the dates have the same
        // microseconds and nanoseconds, with anything else `Temporal` counts and rounds.
        if (
          a.$n === b.$n &&
          order.indexOf(smallestUnit) >= order.indexOf("millisecond") &&
          order.indexOf(largestUnit) <= order.indexOf("millisecond")
        ) {
          const span = parts(a, b, largestUnit);

          if (span) return span.map((part) => (later ? part : -part) + 0);
        }

        const id = a.$T!.timeZoneId;
        const [from, to] = later ? [b, a] : [a, b];
        const start = from.$T!.withTimeZone(id);
        const end = to.$T!.withTimeZone(id);

        try {
          const span = start.until(end, options);

          return later ? span : span.negated();
        } catch {
          // NOTE: Temporal steps past the range of dates to count the calendar units forward from the
          // earlier one, back from the later one stays in it (`undefined` when that steps out too).
          try {
            const span = end.until(start, {
              ...options,
              roundingMode: <Mode>(reverse[options.roundingMode!] ?? options.roundingMode),
            });

            return later ? span.negated() : span;
          } catch {
            return;
          }
        }
      };

      /**
       * Temporal's `until(…).total({ unit, relativeTo })` from `other` to `instance` in days,
       * weeks, months or years (a quarter is 3 months), on the ISO wall clock of `other`'s time
       * zone. `NaN` when an epoch it needs is out of the range (Temporal throws there, or
       * doesn't).
       *
       * - The whole units are the dates' (Temporal's `DifferenceZonedDateTime`): from the date of
       *   `other` to the date of `instance` at the time of `other`, a day or two back toward
       *   `other` until it isn't past `instance`. A month needs the date of `other` clamped to the
       *   end of the month: Jan 31 to Feb 29, 2024 is a month, to Feb 28 none.
       * - The fraction is the part of the next unit, between the epochs of its bounds (Temporal's
       *   `NudgeToCalendarUnit`): the wall clock of `other` that many units later (the date clamped
       *   to the end of the month), `other` itself for none. A day across DST isn't 24 hours.
       *
       * NOTE: perf, Temporal took 700 ns for its objects.
       */
      const total = (
        instance: yuga.Yuga,
        other: yuga.Yuga,
        unit: yuga.Unit.Short,
        float?: boolean
      ): number => {
        const start = <Wall>isoWallOf(other);
        const wall = <Wall>isoWallOf(instance);
        const end = instance.$e;
        // NOTE: The microseconds and nanoseconds past those of `other`, which the anchors have, in
        // milliseconds.
        const past = (instance.$n - other.$n) / 1e6;
        const sign = end - other.$e + past < 0 ? -1 : 1;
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
          while ((end - (epoch = fromWall(date, zone)) + past) * sign < 0);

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
        if (!Number.isSafeInteger(exact)) return NaN;
        if (!past) return exact / span;

        const rest = sign * past;

        if (float) return (exact + rest) / span;

        // NOTE: A fraction of a millisecond short of `exact` takes its last millisecond, adding the
        // two rounds back to it.
        return (exact * rest < 0 ? exact - Math.sign(exact) : exact) / span;
      };

      const inheritedDiff = previous("diff");

      prototype.diff = function (
        this: yuga.Yuga,
        that?: yuga.Parsable,
        uglyUnit?: yuga.Unit,
        options?: boolean | yuga.PreciseDiffExactOptions
      ): number {
        let float: boolean | undefined;
        let exact: boolean | undefined;

        ({ float, exact } = options && typeof options === "object" ? options : { float: options });

        const short = uglyUnit == null ? undefined : shortUnit(uglyUnit);
        // NOTE: `"D"` counts days, the same as in the diff addon.
        const unit = short;

        // NOTE: Time units (and a missing or unknown unit) are the same exact time (or `NaN`), the
        // diff addon's.
        if (!exact || !unit || !"dwMqy".includes(unit))
          return inheritedDiff.f!.call(this, that, uglyUnit, options);

        // NOTE: An instance of an older copy of the library has no `$n`, the factory gives it one.
        const other =
          factory.isYuga(that) && that.$n !== undefined ? that : <yuga.Yuga>factory(that);
        // NOTE: In the zone and chronology of this one.
        const from =
          other.$z === this.$z && other.$k === this.$k
            ? other
            : Class.create(other.$e, this.$z, this.$l, this.$k, other.$n);

        if (!this.$v || !from.$v) return NaN;

        // NOTE: Counted on the ISO wall clock whatever the chronology (a shifted instance's periods
        // aren't Temporal's).
        const own = (instance: yuga.Yuga) =>
          instance.$k === calendar.id
            ? instance
            : Class.create(instance.$e, instance.$z, instance.$l, calendar.id, instance.$n);
        const [now, then] = [own(this), own(from)];
        let result = total(now, then, unit, float);

        if (result !== result) {
          // NOTE: Both are valid, so both are built.
          const begin = <Temporal.ZonedDateTime>then.$T;

          try {
            result = begin.until(now.$T!).total({ unit: temporalUnits[unit]!, relativeTo: begin });
          } catch {
            // NOTE: At the very ends of the range, the unit after the whole ones can end past it and
            // Temporal throws, the difference is `NaN` instead.
            return NaN;
          }
        }

        result /= unit === "q" ? 3 : 1;

        return (float ? result : Math.trunc(result)) + 0;
      };

      prototype.preciseDiff = <
        yuga.Yuga<"preciseDiff" | "diff" | "duration" | "locales">["preciseDiff"]
      >function (this: yuga.Yuga, other: yuga.Parsable, options?: yuga.PreciseDiffOptions | true) {
        // NOTE: `other` is moved into the time zone of the instance, so one path counts both (a fold
        // day is 24 hours and the rest in Temporal's `until`, and a day in its rounding, the same
        // instants must not differ by the time zone `other` was made in).
        let that = <yuga.Yuga>factory(other);

        if (that.$z !== this.$z) {
          if (this.$z !== undefined) that = <yuga.Yuga>that.tz(this.$z);
          else {
            // NOTE: The factory's own zone, a number has no microseconds or nanoseconds.
            const local = <yuga.Yuga>factory(that.$e);

            that = Class.create(local.$e, local.$z, local.$l, local.$k, that.$n);
          }
        }

        if (options !== true) {
          const span = until(this, that, options || {});

          // NOTE: The duration is in the instance's locale, set as is on the new duration
          // instead of making a copy with `locale()`.
          return Object.assign(
            factory.duration(
              Array.isArray(span)
                ? {
                    y: span[0],
                    M: span[1],
                    w: span[2],
                    d: span[3],
                    h: span[4],
                    m: span[5],
                    s: span[6],
                    ms: span[7],
                  }
                : // NOTE: `NaN` is out of range and `""` unreadable, the reason of the date.
                  (span ??
                    ((<{ reason: string | null }>(<object>(this.$v ? that : this))).reason ===
                    "out-of-range"
                      ? NaN
                      : ""))
            ),
            { $locale: this.$l }
          );
        }

        // NOTE: The parts to the second (the rest cut off) from the earlier of the two, computed (see
        // `parts`) or Temporal's.
        // NOTE: As above, the parts in milliseconds are of dates with the same ones past them.
        let span = !(this.$v && that.$v)
          ? []
          : this.$n === that.$n
            ? parts(this, that, "year")
            : undefined;

        if (!span) {
          const temporal = <Temporal.Duration | undefined>until(this, that, { smallest: "s" });

          span = temporal
            ? [
                temporal.years,
                temporal.months,
                0,
                temporal.days,
                temporal.hours,
                temporal.minutes,
                temporal.seconds,
              ].map(Math.abs)
            : [];
        }

        const [years = NaN, months = NaN, , days = NaN, hours = NaN, minutes = NaN, seconds = NaN] =
          span;

        return {
          years,
          months,
          days,
          hours,
          minutes,
          seconds,
          firstDateWasLater: this.$e > that.$e || (this.$e === that.$e && this.$n > that.$n),
        };
      };

      factory.preciseDiff = (a, b) =>
        Object.entries(
          // NOTE: A plain value (`yugajs/addons/plain`) answers itself.
          (<yuga.Yuga<"preciseDiff">>(
            ((<{ $plain?: string } | null | undefined>(<object>a))?.$plain ? a : factory(a))
          )).preciseDiff(b, true)
        )
          // NOTE: The parts in order, the last entry is `firstDateWasLater`.
          .slice(0, 6)
          .filter(([, count]) => count)
          .map(([unit, count]) => `${count} ${count === 1 ? unit.slice(0, -1) : unit}`)
          .join(" ");
    },
  });
