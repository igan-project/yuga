import { Yuga, yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Locale {
      /**
       * The strings of relative time (`fromNow`, `from`, `toNow`, `to`), the same shape as Day.js's
       * `relativeTime`. Locales without it use `Intl` (`en` has Day.js's English ones).
       */
      relativeTime?: RelativeTimeStrings;
    }

    export interface Yuga {
      /**
       * The time from now to the instance in words (`"2 hours ago"`, `"in a day"`), Day.js's
       * `relativeTime` plugin. Past is "ago", future is "in".
       *
       * @param withoutSuffix - Drop the "ago" / "in" (`"2 hours"`), or the options.
       */
      fromNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
      /**
       * The time from a date to the instance in words, `yuga("2024-01-01").from("2024-01-03")` is
       * `"2 days ago"`.
       */
      from(date?: yuga.Parsable, withoutSuffix?: boolean | RelativeTimeOptions): string;
      /**
       * The time from the instance to now in words (`"in 2 hours"` for an instance in the past).
       */
      toNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
      /**
       * The time from the instance to a date in words, `yuga("2024-01-01").to("2024-01-03")` is
       * `"in 2 days"`.
       */
      to(date?: yuga.Parsable, withoutSuffix?: boolean | RelativeTimeOptions): string;
    }
  }
}

/**
 * A word of a locale's `relativeTime`, `%d` is the count. A function gets the count,
 * `withoutSuffix`, the key (`"mm"`), whether it's the future and the `numeric` asked for (`"never"`
 * is words without the count).
 */
export type RelativeTimeFormatter =
  | string
  | ((
      count: number,
      withoutSuffix: boolean | undefined,
      key: string,
      isFuture: boolean,
      numeric: RelativeTimeNumeric | undefined
    ) => string);

/**
 * What `future` and `past` wrap the words with, `%s` is the words (`"in %s"`). A function gets the
 * finished words (`"2 hours"`), the same as Day.js.
 */
export type RelativeTimeWrapper = string | ((words: string) => string);

/**
 * A locale's `relativeTime`, Day.js's object: `future` and `past` wrap the words, the other keys
 * are the words (`s` seconds, `m` a minute, `mm` minutes, `h`, `hh`, `d`, `dd`, `M`, `MM`, `y`,
 * `yy`).
 */
export interface RelativeTimeStrings {
  future: RelativeTimeWrapper;
  past: RelativeTimeWrapper;
  s?: RelativeTimeFormatter;
  m?: RelativeTimeFormatter;
  mm?: RelativeTimeFormatter;
  h?: RelativeTimeFormatter;
  hh?: RelativeTimeFormatter;
  d?: RelativeTimeFormatter;
  dd?: RelativeTimeFormatter;
  M?: RelativeTimeFormatter;
  MM?: RelativeTimeFormatter;
  y?: RelativeTimeFormatter;
  yy?: RelativeTimeFormatter;
  [key: string]: RelativeTimeFormatter | RelativeTimeWrapper | undefined;
}

/**
 * Whether the words show a count, `Intl.RelativeTimeFormat`'s `numeric` with `"never"`:
 *
 * - `"auto"`: words for a single unit, `"a minute ago"` and `"a day ago"` in `en` (Day.js's),
 *   `"yesterday"` and `"last month"` from `Intl` (which only has words for a day, a month, a year
 *   and "now": other units stay counts, `"il y a 1 minute"`, and so does the text without the
 *   suffix).
 * - `"always"`: counts, `"1 minute ago"`, `"1 day ago"`. A locale with its own `relativeTime` gets
 *   the plural key with a count of 1 (`"mm"` for `"m"`, `"ss"` for `"s"`), its singular key when it
 *   has none.
 * - `"never"`: no counts, `"auto"`'s words for a single unit and the unit alone for more, `"minutes
 *   ago"`, `"in days"`. A locale's own strings drop their `%d` (`"%d mins"` is `"mins"`), a
 *   function gets `"never"` and words it itself. `Intl` can't name a unit without its count:
 *   locales built from it are `"auto"`.
 *
 * Omitted, the locale's own: words for `en` and locales with a `relativeTime` object, counts from
 * `Intl` for the others.
 */
