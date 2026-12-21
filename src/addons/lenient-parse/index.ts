import { defineAddon, type Addon } from "yugajs";
import { wallOfMatch } from "../../internal.js";

/**
 * Day.js core's loose `YYYY-MM-DD HH:mm:ss.SSS` regex, separators are optional (`2024/05/15`,
 * `20240515`, `2024-5-5`). Three digits after the year are an ISO 8601 ordinal date, not a month
 * and a date: it doesn't match them (`yugajs/addons/iso` reads them).
 */
const REGEX_PARSE =
  /^([+-]\d{6}|\d{4})(?!-?\d{3}(?!\d))[-/]?(\d{1,2})?[-/]?(\d{0,2})[t\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?[.:]?(\d+)?(Z|[+-]\d\d:?\d\d)?$/i;

/**
 * Reads Day.js's loose strings as wall-clock values: `2024/05/15`, `20240515`, `2024-5-5`, with
 * optional separators. `yugajs/addons/lenient-parse`.
 *
 * NOTE: Without it only ISO 8601 shapes (`2024-05-15`, `2024-05-15T10:20:30.5+02:00`…) are read by
 * core, `20240515` is invalid and the other forms are left to `Date`, which differs by engine.
 */
export const lenientParse: Addon<undefined, "lenientParse"> = defineAddon<
  undefined,
  "lenientParse"
>((_, __, { $ }) => {
  $.hook("parseString", (previous) => (text, config, timeZone) => {
    const match = REGEX_PARSE.exec(text);

    // NOTE: Same as Day.js, local time, "00" is a valid (overflowing) date and only the first 3
    // digits of the fraction are read as is ("5" is 5ms), with an offset as ISO 8601 (500ms).
    return match && (!match[8] || text.charCodeAt(0) < 48)
      ? wallOfMatch(match, timeZone, $)
      : previous?.(text, config, timeZone);
  });
});
