import type { yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Checks if the instance's year (in its time zone) is a leap year (Day.js's `isLeapYear`
       * plugin), in its calendar with `yugajs/extension/calendar-systems`. `false` when invalid.
       */
      isLeapYear(): boolean;
    }
  }
}

/**
 * Adds `isLeapYear()`. `yugajs/extension/is-leap-year`.
 *
 * NOTE: Another calendar's leap years come from `yuga.$.calendar.inLeapYear`, read when it's
 * called, so `yugajs/extension/calendar-systems` can be installed before or after.
 */
export const isLeapYear: yuga.Extension<undefined> = (_, Yuga, { $ }) => {
  Yuga.prototype.isLeapYear = function (this: yuga.Yuga): boolean {
    const { y } = this;

    // NOTE: The leap-year test is duplicated in `yugajs/extension/day-of-year` and in the
    // `isoWeeksInYear` of `yugajs/extension/weeks` (see the helper policy in `src/extension/index.ts`).
    // Core's `leapDay` is for whole years, this one is `false` for the `NaN` of an invalid instance.
    return $.calendar.inLeapYear?.(this) ?? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
  };
};
