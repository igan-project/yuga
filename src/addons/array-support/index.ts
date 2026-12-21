import { defineAddon, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface ExpandableParsable {
      /**
       * The wall-clock values `[year, month, date, hour, minute, second, millisecond]`, the same
       * order as the `Date` constructor's arguments (the month is 0-indexed), read in the
       * instance's time zone. Missing values are the start (`[2024, 4]` is May 1st), `[]` is now.
       *
       * Available with `yugajs/addons/array-support`.
       */
      array: readonly number[];
    }
  }
}

/**
 * Adds arrays of wall-clock values as parsables, Day.js's `arraySupport` plugin.
 *
 * NOTE: Years 0-99 stay as written (`[50, 0, 1]` is the year 50), Day.js reads them as 1950, the
 * same as the `Date` constructor. A single value (`[2024]`) is January 1st of the year, the same as
 * the string `"2024"`.
 */
export const arraySupport: Addon<undefined> = defineAddon<undefined>((_, __, { $ }) => {
  $.handlers.set(Array, {
    parse(config, timeZone) {
      const parsable = <readonly number[]>config.parsable;

      // NOTE: An empty array is now, the same as `undefined`.
      if (!parsable.length) return $.parse({ ...config, parsable: undefined }, timeZone);

      // NOTE: Missing values are the start, a value that is there but `undefined` is invalid.
      const wall = [0, 0, 1, 0, 0, 0, 0].map((start, index) =>
        index < parsable.length ? <number>parsable[index] : start
      );

      return $.fromWall(wall, timeZone);
    },
  });
});
