import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isLeapYear addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isLeapYear: {
        Yuga: {
          /**
           * Checks if the instance's year (in its time zone) is a leap year (Day.js's `isLeapYear`
           * addon), in its calendar with `yugajs/addons/chronology`. `false` when invalid.
           */
          isLeapYear(): boolean;
        };
      };
    }
  }
}

/**
 * Adds `isLeapYear()`. `yugajs/addons/is-leap-year`.
 *
 * NOTE: Another calendar's leap years come from `yuga.$.calendar.inLeapYear`, read when it's
 * called, so `yugajs/addons/chronology` can be installed before or after.
 */
export const isLeapYear: Addon<undefined, "isLeapYear"> = defineAddon<undefined, "isLeapYear">(
  (_, Class, { $ }) => {
    Class.prototype.isLeapYear = function (this: yuga.Yuga): boolean {
      const { year: y } = this;

      // NOTE: The leap-year test is duplicated in `yugajs/addons/day-of-year` and in the
      // `weeksInYear` of `yugajs/addons/weeks` (see the helper policy in `src/addons/index.ts`).
      // Core's `leapDay` is for whole years, this one is `false` for the `NaN` of an invalid instance.
      return $.calendar.inLeapYear?.(this) ?? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
    };
  }
);
