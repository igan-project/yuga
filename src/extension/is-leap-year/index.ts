import type { yuga as core } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    interface Yuga {
      /**
       * Checks if the instance's year (in its time zone) is a leap year (Day.js's `isLeapYear`
       * plugin). `false` when invalid.
       */
      isLeapYear(): boolean;
    }
  }
}

/**
 * Adds `isLeapYear()`. `yugajs/extension/is-leap-year`.
 */
export const isLeapYear: core.Extension<undefined> = (_, Yuga) => {
  Yuga.prototype.isLeapYear = function (this: core.Yuga): boolean {
    const { y } = this;

    // NOTE: The leap-year test is duplicated in `yugajs/extension/day-of-year` and in the
    // `isoWeeksInYear` of `yugajs/extension/weeks` (see the helper policy in `src/extension/index.ts`).
    // Core's `leapDay` is for whole years, this one is `false` for the `NaN` of an invalid instance.
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  };
};