export type RelativeTimeNumeric = "auto" | "always" | "never";

/**
 * The options of `fromNow`, `from`, `toNow` and `to`.
 */
export interface RelativeTimeOptions {
  /**
   * Drop the "ago" / "in" (`"2 hours"`).
   */
  withoutSuffix?: boolean;
  /**
   * Words or counts (`"a minute ago"`, `"1 minute ago"` or `"minutes ago"`), the one `relativeTime`
   * was installed with when omitted (see `RelativeTimeNumeric`).
   */
  numeric?: RelativeTimeNumeric;
}

/**
 * A step of the thresholds, the first one that fits is used. The same as Day.js's.
 */
export interface RelativeTimeThreshold {
  /**
   * The key of the words, `"s"`, `"m"`, `"mm"`, `"h"`, `"hh"`, `"d"`, `"dd"`, `"w"`, `"ww"`, `"M"`,
   * `"MM"`, `"y"` or `"yy"`, or any other the locale's `relativeTime` has. Singular keys ("a
   * minute") never show their count. A key the locale has no words for makes every step the default
   * ones.
   */
  l: string;
  /**
   * The largest rounded count the step fits, the last step has none.
   */
  r?: number;
  /**
   * The unit the count is measured in, the following steps without one reuse it.
   */
  d?: yuga.Unit;
}

export interface RelativeTimeConfig {
  /**
   * The steps, Day.js's defaults: 44 seconds, 89 seconds, 44 minutes, 89 minutes, 21 hours, 35
   * hours, 25 days, 45 days, 10 months and 17 months.
   */
  thresholds?: readonly RelativeTimeThreshold[];
  /**
   * Rounds the count of a step, `Math.round` by default.
   */
  rounding?: (value: number) => number;
  /**
   * Words or counts (`"a minute ago"`, `"1 minute ago"` or `"minutes ago"`), the locale's own by
   * default (see `RelativeTimeNumeric`).
   */
  numeric?: RelativeTimeNumeric;
}

const defaultThresholds: readonly RelativeTimeThreshold[] = [
  { l: "s", r: 44, d: "second" },
  { l: "m", r: 89 },
  { l: "mm", r: 44, d: "minute" },
  { l: "h", r: 89 },
  { l: "hh", r: 21, d: "hour" },
  { l: "d", r: 35 },
  { l: "dd", r: 25, d: "day" },
  { l: "M", r: 45 },
  { l: "MM", r: 10, d: "month" },
  { l: "y", r: 17 },
  { l: "yy", d: "year" },
];

/**
 * A count of an English unit, `"1 minute"` and `"2 minutes"`, `"minutes"` for `"never"`.
 */
const counted =
  (unit: string): RelativeTimeFormatter =>
  (count, _withoutSuffix, _key, _isFuture, numeric) =>
    numeric === "never" ? `${unit}s` : `${count} ${unit}${count === 1 ? "" : "s"}`;

/**
 * Day.js's English strings, used by `en` and by locales `Intl` can't build. The counts are words
 * for 1 (`"1 minute"`), what `numeric: "always"` and `humanize({ round: false })` give, and the
 * unit alone for `"never"` (`"minutes"`).
 */
const english: RelativeTimeStrings = {
  future: "in %s",
  past: "%s ago",
  s: "a few seconds",
  ss: counted("second"),
  m: "a minute",
  mm: counted("minute"),
  h: "an hour",
  hh: counted("hour"),
  d: "a day",
  dd: counted("day"),
  M: "a month",
  MM: counted("month"),
  y: "a year",
  yy: counted("year"),
};

/**
 * The `Intl` unit of a key's first letter, `"mm"` and `"m"` are minutes, `"M"` and `"MM"` months,
 * `"w"` and `"ww"` weeks.
 */
const intlUnits: Record<string, Intl.RelativeTimeFormatUnit> = {
  s: "second",
  m: "minute",
  h: "hour",
  d: "day",
  w: "week",
  M: "month",
  y: "year",
};

// NOTE: perf, building `Intl` formatters is slow, they're built on first use and cached.
// NOTE: Bounded by the names of the registered locales (core builds at most 512 out of `Intl`).
const cache: Record<string, Intl.RelativeTimeFormat | Intl.NumberFormat | string> =
  Object.create(null);

