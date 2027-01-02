import { defineAddon, type yuga, type Addon } from "yugajs";
import { boundsOf } from "./bounds.js";
import { fieldsAt, hasCalendar, shortUnit, weekStartOf } from "../../internal.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the bounds addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      bounds: {
        Yuga: {
          // NOTE: A unit from a `string` variable may be no unit.
          startOf<U extends string>(unit: string extends U ? U : never): yuga.Yuga.Unchecked<Ids>;
          /**
           * The start of a unit in the instance's time zone (`startOf("month")` is the 1st at
           * 00:00).
           *
           * - `"week"` starts on the `weekStart` of the instance's locale (Sunday for `en`, Monday
           *   for `en-gb`), `"isoWeek"` always starts on Monday.
           * - Calendar units are wall-clock midnights, a midnight the time zone skips moves forward.
           * - `h`, `m` and `s` round the wall clock down, Temporal's `round` with `"floor"`: they
           *   keep the instance's offset when it's valid (the repeated hour of a DST fall back
           *   starts at its own 01:00, the same as Moment.js), and start at the top of the
           *   wall-clock hour across a 30-minute offset change (Lord Howe).
           *
           * NOTE: Milliseconds and a missing unit return the same moment, an unknown unit is an
           * invalid instance (Day.js returns the same moment), and the comparisons by unit
           * (`isSame`…) are `false` with one.
           *
           * NOTE: In an hour a DST gap only partly skips (Chatham, Lord Howe), the transition
           * bounds the hour, so the hour is shorter: Moment.js and Day.js floor the wall clock and
           * add an hour.
           */
          startOf(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;

          // NOTE: A unit from a `string` variable may be no unit.
          endOf<U extends string>(unit: string extends U ? U : never): yuga.Yuga.Unchecked<Ids>;
          /**
           * The end of a unit, the start of the next one minus 1 ns (`endOf("day")` is
           * 23:59:59.999999999), the same as Temporal. `endOf("nanosecond")` is the same moment.
           *
           * NOTE: `valueOf()`, `toDate()` and `format("SSS")` are whole milliseconds
           * (23:59:59.999), so compare with the instance, not with its `valueOf()`, to keep what is
           * in the last millisecond.
           *
           * NOTE: In an hour a DST gap only partly skips (Chatham, Lord Howe), the transition
           * bounds the hour, so the hour is shorter: Moment.js and Day.js floor the wall clock and
           * add an hour.
           *
           * @see startOf
           */
          endOf(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;

          /**
           * Checks if the instance is before a parsable, with a unit: if the end of the instance's
           * unit is before it (`isBefore(x, "day")` is true when `x` is on a later day).
           *
           * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
           */
          isBefore(that: yuga.Parsable<Ids>, unit?: yuga.Unit | "isoWeek"): boolean;

          /**
           * Checks if the instance is the same as or before a parsable (by unit, see `isBefore`).
           */
          isSameOrBefore(that: yuga.Parsable<Ids>, unit?: yuga.Unit | "isoWeek"): boolean;

          /**
           * Checks if the instance is the same moment as a parsable, with a unit: if the parsable
           * is within the instance's unit (`isSame(x, "week")` is the same Sunday to Saturday week
           * in `en`).
           *
           * Only the moment counts: `equals` also asks for the same time zone and calendar.
           *
           * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
           */
          isSame(that: yuga.Parsable<Ids>, unit?: yuga.Unit | "isoWeek"): boolean;

          /**
           * Checks if the instance is the same as or after a parsable (by unit, see `isAfter`).
           */
          isSameOrAfter(that: yuga.Parsable<Ids>, unit?: yuga.Unit | "isoWeek"): boolean;

          /**
           * Checks if the instance is after a parsable, with a unit: if the parsable is before the
           * start of the instance's unit.
           *
           * NOTE: The unit is in the instance's time zone and locale (see `startOf`).
           */
          isAfter(that: yuga.Parsable<Ids>, unit?: yuga.Unit | "isoWeek"): boolean;
        };
      };
    }
  }
}

/**
 * The nanoseconds past the millisecond of a bound: the instance's own without a unit and for `ns`,
 * those of its microsecond for `us`, and for the longer units none at the start and all of them
 * (999,999) at the end.
 */
const nanosAt = (
  instance: yuga.Yuga,
  unit: yuga.Unit | "isoWeek" | undefined,
  which: 1 | 2
): number => {
  const short = unit && shortUnit(unit);

  return !unit || short === "ns"
    ? instance.$n
    : short === "us"
      ? instance.$n - (instance.$n % 1e3) + (which === 2 ? 999 : 0)
      : which === 2
        ? 999_999
        : 0;
};

/**
 * Adds `startOf`, `endOf` and the comparisons by unit (`isBefore`, `isAfter`, `isSame`,
 * `isSameOrBefore`, `isSameOrAfter`). `yugajs/addons/bounds`.
 *
 * NOTE: Without it, an instance can only be compared by `valueOf()`.
 */
