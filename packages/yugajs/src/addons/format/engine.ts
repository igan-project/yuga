import type { yuga } from "yugajs";
import { isoYear, offsetString, pad } from "../../text.js";

type Token = (
  instance: yuga.Yuga,
  locale: yuga.Locale,
  formatter: (instance: yuga.Yuga, template: string, locale: yuga.Locale) => string
) => string | number;

/**
 * The offset of an instance (`+05:30`), the same as Day.js: from `utcOffset()`, rounded to 15
 * minutes.
 */
const offset = (instance: yuga.Yuga, separator: string): string =>
  offsetString(instance.utcOffset(), separator);

/**
 * A short name, sliced off the long one when the locale has none (the same as Day.js).
 */
const short = (
  names: readonly string[] | undefined,
  long: readonly string[],
  index: number,
  length: number
): string => names?.[index] || long[index]?.slice(0, length) || "";

const meridiem = (instance: yuga.Yuga, locale: yuga.Locale, isLowercase: boolean): string => {
  if (locale.meridiem) return locale.meridiem(instance.h, instance.m, isLowercase);

  const period = instance.h < 12 ? "AM" : "PM";

  return isLowercase ? period.toLowerCase() : period;
};

/**
 * Every token and how it formats, Day.js core's plus `Do` and `Q` (Day.js's `advancedFormat`
 * addon). `yugajs/addons/weeks` adds `w`, `ww`, `W` and `WW`.
 */
const baseTokens: Record<string, Token> = {
  // NOTE: The last 2 digits, with the sign of a negative year like Moment.js (`-1` is `-01`, `-100` is
  // `00`), so a year before 0 doesn't read as one after.
  YY: ({ y }) => (y % 100 < 0 ? "-" : "") + isoYear(y).slice(-2),
  YYYY: ({ y }) => isoYear(y),
  M: ({ M }) => M + 1,
  MM: ({ M }) => pad(M + 1),
  MMM: ({ M }, { monthsShort, months }) => short(monthsShort, months, M, 3),
  MMMM: ({ M }, { months }) => months[M] ?? "",
  // NOTE: Day.js's `en` wraps ordinals in brackets for a second formatting pass.
  Do: ({ D }, locale) => String(locale.ordinal(D)).replace(/^\[|]$/g, ""),
  d: ({ d }) => d,
  dd: ({ d }, { weekdaysMin, weekdays }) => short(weekdaysMin, weekdays, d, 2),
  ddd: ({ d }, { weekdaysShort, weekdays }) => short(weekdaysShort, weekdays, d, 3),
  dddd: ({ d }, { weekdays }) => weekdays[d] ?? "",
  h: ({ h }) => h % 12 || 12,
  hh: ({ h }) => pad(h % 12 || 12),
  a: (instance, locale) => meridiem(instance, locale, true),
  A: (instance, locale) => meridiem(instance, locale, false),
  SSS: ({ ms }) => pad(ms, 3),
  // NOTE: The first 4 to 9 digits of the fraction of the second, the rest dropped (as Day.js's and
  // Luxon's).
  ...Object.fromEntries(
    [4, 5, 6, 7, 8, 9].map((digits): [string, Token] => [
      "S".repeat(digits),
      ({ ms, $n }) => (pad(ms, 3) + pad($n || 0, 6)).slice(0, digits),
    ])
  ),
  Z: (instance) => offset(instance, ":"),
  ZZ: (instance) => offset(instance, ""),
  Q: ({ q }) => q,
};

// NOTE: The plain and zero padded numbers.
for (const [token, value] of [
  ["D", ({ D }) => D],
  ["H", ({ h }) => h],
  ["m", ({ m }) => m],
  ["s", ({ s }) => s],
] as const satisfies [string, (instance: yuga.Yuga) => number][]) {
  baseTokens[token] = value;
  baseTokens[token + token] = (instance) => pad(value(instance));
}

/**
 * The month names of templates with a day before the month (`"D MMMM"`, `"Do [de] MMMM"`): the
 * names used in a date where the locale has them (Russian's genitive "15 мая", `$months` of
 * `yuga.Locale`).
 *
 * NOTE: Day.js's (and Moment.js's) `MONTHS_IN_FORMAT` of its `ru` and `uk` locale files, with an
 * optional `.` or `,` before the space after the day (Czech's "15. května"); `DD.MMM` has no space
 * and keeps the standalone names, as in Day.js. Tested against the whole template, so every month
 * name of a template uses the same form.
 */
const MONTHS_IN_FORMAT = /D[oD]?(\[[^[\]]*]|[.,]?\s)+MMMM?/;

/**
 * `MMM` and `MMMM` of templates with a day before the month (see `MONTHS_IN_FORMAT`), the
 * standalone names when the locale has no others.
 */
