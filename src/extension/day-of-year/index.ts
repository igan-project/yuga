import type { yuga } from "yugajs";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * The day of the year in the instance's time zone, 1 to 366 (Day.js's `dayOfYear` plugin), in
       * its calendar with `yugajs/extension/calendar-systems`. The setter moves to that day of the
       * year, the same as `add(n - dayOfYear(), "day")`.
       */
      dayOfYear(): number;
      dayOfYear(value: number): yuga.Yuga;
    }
  }
}

// NOTE: The days before each month of a common year.
const monthStart = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/**
 * Adds `dayOfYear()` and its setter. `yugajs/extension/day-of-year`.
 *
 * NOTE: Another calendar's day of the year comes from `yuga.$.calendar.dayOfYear`, read when it's
 * called, so `yugajs/extension/calendar-systems` can be installed before or after.
 */
export const dayOfYear: yuga.Extension<undefined> = (_, Yuga, { $ }) => {
  Yuga.prototype.dayOfYear = function (this: Instance, value?: number): number | Instance {
    const { y, M, D } = this;
    // NOTE: perf, from the cached date fields, no instances or `Date`s: the days before the month
    // plus a leap day after February. `NaN` fields (invalid) give `NaN`. The leap-year test is the
    // same as `yugajs/extension/is-leap-year`'s (see the helper policy in `src/extension/index.ts`).
    const day =
      $.calendar.dayOfYear?.(this) ??
      (monthStart[M] as number) +
        D +
        (M > 1 && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 1 : 0);

    return value == null ? day : this.add($.number(value) - day, "day");
  } as Instance["dayOfYear"];
};
