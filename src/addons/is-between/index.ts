import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isBetween addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isBetween: {
        Yuga: {
          /**
           * Checks if the instance is between two parsables, given in either order. Exclusive by
           * default (`"()"`), `"["` and `"]"` include the lower and upper bound (`"[]"`, `"[)"`,
           * `"(]"`). With a unit the comparison is by unit (see `isBefore` and `isAfter`).
           */
          isBetween(
            a: yugaType.Parsable<Ids>,
            b: yugaType.Parsable<Ids>,
            unit?: yugaType.Unit | "isoWeek",
            inclusivity?: "()" | "[]" | "[)" | "(]"
          ): boolean;
        };
      };
    }
  }
}

// NOTE: The ids of a factory with the addon: its own, and `bounds` that it installs.
type Id = "isBetween" | "bounds";

/**
 * Day.js's `isBetween` plugin.
 */
export const isBetween: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, Class, { $ }) => {
    // NOTE: The same as Day.js's `isBetween`: `(` is "after / before" the bound, `[` is "not before /
    // not after" (so the bound itself counts, and `NaN` passes as in Day.js). The bounds are parsed
    // once (as epochs, the way `isBefore` reads them: strings in the default time zone) and tried in
    // both orders, the result doesn't depend on which one is lower.
    Class.prototype.isBetween = function (
      this: yugaType.Yuga<Id>,
      a: yugaType.Parsable<Id>,
      b: yugaType.Parsable<Id>,
      unit?: yugaType.Unit | "isoWeek",
      inclusivity: string = "()"
    ) {
      const above = (x: yugaType.Parsable<Id>, open: boolean) =>
        open ? this.isAfter(x, unit) : !this.isBefore(x, unit);
      const below = (x: yugaType.Parsable<Id>, open: boolean) =>
        open ? this.isBefore(x, unit) : !this.isAfter(x, unit);
      const from = $.epoch(a);
      const to = $.epoch(b);
      // NOTE: Anything but a string is `"()"`.
      const text = typeof inclusivity === "string" ? inclusivity : "()";
      const openFrom = text[0] === "(";
      const openTo = text[1] === ")";

      // NOTE: An unknown unit is false (`!isBefore` would be true): one the core doesn't know is
      // known when an addon compares by it (a `"decade"`, an instance is the same as
      // itself). An invalid instance passes a closed bound, the same as Day.js.
      return (
        (unit == null || $.unit(unit) != null || this.isSame(this, unit)) &&
        ((above(from, openFrom) && below(to, openTo)) ||
          (below(from, openFrom) && above(to, openTo)))
      );
    };
  },
  [bounds]
);
