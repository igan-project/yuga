import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsOf, isUndefined, shortUnits } from "../../internal.js";
import { fieldOf } from "../../shared/fields.js";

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
           * NOTE: The field of the unit (`get("hour")` is `hour`, `"day"` is the day of the month
           * and `"dayOfWeek"` the day of the week). `NaN` for an unknown unit. `"week"` is
           * `weekOfYear`, it needs `yugajs/addons/weeks`.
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
 * The units of the fields cache of an instance, in order (the wall clock).
 */
const cachedUnits: yuga.Unit.Short[] = ["y", "M", "d", "h", "m", "s", "ms"];

/**
 * The index of every known unit spelling in the fields cache, -1 for the units that aren't cached
 * fields.
 *
 * NOTE: perf, one keyed load for a spelling read as written, rather than `shortUnit` and a search
 * of the units. Filled once and never written to (measured: as fast as a getter).
 */
const fieldIndexes: Record<string, number> = Object.setPrototypeOf(
  Object.fromEntries(
    Object.entries(shortUnits).map(([name, unit]) => [name, cachedUnits.indexOf(unit)])
  ),
  null
);

/**
 * Adds `get`, Day.js's getter by unit name (`get("hour")`, the same as `hour`).
 * `yugajs/addons/get`.
 *
 * NOTE: Without it, read a field by its own property.
 */
export const get: Addon<undefined, "get"> = defineAddon<undefined, "get">({
  id: "get",
  install({ Class: { prototype } }) {
    prototype.get = <yuga.Yuga<"get">["get"]>(
      function (this: yuga.Yuga, uglyUnit?: yuga.Unit): string | number {
        if (isUndefined(uglyUnit)) return this.toString();

        // NOTE: -1 for a spelling that isn't in the table.
        const cached = fieldIndexes[uglyUnit] ?? -1;

        if (cached >= 0) {
          const value = fieldsOf(this)[cached]!;

          // NOTE: The month of the cache is from 0.
          return cached === 1 ? value + 1 : value;
        }

        // NOTE: An unknown unit, or the field of an addon the factory lacks, is `NaN`.
        const name = fieldOf(uglyUnit);

        return (name ? (<yuga.Yuga & Partial<Record<string, number>>>this)[name] : NaN) ?? NaN;
      }
    );
  },
});
