import type { yuga } from "./index.js";
import type { Wall } from "./internal.js";
import {
  daysInMonth,
  fromWall,
  isoWallOf,
  isYuga,
  shortUnit,
  isUndefined,
  offsetMinutes,
  offsetWindowOf,
  timeClip,
  toNumber,
  weekOfYear,
  weekStartOf,
  yearStartOf,
  zoneIdOf,
  utcNames,
  wallIndex,
} from "./internal.js";
import { en, intlName, lazy, locale, locales } from "./locale.js";
import { valueOfAdd } from "./manipulate.js";

/**
 * The settings of a factory, copied from its parent when it's made and independent after that: the
 * locale new instances use (`l`) and the time zone of those that don't set one (`z`, `undefined` is
 * the system's).
 */
export interface Settings {
  l: string;
  z: string | undefined;
}

/**
 * Sets the time zone of new instances that don't set one (see `yuga.tz.setDefault`).
 */
export const setDefaultZone = (settings: Settings, zone: string | undefined): void => {
  // NOTE: A zone is kept even when it is the system's, it stays put when `TZ` changes at runtime. An
  // unknown one is ignored.
  settings.z = isUndefined(zone) ? zone : zoneIdOf(zone) || settings.z;
};

/**
 * Day.js core's loose `YYYY-MM-DD HH:mm:ss.SSS` regex, separators are optional. It also reads ISO
 * 8601 expanded years (`-000001`, `+010000`) and their offset. Three digits after the year
 * (`2024-136`, `2024136T10:20`) are an ISO 8601 ordinal date, not a month and a date: it doesn't
 * match them (`yugajs/addons/iso` reads them).
 */
const REGEX_PARSE =
  /^([+-]\d{6}|\d{4})(?!-?\d{3}(?!\d))[-/]?(\d{1,2})?[-/]?(\d{0,2})[t\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?[.:]?(\d+)?(Z|[+-]\d\d:?\d\d)?$/i;

/**
 * Perf, a local `YYYY-MM-DD` or `YYYY-MM-DD[T ]HH:mm[:ss[.SSS]]` (`T` in upper case) is read by
 * position: no regex, no substrings. Any other shape, and a field out of its range (`24:00`, month
 * `13`, `:60` is read here as `:59`, a fraction of 1, 2 or 4+ digits…), is `undefined`: it's read
 * the slow way, the same as ever.
 */
const scan = (text: string): Wall | undefined => {
  const wall: number[] = [];
  let value = 0;

  // NOTE: Only the lengths of the shapes (10, 16, 19 and 23) go on, an ISO 8601 string in UTC (20 or 24)
  // and most invalid ones end here.
  // (a longer one passes the shift, and ends at the first character past the mask).
  if (!((8979456 >> text.length) & 1)) return;

  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    const mask = "0000-00-00T00:00:00.000".charCodeAt(at);

    if (mask === 48) {
      if ((code ^ 48) > 9) return;
      value = value * 10 + (code ^ 48);
    } else if (code === mask || (mask === 84 && code === 32)) {
      wall.push(value);
      value = 0;
    } else return;
  }

  const [year, month, date, hour = 0, minute = 0, second = 0, millisecond = 0] = [...wall, value];

  return (month! - 1) >>> 0 < 12 &&
    (date! - 1) >>> 0 < 31 &&
    hour < 24 &&
    minute < 60 &&
    second < 61
    ? [year!, month! - 1, date!, hour, minute, second - +(second === 60), millisecond]
    : undefined;
};

/**
 * RFC 2822 (and RFC 5322) dates, without comments (see `uncomment`): `[ddd, ]D MMM YYYY HH:mm[:ss]`
 * and a zone, `±hhmm`, `ut`, `gmt`, a US name (`est`…) or a military letter (not `j`), in any case
 * and with folding whitespace (`[\0- ]`). A two-digit year is the obsolete form, the three-digit
 * one isn't read.
 *
 * NOTE: `i` without `u` is ASCII only, the Kelvin sign isn't a `k`.
 */
const REGEX_RFC =
  /^[\0- ]*(?:([a-z]{3})(?:,[\0- ]*|[\0- ]+))?(\d{1,2})[\0- ]+([a-z]{3})[\0- ]+(\d\d(?:\d\d)?)[\0- ]+(\d\d):(\d\d)(?::(\d\d))?[\0- ]+(?:([ecmp])([sd])t|ut|gmt|[a-ik-z]|([+-])(\d\d)(\d\d))[\0- ]*$/i;

