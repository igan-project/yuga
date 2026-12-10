import { yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface ExpandableParsable {
      /**
       * The wall-clock values `[year, month, date, hour, minute, second, millisecond]`, the same
       * order as the `Date` constructor's arguments (the month is 0-indexed), read in the
       * instance's time zone. Missing values are the start (`[2024, 4]` is May 1st), `[]` is now.
       *
       * Available with `yugajs/extension/array-support`.
       */
      array: readonly number[];
    }
  }
}

/**
 * The epoch milliseconds of the wall clock `[year, month, date, hour, minute, second, millisecond]`
 * (overflowing values carry, `month: 13` is January of the next year) in a time zone (`undefined`
 * is the system's), `NaN` when it is invalid.
 *
 * @deprecated Use `yuga.$.fromWall`, which this is.
 */
export const wallToEpoch = (wall: readonly number[], timeZone: string | undefined): number =>
  yuga.$.fromWall([...wall], timeZone);

/**
 * Adds arrays of wall-clock values as parsables, Day.js's `arraySupport` plugin.
 *
 * NOTE: Years 0-99 stay as written (`[50, 0, 1]` is the year 50), Day.js reads them as 1950, the
 * same as the `Date` constructor. A single value (`[2024]`) is January 1st of the year, the same as
 * the string `"2024"`.
 */
export const arraySupport: yuga.Extension<undefined> = () => {
  yuga.$.handlers.set(Array, {
    parse(config, timeZone) {
      const parsable = <readonly number[]>config.parsable;

      // NOTE: An empty array is now, the same as `undefined`.
      if (!parsable.length) return yuga.$.parse({ ...config, parsable: undefined }, timeZone);

      // NOTE: Missing values are the start, a value that is there but `undefined` is invalid.
      const wall = [0, 0, 1, 0, 0, 0, 0].map((start, index) =>
        index < parsable.length ? <number>parsable[index] : start
      );

      return yuga.$.fromWall(wall, timeZone);
    },
  });
};