/**
 * A locale name without its calendar (`-u-ca-…`), not in the private use part (`-x-`, its `-u-ca`
 * isn't an extension). A `-u` left without keys (at the end or before another singleton) goes too,
 * `Intl` rejects it.
 */
const withoutCalendar = (name: string): string => {
  const at = (name + "-x-").search(/-x-/i);

  return (
    name
      .slice(0, at)
      .replace(/(-u(?:-[\da-z]{2,8})*?)-ca(?:-[\da-z]{3,8})+/i, "$1")
      .replace(/-u(?=$|-[\da-z]-)/i, "") + name.slice(at)
  );
};

/**
 * The name `Intl.RelativeTimeFormat` writes a locale's words in, cached (`yuga.$.intlName`): `"en"`
 * for a locale it has no data for. Without the calendar of the name (`"en-u-ca-hebrew"` is `"en"`),
 * the words are the same in every calendar.
 *
 * NOTE: perf, `supportedLocalesOf` takes about 700 ns.
 */
export const intlNameOf = (name: string): string =>
  // NOTE: A locale registered without a name (or with one that isn't a string) is English.
  typeof name === "string"
    ? <string>(
        (cache[`i ${name}`] ??= yuga.$.intlName(withoutCalendar(name), Intl.RelativeTimeFormat))
      )
    : "en";

/**
 * The cached `Intl.RelativeTimeFormat` of a locale, `auto` says "yesterday" and "tomorrow" for a
 * day (`numeric: "auto"`). Throws for a name `Intl` rejects, see `intlNameOf`.
 */
export const rtfOf = (name: string, auto?: boolean): Intl.RelativeTimeFormat =>
  <Intl.RelativeTimeFormat>(
    (cache[`r${auto ? "a" : ""} ${name}`] ??= new Intl.RelativeTimeFormat(
      name,
      auto ? { numeric: "auto" } : undefined
    ))
  );

/**
 * The words of a count and key without the "ago" / "in", from `Intl` or the locale's own strings.
 *
 * NOTE: `Intl.RelativeTimeFormat` puts the unit inside the literal text of its parts, it can't be
 * cut out, `withoutSuffix` uses `Intl.NumberFormat`'s long unit instead ("2 heures").
 */
const wordsOf = (
  name: string,
  strings: RelativeTimeStrings | undefined,
  key: string,
  count: number,
  isFuture: boolean,
  withoutSuffix: boolean | undefined,
  numeric: RelativeTimeNumeric | undefined
): string => {
  // NOTE: Singular keys ("a minute") are a count of 1, `"s"` (a few seconds) keeps its count.
  const amount = key.length > 1 || key === "s" ? count : 1;

  if (strings) {
    if (numeric === "always" && key.length === 1 && strings[key + key]) {
      key += key;
      count = amount;
    }

    // NOTE: A plural key the locale doesn't have (`"ss"`) is its singular one, a key it has neither
    // of is English's.
    const format = <RelativeTimeFormatter>(
      (strings[key] ?? strings[key[0]!] ?? english[key] ?? english[key[0]!])
    );

    if (typeof format === "function") return format(count, withoutSuffix, key, isFuture, numeric);

    return numeric === "never"
      ? String(format)
          .replace(/(?<!\s)\s*%d\s*/, " ")
          .trim()
      : String(format).replace("%d", String(count));
  }

  const unit = intlUnits[key[0]!]!;

  if (!withoutSuffix) {
    return rtfOf(name, !!numeric && numeric !== "always").format(isFuture ? amount : -amount, unit);
  }

  const id = `n ${name} ${unit}`;

  return (<Intl.NumberFormat>(
    (cache[id] ??= new Intl.NumberFormat(name, { style: "unit", unit, unitDisplay: "long" }))
  )).format(amount);
};

/**
 * The strings a locale uses: its own `relativeTime`, Day.js's English for `en`, otherwise
 * `undefined` for `Intl`. A locale `Intl` has no data for (a custom name) falls back to English
 * (`yuga.$.intlName`).
 */
const stringsOf = (locale: yuga.Locale): RelativeTimeStrings | undefined =>
  locale.relativeTime ?? (intlNameOf(locale.name) === "en" ? english : undefined);

