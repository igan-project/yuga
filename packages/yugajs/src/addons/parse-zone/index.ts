import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { locales } from "yugajs/addons/locales";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the parseZone addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      parseZone: {
        Requires: Id;
        Factory: {
          /**
           * Create an instance at the offset written in a string (Moment.js's `moment.parseZone`),
           * the same arguments as `yuga(parsable, format?, locale?, strict?)`: the instance is in a
           * fixed offset time zone (`"+05:00"`, the same as `utcOffset(300)`), in UTC for `Z`,
           * `+00:00` and strings without an offset, whose wall clock is read as written (the same
           * as Moment.js).
           *
           * - An RFC 9557 time zone annotation (`"2024-03-10T10:00:00-04:00[America/New_York]"`, read
           *   by `yugajs/addons/iso`) keeps the named time zone, so later changes follow its DST.
           * - `yugajs/addons/iso` adds hour-only offsets (`+05`), and
           *   `yugajs/addons/custom-parse-format` the `Z` and `ZZ` tokens of a format.
           * - RFC 2822 (`"Mon, 01 Jan 2024 10:00:00 EST"`, read by `yugajs/addons/rfc2822`) keeps its
           *   zone's offset.
           * - Strings only `Date` reads keep a `GMT+0530` / `UTC+0530` offset, or a US zone name
           *   (`EST`, `EDT`…).
           * - Anything other than a string has no offset to keep, it's the same as `yuga(parsable)`.
           *
           * NOTE: A fixed offset has no DST, `add` keeps it (the same as Moment.js). An offset with
           * seconds (`+05:30:15`) or of a day or more is invalid.
           *
           * @example
           *   yuga.parseZone("2024-01-01T10:00:00+05:00").or(null)?.offset; // "+05:00"
           *
           * @example
           *   yuga.parseZone("2024-01-01 10:00 +0530", "YYYY-MM-DD HH:mm ZZ").or(null)?.offset; // "+05:30"
           */
          parseZone(parsable?: yugaType.Known<Ids>): yugaType.Yuga<Ids>;
          // NOTE: Text and the rest may not be a date.
          parseZone(
            parsable?: yugaType.Readable<Ids>,
            format?: string | readonly string[],
            locale?: string | boolean,
            strict?: boolean
          ): yugaType.Yuga.Unchecked<Ids>;
        };
      };
    }
  }
}

/**
 * The offset of a string `Date` reads (core reads RFC 2822 itself): `GMT` or `UTC` and an offset,
 * or a zone name.
 */
const DATE_ZONE = /(?:GMT|UTC)([+-]\d\d:?\d\d)|\b(?:([ECMP])([SD])T|UTC?|GMT|Z)\b/;

type Id = "parseZone" | "locales";

/**
 * Moment.js's `moment.parseZone`: `yuga.parseZone(string)` is at the offset written in the string.
 *
 * ```ts
 * import { parseZone } from "yugajs/addons/parse-zone";
 *
 * yuga.with(parseZone);
 * yuga.parseZone("2024-01-01T10:00:00+05:00").or(null)?.offset; // "+05:00"
 * ```
 *
 * NOTE: There is no `instance.parseZone()`. An instance doesn't keep the string it was parsed from,
 * and keeping it on every instance to serve this one method isn't worth it.
 */
export const parseZone: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "parseZone",
  requires: [locales],
  install({ Class: { create }, yuga }) {
    const { $ } = yuga;

    yuga.parseZone = <typeof yuga.parseZone>(
      ((
        parsable?: yugaType.Parsable<Id>,
        format?: string | readonly string[],
        preset?: string | boolean,
        strict?: boolean
      ) => {
        // NOTE: A number is no format, the same as `yuga()`: `Array#map` passes the index and the array.
        if (typeof format === "number") format = preset = undefined;

        if (typeof parsable !== "string")
          return (<yugaType.Factory<Id | "customParseFormat">>yuga)(
            parsable,
            <string>format,
            <string>preset,
            strict
          );

        const config: yugaType.Config = {
          parsable,
          format,
          locale: typeof preset === "boolean" ? undefined : preset,
          strict: preset === true || strict,
        };
        // NOTE: An RFC 9557 annotation's time zone (`yugajs/addons/iso`), the offset otherwise.
        let zone = $.zoneOf?.(config);

        // NOTE: perf, the offset is the one `parse` read (see `yuga.$.offset`), the string is read once.
        // Without one the wall clock is read in UTC.
        $.offset = undefined;

        // NOTE: An annotation with an unknown time zone is `""`.
        let unknown = zone === "";
        let epoch = $.parse(config, zone ?? "UTC");

        if (!zone) {
          let text: string | undefined = $.offset;

          // NOTE: `Date` read the string, at the zone it names or in the system's time zone, whose
          // wall clock is then read in UTC.
          if (text === "") {
            const match = DATE_ZONE.exec(parsable.toUpperCase());

            if (!match) epoch -= new Date(epoch).getTimezoneOffset() * 6e4;
            // NOTE: `EST` is `-05`, one hour less in each zone westward and one more in daylight time.
            text =
              match?.[1] ??
              (match?.[2] && `-0${5 + "ECMP".indexOf(match[2]) - +(match[3] === "D")}`);
          }

          // NOTE: `+05`, `+0530` and `+05:30` are time zones, `zone` validates them (an offset with
          // seconds or of a day or more is unknown, `""`) and makes them canonical (`+00:00` is UTC).
          // `Z` and names of UTC are after the digits.
          zone = $.zone({ zone: text && text < "0" ? text : "UTC" });

          if (!zone) {
            zone = "UTC";
            epoch = NaN;
            unknown = true;
          }
          // NOTE: Strict parsing formats the result back in the time zone it read the string in (the
          // `Z` token too), so a string at another offset than UTC is read again at its own.
          else if (config.strict && zone !== "UTC") epoch = $.parse(config, zone);
        }

        // NOTE: The locale of the config, or the factory's (unknown locales are the factory's too),
        // and the chronology the string was read in (`yugajs/addons/chronology`).
        return create(
          epoch,
          zone,
          yuga.$.localeName!(<string>config.locale) ?? yuga.locale(),
          $.calendar.chronology?.(config),
          // NOTE: A format's reader leaves them on the config, core reads them from a date and time
          // string (the same at any offset).
          // NOTE: The `$n` of an invalid instance is why: -2 is an unknown time zone, -1 unreadable.
          unknown
            ? -2
            : format === undefined
              ? (<yugaType.Yuga>yuga.utc(parsable)).$n
              : ((<{ $n?: number }>config).$n ?? (epoch === epoch ? undefined : -1))
        );
      })
    );
  },
});
