import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsOf, isUndefined, shortUnit, shortUnits } from "../../internal.js";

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
 * The units of the fields cache of an instance, in order (the wall clock, then the day of the
 * week).
 */
const cachedUnits: yuga.Unit.Short[] = ["y", "M", "D", "h", "m", "s", "ms", "d"];

/**
 * The index of a cached unit in the fields of an instance, -1 for the others.
 */
const fieldIndex = (unit: yuga.Unit.Short): number => cachedUnits.indexOf(unit);

/**
 * The index of every known unit spelling (see `fieldIndex`), -1 for the units that aren't cached
 * fields.
 *
 * NOTE: perf, one keyed load for a spelling read as written, rather than `shortUnit` and a search
 * of the units. Filled once and never written to (measured: as fast as a getter).
 */
const fieldIndexes: Record<string, number> = Object.setPrototypeOf(
  Object.fromEntries(Object.entries(shortUnits).map(([name, unit]) => [name, fieldIndex(unit)])),
  null
);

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

      // NOTE: A spelling that isn't in the table is `undefined`, which is not `>= 0`.
      const cached = <number>fieldIndexes[uglyUnit];

      if (cached >= 0) return fieldsOf(this)[cached]!;

      const unit = shortUnit(uglyUnit);
      const index = fieldIndex(unit);

      // NOTE: perf, a keyed load of an accessor with a varying key is slow, the cached fields are read
      // by index. `w` and `q` go through their property, an unknown unit (or `w` without `yugajs/addons/weeks`) is `NaN`.
      return index < 0 ? ((unit ? this[unit] : NaN) ?? NaN) : fieldsOf(this)[index]!;
    }
  );
});
