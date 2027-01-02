import { defineAddon, type yuga, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { setters } from "yugajs/addons/setters";
import { wallEpoch, wallOf } from "../../internal.js";

// NOTE: The ids of a factory with the addon: its own, and `bounds` that it installs.
type Id = "round" | "bounds" | "setters";

type Instance = yuga.Yuga<Id>;

/**
 * Every spelling of a unit that has a short one (`"m"`, `"minutes"`, `"MINUTE"`). `"M"` is the
 * month.
 */
type Spelled<K extends keyof yuga.Unit.Map> = K extends K
  ? | K
    | yuga.Unit.Map[K]
    | `${yuga.Unit.Map[K]}s`
    | Capitalize<yuga.Unit.Map[K] | `${yuga.Unit.Map[K]}s`>
    | Exclude<Uppercase<K | yuga.Unit.Map[K] | `${yuga.Unit.Map[K]}s`>, "M">
  : never;

type Thousandth = Spelled<"ms" | "us" | "ns">;
type Sixtieth = Spelled<"s" | "m">;

/**
 * The increments that divide the next larger unit (`clock` below), by the unit.
 */
interface Divisors {
  thousandth: 1 | 2 | 4 | 5 | 8 | 10 | 20 | 25 | 40 | 50 | 100 | 125 | 200 | 250 | 500;
  sixtieth: 1 | 2 | 3 | 4 | 5 | 6 | 10 | 12 | 15 | 20 | 30;
  hour: 1 | 2 | 3 | 4 | 6 | 8 | 12;
}

/**
 * The increments every unit of `U` allows.
 */
type Always<U> = [U] extends [Thousandth]
  ? Divisors["thousandth"]
  : [U] extends [Sixtieth]
    ? Divisors["sixtieth"]
    : [U] extends [Spelled<"h">]
      ? Divisors["hour"]
      : 1;

/**
 * An increment written in the code that a unit of `U` allows, or any `number`.
 */
type Increment<I extends number, U> =
  number extends yuga.Unbranded<I>
    ? number
    : I extends yuga.RoundIncrement<U>
      ? I
      : yuga.RoundIncrement<U>;

/**
 * A date for an increment every unit of `U` allows, one that may be invalid for any `number`.
 */
type Rounded<I extends number, U, Ids extends string> = yuga.Written<
  I,
  [I] extends [Always<U>] ? yuga.Yuga<Ids> : yuga.Yuga.Unchecked<Ids>,
  yuga.Yuga.Unchecked<Ids>
>;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The increments `round`, `floor` and `ceil` take for a unit: those that divide the next larger
     * unit evenly (`yuga.RoundIncrement<"minute">` is 1, 2, 3, 4, 5, 6, 10, 12, 15, 20 or 30), 1
     * for a day and longer.
     */
    export type RoundIncrement<U> = U extends U ? Always<U> : never;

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
           *   yuga("2024-05-15T10:07:30").or(null)?.round("hour"); // 10:00
           *
           * @example
           *   yuga("2024-05-15T10:07:30").or(null)?.round(15, "minute"); // 10:15
           *
           * @param direction - `"ceil"` is `ceil` and `"floor"` is `floor` (`moment-round`'s third
           *   argument).
           *
           *   NOTE: An unknown unit, a direction that isn't one of the three or an increment the
           *   unit doesn't allow is an invalid instance (Temporal throws a `RangeError`). Such an
           *   increment written in the code is a type error (see `yuga.RoundIncrement`), and with a
           *   `number` the result may be invalid.
           */
          round(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          // NOTE: The two argument forms are the same as `floor`'s and `ceil`'s, so that
          // `date[method](15, "minute")` compiles for a `method` that is any of the three.
          round<U extends string>(
            increment: number,
            unit: string extends U ? U : never
          ): yuga.Yuga.Unchecked<Ids>;
          round<I extends number, U extends yuga.Unit | "isoWeek">(
            increment: Increment<I, U> | Always<U> | 1,
            unit: U
          ): Rounded<I, U, Ids>;
          round<U extends string>(
            increment: number,
            unit: string extends U ? U : never,
            direction: "round" | "ceil" | "floor" | undefined
          ): yuga.Yuga.Unchecked<Ids>;
          round<I extends number, U extends yuga.Unit | "isoWeek">(
            increment: Increment<I, U> | Always<U> | 1,
            unit: U,
            direction: "round" | "ceil" | "floor" | undefined
          ): Rounded<I, U, Ids>;
          // NOTE: A unit from a `string` variable may be no unit.
          round<U extends string>(unit: string extends U ? U : never): yuga.Yuga.Unchecked<Ids>;

          /**
           * Rounds down to a unit, or to an increment of a unit (`floor(15, "minute")`), see
           * `round`. `floor(unit)` is `startOf(unit)`. Invalid for the arguments `round` is invalid
           * for.
           */
          floor(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          floor<U extends string>(
            increment: number,
            unit: string extends U ? U : never
          ): yuga.Yuga.Unchecked<Ids>;
          floor<I extends number, U extends yuga.Unit | "isoWeek">(
            increment: Increment<I, U> | Always<U> | 1,
            unit: U
          ): Rounded<I, U, Ids>;
          floor<U extends string>(unit: string extends U ? U : never): yuga.Yuga.Unchecked<Ids>;

          /**
           * Rounds up to a unit, or to an increment of a unit (`ceil(15, "minute")`), see `round`:
           * the first start of the unit at or after the instance. An instance at the start of the
           * unit stays where it is, `ceil("day")` of midnight is that midnight (`endOf` is the last
           * nanosecond of the unit). Invalid for the arguments `round` is invalid for.
           */
          ceil(unit: yuga.Unit | "isoWeek"): yuga.Yuga<Ids>;
          ceil<U extends string>(
            increment: number,
            unit: string extends U ? U : never
          ): yuga.Yuga.Unchecked<Ids>;
          ceil<I extends number, U extends yuga.Unit | "isoWeek">(
            increment: Increment<I, U> | Always<U> | 1,
            unit: U
          ): Rounded<I, U, Ids>;
          ceil<U extends string>(unit: string extends U ? U : never): yuga.Yuga.Unchecked<Ids>;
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
export const round: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "round",
  requires: [bounds, setters],
  install({ Class: { prototype, create }, yuga: { $ } }) {
    /**
     * An instance rounded to an increment of a unit, in a direction.
     */
    const roundTo = (
      instance: Instance,
      increment: number,
      uglyUnit: yuga.Unit | "isoWeek",
      direction = "round"
    ): Instance => {
      // NOTE: An invalid instance keeps its reason.
      if (!instance.$v) return instance;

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
        return instance.add(<0>NaN);

      const { $e, hour: h, minute: m, second: s, millisecond: ms } = instance;

      // NOTE: Under a millisecond it's absolute time, on the nanoseconds past the millisecond.
      if (unit === "us" || unit === "ns") {
        const size = step * short![0];
        const rest = instance.$n % size;
        const up = rest > 0 && (how ? how > 1 && rest * 2 >= size : 1);

        return instance.add(<0>((up ? size : 0) - rest), "ns");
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
        // toward the epoch (the calendar and the weeks repeat, and the offsets there are fixed).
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
});
