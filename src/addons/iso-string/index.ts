import { defineAddon, type yuga, type Addon } from "yugajs";
import { fieldsAt, fieldsOf, type Fields } from "../../internal.js";
import { isoYear, offsetString, pad } from "../../text.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isoString addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isoString: {
        Yuga: {
          /**
           * Serializes to the ISO 8601 string, or `null` when invalid (used by `JSON.stringify`).
           */
          toJSON(): string | null;

          /**
           * Formats to an ISO 8601 string in UTC with milliseconds (`"2024-05-15T10:00:00.000Z"`),
           * or at the instance's own offset with `keepOffset` (`"2024-05-15T12:00:00.000+02:00"`,
           * Moment.js's `toISOString(true)`).
           *
           * NOTE: Equivalent to `yuga().toDate().toISOString()`, `"Invalid Date"` when invalid
           * (`Date` and Day.js throw a `RangeError`). For the time zone too, RFC 9557's
           * `"2024-05-15T12:00:00+02:00[Europe/Paris]"`, use `toTemporal().toString()`: `yuga()`
           * parses it back to the same instance.
           */
          toISOString(keepOffset?: boolean): string;
        };
        Valid: {
          toJSON(): string;
        };
      };
    }
  }
}

/**
 * The days since the Unix Epoch of the last `toISOString`, and its `YYYY-MM-DD`.
 */
let isoDay = NaN;
let isoDate = "";

/**
 * The UTC ISO string of an epoch, "Invalid Date" for `NaN`.
 */
const utcString = (epoch: number): string => {
  const day = Math.floor(epoch / 864e5);
  const time = epoch - day * 864e5;

  // NOTE: perf, `Date#toISOString` is slow in V8. The date of the last day is cached and the time
  // is plain arithmetic. Invalid instances are "Invalid Date" (`Date` and Day.js throw a
  // `RangeError`).
  if (day !== isoDay) {
    const [year, month, date] = <Fields>fieldsAt(epoch, "UTC");

    if (year !== year) return "Invalid Date";

    isoDay = day;
    isoDate = `${isoYear(year)}-${pad(month + 1)}-${pad(date)}`;
  }

  return `${isoDate}T${pad(~~(time / 36e5))}:${pad(~~(time / 6e4) % 60)}:${pad(~~(time / 1e3) % 60)}.${pad(time % 1e3, 3)}Z`;
};

/**
 * Adds `toISOString` and `toJSON`. `yugajs/addons/iso-string`.
 *
 * NOTE: Without it, an instance has neither (`JSON.stringify` writes the fields of the instance).
 * Use `toDate().toISOString()`.
 */
export const isoString: Addon<undefined, "isoString"> = defineAddon<undefined, "isoString">(
  (_, { prototype }) => {
    prototype.toJSON = function (this: yuga.Yuga): string | null {
      return this.$v ? (<yuga.Yuga<"isoString">>this).toISOString() : null;
    } as never;

    prototype.toISOString = function (this: yuga.Yuga, keepOffset?: boolean): string {
      // NOTE: At the offset in whole minutes, the wall clock moves by it so the string is the same
      // moment (Moment.js's). Apart from the UTC string, which is the hot path.
      if (keepOffset && this.$v) {
        const minutes = Math.trunc(fieldsOf(this)[8]! / 60);

        return utcString(this.$e + minutes * 6e4).slice(0, -1) + offsetString(minutes, ":");
      }

      return utcString(this.$e);
    } as never;
  }
);