export const bounds: Addon<undefined, "bounds"> = defineAddon<undefined, "bounds">({
  id: "bounds",
  install({ Class: { prototype, create }, yuga: factory }) {
    const { $ } = factory;
    /**
     * The start (`which` 1), the end (2) or both (3) of a unit of an instance, in its time zone and
     * locale. Without a unit both are the epoch itself.
     */
    const boundsOfUnit = (
      instance: yuga.Yuga,
      unit: yuga.Unit | "isoWeek" | undefined,
      which: 1 | 2 | 3
    ): [number, number] =>
      unit === undefined
        ? [instance.$e, instance.$e]
        : boundsOf(
            instance,
            unit,
            // NOTE: Without `locales` every instance is `en`, the week starts on Sunday. Read when called, the addon
            // can be installed before `locales`.
            ((localeOf) => (localeOf ? weekStartOf(localeOf(instance)) : 0))(
              (<{ localeOf?: yuga.Utils<"locales">["localeOf"] }>$).localeOf
            ),
            which
          );

    const derive = (instance: yuga.Yuga, epoch: number, nanoseconds: number): yuga.Yuga<"bounds"> =>
      create(epoch, instance.$z, instance.$l, instance.$k, nanoseconds);

    /**
     * Where a bound of a unit is from a parsable: before it (below 0), at it, or after it. `NaN`
     * when either is invalid.
     *
     * NOTE: A unit from milliseconds up has every nanosecond of its first and last milliseconds.
     */
    const order = (
      instance: yuga.Yuga,
      bound: number,
      that: yuga.Parsable,
      unit: yuga.Unit | "isoWeek" | undefined,
      which: 1 | 2,
      epoch = $.epoch(that)
    ): number => {
      // NOTE: perf, the unit is only read when they are in the same millisecond.
      if (bound !== epoch) return bound - epoch;

      const short = unit && shortUnit(unit);

      return unit && short !== "us" && short !== "ns"
        ? 0
        : // NOTE: An instance has the nanoseconds of the parsable, as the factory reads it.
          nanosAt(instance, unit, which) -
            (factory.isYuga(that) ? that.$n || 0 : (<yuga.Yuga>factory(that)).$n);
    };

    prototype.startOf = function (
      this: yuga.Yuga,
      unit: yuga.Unit | "isoWeek"
    ): yuga.Yuga<"bounds"> {
      // NOTE: perf, a start has no nanoseconds past those of the instance, none to read for most.
      return derive(
        this,
        boundsOfUnit(this, unit, 1)[0],
        this.$n > 0 ? nanosAt(this, unit, 1) : this.$n
      );
    };

    prototype.endOf = function (this: yuga.Yuga, unit: yuga.Unit | "isoWeek"): yuga.Yuga<"bounds"> {
      const epoch = boundsOfUnit(this, unit, 2)[1];
      // NOTE: An invalid instance's says why it is, the result keeps it.
      const nanoseconds = this.$v ? nanosAt(this, unit, 2) : this.$n;
      // NOTE: perf, set after: `create` checks nanoseconds past 0, 8% of an end. It takes them at the
      // last millisecond of the range, past which there is no time (invalid).
      const end = derive(this, epoch, epoch < 8.64e15 ? 0 : nanoseconds);

      // NOTE: Not an invalid one, it has none.
      if (end.$e < 8.64e15) (<{ $n: number }>end).$n = nanoseconds;

      return end;
    };

    prototype.isBefore = function (
      this: yuga.Yuga,
      that: yuga.Parsable,
      unit?: yuga.Unit | "isoWeek"
    ): boolean {
      return order(this, boundsOfUnit(this, unit, 2)[1], that, unit, 2) < 0;
    };

    prototype.isSameOrBefore = function (
      this: yuga.Yuga,
      that: yuga.Parsable,
      unit?: yuga.Unit | "isoWeek"
    ): boolean {
      return order(this, boundsOfUnit(this, unit, 1)[0], that, unit, 1) <= 0;
    };

    prototype.isSame = function (
      this: yuga.Yuga,
      that: yuga.Parsable,
      unit?: yuga.Unit | "isoWeek"
    ): boolean {
      const epoch = $.epoch(that);
      const short = unit && shortUnit(unit);

      // NOTE: perf, years and quarters compare the fields of the epoch in the instance's time zone:
      // their bounds are two wall clocks to resolve, across a transition half of the time. Near the
      // ends of the range a bound can be past it (invalid, so nothing is the same), as below.
      if ((short === "y" || short === "q") && Math.abs(this.$e) < 8.6e15 && !hasCalendar(this)) {
        const [year, month] = fieldsAt(epoch, this.$z);

        return year === this.year && (short === "y" || ~~(month! / 3) === this.quarter - 1);
      }

      const [start, end] = boundsOfUnit(this, unit, 3);

      return (
        order(this, start, that, unit, 1, epoch) <= 0 && order(this, end, that, unit, 2, epoch) >= 0
      );
    };

    prototype.isSameOrAfter = function (
      this: yuga.Yuga,
      that: yuga.Parsable,
      unit?: yuga.Unit | "isoWeek"
    ): boolean {
      return order(this, boundsOfUnit(this, unit, 2)[1], that, unit, 2) >= 0;
    };

    prototype.isAfter = function (
      this: yuga.Yuga,
      that: yuga.Parsable,
      unit?: yuga.Unit | "isoWeek"
    ): boolean {
      return order(this, boundsOfUnit(this, unit, 1)[0], that, unit, 1) > 0;
    };
  },
});
