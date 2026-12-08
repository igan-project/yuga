import type { yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Factory {
      /**
       * Create an instance at the offset written in a string (Moment.js's `moment.parseZone`), the
       * same arguments as `yuga(parsable, format?, locale?, strict?)`: the instance is in a fixed
       * offset time zone (`"+05:00"`, the same as `utcOffset(300)`), in UTC for `Z`, `+00:00` and
       * strings without an offset (the same as Moment.js).
       *
       * - An RFC 9557 time zone annotation (`"2024-03-10T10:00:00-04:00[America/New_York]"`, read by
       *   `yugajs/extension/iso`) keeps the named time zone, so later changes follow its DST.
       * - `yugajs/extension/iso` adds hour-only offsets (`+05`), and
       *   `yugajs/extension/custom-parse-format` the `Z` and `ZZ` tokens of a format.
       * - Anything other than a string has no offset to keep, it's the same as `yuga(parsable)`.
       *
       * NOTE: A fixed offset has no DST, `add` keeps it (the same as Moment.js).
       *
       * @example
       *   yuga.parseZone("2024-01-01T10:00:00+05:00").format(); // "2024-01-01T10:00:00+05:00"
       *
       * @example
       *   yuga.parseZone("2024-01-01 10:00 +0530", "YYYY-MM-DD HH:mm ZZ").utcOffset(); // 330
       */
      parseZone(
        parsable?: Parsable,
        format?: string | readonly string[],
        locale?: string | Locale | boolean,
        strict?: boolean
      ): Yuga;
    }
  }
}

/**
 * Moment.js's `moment.parseZone`: `yuga.parseZone(string)` is at the offset written in the string.
 *
 * ```ts
 * import { parseZone } from "yugajs/plugin/parse-zone";
 *
 * yuga.plug(parseZone);
 * yuga.parseZone("2024-01-01T10:00:00+05:00").utcOffset(); // 300
 * ```
 *
 * NOTE: There is no `instance.parseZone()`. An instance doesn't keep the string it was parsed from,
 * and keeping it on every instance to serve this one method isn't worth it.
 */
export const parseZone: yugaType.Plugin<undefined> = (_, yuga, { create }) => {
  const { $ } = yuga;

  yuga.parseZone = (parsable, format, preset, strict) => {
    if (typeof parsable !== "string") return yuga(parsable, <string>format, <string>preset, strict);

    const config: yugaType.Config = {
      parsable,
      format,
      locale: typeof preset === "boolean" ? undefined : preset,
      strict: preset === true || strict,
    };
    // NOTE: An RFC 9557 annotation's time zone (`yugajs/extension/iso`), the offset otherwise.
    let zone = $.zoneOf?.(config);

    // NOTE: perf, the offset is the one `parse` read (see `yuga.$.offset`), the string is read once.
    // Without one the wall clock is read in UTC.
    $.offset = undefined;

    let epoch = $.parse(config, zone ?? "UTC");

    if (!zone) {
      const minutes = ~~$.offset!;

      try {
        // NOTE: `+0530`, `zone` validates it and makes it canonical (`+05:30`, `+00:00` is UTC).
        zone = $.zone({
          zone:
            (minutes < 0 ? "-" : "+") +
            String(1e4 + Math.abs(~~(minutes / 60) * 100 + (minutes % 60))).slice(1),
        });
        // NOTE: Strict parsing formats the result back in the time zone it read the string in (the
        // `Z` token too), so a string at another offset than UTC is read again at its own.
        if (config.strict && minutes) epoch = $.parse(config, zone);
      } catch {
        // NOTE: An offset of a day or more (`custom-parse-format` reads `+99:00`) is invalid.
        zone = "UTC";
        epoch = NaN;
      }
    }

    // NOTE: The locale of the config, or the global one (unknown locales are the global one too).
    return create(epoch, zone, yuga.locale(<string>config.locale, undefined, true));
  };
};
