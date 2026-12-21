import { defineAddon, type yuga, type Addon } from "yugajs";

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
           * Standard Time)"`), which has none without the addon.
           *
           * NOTE: `"Invalid Date"` when invalid (Day.js throws a `RangeError`). UTC instances are
           * `"UTC"` (Day.js gives the system's name).
           */
          offsetName(type?: "short" | "long"): string;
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
 * Adds `offsetName()` and the time zone's name to `toString()`. `yugajs/addons/zone-names`.
 *
 * NOTE: Without it, the string of an instance in a named time zone ends at the offset.
 */
export const zoneNames: Addon<undefined, "zoneNames"> = defineAddon<undefined, "zoneNames">(
  (_, { prototype }, { $, tz }) => {
    const toString = $.previous("toString");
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

    // NOTE: The system's time zone is already named by `Date`, and an invalid instance is "Invalid
    // Date".
    prototype.toString = function (this: yuga.Yuga): string {
      const text = <string>toString.f.call(this);

      return this.$z === undefined || !this.$v ? text : `${text} (${nameOf(this, true)})`;
    };
  }
);
