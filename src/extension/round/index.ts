import type { yuga } from "yugajs";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Rounds to the nearest unit, or to the nearest increment of a unit (`round(15, "minute")`),
       * in the instance's time zone, halves up. The arguments are Moment.js's `moment-round`'s, the
       * results Temporal's `ZonedDateTime#round`'s.
       *
       * Units shorter than a day round the wall clock (01:50 to the hour on a DST day is 02:00 or
       * 03:00 by the time zone's rules), and the increment must divide the next larger unit evenly
       * (15 minutes, 6 hours, not 7 minutes or 24 hours). Days, weeks (`isoWeek` too), months,
       * quarters and years round to the nearer of the start of the unit and the next one's (see
       * `startOf`) by elapsed time, a day is however long it is (23 or 25 hours), and their
       * increment is 1. The date and the day are the same unit.
       *
       * The instance keeps its time zone and locale, an invalid instance stays invalid, and so does
       * a result past the range of dates (the same as `add`).
       *
       * NOTE: When a fall back repeats the end of a day (America/St_Johns went from 00:01 back to
       * 23:01 until 2010), the repeated hour is after the next day's start: its next start is the
       * one after that, the first at or after the instance. Temporal throws a `RangeError` there.
       *
       * @example
       *   yuga("2024-05-15T10:07:30").round("hour"); // 10:00
       *
       * @example
       *   yuga("2024-05-15T10:07:30").round(15, "minute"); // 10:15
       *
       * @param direction - `"ceil"` is `ceil` and `"floor"` is `floor` (`moment-round`'s third
       *   argument).
       * @throws { RangeError } When the unit is unknown, the direction isn't one of the three or
       *   the increment isn't allowed for the unit (the same as Temporal).
       */
      round(unit: yuga.Unit | "isoWeek"): yuga.Yuga;
      round(
        increment: number,
        unit: yuga.Unit | "isoWeek",
        direction?: "round" | "ceil" | "floor"
      ): yuga.Yuga;

      /**
       * Rounds down to a unit, or to an increment of a unit (`floor(15, "minute")`), see `round`.
       * `floor(unit)` is `startOf(unit)`.
       *
       * @throws { RangeError } The same as `round`.
       */
      floor(unit: yuga.Unit | "isoWeek"): yuga.Yuga;
      floor(increment: number, unit: yuga.Unit | "isoWeek"): yuga.Yuga;

      /**
       * Rounds up to a unit, or to an increment of a unit (`ceil(15, "minute")`), see `round`: the
       * first start of the unit at or after the instance. An instance at the start of the unit
       * stays where it is, `ceil("day")` of midnight is that midnight (`endOf` is the last
       * millisecond of the unit).
       *
       * @throws { RangeError } The same as `round`.
       */
      ceil(unit: yuga.Unit | "isoWeek"): yuga.Yuga;
      ceil(increment: number, unit: yuga.Unit | "isoWeek"): yuga.Yuga;
    }
  }
}

/**
 * The units shorter than a day: their length, and the number of them in the next larger unit (which
 * an increment must divide).
 */
const clock: Partial<Record<yuga.Unit.Short, [number, number]>> = {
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
  let next = instance.endOf(unit).add(1);

  if (!(next.$e > instance.$e)) next = next.endOf(unit).add(1);

  return [start, next, instance.$e - start.$e, next.$e - start.$e];
};

/**
 * `round`, `floor` and `ceil` from Day.js's `dayjs-plugin-round`, with the increments of
 * Moment.js's `moment-round`, rounded the same as Temporal's `ZonedDateTime#round`.
 * `yugajs/extension/round`.
 */
export const round: yuga.Extension<undefined> = (_, { prototype }, { $ }) => {
  /**
   * An instance rounded to an increment of a unit, in a direction.
   */
  const roundTo = (
    instance: Instance,
    increment: number,
    uglyUnit: yuga.Unit | "isoWeek",
    direction = "round"
  ): Instance => {
    // NOTE: `isoWeek` isn't a unit of `add`, `startOf` and `endOf` read it.
    const unit = $.unit(uglyUnit) || (/^isoWeeks?$/i.test(uglyUnit) && "isoWeek");
    const short = unit && clock[<yuga.Unit.Short>unit];
    // NOTE: Truncated the same as Temporal's `roundingIncrement` (`NaN` and infinities throw).
    const step = Math.trunc(increment);
    // NOTE: 0 is up, 1 down and 2 to the nearest.
    const how = ["ceil", "floor", "round"].indexOf(direction);

    if (
      !unit ||
      how < 0 ||
      !(short ? step > 0 && step < short[1] && !(short[1] % step) : step === 1)
    )
      throw new RangeError("Invalid rounding");

    const { $e, h, m, s, ms } = instance;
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
      [start, next, rest, size] = boundsOf(instance, unit);

      // NOTE: At the ends of the range one of them is invalid, both times are measured 400 years
      // toward the epoch (the calendar and the weeks repeat, and the offsets there are fixed). An
      // invalid instance stays invalid.
      if (size !== size) [, , rest, size] = boundsOf(instance.add($e > 0 ? -400 : 400, "y"), unit);
    }

    // NOTE: Up from any rest, or from a half.
    const up = rest > 0 && (how ? how > 1 && rest * 2 >= size : 1);

    // NOTE: Units shorter than a day move the wall clock the same as `set`, which keeps the
    // instance's offset when it's valid (Temporal's `round` too) and moves a skipped time forward.
    // perf, it moves the epoch without `Date` or Temporal while the offset doesn't change.
    return short ? instance.set("ms", ms - rest + (up ? size : 0)) : up ? next! : start!;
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
};