// NOTE: The options of the installed extension, what `relativeWords` uses for what `config` omits.
let options: RelativeTimeConfig = {};

/**
 * Whether a locale has words for a key: its strings (or English's) when it has them, otherwise
 * `Intl`'s units.
 */
const writes = (locale: yuga.Locale, key: string): boolean => {
  const strings = stringsOf(locale);

  return strings
    ? (strings[key] ?? strings[key[0]!] ?? english[key] ?? english[key[0]!]) != null
    : !!intlUnits[key[0]!];
};

/**
 * Thresholds when they are ones: a list of steps, each with a key of the words (`"mm"`) the locale
 * has (any string without a locale). `undefined` for anything else (`{}`, a step `{ l: "x" }`), the
 * defaults are used instead. A step's unit is `diff`'s, an unknown one makes the words invalid.
 */
const thresholdsOf = (
  thresholds: unknown,
  locale?: yuga.Locale
): readonly RelativeTimeThreshold[] | undefined =>
  Array.isArray(thresholds) &&
  thresholds.length &&
  thresholds.every(
    (step: RelativeTimeThreshold | null) =>
      typeof step?.l === "string" && (!locale || writes(locale, step.l))
  )
    ? thresholds
    : undefined;

/**
 * The words of a key and count with the "ago" / "in", what `relativeWords` ends with.
 */
const phrase = (
  locale: yuga.Locale,
  key: string,
  count: number,
  isFuture: boolean,
  withoutSuffix: boolean | undefined,
  numeric: RelativeTimeNumeric | undefined
): string => {
  // NOTE: A count `Intl` can't format (an infinite duration, a rounding that isn't finite) is the
  // locale's invalid text, the same as `NaN`.
  if (!Number.isFinite(count)) return locale.invalidDate ?? "Invalid Date";

  const strings = stringsOf(locale);
  const words = wordsOf(
    intlNameOf(locale.name),
    strings,
    key,
    count,
    isFuture,
    withoutSuffix,
    numeric
  );

  if (withoutSuffix || !strings) return words;

  const wrap = <RelativeTimeWrapper | undefined>(isFuture ? strings.future : strings.past);

  return typeof wrap === "function" ? wrap(words) : String(wrap ?? "%s").replace("%s", words);
};

/**
 * The words of an exact count of a key, without the thresholds (`"45 minutes"`), what a duration's
 * `humanize({ round: false })` uses.
 *
 * @param key - The key of the words, `"s"`, `"m"`, `"mm"`, `"ss"` and so on. Singular keys ("a
 *   minute") never show their count, unless `numeric` is `"always"`.
 * @param count - The count, positive.
 * @param isFuture - "in" rather than "ago".
 * @param localeName - A registered locale (an unknown one is English).
 * @param withoutSuffix - Drop the "ago" / "in".
 * @param numeric - Words or counts for a single unit, the installed one when omitted.
 */
export const unitWords = (
  key: string,
  count: number,
  isFuture: boolean,
  localeName: string,
  withoutSuffix?: boolean,
  numeric?: RelativeTimeNumeric
): string =>
  phrase(
    yuga.locales[localeName] ?? yuga.en,
    key,
    count,
    isFuture,
    withoutSuffix,
    numeric ?? options.numeric
  );

/**
 * A difference in words, what `fromNow`, `from`, `toNow` and `to` use (and what a duration's
 * `humanize` can reuse).
 *
 * @param measure - The signed difference in a unit (`"second"`, `"minute"`, `"hour"`, `"day"`,
 *   `"month"`, `"year"`), positive is the future. Fractions are rounded by the thresholds. It is
 *   only called for the units the steps reach.
 * @param localeName - A registered locale (an unknown one is English).
 * @param withoutSuffix - Drop the "ago" / "in".
 * @param config - The thresholds, rounding and `numeric`, each the one `relativeTime` was installed
 *   with when omitted (Day.js's defaults without them).
 * @returns The words, or the locale's `invalidDate` when the difference is `NaN`. NOTE: The same as
 *   Day.js's `fromToBase`, including a step without a unit reusing the previous count, and a count
 *   of 1 or less using the previous step ("1 minute" is "a minute").
 */
