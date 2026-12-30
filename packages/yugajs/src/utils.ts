import type { yuga } from "./index.js";
import type { Wall } from "./internal.js";
import {
  daysInMonth,
  fromWall,
  isoWallOf,
  isYuga,
  isDate,
  timeOf,
  shortUnit,
  isUndefined,
  offsetWindowOf,
  timeClip,
  toNumber,
  weekStartOf,
  wallOfMatch,
  zoneIdOf,
  utcNames,
  wallIndex,
} from "./internal.js";
import { valueOfAdd } from "./manipulate.js";

/**
 * The settings of a factory, copied from its parent when it's made and never changed after that:
 * the locale new instances use (`l`) and the time zone of those that don't set one (`z`,
 * `undefined` is the system's), and the packs loaded for them (`p` is the layer of locales the
 * packs of the locales addon were merged into, `i` names them, see `yuga.$.derive`).
 */
export interface Settings {
  l: string;
  z: string | undefined;
  p?: object;
  i?: string;
}

/**
 * The default time zone `yuga.tz.default(zone)` makes (`null` is the system's): a zone is kept even
 * when it is the system's, it stays put when `TZ` changes at runtime. An unknown one keeps the
 * current.
 */
export const defaultZone = (settings: Settings, zone: string | null): string | null =>
  zone === null ? zone : ((zoneIdOf(zone) || settings.z) ?? null);

/**
 * The ISO 8601 shapes core reads as wall-clock values: `YYYY[-MM[-DD]]`, optionally with a time
 * (`[T ]HH[:mm[:ss[.f]]]`), an expanded year (`-000001`, `+010000`) and an offset (`Z`, `±HH:mm`,
 * `±HHmm`). Three digits after the year (`2024-136`, `2024136T10:20`) are an ISO 8601 ordinal date,
 * not a month and a date: it doesn't match them (`yugajs/addons/iso` reads them). A date or a time
 * that doesn't exist (30 February, `24:00`) is invalid (`isImpossible`). The loose forms of Day.js
 * (`2024/05/15`, `20240515`, `2024-5-5`) are `yugajs/addons/lenient-parse`'s.
 */
