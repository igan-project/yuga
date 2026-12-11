import { yuga, type yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Checks if the instance is between two parsables, given in either order. Exclusive by
       * default (`"()"`), `"["` and `"]"` include the lower and upper bound (`"[]"`, `"[)"`,
       * `"(]"`). With a unit the comparison is by unit (see `isBefore` and `isAfter`).
       */
      isBetween(
        a: yugaType.Parsable,
        b: yugaType.Parsable,
        unit?: yugaType.Unit | "isoWeek",
        inclusivity?: "()" | "[]" | "[)" | "(]"
      ): boolean;
    }
  }
}

/**
 * Day.js's `isBetween` plugin.
 */
export const isBetween: yugaType.Extension<undefined> = (_, Yuga) => {
  // NOTE: The same as Day.js's `isBetween`: `(` is "after / before" the bound, `[` is "not before /
  // not after" (so the bound itself counts, and `NaN` passes as in Day.js). The bounds are parsed
  // once (as epochs, the way `isBefore` reads them: strings in the default time zone) and tried in
  // both orders, the result doesn't depend on which one is lower.
  Yuga.prototype.isBetween = function (
    this: yugaType.Yuga,
    a: yugaType.Parsable,
    b: yugaType.Parsable,
    unit?: yugaType.Unit | "isoWeek",
    inclusivity: string = "()"
  ) {
    const above = (x: yugaType.Parsable, open: boolean) =>
      open ? this.isAfter(x, unit) : !this.isBefore(x, unit);
    const below = (x: yugaType.Parsable, open: boolean) =>
      open ? this.isBefore(x, unit) : !this.isAfter(x, unit);
    const from = yuga.$.epoch(a);
    const to = yuga.$.epoch(b);
    // NOTE: Anything but a string is `"()"`.
    const text = typeof inclusivity === "string" ? inclusivity : "()";
    const openFrom = text[0] === "(";
    const openTo = text[1] === ")";

    // NOTE: An unknown unit is false (its bounds are `NaN`, `!isBefore` would be true), checked on
    // a valid instance: an invalid one passes a closed bound, the same as Day.js.
    return (
      (unit == null || Yuga.create(0, "UTC").startOf(unit).isValid()) &&
      ((above(from, openFrom) && below(to, openTo)) || (below(from, openFrom) && above(to, openTo)))
    );
  };
};
