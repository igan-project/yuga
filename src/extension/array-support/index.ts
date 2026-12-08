import { Yuga, type yuga as yugaType, yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    interface ExpandableParsable {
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
 * is the system's), `NaN` when it is invalid. Used by object-support too.
 *
 * NOTE: The wall clock is normalized as the UTC fields of a `Date`, which reads years 0-99 as
 * written with `setUTCFullYear` (the constructor and `Date.UTC` read them as 19xx), then moved to
 * the time zone keeping it, which knows its offsets and gaps.
 */
export const wallToEpoch = (wall: readonly number[], timeZone: string | undefined): number => {
  const date = new Date(0);

  date.setUTCFullYear(wall[0]!, wall[1], wall[2]);

  const instance = Yuga.create(date.setUTCHours(wall[3]!, wall[4], wall[5], wall[6]), "UTC");

  return (timeZone ? instance.tz(timeZone, true) : instance.local(true)).valueOf();
};

/**
 * Adds arrays of wall-clock values as parsables, Day.js's `arraySupport` plugin.
 *
 * NOTE: Years 0-99 stay as written (`[50, 0, 1]` is the year 50), Day.js reads them as 1950, the
 * same as the `Date` constructor. A single value (`[2024]`) is January 1st of the year, the same as
 * the string `"2024"`.
 */
export const arraySupport: yugaType.Extension<undefined> = () => {
  yuga.$.handlers.set(Array, {
    parse(config, timeZone) {
      const parsable = <readonly number[]>config.parsable;

      // NOTE: An empty array is now, the same as `undefined`.
      if (!parsable.length) return yuga.$.parse({ ...config, parsable: undefined }, timeZone);

      // NOTE: Missing values are the start, a value that is there but `undefined` is invalid.
      const wall = [0, 0, 1, 0, 0, 0, 0].map((start, index) =>
        index < parsable.length ? <number>parsable[index] : start
      );

      return wallToEpoch(wall, timeZone);
    },
  });
};