const REGEX_ISO =
  /^([+-]\d{6}|\d{4})(?:-(\d\d)(?:-(\d\d))?)?(?:[t\s](\d\d)(?::(\d\d)(?::(\d\d)(?:\.(\d+))?)?)?)?(Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i;

/**
 * Whether a match of `REGEX_ISO` names a date or a time that doesn't exist, which Temporal rejects
 * too: month `00` or past `12`, a day past the end of its month, hour `24`, minute or second `60`
 * (a leap second, `:60`, exists).
 */
const isImpossible = (match: RegExpExecArray): boolean => {
  const day = match[3]!;

  // NOTE: perf, the fields are two digits each, compared as strings: converting them all costs
  // ~90 ns. A field left out (`undefined`) is never past a limit.
  return (
    match[1] == "-000000" ||
    match[2] === "00" ||
    match[2]! > "12" ||
    day === "00" ||
    match[4]! > "23" ||
    match[5]! > "59" ||
    match[6]! > "60" ||
    (day > "28" && +day > daysInMonth(+match[1]!, +match[2]! - 1))
  );
};

/**
 * Perf, a local `YYYY-MM-DD` or `YYYY-MM-DD[T ]HH:mm[:ss[.SSS]]` (`T` in upper case) is read by
 * position: no regex, no substrings. Any other shape, and a field out of its range (`24:00`, month
 * `13`, `:60` is read here as `:59`, a fraction of 1, 2 or 4+ digits…), is `undefined`: it's read
 * the slow way, the same as ever. A given `end` reads the text up to it (the string in UTC without
 * its `Z`).
 */
const scan = (text: string, end = text.length): Wall | undefined => {
  // NOTE: Only the lengths of the shapes (10, 16, 19 and 23) go on, an ISO 8601 string in UTC (20 or 24)
  // and most invalid ones end here.
  // (a shift by 32 or more wraps around, a longer one is left out first).
  if (end > 23 || !((8979456 >> end) & 1)) return;

  // NOTE: perf, the fields are read in place, without the arrays of a loop. `-1` is a character
  // that's not a digit, it makes the whole value negative.
  const digits = (from: number, to: number): number => {
    let value = 0;

    for (let at = from; at < to; at++) {
      const digit = text.charCodeAt(at) ^ 48;

      if (digit > 9) return -1;
      value = value * 10 + digit;
    }

    return value;
  };

  const year = digits(0, 4);
  const month = digits(5, 7);
  const date = digits(8, 10);

  if (text.charCodeAt(4) !== 45 || text.charCodeAt(7) !== 45) return;

  let hour = 0;
  let minute = 0;
  let second = 0;
  let millisecond = 0;

  if (end > 10) {
    const separator = text.charCodeAt(10);

    if (separator !== 84 && separator !== 32) return;

    hour = digits(11, 13);
    minute = digits(14, 16);

    if (text.charCodeAt(13) !== 58) return;

    if (end > 16) {
      second = digits(17, 19);

      if (text.charCodeAt(16) !== 58) return;

      if (end > 19) {
        millisecond = digits(20, 23);

        if (text.charCodeAt(19) !== 46) return;
      }
    }
  }

  return (year | month | date | hour | minute | second | millisecond) >= 0 &&
    (month - 1) >>> 0 < 12 &&
    (date - 1) >>> 0 < daysInMonth(year, month - 1) &&
    hour < 24 &&
    minute < 60 &&
    second < 61
    ? [year, month - 1, date, hour, minute, second - +(second === 60), millisecond]
    : undefined;
};

// NOTE: Addons add their own members to `yuga.Utils` (`tokensMap`…), core has the rest. Every
// factory has its own hooks.
/**
 * The `$n` of the instance of a config that couldn't be read, which says why (see `Yuga#reason`):
 * -1 unreadable, -2 an unknown time zone, 0 out of the range of dates (a number or a `Date`, `NaN`
 * too).
 */
export const reasonOf = (config: yuga.Config, timeZone: string | undefined): number => {
  const { parsable } = config;

  return timeZone === ""
    ? -2
    : // NOTE: An invalid instance keeps its own.
      isYuga(parsable)
      ? parsable.$n
      : typeof parsable === "number" || parsable instanceof Date
        ? 0
        : // NOTE: `-3` when what was read names another calendar (see `epochOf`). A positive one is
          // the nanoseconds a format read before the date was refused.
          Math.min(-1, (<{ $n: number }>config).$n | 0);
};

/**
 * The time zone of the RFC 9557 annotation of a date string (`2024-05-15T10:00[Europe/Paris]`),
 * `""` for an unknown one, `undefined` without one. Core's `zoneOf`, which addons wrap.
 */
const zoneOf = ({ parsable, format }: yuga.Config): string | undefined => {
  // NOTE: perf, the regex only for text that ends with an annotation.
  const name =
    !format &&
    (<string>parsable).endsWith("]") &&
    /^[+\d-][^[]*\[!?([^=\]]+)\]/.exec(<string>parsable)?.[1];

  return name ? zoneIdOf(name) : undefined;
};

/**
 * The epoch of a Temporal value. One in another calendar than ISO's is `NaN` without a calendar
 * addon to read it, and the reason is left on the config (see `reasonOf`).
 */
const epochOf = (
  value: Temporal.ZonedDateTime | Temporal.Instant,
  { calendar }: yuga.Utils,
  config: yuga.Config
): number =>
  calendar.chronology ||
  // NOTE: An `Instant` has no calendar.
  ((<Temporal.ZonedDateTime>value).calendarId || "iso8601") === "iso8601"
    ? value.epochMilliseconds
    : (((<{ $n?: number }>config).$n = -3), NaN);

export const createUtils = (settings: Settings): yuga.Utils => {
  const utils = <yuga.Utils>{
    unit: shortUnit,
    number: toNumber,
    wall: wallIndex,
    weekStart: weekStartOf,
    daysInMonth,
    valueOfAdd,
    zoneOf,
    fromWall: <yuga.Utils["fromWall"]>fromWall,
    zone(config) {
      // NOTE: A `String` object is read as its string, put back on the config here: every reading asks
      // for the time zone before anything else reads the parsable. `charAt`, as only a string has one,
      // so nothing else pays for a throw (~3 µs), and `valueOf` is the brand check that no override of
      // `valueOf`, `toString` or `Symbol.toStringTag` can fool.
      try {
        // NOTE: perf, not for a string itself, which this made 10% slower to read.
        if (typeof config.parsable === "object" && (<string | null>config.parsable)?.charAt)
          config.parsable = String.prototype.valueOf.call(config.parsable);
      } catch {}

      const { parsable, utc, zone } = config;

      // NOTE: An unknown time zone (an empty one too, only `undefined` is the system's) is `""`, the
      // instance is invalid.
      if (!isUndefined(zone)) return zoneIdOf(zone);
      // NOTE: Most parsables have no time zone of their own, skip the checks for them. Only a string
      // can (an RFC 9557 annotation, or `zoneOf` of an addon), the others never reach the hook, so
      // installing one keeps the fast path of numbers, dates and now.
      if (typeof parsable !== "object" || parsable === null || parsable instanceof Date) {
        // NOTE: `??`, an unknown time zone (`""`) of an annotation is kept.
        return utc
          ? "UTC"
          : ((typeof parsable === "string" ? this.zoneOf!(config) : null) ?? settings.z);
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
      // NOTE: `""` for an unknown time zone. Without `Temporal` `zoneIdOf` throws core's
      // `ReferenceError` rather than giving `NaN`, the polyfill is missing. perf, UTC is known
      // without looking it up.
      // NOTE: Never an empty id to `offsetWindowOf`, core's key for a system zone `Temporal` doesn't
      // read, whose windows are one millisecond wide (a walk of transitions would never end).
      const id = timeZone == "UTC" || zoneIdOf(timeZone) ? timeZone : "";

      if (id)
        try {
          // NOTE: A copy, core's windows are cached. Whole milliseconds, as core's epochs.
          return [...offsetWindowOf(Math.trunc(epoch), id)];
        } catch {}

      return [NaN, NaN, NaN];
    },
    // NOTE: A `Map` typed per constructor (`yuga.Handlers`), the cast goes through `unknown`: a `Map` has
    // one value type for every key.
    handlers: <yuga.Handlers>new Map(),
    // NOTE: The hooks stay plain properties (core reads `this.preparse`…), this only assigns one. The
    // previous one is bound, a hook can call `this.parse` and `this.zone`.
    hook(name, wrap) {
      this[name] = wrap(
        <NonNullable<yuga.UtilsMembers[typeof name]> | undefined>this[name]?.bind(this)
      );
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
        // NOTE: RFC 2822 is `yugajs/addons/rfc2822`'s, a string it reads is its answer (`NaN` for one
        // that looks like it and isn't a date). Without it, `Date` reads them as it does any other.
        const rfc = this.rfc?.(parsable);

        if (!isUndefined(rfc)) return rfc;

        const wall = scan(parsable);

        if (wall) return fromWall(wall, timeZone);

        // NOTE: Text with annotations (RFC 9557, ends with `]`), Temporal's `toString`: Temporal
        // reads it, and refuses an offset the time zone doesn't have at that wall clock. What it
        // refuses is left to `parseString` (week dates of `yugajs/addons/iso`).
        if (parsable.charCodeAt(parsable.length - 1) === 93) {
          // NOTE: Outside the `try`: without `Temporal` it throws, it doesn't give an invalid date.
          const { ZonedDateTime } = Temporal;

          try {
            return epochOf(ZonedDateTime.from(parsable), this, config);
          } catch {}
        }

        // NOTE: perf, the same by position for an ISO 8601 string in UTC (`YYYY-MM-DDTHH:mm[:ss[.SSS]]Z`,
        // upper case): no regex and no `Date.parse`.
        const utcWall =
          parsable.charCodeAt(parsable.length - 1) === 90 && parsable.charCodeAt(10) === 84
            ? scan(parsable, parsable.length - 1)
            : undefined;

        if (utcWall) {
          // NOTE: The offset as written (see `yuga.$.offset`).
          this.offset = "Z";

          return fromWall(utcWall, "UTC");
        }

        // NOTE: The offset and the separator are found apart, as one regex (`[t\s].*<offset>$`) is
        // quadratic on long runs of whitespace.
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
        const match = REGEX_ISO.exec(parsable);

        // NOTE: Here and not left to the addons, `Date` would roll it over.
        if (match && isImpossible(match)) return NaN;

        if (local) {
          // NOTE: Local time, or an expanded year at its offset.
          if (match && (!match[8] || parsable.charCodeAt(0) < 48)) {
            return wallOfMatch(match, timeZone, this);
          }
        }

        // NOTE: With a time, a date alone with an offset (`2024-05-15Z`) is not ISO 8601.
        else if (match?.[4]) {
          // NOTE: Made the same in every engine for the ISO 8601 shapes (`YYYY-MM-DDTHH:mm:ss[.SSS]` with `Z` or
          // an offset): Firefox's and WebKit's `Date` reject a lowercase `t` (after the date) or `z`, WebKit's
          // reads a leap second (`23:59:60Z`) as the next minute and rounds a fraction past 3 digits (the
          // others truncate it). perf, checked at their place. Only those shapes are read by `Date`, any other
          // string it reads (`2024-05-15Z`, `May 15, 2024 10:00 +01:00`) differs by engine, the native
          // fallback of Day.js is `yugajs/addons/lenient-parse`'s.
          let input = parsable;

          if (input.charCodeAt(10) === 116 || input.charCodeAt(input.length - 1) === 122) {
            input = input.toUpperCase();
          }
          if (input.charCodeAt(17) === 54) input = input.replace(":60", ":59");
          if (input.charCodeAt(19) === 46 && (input.charCodeAt(23) ^ 48) < 10) {
            input = input.replace(/(:\d\d\.\d{3})\d+/, "$1");
          }
          // NOTE: The offset as written (see `yuga.$.offset`), perf, the text without converting it.
          this.offset = offset?.[0] ?? "Z";

          const epoch = Date.parse(input);

          if (epoch === epoch) return epoch;
        }

        // NOTE: Day.js's loose forms are `yugajs/addons/lenient-parse`'s, read here and not by a hook
        // so a hook of another addon (`iso` reads `202405` as invalid) can't claim them first.
        const lenient = this.lenient?.(parsable, timeZone);

        if (!isUndefined(lenient)) return lenient;

        // NOTE: Strings the regex doesn't read go to `parseString` (`Date` reads some ISO 8601 week and
        // ordinal dates as years). Anything it doesn't read is invalid.
        return this.parseString?.(parsable, config, timeZone) ?? NaN;
      }
      if (isYuga(parsable)) return parsable.$e;
      if (parsable instanceof Temporal.ZonedDateTime || parsable instanceof Temporal.Instant) {
        return epochOf(parsable, this, config);
      }

      // NOTE: Any `Date` (see `isDate`), after the checks the other common inputs take.
      if (isDate(parsable)) return timeOf(parsable);

      // NOTE: The addons' parsables (arrays, plain objects, bigints…) by constructor, so the order
      // they're installed in doesn't matter (the inputs above never get here, they pay nothing).
      // What no handler reads is invalid, not what the engine's `Date` makes of it (`true`, an array
      // or an object with a `toString` are different dates in each engine).
      return (
        this.handlers
          .get(Array.isArray(parsable) ? Array : (<object>parsable).constructor)
          ?.parse?.(config, timeZone) ?? NaN
      );
    },
  };

  return utils;
};
