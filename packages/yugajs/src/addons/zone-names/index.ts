import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsAt } from "../../internal.js";
import { dateYear, dayName, monthName } from "../../date-text.js";
import { pad } from "../../text.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the zoneNames addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      zoneNames: {
        Yuga: {
          /**
           * The name of the instance's time zone at its moment, always in `en-US` like Day.js:
           * `"EDT"` (`"short"`, the default) or `"Eastern Daylight Time"` (`"long"`). Also the name
           * in parentheses at the end of `toString()` (`"Mon Dec 21 2026 10:00:00 GMT+0200 (Israel
           * Standard Time)"`), which has the numeric offset only without the addon.
           *
           * NOTE: `"Invalid Date"` when invalid (Day.js throws a `RangeError`). UTC instances are
           * `"UTC"` (Day.js gives the system's name).
           */
          offsetName(type?: "short" | "long"): string;

          /**
           * Formats to a string in the instance's time zone with the zone's name (`"Wed May 15 2024
           * 06:00:00 GMT-0400 (Eastern Daylight Time)"`), "Invalid Date" when invalid. The system's
           * time zone is `Date`'s own string.
           *
           * NOTE: Equivalent to `yuga().toDate().toString()` in the system's time zone. Day.js
           * returns the UTC string instead, see `toUTCString`. Without the addon `toString()` is
           * core's, the same with the numeric offset only (`"Wed May 15 2024 06:00:00 GMT-0400"`),
           * the same in every engine.
           */
          toString(): string;

          /**
           * Formats to a UTC string (`"Wed, 15 May 2024 10:00:00 GMT"`), "Invalid Date" when
           * invalid.
           *
           * NOTE: Equivalent to `yuga().toDate().toUTCString()` and Day.js's `toString()`.
           */
          toUTCString(): string;
        };
      };
    }
  }
}

/**
 * The formatters of the time zone names by time zone and length (short, long).
 *
 * NOTE: Bounded by the time zones, an instance's is a canonical id.
 */
const formatters: Record<string, [short?: Intl.DateTimeFormat, long?: Intl.DateTimeFormat]> =
  Object.create(null);

/**
 * Adds `offsetName()`, `toUTCString()` and the time zone's name to `toString()`.
 * `yugajs/addons/zone-names`.
 *
 * NOTE: Without it, an instance has no `offsetName` and `toUTCString`, and `toString()` has the
 * numeric offset (`GMT+0200`) where the name was.
 */
export const zoneNames: Addon<undefined, "zoneNames"> = defineAddon<undefined, "zoneNames">(
  (_, { prototype }, { $, tz }) => {
    const guess = <(epoch: number) => string>tz.guess;

    /**
     * The name of an instance's time zone at its moment in `en-US` (`"EDT"`, or `"Eastern Daylight
     * Time"` when long). Throws a `RangeError` when invalid.
     *
     * NOTE: perf, a formatter per time zone and length (building one is slow). Names are never
     * cached since ICU can change one on any date, even without a transition. The narrow weekday is
     * the cheapest field to format alongside the name (1.5x the default date's speed), with the
     * same names.
     */
    const nameOf = (instance: yuga.Yuga, long: boolean): string => {
      const zone = instance.$z ?? guess(instance.$e);
      const text = ((formatters[zone] ??= [])[+long] ??= new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        timeZoneName: long ? "long" : "short",
        weekday: "narrow",
      })).format(instance.$e);

      // NOTE: perf, `format` is twice as fast as `formatToParts`. The name follows the weekday and
      // its comma ("W, Central European Summer Time"), the weekday has no space.
      return text.slice(text.indexOf(" ") + 1);
    };

    prototype.offsetName = function (this: yuga.Yuga, type?: "short" | "long"): string {
      return this.$v ? nameOf(this, type === "long") : "Invalid Date";
    };

    const core = $.previous("toString");

    // NOTE: The system's time zone is already named by `Date` (and an invalid instance is "Invalid
    // Date"), the others are core's string with the name of the zone after it.
    prototype.toString = function (this: yuga.Yuga): string {
      return this.$z === undefined || !this.$v
        ? this.toDate().toString()
        : `${core.f!.call(this)} (${nameOf(this, true)})`;
    };

    prototype.toUTCString = function (this: yuga.Yuga): string {
      // NOTE: perf, built from the UTC fields instead of through a `Date`. Years are signed and
      // padded the same as `Date#toUTCString`, and invalid instances are "Invalid Date".
      const [y, M, D, h, m, s, , d] = fieldsAt(this.$e, "UTC");

      if (y! !== y!) return "Invalid Date";

      return `${dayName(d!)}, ${pad(D!)} ${monthName(M!)} ${dateYear(y!)} ${pad(h!)}:${pad(m!)}:${pad(s!)} GMT`;
    };
  }
);
