import { defineAddon, type yuga, type Addon } from "yugajs";
import {
  classOf,
  fieldsOf,
  isUndefined,
  lengths,
  offsetMinutes,
  sameWindow,
  shortUnit,
  toNumber,
  wallEpoch,
  wallOf,
} from "../../internal.js";
import { valueOfAdd } from "../../manipulate.js";
import { offsetString } from "../../text.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the setters addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      setters: {
        Yuga: {
          /**
           * Sets the unit, or reads it without a value (see `get`).
           *
           * NOTE: Equivalent to `set(unit, value)`.
           */
          nanosecond(value: number): yuga.Yuga<Ids>;
          microsecond(value: number): yuga.Yuga<Ids>;
          millisecond(value: number): yuga.Yuga<Ids>;
          second(value: number): yuga.Yuga<Ids>;
          minute(value: number): yuga.Yuga<Ids>;
          hour(value: number): yuga.Yuga<Ids>;
          day(value: number): yuga.Yuga<Ids>;
          date(value: number): yuga.Yuga<Ids>;
          month(value: number): yuga.Yuga<Ids>;
          quarter(value: number): yuga.Yuga<Ids>;
          year(value: number): yuga.Yuga<Ids>;

          /**
           * Set the numeric value of the provided unit.
           *
           * NOTE: Equivalent to `yuga()[unit](value)`.
           *
           * In the repeated hour of a DST fall back the instance's offset is kept when it's valid
           * for the new wall clock (`set("minute", 0)` of the second 01:30 is the second 01:00),
           * the same as Temporal's `with` and Luxon. Other wall clocks the time zone repeats are
           * the earlier offset, and ones it skips move forward.
           *
           * NOTE: An unknown unit, or a value that isn't a number (a bigint is its number), is an
           * invalid instance.
           *
           * @param { Unit } unit - The unit of the desired value to set.
           * @param { Number } value - The new value.
           */
          set(unit: yuga.Unit.Of<Ids>, value: number): yuga.Yuga<Ids>;

          /**
           * The same moment in a fixed offset from UTC, DST doesn't apply to it. Without an offset
           * it reads the offset (see `yuga.Yuga#utcOffset`).
           *
           * @example
           *   yuga("2024-05-15T10:00:00Z").utcOffset(-240).hour(); // 6
           *
           * @param offset - Minutes (`-240`), hours when 16 or less in absolute value (`-4`), or a
           *   string (`"-04:00"`, `"+0530"`, an unparsable one returns the same instance). `0` is
           *   `utc()`. An offset of a day or more, or one that isn't a number (`NaN`), is an
           *   invalid instance.
           * @param keepLocalTime - Keep the wall clock rather than the moment.
           */
          utcOffset(offset: number | string, keepLocalTime?: boolean): yuga.Yuga<Ids>;
        };
      };
    }
  }
}

/**
 * Sets an instance by an object (or `null`) with its `set` handler when an addon added one (see
 * `yuga.$.handlers`), nothing without one: `set` then reads it as a unit, the same as before.
 *
 * NOTE: perf, out of `set` for the same reason as the handlers of `add`: they call `set` again,
 * inlined into it V8 would run out of its inlining budget (and `set` is behind every unit setter).
 */
const setBy = (instance: yuga.Yuga, values: object | null): yuga.Yuga | undefined => {
  return (
    classOf(instance)
      .$.handlers.get(<{ readonly prototype: object }>values?.constructor)
      // NOTE: A handler is typed with the instances of its constructor, which `values` is (see
      // `yuga.$.handlers`).
      ?.set?.(instance, <object>values)
  );
};

/**
 * Adds `set` and the setter form of the unit methods (`hour(5)`). `yugajs/addons/setters`.
 *
 * NOTE: Without it the unit methods only read (`hour()`).
 */
