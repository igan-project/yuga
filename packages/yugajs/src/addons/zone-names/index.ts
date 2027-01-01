import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsAt } from "../../internal.js";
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
           * `"EDT"` (`"short"`, the default) or `"Eastern Daylight Time"` (`"long"`).
           *
           * NOTE: `"Invalid Date"` when invalid (Day.js throws a `RangeError`). UTC instances are
           * `"UTC"` (Day.js gives the system's name).
           */
          offsetName(type?: "short" | "long"): string;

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

// NOTE: The short English names of `toUTCString` (the same as `Date`'s), 3 letters each.
const DAYS = "SunMonTueWedThuFriSat";
const MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec";

/**
 * The formatters of the time zone names by time zone and length (short, long).
 *
 * NOTE: Bounded by the time zones, an instance's is a canonical id.
 */
const formatters: Record<string, [short?: Intl.DateTimeFormat, long?: Intl.DateTimeFormat]> =
  Object.create(null);

/**
 * Adds `offsetName()` and `toUTCString()`. `yugajs/addons/zone-names`.
 */
export const zoneNames: Addon<undefined, "zoneNames"> = defineAddon<undefined, "zoneNames">({
  id: "zoneNames",
  install({ Class: { prototype }, yuga: { tz } }) {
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

    prototype.toUTCString = function (this: yuga.Yuga): string {
      // NOTE: perf, built from the UTC fields instead of through a `Date`. Years are signed and
      // padded the same as `Date#toUTCString`, and invalid instances are "Invalid Date".
      const [y, M, D, h, m, s, , d] = fieldsAt(this.$e, "UTC");

      if (y! !== y!) return "Invalid Date";

      // NOTE: The year as `Date` writes it: signed when negative, 4 digits at least.
      const year = (y < 0 ? "-" : "") + pad(Math.abs(y), 4);

      return `${DAYS.slice(d! * 3, d! * 3 + 3)}, ${pad(D!)} ${MONTHS.slice(M! * 3, M! * 3 + 3)} ${year} ${pad(h!)}:${pad(m!)}:${pad(s!)} GMT`;
    };
  },
});
