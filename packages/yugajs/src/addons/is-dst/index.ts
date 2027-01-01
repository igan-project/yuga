import { defineAddon, type yuga, type Addon } from "yugajs";
import { utcOffsetOf } from "../../shared/utc-offset.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isDST addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isDST: {
        Yuga: {
          /**
           * Checks if the instance is in daylight saving time in its time zone (Moment.js's
           * `isDST`): its offset is ahead of the smaller of the zone's offsets in January and June
           * of its year.
           *
           * NOTE: The same as Moment.js, a zone with negative DST in the tz database
           * (`Europe/Dublin`, whose winter time is the "daylight" one) is in DST in summer, and a
           * zone that moved its standard offset ahead during a year is in DST for the rest of that
           * year. UTC and fixed offsets (`"+05:00"`) never are. It's `false` when invalid.
           *
           * NOTE: It differs from Moment.js in two ways. The offsets of January and June are taken
           * on the 15th, Moment.js's on the instance's own day: in a year when a zone's offset
           * changed in January or June, the answers can differ for many dates of that year, not
           * only the days around the change (New York started DST on 1974-01-06). The offsets are
           * `utcOffset()`'s, rounded to 15 minutes the same as Day.js: in the year a zone left its
           * local mean time, the new offset can round to the old one, and is not DST
           * (`Africa/Nairobi` went from +02:27 to +02:30 in 1908, Moment.js says DST).
           */
          isDST(): boolean;
        };
      };
    }
  }
}

/**
 * The standard offset (minutes) by time zone and year (`"America/New_York 2024"`), at most 1000:
 * when full every offset is dropped.
 */
const standards = new Map<string, number>();

/**
 * Adds `isDST()`. `yugajs/addons/is-dst`.
 */
export const isDST: Addon<undefined, "isDST"> = defineAddon<undefined, "isDST">({
  id: "isDST",
  install({ Class }) {
    (<yuga.Mutable<"isDST">>Class.prototype).isDST = function (this: yuga.Yuga<"isDST">): boolean {
      const { year: y, $z } = this;
      // NOTE: The system's time zone is keyed apart (an empty id), its `timeZoneId` can be a fixed offset
      // (`"-04:00"`) that another instance has by its own. perf, looking it up costs more than the
      // rest of a cached call, and still less than computing the offsets of a `Date` every time.
      const key = `${$z === undefined ? "" : $z} ${y}`;
      let standard = standards.get(key);

      // NOTE: perf, the offsets of January and June are computed once per time zone and year, a later
      // call is a lookup. Moment.js moves the instance itself to January and June (the same day and
      // time), which can't be cached per year: the 15th at noon UTC gives another standard offset
      // only in a year when the offset changed within one of those months (see `isDST`).
      if (standard === undefined) {
        const date = new Date(0);
        const offsetIn = (month: number): number => {
          // NOTE: `setUTCFullYear`, `Date.UTC` reads the years 0 to 99 as 1900 to 1999.
          date.setUTCFullYear(y, month, 15);

          return utcOffsetOf(Class.create(date.setUTCHours(12), $z));
        };

        if (standards.size >= 1000) standards.clear();

        standards.set(key, (standard = Math.min(offsetIn(0), offsetIn(5))));
      }

      // NOTE: An invalid instance's offset and year are `NaN`, and so is its standard offset.
      return utcOffsetOf(this) > standard;
    };
  },
});
