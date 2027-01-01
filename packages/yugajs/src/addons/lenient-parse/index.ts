import { defineAddon, type Addon } from "yugajs";
import { wallOfMatch } from "../../internal.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The lenientParse addon adds no members to the types: the entry is its id, for a `when`.
     */
    export interface AddonKinds<Ids extends string> {
      lenientParse: {};
    }
  }
}

/**
 * Day.js core's loose `YYYY-MM-DD HH:mm:ss.SSS` regex, separators are optional (`2024/05/15`,
 * `20240515`, `2024-5-5`). Three digits after the year are an ISO 8601 ordinal date, not a month
 * and a date: it doesn't match them (`yugajs/addons/iso` reads them).
 */
const REGEX_PARSE =
  /^([+-]\d{6}|\d{4})(?!-?\d{3}(?!\d))[-/]?(\d{1,2})?[-/]?(\d{0,2})[t\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?[.:]?(\d+)?(Z|[+-]\d\d:?\d\d)?$/i;

/**
 * Reads Day.js's loose strings as wall-clock values: `2024/05/15`, `20240515`, `2024-5-5`, with
 * optional separators, and every other string the way the engine's `Date` does (`"May 15, 2024"`,
 * `"2024/05/15 10:00 +01:00"`), as Day.js falls back to `new Date(string)`.
 * `yugajs/addons/lenient-parse`.
 *
 * NOTE: Text in the shapes core reads follows core's rule: `2026-02-30Z` is invalid. A shape only
 * this addon reads rolls over to March, as in Day.js: `20260230`.
 *
 * NOTE: Without it only ISO 8601 shapes (`2024-05-15`, `2024-05-15T10:20:30.5+02:00`…) are read by
 * core, any other string is invalid, the same in every engine. What `Date` reads differs by engine,
 * so it does with this addon too, for the strings the loose shape doesn't cover (`202405` is May
 * 2024, where V8's `Date` reads the year 202405).
 */
export const lenientParse: Addon<undefined, "lenientParse"> = defineAddon<
  undefined,
  "lenientParse"
>({
  id: "lenientParse",
  install({ yuga: { $ } }) {
    // NOTE: A slot of core, not a hook: it runs before the hooks, so the strings it reads are the
    // same whichever addons are installed, and in whichever order.
    $.lenient = (text, timeZone) => {
      const match = REGEX_PARSE.exec(text);

      // NOTE: Same as Day.js, local time, a field out of range overflows ("2024/05/00") and only the first 3
      // digits of the fraction are read as is ("5" is 5ms), with an offset as ISO 8601 (500ms).
      if (match && (!match[8] || text.charCodeAt(0) < 48)) {
        return match[1] === "-000000" ? NaN : wallOfMatch(match, timeZone, $);
      }

      // NOTE: Strings in UTC or with an offset are read at it (as written, see `yuga.$.offset`) by
      // `Date` before the hooks, as in Day.js (`202411 10:20-08:00` is not ISO 8601's). When `Date`
      // rejects one, the hooks read it.
      if (!/\d/.test(text)) return undefined;

      const offset =
        (text.charCodeAt(text.length - 1) | 32) === 122 ? undefined : /[+-]\d\d:?\d\d$/.exec(text);

      if (offset === null || (offset && text.search(/[t\s]/i) < 0) || text.charCodeAt(0) < 48) {
        return undefined;
      }

      const epoch = Date.parse(text);

      if (epoch === epoch) $.offset = offset?.[0] ?? "Z";

      return epoch === epoch ? epoch : undefined;
    };

    $.hook("parseString", (previous) => (text, config, timeZone) => {
      const epoch = previous?.(text, config, timeZone);

      // NOTE: perf, `Date` reads no date without a digit ("May" and "now" are invalid in every engine),
      // and is slow to reject a string (about 70 ns).
      if (epoch !== undefined || !/\d/.test(text)) return epoch;

      // NOTE: The rest in the engine's own rules, with no offset.
      $.offset = "";

      return Date.parse(text);
    });
  },
});