export const setters: Addon<undefined, "setters"> = defineAddon<undefined, "setters">(
  (_, { prototype, create }, { $: { previous } }) => {
    // NOTE: A setter keeps the fields below its own, as Temporal's `with`: none of them sets the part
    // below the millisecond but `us` and `ns`, which add to it.
    // NOTE: A setter keeps the fields below its own, as Temporal's `with`.
    const derive = (instance: yuga.Yuga, epoch: number): yuga.Yuga<"setters"> =>
      create(epoch, instance.$z, instance.$l, instance.$k, instance.$n);

    // NOTE: The value is optional for the object form addons add (`set({ hour: 1 })`).
    const set = function (
      this: yuga.Yuga,
      uglyUnit: yuga.Unit,
      value?: number
    ): yuga.Yuga<"setters"> {
      if (!this.$v) return <yuga.Yuga<"setters">>this;

      // NOTE: perf, units pay one `typeof`, objects go through `setBy` (the same as `add`). An object
      // without a handler (a class instance) is no unit.
      const handled = typeof uglyUnit === "object" && setBy(this, uglyUnit);

      if (handled) return <yuga.Yuga<"setters">>handled;

      // NOTE: A `String` object has its methods, another object is no unit.
      const unit =
        typeof uglyUnit === "object" && !(<Partial<string> | null>uglyUnit)?.toLowerCase
          ? null
          : shortUnit(uglyUnit);

      // NOTE: An unknown unit.
      if (!unit) return derive(this, NaN);

      // NOTE: A bigint is its number.
      value = toNumber(value);

      // NOTE: Past 999 these carry into the larger fields, as every other setter. A fraction is
      // dropped, as `ms` drops one.
      if (unit === "us" || unit === "ns") {
        const by = Math.trunc(value) - this[unit];

        return <yuga.Yuga<"setters">>(Number.isFinite(by) ? this.add(by, unit) : derive(this, NaN));
      }

      // NOTE: Moving by the difference is the same as setting: fractional weeks are rounded the same
      // as Day.js's `add` (and Moment.js's above 0), months and years are truncated the same as
      // `Date#setMonth` and `Date#setFullYear` and clamp the date to the end of the month
      // (Jan 31 -> Feb 29). A quarter keeps the month within it, the same as Day.js's
      // `quarterOfYear` and Moment.js, except a 13th month (another calendar's): the fourth quarter
      // has four months, another one is given its third.
      //
      // The wall clock keeps the instance's offset when it is still valid (Temporal's `with`), see
      // `fromWall`.
      if (unit === "w" || unit === "M" || unit === "y" || unit === "q") {
        const by = value - this[unit]!;

        return derive(
          this,
          unit === "q" && by && this.M > 11
            ? valueOfAdd(this, 3 * by + 11 - this.M, "M", true)
            : valueOfAdd(this, by, unit, true)
        );
      }

      // NOTE: perf, whole numbers of a unit shorter than a month inside one offset window move the
      // epoch by the difference, the same as the wall clock (the instance's offset is kept).
      const size = unit === "D" ? 864e5 : lengths[unit];

      if (size && Number.isInteger(value)) {
        const epoch = this.$e + (value - this[unit]) * size;

        if (sameWindow(this, epoch, epoch, 0)) return derive(this, epoch);
      }

      const wall = wallOf(this);
      const { wall: index } = classOf(this).$;

      if (unit === "d") {
        // NOTE: Moves within the current Sunday to Saturday week.
        wall[2] += value - this.d;
      } else {
        // NOTE: Out of range values overflow the same as `Date`'s setters (`date(32)`, `hour(25)`).
        wall[index[unit]] = value!;
      }

      return derive(this, wallEpoch(this, wall, this.$z, this));
    };

    // NOTE: perf, the setter of every accessor is its own function, called from a slot of a list. V8
    // folds a call into the function that makes it, so `this.set(...)` made the accessors' optimized
    // code (recompiled once a setter ran) carry `set` and everything it calls, 800 bytes of bytecode.
    // Callers then stopped inlining the getters (`hour()` 20% slower in a loop, once `hour(5)` had
    // run). A call through a slot of a list has no known target, so the accessors keep to their own
    // few bytes, and each setter still folds `set` with its unit as a constant.
    //
    // NOTE: One row per accessor: its name, its unit, and the index of its field in `fieldsOf` (none:
    // a quarter is read from the instance).
    const accessors: [
      name:
        | "nanosecond"
        | "microsecond"
        | "millisecond"
        | "second"
        | "minute"
        | "hour"
        | "day"
        | "date"
        | "month"
        | "quarter"
        | "year",
      unit: yuga.Unit,
      field?: number,
    ][] = [
      ["nanosecond", "ns"],
      ["microsecond", "us"],
      ["millisecond", "ms", 6],
      ["second", "s", 5],
      ["minute", "m", 4],
      ["hour", "h", 3],
      ["day", "d", 7],
      ["date", "D", 2],
      ["month", "M", 1],
      ["quarter", "q"],
      ["year", "y", 0],
    ];

    for (const [name, unit, field] of accessors) {
      const setter = function (this: yuga.Yuga, value?: number) {
        return set.call(this, unit, value);
      };

      prototype[name] = <yuga.Yuga<"setters">["year"]>function (this: yuga.Yuga, value?: number) {
        return isUndefined(value)
          ? field === undefined
            ? this[<"q">unit]
            : fieldsOf(this)[field]
          : setter.call(this, value);
      };
    }

    prototype.set = set;

    const offset = previous("utcOffset");

    prototype.utcOffset = <yuga.Yuga<"setters">["utcOffset"]>(
      function (this: yuga.Yuga, value?: number | string, keepLocalTime?: boolean) {
        if (isUndefined(value)) return (<() => number>offset.f).call(this);

        // NOTE: The same as Day.js, the first `±HH`, `±HHmm` or `±HH:mm` of a string (anything else
        // keeps the instance), and a number is hours when it's 16 or less in absolute value.
        if (typeof value === "string") {
          const text = /[+-]\d\d(?::?\d\d)?/.exec(value)?.[0];

          if (!text) return this;

          value = offsetMinutes(text);
        }

        value = toNumber(value);

        // NOTE: A fixed offset is a time zone of its own ("-04:00"), so DST doesn't apply to it, and
        // "+00:00" is UTC. An offset of a day or more (or not a number) is no time zone, an invalid
        // instance (see `tz`).
        return this.tz(
          offsetString(Math.round(Math.abs(value) <= 16 ? value * 60 : value), ":"),
          keepLocalTime
        );
      }
    );
  }
);