export const relativeWords = (
  measure: (unit: yuga.Unit) => number,
  localeName: string,
  withoutSuffix?: boolean,
  config?: RelativeTimeConfig
): string => {
  const locale = yuga.locales[localeName] ?? yuga.en;
  const thresholds =
    thresholdsOf(config?.thresholds, locale) ??
    thresholdsOf(options.thresholds, locale) ??
    defaultThresholds;
  const rounding = config?.rounding;
  const round = typeof rounding === "function" ? rounding : (options.rounding ?? Math.round);
  let result = 0;
  let step = thresholds[0]!;
  let count = 0;

  for (let index = 0; index < thresholds.length; index++) {
    step = thresholds[index]!;

    if (step.d) {
      result = measure(step.d);

      // NOTE: Day.js would end with "NaN years ago", invalid is the locale's text like `format`.
      if (result !== result) return locale.invalidDate ?? "Invalid Date";
    }

    count = round(Math.abs(result));

    if (count <= step.r! || !step.r) {
      if (count <= 1 && index > 0) step = thresholds[index - 1]!;

      break;
    }
  }

  return phrase(
    locale,
    step.l,
    count,
    result > 0,
    withoutSuffix,
    config?.numeric ?? options.numeric
  );
};

/**
 * The words from `from` to `to`, the difference is `from - to`. It is measured once and shared by
 * the steps: seconds, minutes and hours come off the milliseconds, years off the months.
 *
 * NOTE: perf, a full `diff` per step is slow. Days and any other unit use `diff` (DST aware).
 */
const wordsBetween = (
  from: yuga.Yuga,
  to: yuga.Yuga,
  locale: string,
  withoutSuffix: boolean | RelativeTimeOptions | undefined
): string => {
  const ms = from.$e - to.$e;
  const settings = typeof withoutSuffix === "object" && withoutSuffix ? withoutSuffix : undefined;
  let months: number | undefined;

  return relativeWords(
    (unit) =>
      unit === "second"
        ? ms / 1e3
        : unit === "minute"
          ? ms / 6e4
          : unit === "hour"
            ? ms / 36e5
            : unit === "month"
              ? (months ??= from.diff(to, "month", true))
              : unit === "year"
                ? (months ??= from.diff(to, "month", true)) / 12
                : from.diff(to, unit, true),
    locale,
    settings ? settings.withoutSuffix : <boolean | undefined>withoutSuffix,
    settings
  );
};

// NOTE: Now in the instance's zone and locale, so its month difference needs no conversion.
const now = (instance: yuga.Yuga): yuga.Yuga => Yuga.create(Date.now(), instance.$z, instance.$l);

/**
 * Relative time, Day.js's `relativeTime` plugin: `fromNow`, `from`, `toNow` and `to`.
 *
 * ```ts
 * yuga.extend(relativeTime, { thresholds, rounding });
 * ```
 *
 * NOTE: `en` is Day.js's English ("a few seconds ago"), other locales use `Intl.RelativeTimeFormat`
 * ("il y a 2 heures") unless they have a `relativeTime` object. `numeric` picks words or counts in
 * every locale (`"a minute ago"`, `"1 minute ago"` or `"minutes ago"`).
 */
export const relativeTime: yuga.Extension<RelativeTimeConfig | undefined> = (config) => {
  const rounding = config?.rounding;

  // NOTE: Thresholds and a rounding that aren't ones (`{}`, a step with an unknown key) are the
  // defaults.
  options = {
    thresholds: thresholdsOf(config?.thresholds),
    rounding: typeof rounding === "function" ? rounding : undefined,
    numeric: config?.numeric,
  };

  const prototype = <yuga.Mutable>Yuga.prototype;
  prototype.fromNow = function (withoutSuffix) {
    return wordsBetween(this, now(this), this.$l, withoutSuffix);
  };
  prototype.from = function (date, withoutSuffix) {
    return wordsBetween(this, yuga(date), this.$l, withoutSuffix);
  };
  prototype.toNow = function (withoutSuffix) {
    return wordsBetween(now(this), this, this.$l, withoutSuffix);
  };
  prototype.to = function (date, withoutSuffix) {
    return wordsBetween(yuga(date), this, this.$l, withoutSuffix);
  };
};
