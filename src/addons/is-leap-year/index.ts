import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Checks if the instance's year (in its time zone) is a leap year (Day.js's `isLeapYear`
       * plugin), in its calendar with `yugajs/addons/chronology`. `false` when invalid.
       */
      isLeapYear(): boolean;
    }
  }
}

/**
 * Adds `isLeapYear()`. `yugajs/addons/is-leap-year`.
 *
 * NOTE: Another calendar's leap years come from `yuga.$.calendar.inLeapYear`, read when it's
 * called, so `yugajs/addons/chronology` can be installed before or after.
 */
export const isLeapYear: Addon<undefined> = defineAddon<undefined>((_, Class, { $ }) => {
  Class.prototype.isLeapYear = function (this: yuga.Yuga): boolean {
    const { y } = this;

    // NOTE: The leap-year test is duplicated in `yugajs/addons/day-of-year` and in the
    // `isoWeeksInYear` of `yugajs/addons/weeks` (see the helper policy in `src/addons/index.ts`).
    // Core's `leapDay` is for whole years, this one is `false` for the `NaN` of an invalid instance.
    return $.calendar.inLeapYear?.(this) ?? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
  };
});
