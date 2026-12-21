import { defineAddon, type yuga, type Addon } from "yugajs";
import {
  classOf,
  fieldsOf,
  isUndefined,
  lengths,
  sameWindow,
  shortUnit,
  toNumber,
  wallEpoch,
  wallOf,
} from "../../internal.js";
import { valueOfAdd } from "../../manipulate.js";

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
          millisecond(value: number): yuga.Yuga<Ids>;
          second(value: number): yuga.Yuga<Ids>;
          minute(value: number): yuga.Yuga<Ids>;
          hour(value: number): yuga.Yuga<Ids>;
          day(value: number): yuga.Yuga<Ids>;
          /**
           * Sets the ISO week of the year, keeping the day of the week.
           */
          week(value: number): yuga.Yuga<Ids>;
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
          set(unit: yuga.Unit, value: number): yuga.Yuga<Ids>;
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
  // NOTE: An object that can't be read (a revoked proxy, a trap that throws) is an invalid date.
  try {
    return (
      classOf(instance)
        .$.handlers.get(<object>values?.constructor)
        // NOTE: `never`, the handlers of every class share one signature (`yuga.$.handlers`).
        ?.set?.(instance, <never>values)
    );
  } catch {
    return classOf(instance).create(NaN, instance.$z, instance.$l, instance.$k);
  }
};

/**
 * Adds `set` and the setter form of the unit methods (`hour(5)`). `yugajs/addons/setters`.
 *
 * NOTE: Without it the unit methods only read (`hour()`).
 */
export const setters: Addon<undefined, "setters"> = defineAddon<undefined, "setters">(
  (_, { prototype, create }) => {
    const derive = (instance: yuga.Yuga, epoch: number): yuga.Yuga<"setters"> =>
      <yuga.Yuga<"setters">>create(epoch, instance.$z, instance.$l, instance.$k);

    // NOTE: The value is optional for the object form addons add (`set({ hour: 1 })`).
    const set = function (
      this: yuga.Yuga,
      uglyUnit: yuga.Unit,
      value?: number
    ): yuga.Yuga<"setters"> {
      if (!this.$v) return <yuga.Yuga<"setters">>this;

      // NOTE: perf, units pay one `typeof`, objects go through `setBy` (the same as `add`). An object
      // without a handler is read as a unit below, as it was.
      const handled = typeof uglyUnit === "object" && setBy(this, uglyUnit);

      if (handled) return <yuga.Yuga<"setters">>handled;

      const unit = shortUnit(uglyUnit);

      // NOTE: A bigint is its number, a value that isn't one (a symbol) is `NaN`, an invalid instance.
      value = toNumber(value);

      // NOTE: Moving by the difference is the same as setting: fractional weeks are rounded the same
      // as Day.js's `add` (and Moment.js's above 0), months and years are truncated the same as
      // `Date#setMonth` and `Date#setFullYear` and clamp the date to the end of the month
      // (Jan 31 -> Feb 29). A quarter keeps the month within it, the same as Day.js's
      // `quarterOfYear` and Moment.js.
      //
      // The wall clock keeps the instance's offset when it is still valid (Temporal's `with`), see
      // `fromWall`.
      if (unit === "w" || unit === "M" || unit === "y" || unit === "q") {
        return derive(this, valueOfAdd(this, value! - this[unit], unit, true));
      }

      // NOTE: perf, whole numbers of a unit shorter than a month inside one offset window move the
      // epoch by the difference, the same as the wall clock (the instance's offset is kept).
      const size = unit === "D" ? 864e5 : lengths[unit];

      if (size && Number.isInteger(value)) {
        const epoch = this.$e + (value! - this[unit]) * size;

        if (sameWindow(this, epoch, epoch, 0)) return derive(this, epoch);
      }

      const wall = wallOf(this);
      const { wall: index } = classOf(this).$;

      if (unit === "d") {
        // NOTE: Moves within the current Sunday to Saturday week.
        wall[2] += value! - this.d;
      } else if (unit in index) {
        // NOTE: Out of range values overflow the same as `Date`'s setters (`date(32)`, `hour(25)`).
        wall[index[<keyof yuga.Utils["wall"]>unit]] = value!;
      } else {
        // NOTE: An unknown unit.
        return derive(this, NaN);
      }

      return derive(this, wallEpoch(this, wall, this.$z, this));
    };

    // NOTE: perf, the setter of every accessor is its own function, called from a slot of a list. V8
    // folds a call into the function that makes it, so `this.set(...)` made the accessors' optimized
    // code (recompiled once a setter ran) carry `set` and everything it calls, 800 bytes of bytecode.
    // Callers then stopped inlining the getters (`hour()` 20% slower in a loop, once `hour(5)` had
    // run). A call through a slot of a list has no known target, so the accessors keep to their own
    // few bytes, and each setter still folds `set` with its unit as a constant.
    const list: Array<(this: yuga.Yuga, value?: number) => yuga.Yuga> = [
      function (value) {
        return set.call(this, "ms", value);
      },
      function (value) {
        return set.call(this, "s", value);
      },
      function (value) {
        return set.call(this, "m", value);
      },
      function (value) {
        return set.call(this, "h", value);
      },
      function (value) {
        return set.call(this, "d", value);
      },
      function (value) {
        return set.call(this, "w", value);
      },
      function (value) {
        return set.call(this, "D", value);
      },
      function (value) {
        return set.call(this, "M", value);
      },
      function (value) {
        return set.call(this, "q", value);
      },
      function (value) {
        return set.call(this, "y", value);
      },
    ];

    prototype.set = set;
    prototype.millisecond = <yuga.Yuga<"setters">["millisecond"]>(
      function (this: yuga.Yuga, value?: number) {
        return isUndefined(value) ? fieldsOf(this)[6] : list[0]!.call(this, value);
      }
    );
    prototype.second = <yuga.Yuga<"setters">["second"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[5] : list[1]!.call(this, value);
    };
    prototype.minute = <yuga.Yuga<"setters">["minute"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[4] : list[2]!.call(this, value);
    };
    prototype.hour = <yuga.Yuga<"setters">["hour"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[3] : list[3]!.call(this, value);
    };
    prototype.day = <yuga.Yuga<"setters">["day"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[7] : list[4]!.call(this, value);
    };
    prototype.week = <yuga.Yuga<"setters">["week"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? this.w : list[5]!.call(this, value);
    };
    prototype.date = <yuga.Yuga<"setters">["date"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[2] : list[6]!.call(this, value);
    };
    prototype.month = <yuga.Yuga<"setters">["month"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[1] : list[7]!.call(this, value);
    };
    prototype.quarter = <yuga.Yuga<"setters">["quarter"]>(
      function (this: yuga.Yuga, value?: number) {
        return isUndefined(value) ? this.q : list[8]!.call(this, value);
      }
    );
    prototype.year = <yuga.Yuga<"setters">["year"]>function (this: yuga.Yuga, value?: number) {
      return isUndefined(value) ? fieldsOf(this)[0] : list[9]!.call(this, value);
    };
  }
);
