import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isBetween addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isBetween: {
        Requires: Id;
        Yuga: {
          /**
           * Checks if the instance is between two parsables, given in either order. Exclusive by
           * default (`"()"`), `"["` and `"]"` include `a` and `b`, the first and the second
           * argument, the same as Day.js (`"[]"`, `"[)"`, `"(]"`). With a unit the comparison is by
           * unit (see `isBefore` and `isAfter`).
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
export const isBetween: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "isBetween",
  requires: [bounds],
  install({ Class, yuga: { $ } }) {
    // NOTE: The same as Day.js's `isBetween`: `(` is "after / before" the bound, `[` is "same or
    // after / same or before" (so the bound itself counts). The bounds are parsed once (as epochs,
    // the way `isBefore` reads them: strings in the default time zone) and tried in both orders, the
    // result doesn't depend on which one is lower.
    //
    // NOTE: Every comparison is false with an invalid side or an unknown unit, so this is too. Day.js
    // reads `[` as `!isBefore` / `!isAfter`, true for some invalid dates.
    Class.prototype.isBetween = function (
      this: yugaType.Yuga<Id>,
      a: yugaType.Parsable<Id>,
      b: yugaType.Parsable<Id>,
      unit?: yugaType.Unit | "isoWeek",
      inclusivity: string = "()"
    ) {
      const above = (x: yugaType.Parsable<Id>, open: boolean) =>
        open ? this.isAfter(x, unit) : this.isSameOrAfter(x, unit);
      const below = (x: yugaType.Parsable<Id>, open: boolean) =>
        open ? this.isBefore(x, unit) : this.isSameOrBefore(x, unit);
      // NOTE: Nanoseconds only matter for a bound in the same millisecond, that one is kept as
      // given (its epoch would lose them). `undefined` is now, read once.
      const read = (x: yugaType.Parsable<Id>) => {
        const epoch = $.epoch(x);

        return epoch === this.$e && x !== undefined ? x : epoch;
      };
      const from = read(a);
      const to = read(b);
      const openFrom = inclusivity[0] === "(";
      const openTo = inclusivity[1] === ")";

      return (
        (above(from, openFrom) && below(to, openTo)) || (below(from, openFrom) && above(to, openTo))
      );
    };
  },
});
