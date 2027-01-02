import { defineAddon, type yuga, type Addon } from "yugajs";
import { diff } from "yugajs/addons/diff";
import type { PlainMarks } from "../../shared/plain-marks.js";
import { getPlainRelative } from "../../shared/plain-marks.js";
import {
  configureWords,
  defaultThresholds,
  relativeWords,
  unitWords,
  wordsOptions,
  type RelativeTimeConfig,
  type RelativeTimeOptions,
  type RelativeTimeStrings,
} from "../../shared/relative-words.js";
import { intlTag } from "../locales/intl-name.js";
import { en } from "../locales/registry.js";
import { dayWord, intlNameOf, rtfOf } from "../../shared/rtf.js";

export type {
  RelativeTimeConfig,
  RelativeTimeFormatter,
  RelativeTimeNumeric,
  RelativeTimeOptions,
  RelativeTimeStrings,
  RelativeTimeThreshold,
  RelativeTimeWrapper,
} from "../../shared/relative-words.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the relativeTime addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      relativeTime: {
        Requires: Id;
        Locale: {
          /**
           * The strings of relative time (`fromNow`, `from`, `toNow`, `to`), the same shape as
           * Day.js's `relativeTime`. Locales without it use `Intl` (`en` has Day.js's English
           * ones).
           */
          relativeTime?: RelativeTimeStrings;
        };
        Yuga: {
          /**
           * The time from now to the instance in words (`"2 hours ago"`, `"in a day"`), Day.js's
           * `relativeTime` addon. Past is "ago", future is "in".
           *
           * @param withoutSuffix - Drop the "ago" / "in" (`"2 hours"`), or the options.
           */
          fromNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
          /**
           * The time from a date to the instance in words, `yuga("2024-01-01").from("2024-01-03")`
           * is `"2 days ago"`.
           */
          from(date?: yuga.Parsable<Ids>, withoutSuffix?: boolean | RelativeTimeOptions): string;
          /**
           * The time from the instance to now in words (`"in 2 hours"` for an instance in the
           * past).
           */
          toNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
          /**
           * The time from the instance to a date in words, `yuga("2024-01-01").to("2024-01-03")` is
           * `"in 2 days"`.
           */
          to(date?: yuga.Parsable<Ids>, withoutSuffix?: boolean | RelativeTimeOptions): string;
        };
      };
    }
  }
}

/**
 * The words from `from` to `to`, the difference is `from - to`. It is measured once and shared by
 * the steps: seconds, minutes and hours come off the milliseconds, years off the months.
 *
 * NOTE: perf, a full `diff` per step is slow. Days and any other unit use `diff` (DST aware).
 */
const wordsOf = (
  from: yuga.Yuga,
  to: yuga.Yuga,
  locale: yuga.Locale | undefined,
  withoutSuffix: boolean | RelativeTimeOptions | undefined,
  options: RelativeTimeConfig
): string => {
  // NOTE: Within one millisecond the nanoseconds tell the past from the future.
  const gap = from.$e - to.$e;
  // NOTE: An instance of an older copy of the library has no `$n`.
  const ms = gap === 0 ? ((from.$n || 0) - (to.$n || 0)) / 1e6 : gap;
  const between = (unit: yuga.Unit) => (<yuga.Yuga<"diff">>from).diff(to, unit, true);
  const settings = typeof withoutSuffix === "object" && withoutSuffix ? withoutSuffix : undefined;
  let months: number | undefined;

  let config: (RelativeTimeOptions & RelativeTimeConfig) | undefined = settings;

  // NOTE: Between plain dates (two midnights in UTC), see `PlainMarks`.
  // NOTE: A plain value is of the plain addon, which has set this.
  const date =
    (<PlainMarks>(<object>from)).$date || (<PlainMarks>(<object>to)).$date
      ? getPlainRelative()
      : undefined;

  if (date) {
    const words = date.words(
      ms / 864e5,
      locale ?? en,
      settings ? settings.withoutSuffix : <boolean | undefined>withoutSuffix,
      settings?.numeric ?? options.numeric,
      [unitWords, rtfOf, intlNameOf, intlTag, dayWord]
    );

    if (words !== undefined) return words;

    config = { ...settings, thresholds: date.steps(options.thresholds ?? defaultThresholds) };
    // NOTE: For thresholds the locale can't write.
    options = { ...options, thresholds: date.steps(defaultThresholds) };
  }

  return relativeWords(
    (unit) =>
      unit === "second"
        ? ms / 1e3
        : unit === "minute"
          ? ms / 6e4
          : unit === "hour"
            ? ms / 36e5
            : unit === "month"
              ? (months ??= between("month"))
              : unit === "year"
                ? (months ??= between("month")) / 12
                : between(unit),
    locale,
    settings ? settings.withoutSuffix : <boolean | undefined>withoutSuffix,
    config,
    options
  );
};

type Id = "relativeTime" | "diff";

/**
 * Relative time, Day.js's `relativeTime` plugin: `fromNow`, `from`, `toNow` and `to`.
 *
 * ```ts
 * const thresholds = [{ l: "s", r: 44, d: "second" as const }];
 * const rounding = Math.floor;
 * yuga.with([relativeTime, { thresholds, rounding }]);
 * ```
 *
 * NOTE: `en` is Day.js's English ("a few seconds ago"), other locales use `Intl.RelativeTimeFormat`
 * ("il y a 2 heures") unless they have a `relativeTime` object. `numeric` picks words or counts in
 * every locale (`"a minute ago"`, `"1 minute ago"` or `"minutes ago"`).
 */
export const relativeTime: Addon<RelativeTimeConfig | undefined, "relativeTime" | "diff"> =
  defineAddon<RelativeTimeConfig | undefined, Id>({
    id: "relativeTime",
    requires: [diff],
    install({ config, Class, yuga: factory }) {
      configureWords(factory, config);

      // NOTE: Now in the instance's zone, locale and chronology, so its month difference needs no
      // conversion.
      const now = (instance: yuga.Yuga): yuga.Yuga =>
        Class.create(Date.now(), instance.$z, instance.$l, instance.$k);
      // NOTE: The locale of the instance in this factory (its packs), English when the factory has
      // no locales addon.
      const localeOf = (instance: yuga.Yuga): yuga.Locale | undefined =>
        (<{ localeOf?: (that: yuga.Yuga) => yuga.Locale }>factory.$).localeOf?.(instance);
      const prototype = <yuga.Mutable<"relativeTime">>Class.prototype;
      prototype.fromNow = function (withoutSuffix) {
        return wordsOf(this, now(this), localeOf(this), withoutSuffix, wordsOptions(factory));
      };
      prototype.from = function (date, withoutSuffix) {
        return wordsOf(
          this,
          <yuga.Yuga>factory(date),
          localeOf(this),
          withoutSuffix,
          wordsOptions(factory)
        );
      };
      prototype.toNow = function (withoutSuffix) {
        return wordsOf(now(this), this, localeOf(this), withoutSuffix, wordsOptions(factory));
      };
      prototype.to = function (date, withoutSuffix) {
        return wordsOf(
          <yuga.Yuga>factory(date),
          this,
          localeOf(this),
          withoutSuffix,
          wordsOptions(factory)
        );
      };
    },
  });
