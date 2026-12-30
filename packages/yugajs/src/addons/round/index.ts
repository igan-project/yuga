import { defineAddon, type yuga, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { setters } from "yugajs/addons/setters";
import { wallEpoch, wallOf } from "../../internal.js";

// NOTE: The ids of a factory with the addon: its own, and `bounds` that it installs.
type Id = "round" | "bounds" | "setters";

type Instance = yuga.Yuga<Id>;

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the round addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      round: {
        Requires: Id;
        Yuga: {
          /**
           * Rounds to the nearest unit, or to the nearest increment of a unit (`round(15,
           * "minute")`), in the instance's time zone, halves up. The arguments are Moment.js's
           * `moment-round`'s, the results Temporal's `ZonedDateTime#round`'s.
           *
           * Units shorter than a day round the wall clock (01:50 to the hour on a DST day is 02:00
           * or 03:00 by the time zone's rules), and the increment must divide the next larger unit
           * evenly (15 minutes, 6 hours, not 7 minutes or 24 hours). Days, weeks (`isoWeek` too),
           * months, quarters and years round to the nearer of the start of the unit and the next
           * one's (see `startOf`) by elapsed time, a day is however long it is (23 or 25 hours),
           * and their increment is 1. The date and the day are the same unit.
           *
           * The instance keeps its time zone and locale, an invalid instance stays invalid, and so
           * does a result past the range of dates (the same as `add`).
           *
           * NOTE: When a fall back repeats the end of a day (America/St_Johns went from 00:01 back
           * to 23:01 until 2010), the repeated hour is after the next day's start: its next start
           * is the one after that, the first at or after the instance. Temporal throws a
           * `RangeError` there.
           *
           * @example
           *   yuga("2024-05-15T10:07:30").or(yuga()).round("hour"); // 10:00
           *
           * @example
           *   yuga("2024-05-15T10:07:30").or(yuga()).round(15, "minute"); // 10:15
           *
           * @param direction - `"ceil"` is `ceil` and `"floor"` is `floor` (`moment-round`'s third
           *   argument).
           *
           *   NOTE: An unknown unit, a direction that isn't one of the three or an increment the
           *   unit doesn't allow is an invalid instance (Temporal throws a `RangeError`).
           */
          round(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          round(
            increment: number,
            unit: yuga.Unit | "isoWeek",
            direction?: "round" | "ceil" | "floor"
          ): yuga.Yuga<Ids>;
          // NOTE: A unit from a `string` variable may be no unit.
          round<U extends string>(
            unit: string extends U ? U : never
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;
          round<U extends string>(
            increment: number,
            unit: string extends U ? U : never,
            direction?: "round" | "ceil" | "floor"
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;

          /**
           * Rounds down to a unit, or to an increment of a unit (`floor(15, "minute")`), see
           * `round`. `floor(unit)` is `startOf(unit)`. Invalid for the arguments `round` is invalid
           * for.
           */
          floor(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          floor(increment: number, unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          floor<U extends string>(
            unit: string extends U ? U : never
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;
          floor<U extends string>(
            increment: number,
            unit: string extends U ? U : never
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;

          /**
           * Rounds up to a unit, or to an increment of a unit (`ceil(15, "minute")`), see `round`:
           * the first start of the unit at or after the instance. An instance at the start of the
           * unit stays where it is, `ceil("day")` of midnight is that midnight (`endOf` is the last
           * nanosecond of the unit). Invalid for the arguments `round` is invalid for.
           */
          ceil(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          ceil(increment: number, unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          ceil<U extends string>(
            unit: string extends U ? U : never
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;
          ceil<U extends string>(
            increment: number,
            unit: string extends U ? U : never
          ): yuga.Yuga<Ids> | yuga.Yuga.Invalid;
        };
      };
    }
  }
}

/**
 * The units shorter than a day: their length, and the number of them in the next larger unit (which
 * an increment must divide). The lengths are in milliseconds, of `us` and `ns` in nanoseconds.
 */
const clock: Partial<Record<yuga.Unit.Short, [number, number]>> = {
  ns: [1, 1e3],
  us: [1e3, 1e3],
  ms: [1, 1e3],
  s: [1e3, 60],
  m: [6e4, 60],
  h: [36e5, 24],
};

/**
 * The start of the unit of an instance, the first start of the unit after both it and the instance,
 * the time since the start and the time between them.
 *
 * NOTE: The next start is the next unit's, or the one after it in a repeated hour past the next
 * unit's start (St. John's fell back from 00:01 to 23:01 until 2010).
 */
const boundsOf = (
  instance: Instance,
  unit: yuga.Unit | "isoWeek"
): [Instance, Instance, number, number] => {
  const start = instance.startOf(unit);
  let next = instance.endOf(unit).add(1, "ns");

  if (!(next.$e > instance.$e)) next = next.endOf(unit).add(1, "ns");

  return [start, next, instance.$e - start.$e, next.$e - start.$e];
};

/**
 * `round`, `floor` and `ceil` from Day.js's `dayjs-plugin-round`, with the increments of
 * Moment.js's `moment-round`, rounded the same as Temporal's `ZonedDateTime#round`.
 * `yugajs/addons/round`.
 */
export const round: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, { prototype, create }, { $ }) => {
    /**
     * An instance rounded to an increment of a unit, in a direction.
     */
    const roundTo = (
      instance: Instance,
      increment: number,
      uglyUnit: yuga.Unit | "isoWeek",
      direction = "round"
    ): Instance => {
      // NOTE: `startOf` and `endOf` read the unit as given (`isoWeek` starts on Monday).
      const unit = $.unit(uglyUnit);
      const short = unit && clock[unit];
      // NOTE: Truncated the same as Temporal's `roundingIncrement`.
      const step = Math.trunc($.number(increment));
      // NOTE: 0 is up, 1 down and 2 to the nearest.
      const how = ["ceil", "floor", "round"].indexOf(direction);

      // NOTE: An invalid instance where Temporal throws.
      if (
        !unit ||
        how < 0 ||
        !(short ? step > 0 && step < short[1] && !(short[1] % step) : step === 1)
      )
        return instance.add(NaN);

      const { $e, hour: h, minute: m, second: s, millisecond: ms } = instance;

      // NOTE: Under a millisecond it's absolute time, on the nanoseconds past the millisecond.
      if (unit === "us" || unit === "ns") {
        const size = step * short![0];
        const rest = instance.$n % size;
        const up = rest > 0 && (how ? how > 1 && rest * 2 >= size : 1);

        return instance.add((up ? size : 0) - rest, "ns");
      }
      let rest: number;
      let size: number;
      let start: Instance | undefined;
      let next: Instance | undefined;

      if (short) {
        size = short[0] * step;
        // NOTE: The wall clock since midnight, never negative.
        rest = (((h * 60 + m) * 60 + s) * 1e3 + ms) % size;
      } else {
        // NOTE: The elapsed time between the start of the unit and the next one's, the same as
        // Temporal's days (23 or 25 hours on a DST day).
        [start, next, rest, size] = boundsOf(instance, uglyUnit);

        // NOTE: At the ends of the range one of them is invalid, both times are measured 400 years
        // toward the epoch (the calendar and the weeks repeat, and the offsets there are fixed). An
        // invalid instance stays invalid.
        if (size !== size)
          [, , rest, size] = boundsOf(instance.add($e > 0 ? -400 : 400, "y"), uglyUnit);
      }

      // NOTE: Up from any rest, or from a half. The nanoseconds are part of the time past the start,
      // the result has none.
      const past = rest + instance.$n / 1e6;
      const up = past > 0 && (how ? how > 1 && past * 2 >= size : 1);

      if (!short) return up ? next! : start!;

      // NOTE: The wall clock overflows into the next unit (`set` would clamp it), and keeps the
      // instance's offset when it's valid (Temporal's `round` too), a skipped time moves forward.
      const wall = wallOf(instance);

      wall[6] = ms - rest + (up ? size : 0);

      const epoch = wallEpoch(instance, wall, instance.$z, instance);

      return create(epoch, instance.$z, instance.$l, instance.$k, 0);
    };

    /**
     * `round`, `floor` or `ceil` (by its direction): a unit, or an increment and a unit, and a
     * direction for `round`.
     */
    const method = (forced?: string) =>
      function (
        this: Instance,
        increment: number | yuga.Unit | "isoWeek",
        unit?: yuga.Unit | "isoWeek",
        direction?: string
      ) {
        return unit
          ? roundTo(this, <number>increment, unit, forced ?? direction)
          : roundTo(this, 1, <yuga.Unit>increment, forced);
      } as Instance["round"];

    prototype.round = method();
    prototype.floor = method("floor");
    prototype.ceil = method("ceil");
  },
  [bounds, setters]
);