const baseInDate: Record<string, Token> = {
  MMM: ({ M }, locale) =>
    locale.$monthsShort?.[M] ?? short(locale.monthsShort, locale.months, M, 3),
  MMMM: ({ M }, locale) => (locale.$months ?? locale.months)[M] ?? "",
};

/**
 * Day.js's `REGEX_FORMAT` and the extra tokens: brackets, then every token, longer tokens before
 * shorter ones that share their prefix. The capturing group makes `split` keep the tokens at the
 * odd indexes.
 *
 * NOTE: Names are escaped, a token can be any text (`+`, `(`, `.`).
 */
const tokenRegex = (names: string[]): RegExp =>
  new RegExp(
    `(\\[[^\\]]{1,256}]|${names
      .toSorted((a, b) => b.length - a.length)
      .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})`
  );

/**
 * A formatter with its own tokens and compiled templates: every factory has one, so a token added
 * in one (see `yuga.$.formatToken`) is no other's.
 */
export const createFormat = (): {
  format: (instance: yuga.Yuga, template: string, locale: yuga.Locale) => string;
  formatToken: (token: string, formatter: Token, isInDate?: boolean) => Token | null;
} => {
  const tokens = { ...baseTokens };
  const inDate = { ...baseInDate };
  let REGEX_FORMAT = tokenRegex(Object.keys(tokens));

  /**
   * Compiled templates: literal text, and the tokens' formatters. The prototype is `null` so
   * templates such as "constructor" are safe to use.
   */
  let templates: Record<string, (string | Token)[]> = Object.create(null);

  /**
   * How many templates are compiled, at most 1000: an application that formats with templates
   * without end (`"[order 123] HH:mm"`) would otherwise keep every one of them.
   */
  let compiled = 0;

  /**
   * Adds (or replaces) a format token, see `yuga.$.formatToken`, and returns the one it replaced
   * (`null` for none). Templates compiled before it are dropped, they may have read the token as
   * literal text. An empty name (it would match everywhere) adds nothing.
   */
  const formatToken = (token: string, formatter: Token, isInDate?: boolean): Token | null => {
    if (!token) return null;

    // NOTE: The regex is built before the token is stored, a name that can't be compiled (too long
    // for a regex) leaves the tokens as they were (a replaced token is in the alternation twice, the
    // same match).
    try {
      const next = tokenRegex([...Object.keys(tokens), ...Object.keys(inDate), token]);

      // NOTE: V8 compiles a regex on its first use, so a name too long for it (32,767 characters)
      // only throws here, not in the constructor.
      next.test("");
      REGEX_FORMAT = next;
    } catch {
      return null;
    }

    const map = isInDate ? inDate : tokens;
    const previous = Object.hasOwn(map, token) ? map[token]! : null;

    map[token] = formatter;
    templates = Object.create(null);
    compiled = 0;

    return previous;
  };

  /**
   * Splits a template into literal text and the tokens' formatters, and caches them.
   *
   * NOTE: perf, a function of its own so `format` doesn't capture `template` in a closure.
   *
   * NOTE: When the cache is full every template is dropped, the ones still in use are compiled
   * again (the same as `offsetWindows`). Counted here, a cached template costs `format` nothing
   * more.
   */
  const compile = (template: string): (string | Token)[] => {
    const isInDate = MONTHS_IN_FORMAT.test(template);

    if (++compiled > 1000) {
      templates = Object.create(null);
      compiled = 1;
    }

    return (templates[template] = template
      .split(REGEX_FORMAT)
      .map((part, index) =>
        index % 2
          ? (isInDate && inDate[part]) || tokens[part] || inDate[part] || part.slice(1, -1)
          : part
      ));
  };

  /**
   * Formats an instance with a template in a locale, Day.js's `format` (see `Yuga#format`).
   *
   * NOTE: Templates are compiled once and cached (see `compile`).
   */
  const format = (instance: yuga.Yuga, template: string, locale: yuga.Locale): string => {
    if (!instance.$v) return locale.invalidDate || "Invalid Date";

    // NOTE: perf, the default templates (see `Yuga#format`) skip the token loop.
    if (template === "YYYY-MM-DDTHH:mm:ssZ" || template === "YYYY-MM-DDTHH:mm:ss[Z]") {
      const { y, M, D, h, m, s } = instance;

      return `${isoYear(y)}-${pad(M + 1)}-${pad(D)}T${pad(h)}:${pad(m)}:${pad(s)}${template[19] === "Z" ? offset(instance, ":") : "Z"}`;
    }

    const parts = templates[template] ?? compile(template);
    let result = "";

    for (const part of parts)
      result += typeof part === "string" ? part : part(instance, locale, format);

    return result;
  };

  return { format, formatToken };
};