/**
 * An RFC 2822 date without its comments (nested, with quoted pairs, in one linear pass), each one a
 * space. A comment left open is no date (`""`), a stray `)` stays and fails the match.
 */
const uncomment = (text: string): string => {
  let out = "";
  let depth = 0;
  let quoted = false;

  for (const c of text) {
    if (quoted) quoted = false;
    else if (depth && c === "\\") quoted = true;
    else if (c === "(") out += depth++ ? "" : " ";
    else if (c === ")" && depth) depth--;
    else if (!depth) out += c;
  }

  return depth ? "" : out;
};

// NOTE: Addons add their own members to `yuga.Utils` (`tokensMap`…), core has the rest. Every
// factory has its own hooks.
export const createUtils = (
  settings: Settings,
  formatToken: yuga.Utils["formatToken"]
): yuga.Utils => {
  const utils = <yuga.Utils>{
    unit: <yuga.Utils["unit"]>shortUnit,
    number: toNumber,
    intlName,
    lazy,
    localeOf: (that) =>
      locales[isYuga(that) ? that.$l : localeNameOf(that, settings.l, utils.resolveLocale)] ?? en,
    wall: wallIndex,
    weekOfYear,
    weekStart: weekStartOf,
    yearStart: yearStartOf,
    daysInMonth,
    valueOfAdd,
    fromWall: <yuga.Utils["fromWall"]>fromWall,
    format: "YYYY-MM-DDTHH:mm:ssZ",
    formatToken,
    zone(config) {
      const { parsable, utc, zone } = config;

      // NOTE: An unknown time zone (an empty one too, only `undefined` is the system's) is `""`, the
      // instance is invalid.
      if (!isUndefined(zone)) return zoneIdOf(zone);
      // NOTE: Most parsables have no time zone of their own, skip the checks for them. Only a string
      // can (`zoneOf`, an RFC 9557 annotation with `yugajs/addons/iso`), the others never reach the
      // hook, so installing one keeps the fast path of numbers, dates and now.
      if (typeof parsable !== "object" || parsable === null || parsable instanceof Date) {
        return utc ? "UTC" : (typeof parsable === "string" && this.zoneOf?.(config)) || settings.z;
      }
      if (isYuga(parsable)) return parsable.$z;
      if (parsable instanceof Temporal.ZonedDateTime) {
        const id = parsable.timeZoneId;

        // NOTE: Temporal already validated and case-normalized the id, only the names of UTC change.
        return utcNames.test(id) ? "UTC" : id;
      }

      return utc ? "UTC" : settings.z;
    },
    calendar: { id: "iso8601" },
    isoWallOf: <yuga.Utils["isoWallOf"]>isoWallOf,
    offsetWindow(epoch: number, timeZone: string): readonly [number, number, number] {
      try {
        // NOTE: A copy, core's windows are cached. Whole milliseconds, as core's epochs.
        // NOTE: Not an empty id, core's key for a system zone `Temporal` doesn't read, whose windows
        // are one millisecond wide (a walk of transitions would never end).
        if (!timeZone) return [NaN, NaN, NaN];

        return [...offsetWindowOf(Math.trunc(epoch), timeZone)];
      } catch {
        return [NaN, NaN, NaN];
      }
    },
    handlers: new Map(),
    // NOTE: The hooks stay plain properties (core reads `this.preparse`…), this only assigns one. The
    // previous one is bound, a hook can call `this.parse` and `this.zone`.
    hook(name, wrap) {
      this[name] = <never>wrap(<never>this[name]?.bind(this));
    },
    parse(config, timeZone) {
      let { parsable, format } = config;

      if (parsable === null) return NaN; // NOTE: null is invalid.
      // NOTE: `Date.now` rather than `Temporal.Now` so fake timers apply.
      if (isUndefined(parsable)) return Date.now();
      if (typeof parsable === "number") return timeClip(parsable);
      if (typeof parsable === "string") {
        // NOTE: The config keeps the string as given, strict parsing compares it with the result.
        if (this.preparse) parsable = this.preparse(parsable, config);
        // NOTE: Formats are read by `yugajs/addons/custom-parse-format`, invalid without it.
        if (format) return this.parseFormatted?.(parsable, config, timeZone) ?? NaN;
        // NOTE: RFC 2822, English names whatever the locale. `Date` reads it differently by engine (WebKit's
        // doesn't read the zone `Z`, V8's ignores a wrong weekday). perf, ISO 8601 has a digit at its fourth
        // character (the year), RFC 2822 a letter or a space (or starts with a space or a comment), or a comment
        // right after the day (an ISO 8601 year has no parenthesis): only these are tried.
        if (
          (parsable.charCodeAt(3) - 48) >>> 0 > 9 ||
          parsable.charCodeAt(0) < 41 ||
          parsable.charCodeAt(1) === 40 ||
          parsable.charCodeAt(2) === 40
        ) {
          // NOTE: perf, only a string with a comment is copied.
          const rfc = REGEX_RFC.exec(parsable.includes("(") ? uncomment(parsable) : parsable);

          if (rfc) {
            const [
              ,
              day,
              date,
              month,
              year,
              hour,
              minute,
              second = "0",
              zone,
              daylight,
              sign,
              zh,
              zm,
            ] = rfc;
            const m = " jan feb mar apr may jun jul aug sep oct nov dec".indexOf(
              " " + month!.toLowerCase()
            );
            // NOTE: 00-49 is 2000-2049 and 50-99 is 1950-1999 (RFC 2822's obsolete two-digit year).
            const y = +year! + (year!.length < 4 ? (+year! < 50 ? 2000 : 1900) : 0);
            const epoch = fromWall(
              [
                y,
                m / 4,
                +date!,
                +hour!,
                +minute!,
                // NOTE: A leap second (`:60`) is `:59`, the same as ISO 8601 above.
                +second - +(second === "60"),
                0,
              ],
              "UTC"
            );
            // NOTE: The offset as written (see `yuga.$.offset`): the US names are `-0500`…`-0800`, the
            // military letters are `-0000` (unknown, RFC 2822) like `ut` and `gmt`: `Z`.
            const text = sign
              ? sign + zh + zm
              : zone
                ? `-0${5 + "ecmp".indexOf(zone.toLowerCase()) - +"dD".includes(daylight!)}00`
                : "Z";

            // NOTE: Invalid when a field is out of its range (`31 Feb`, hour `24`, offset `+2400`) or the weekday isn't
            // the date's (as written), the same as Moment.js. The two digits of a time or an offset compare as strings,
            // the weekday is counted from the epoch (January 1, 1970 is a Thursday).
            return m < 0 ||
              hour! > "23" ||
              minute! > "59" ||
              second > "60" ||
              zh! > "23" ||
              zm! > "59" ||
              !+date! ||
              +date! > daysInMonth(y, m / 4) ||
              (day &&
                " sun mon tue wed thu fri sat".indexOf(" " + day.toLowerCase()) !==
                  (((Math.floor(epoch / 864e5) % 7) + 11) % 7) * 4)
              ? NaN
              : epoch - offsetMinutes((this.offset = text)) * 6e4;
          }
        }
        const wall = scan(parsable);

        if (wall) return fromWall(wall, timeZone);

        // NOTE: Strings in UTC or with an offset skip the regex, it can't match a `+` or a `-` after
        // the time separator (and backtracks a lot to find out). The offset and the separator are
        // found apart, as one regex (`[t\s].*<offset>$`) is quadratic on long runs of whitespace.
        // NOTE: perf, a trailing "z" or "Z" (`| 32` lowercases it) is checked without a regex.
        const offset =
          (parsable.charCodeAt(parsable.length - 1) | 32) === 122
            ? undefined
            : /[+-]\d\d:?\d\d$/.exec(parsable);
        // NOTE: An offset has no separator in it, the separator is never after its start. Expanded years
        // (a sign first) are read here at their offset too, `Date` reads them in the system's time zone
        // and WebKit reads `-000001` as the year 1.
        const local =
          offset === null ||
          (offset && parsable.search(/[t\s]/i) < 0) ||
          parsable.charCodeAt(0) < 48;

        if (local) {
          const match = REGEX_PARSE.exec(parsable);

          // NOTE: Same as Day.js, local time, "00" is a valid (overflowing) date and only the first
          // 3 digits of the fraction are read as is ("5" is 5ms), with an offset as ISO 8601 (500ms).
          if (match && (!match[8] || parsable.charCodeAt(0) < 48)) {
            return fromWall(
              [
                +match[1]!,
                +(match[2] ?? 1) - 1,
                +(match[3] || 1),
                ~~match[4]!,
                // NOTE: The offset moves the wall clock, so an instant in range is read even when its wall
                // clock isn't (`+275760-09-13T01:00:00+01:00`).
                ~~match[5]! - (match[8] ? offsetMinutes((this.offset = match[8])) : 0),
                // NOTE: A leap second (`:60`) is `:59`, the same as Temporal.
                ~~match[6]! - +(match[6] === "60"),
                ~~(<string>match[7]?.padEnd(match[8] ? 3 : 0, "0").slice(0, 3)),
              ],
              match[8] ? "UTC" : timeZone
            );
          }
        }

        // NOTE: Made the same in every engine for the ISO 8601 shapes (`YYYY-MM-DDTHH:mm:ss[.SSS]` with `Z` or
        // an offset): Firefox's and WebKit's `Date` reject a lowercase `t` (after the date) or `z`, WebKit's
        // reads a leap second (`23:59:60Z`) as the next minute and rounds a fraction past 3 digits (the
        // others truncate it). perf, checked at their place. Other shapes `Date` reads (`2024-05-15Z`,
        // `2024-05-15 10:20:30 +01:00`) are its own, they differ by engine.
        let input = parsable;

        if (input.charCodeAt(10) === 116 || input.charCodeAt(input.length - 1) === 122) {
          input = input.toUpperCase();
        }
        if (input.charCodeAt(17) === 54) input = input.replace(":60", ":59");
        if (input.charCodeAt(19) === 46 && (input.charCodeAt(23) ^ 48) < 10) {
          input = input.replace(/(:\d\d\.\d{3})\d+/, "$1");
        }
        // NOTE: The offset as written (see `yuga.$.offset`), perf, the text without converting it.
        if (!local) this.offset = offset?.[0] ?? "Z";

        // NOTE: Strings the regex doesn't read go to `parseString` first (`Date` reads some ISO 8601
        // week and ordinal dates as years), strings in UTC or with an offset only when `Date` can't
        // read them (perf, they're the most common).
        let epoch = local ? NaN : Date.parse(input);

        // NOTE: A nonexistent day (`02-30`) overflows to the next month like in V8 and Firefox, WebKit
        // rejects it: read as the 28th and moved by the days after it.
        const day = epoch !== epoch && !local && /^\d{4}-\d\d-(29|3[01])/.exec(input)?.[1];

        if (day) epoch = Date.parse(input.slice(0, 8) + 28 + input.slice(10)) + (+day - 28) * 864e5;

        // NOTE: perf, `Date` reads no date without a digit ("May" and "now" are invalid in every
        // engine), and is slow to reject a string (about 70 ns). Strings in UTC or with an offset
        // already went through it.
        return epoch === epoch
          ? epoch
          : (this.parseString?.(parsable, config, timeZone) ??
              (local && /\d/.test(input) ? ((this.offset = ""), Date.parse(input)) : NaN));
      }
      if (parsable instanceof Date) return parsable.getTime();
      if (isYuga(parsable)) return parsable.$e;
      if (parsable instanceof Temporal.ZonedDateTime || parsable instanceof Temporal.Instant) {
        return parsable.epochMilliseconds;
      }

      // NOTE: The addons' parsables (arrays, plain objects, bigints…) by constructor, so the order
      // they're installed in doesn't matter (the inputs above never get here, they pay nothing).
      // Everything else is read the same as the `Date` constructor would, and is invalid rather than
      // a throw (a bigint or a `Temporal.PlainDate` without its addon).
      try {
        return (
          this.handlers
            .get(Array.isArray(parsable) ? Array : (<object>(<unknown>parsable)).constructor)
            ?.parse?.(config, timeZone) ?? new Date(<string>parsable).getTime()
        );
      } catch {
        return NaN;
      }
    },
  };

  return utils;
};

/**
 * The name of the locale of a config: its `locale` (resolved and registered), the locale of the
 * instance it parses, or the global one. Unknown locales are the global one, the same as Day.js.
 */
export const localeNameOf = (
  { locale: preset, parsable }: yuga.Config,
  current: string,
  resolve?: yuga.Utils["resolveLocale"]
): string =>
  (preset && locale(preset, undefined, resolve)) || (isYuga(parsable) ? parsable.$l : current);
