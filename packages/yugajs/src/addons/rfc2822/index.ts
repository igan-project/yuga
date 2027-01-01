import { defineAddon, type Addon } from "yugajs";
import { daysInMonth, fromWall, offsetMinutes } from "../../internal.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The rfc2822 addon adds no members to the types: the entry is its id, for a `when`.
     */
    export interface AddonKinds<Ids extends string> {
      rfc2822: {};
    }
  }
}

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

/**
 * Reads RFC 2822 dates (`"Tue, 01 Nov 2022 10:00:00 +0200"`, English names whatever the locale).
 * `yugajs/addons/rfc2822`.
 *
 * NOTE: Without it they are read by `Date`, which differs by engine (WebKit doesn't read the zone
 * `Z`, V8 ignores a wrong weekday). With it a wrong weekday or a field out of its range is invalid
 * in every engine.
 */
export const rfc2822: Addon<undefined, "rfc2822"> = defineAddon<undefined, "rfc2822">({
  id: "rfc2822",
  install({ yuga: { $ } }) {
    $.rfc = (parsable) => {
      // NOTE: perf, ISO 8601 has a digit at its fourth character (the year), RFC 2822 a letter or a
      // space (or starts with a space or a comment), or a comment right after the day (an ISO 8601
      // year has no parenthesis): only these are tried.
      if (!(
        (parsable.charCodeAt(3) - 48) >>> 0 > 9 ||
        parsable.charCodeAt(0) < 41 ||
        parsable.charCodeAt(1) === 40 ||
        parsable.charCodeAt(2) === 40
      ))
        return undefined;

      // NOTE: perf, only a string with a comment is copied.
      const rfc = REGEX_RFC.exec(parsable.includes("(") ? uncomment(parsable) : parsable);

      if (!rfc) return undefined;

      const [, day, date, month, year, hour, minute, second = "0", zone, daylight, sign, zh, zm] =
        rfc;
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
          // NOTE: A leap second (`:60`) is `:59`, the same as ISO 8601.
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

      // NOTE: Invalid when a field is out of its range (`31 Feb`, hour `24`, offset `+2400`) or the
      // weekday isn't the date's (as written), the same as Moment.js. The two digits of a time or an
      // offset compare as strings, the weekday is counted from the epoch (January 1, 1970 is a
      // Thursday).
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
        : epoch - offsetMinutes(($.offset = text)) * 6e4;
    };
  },
});
