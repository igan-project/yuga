import { defineAddon, type yuga, type Addon } from "yugajs";
import { leapDay } from "../../internal.js";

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
export const isLeapYear: Addon<undefined, "isLeapYear"> = defineAddon<undefined, "isLeapYear">({
  id: "isLeapYear",
  install({ Class, yuga: { $ } }) {
    Class.prototype.isLeapYear = function (this: yuga.Yuga): boolean {
      const { year: y } = this;

      // NOTE: `false` for the `NaN` year of an invalid instance, which `leapDay` counts as leap.
      return $.calendar.inLeapYear?.(this) ?? (y === y && leapDay(y) === 1);
    };
  },
});
