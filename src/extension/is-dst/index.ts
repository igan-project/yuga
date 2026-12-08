import type { yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Checks if the instance is in daylight saving time in its time zone (Moment.js's `isDST`):
       * its offset is ahead of the smaller of the zone's offsets in January and June of its year.
       *
       * NOTE: The same as Moment.js, a zone with negative DST in the tz database (`Europe/Dublin`,
       * whose winter time is the "daylight" one) is in DST in summer, and a zone that moved its
       * standard offset ahead during a year is in DST for the rest of that year. UTC and fixed
       * offsets (`"+05:00"`) never are. It's `false` when invalid.
       */
      isDST(): boolean;
    }
  }
}

/**
 * The standard offset (minutes) by time zone and year (`"America/New_York 2024"`), at most 1000:
 * when full every offset is dropped.
 */
const standards = new Map<string, number>();

/**
 * Adds `isDST()`. `yugajs/extension/is-dst`.
 */
export const isDST: yuga.Extension<undefined> = (_, Yuga) => {
  Yuga.prototype.isDST = function (this: yuga.Yuga): boolean {
    const { y, $z } = this;
    // NOTE: The system's time zone is keyed by its id (`tz()`), so it follows runtime changes to
    // `TZ` the same as core. perf, looking it up costs more than the rest of a cached call, and
    // still less than computing the offsets of a `Date` every time.
    const key = `${this.tz()} ${y}`;
    let standard = standards.get(key);

    // NOTE: perf, the offsets of January and June are computed once per time zone and year, a later
    // call is a lookup. Moment.js moves the instance itself to January and June (the same day and
    // time), the 15th at noon UTC differs from it only when the offset changes within one of those
    // months (New York started DST on 1974-01-06).
    if (standard === undefined) {
      const date = new Date(0);
      const offsetIn = (month: number): number => {
        // NOTE: `setUTCFullYear`, `Date.UTC` reads the years 0 to 99 as 1900 to 1999.
        date.setUTCFullYear(y, month, 15);

        return Yuga.create(date.setUTCHours(12), $z).utcOffset();
      };

      if (standards.size >= 1000) standards.clear();

      standards.set(key, (standard = Math.min(offsetIn(0), offsetIn(5))));
    }

    // NOTE: An invalid instance's offset and year are `NaN`, and so is its standard offset.
    return this.utcOffset() > standard;
  };
};
