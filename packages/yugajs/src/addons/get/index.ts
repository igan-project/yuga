import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsOf, isUndefined, shortUnit } from "../../internal.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the get addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      get: {
        Yuga: {
          /**
           * Get the string value of the class.
           *
           * Equivalent to yuga().toString()
           */
          get(): string;
          /**
           * Get the numeric value of the provided unit.
           *
           * NOTE: Equivalent to yuga()[unit](). `NaN` for an unknown unit (see `Unit`). `"week"`
           * and `"isoWeek"` need `yugajs/addons/weeks`.
           *
           * @param { Unit } unit - The unit of the desired value to get.
           */
          get(unit: yuga.Unit.Of<Ids>): number;
        };
      };
    }
  }
}

/**
 * The index of a cached unit in the fields of an instance (the wall clock, then the day of the
 * week), -1 for the others.
 *
 * NOTE: perf, a `switch` is several times faster than a lookup in an object or a list.
 */
const fieldIndex = (unit: yuga.Unit.Short): number => {
  switch (unit) {
    case "y":
      return 0;
    case "M":
      return 1;
    case "D":
      return 2;
    case "h":
      return 3;
    case "m":
      return 4;
    case "s":
      return 5;
    case "ms":
      return 6;
    case "d":
      return 7;
    default:
      return -1;
  }
};

/**
 * Adds `get`, Day.js's getter by unit name (`get("hour")`, the same as `hour()`).
 * `yugajs/addons/get`.
 *
 * NOTE: Without it, read a unit by its own method.
 */
export const get: Addon<undefined, "get"> = defineAddon<undefined, "get">((_, { prototype }) => {
  prototype.get = <yuga.Yuga<"get">["get"]>(
    function (this: yuga.Yuga, uglyUnit?: yuga.Unit): string | number {
      if (isUndefined(uglyUnit)) return this.toString();

      const unit = shortUnit(uglyUnit);
      const index = fieldIndex(unit);

      // NOTE: perf, a keyed load of an accessor with a varying key is slow, the cached fields are read
      // by index. `w` and `q` go through their property, an unknown unit (or `w` without `yugajs/addons/weeks`) is `NaN`.
      return index < 0 ? ((unit ? this[unit] : NaN) ?? NaN) : fieldsOf(this)[index]!;
    }
  );
});
