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
       * @param withoutSuffix - Drop the "ago" / "in" (`"2 hours"`).
       */
      fromNow(withoutSuffix?: boolean): string;
      /**
       * The time from a date to the instance in words, `yuga("2024-01-01").from("2024-01-03")` is
       * `"2 days ago"`.
       */
      from(date?: yuga.Parsable, withoutSuffix?: boolean): string;
      /**
       * The time from the instance to now in words (`"in 2 hours"` for an instance in the past).
       */
      toNow(withoutSuffix?: boolean): string;
      /**
       * The time from the instance to a date in words, `yuga("2024-01-01").to("2024-01-03")` is
       * `"in 2 days"`.
       */
      to(date?: yuga.Parsable, withoutSuffix?: boolean): string;
    }
  }
}

/**
 * A word of a locale's `relativeTime`, `%d` is the count. A function gets the count,
 * `withoutSuffix`, the key (`"mm"`) and whether it's the future.
 */
export type RelativeTimeFormatter =
  | string
  | ((count: number, withoutSuffix: boolean | undefined, key: string, isFuture: boolean) => string);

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
 * A step of the thresholds, the first one that fits is used. The same as Day.js's.
 */
export interface RelativeTimeThreshold {
  /**
   * The key of the words, `"s"`, `"m"`, `"mm"`, `"h"`, `"hh"`, `"d"`, `"dd"`, `"M"`, `"MM"`, `"y"`
   * or `"yy"`. Singular keys ("a minute") never show their count.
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
 * Day.js's English strings, used by `en` and by locales `Intl` can't build.
 */
const english: RelativeTimeStrings = {
  future: "in %s",
  past: "%s ago",
  s: "a few seconds",
  m: "a minute",
  mm: "%d minutes",
  h: "an hour",
  hh: "%d hours",
  d: "a day",
  dd: "%d days",
  M: "a month",
  MM: "%d months",
  y: "a year",
  yy: "%d years",
};

/**
 * The `Intl` unit of a key's first letter, `"mm"` and `"m"` are minutes, `"M"` and `"MM"` months.
 */
const intlUnits: Record<string, Intl.RelativeTimeFormatUnit> = {
  s: "second",
  m: "minute",
  h: "hour",
  d: "day",
  M: "month",
  y: "year",
};

// NOTE: perf, building `Intl` formatters is slow, they're built on first use and cached.
// NOTE: Bounded by the names of the registered locales (core builds at most 512 out of `Intl`).
const cache: Record<string, Intl.RelativeTimeFormat | Intl.NumberFormat> = Object.create(null);

/**
 * The cached `Intl.RelativeTimeFormat` of a locale, `auto` says "yesterday" and "tomorrow" for a
 * day (`numeric: "auto"`). Throws for a name `Intl` rejects.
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
  withoutSuffix: boolean | undefined
): string => {
  if (strings) {
    const format = <RelativeTimeFormatter>strings[key];

    return typeof format === "string"
      ? format.replace("%d", String(count))
      : format(count, withoutSuffix, key, isFuture);
  }

  const unit = intlUnits[key[0]!]!;
  // NOTE: Singular keys ("a minute") are a count of 1, `"s"` (a few seconds) keeps its count.
  const amount = key.length > 1 || key === "s" ? count : 1;

  if (!withoutSuffix) return rtfOf(name).format(isFuture ? amount : -amount, unit);

  const id = `n ${name} ${unit}`;

  return (<Intl.NumberFormat>(
    (cache[id] ??= new Intl.NumberFormat(name, { style: "unit", unit, unitDisplay: "long" }))
  )).format(amount);
};

/**
 * The strings a locale uses: its own `relativeTime`, Day.js's English for `en`, otherwise
 * `undefined` for `Intl`. A locale `Intl` doesn't know (a custom name) falls back to English.
 */
const stringsOf = (locale: yuga.Locale): RelativeTimeStrings | undefined => {
  if (locale.relativeTime) return locale.relativeTime;
  if (locale.name === "en") return english;

  try {
    rtfOf(locale.name);

    return undefined;
  } catch {
    return english;
  }
};

// NOTE: The options of the installed extension, what `relativeWords` uses without a `config`.
let options: RelativeTimeConfig = {};

/**
 * A difference in words, what `fromNow`, `from`, `toNow` and `to` use (and what a duration's
 * `humanize` can reuse).
 *
 * @param measure - The signed difference in a unit (`"second"`, `"minute"`, `"hour"`, `"day"`,
 *   `"month"`, `"year"`), positive is the future. Fractions are rounded by the thresholds. It is
 *   only called for the units the steps reach.
 * @param localeName - A registered locale (an unknown one is English).
 * @param withoutSuffix - Drop the "ago" / "in".
 * @param config - The thresholds and rounding, the ones `relativeTime` was installed with when
 *   omitted (Day.js's defaults without them).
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
  const strings = stringsOf(locale);
  const used = config ?? options;
  const thresholds = used.thresholds ?? defaultThresholds;
  const round = used.rounding ?? Math.round;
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

  const isFuture = result > 0;
  const words = wordsOf(locale.name, strings, step.l, count, isFuture, withoutSuffix);

  if (withoutSuffix || !strings) return words;

  const wrap = <RelativeTimeWrapper>(isFuture ? strings.future : strings.past);

  return typeof wrap === "function" ? wrap(words) : wrap.replace("%s", words);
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
  withoutSuffix: boolean | undefined
): string => {
  const ms = from.$e - to.$e;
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
    withoutSuffix,
    options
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
 * ("il y a 2 heures") unless they have a `relativeTime` object.
 */
export const relativeTime: yuga.Extension<RelativeTimeConfig | undefined> = (config) => {
  options = config ?? {};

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
