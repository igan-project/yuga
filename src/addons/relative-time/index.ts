import { defineAddon, type yuga, type Addon } from "yugajs";
import { diff } from "yugajs/addons/diff";
import {
  configureWords,
  relativeWords,
  wordsOptions,
  type RelativeTimeConfig,
  type RelativeTimeOptions,
  type RelativeTimeStrings,
} from "../../helpers/relative-words.js";

export type {
  RelativeTimeConfig,
  RelativeTimeFormatter,
  RelativeTimeNumeric,
  RelativeTimeOptions,
  RelativeTimeStrings,
  RelativeTimeThreshold,
  RelativeTimeWrapper,
} from "../../helpers/relative-words.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the relativeTime addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      relativeTime: {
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
  locale: string,
  withoutSuffix: boolean | RelativeTimeOptions | undefined,
  options: RelativeTimeConfig
): string => {
  const ms = from.$e - to.$e;
  const between = (unit: yuga.Unit) => (<yuga.Yuga<"diff">>from).diff(<never>to, unit, true);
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
              ? (months ??= between("month"))
              : unit === "year"
                ? (months ??= between("month")) / 12
                : between(unit),
    locale,
    settings ? settings.withoutSuffix : <boolean | undefined>withoutSuffix,
    settings,
    options
  );
};

/**
 * `wordsOf`, with the options that can't be read (a revoked proxy, a trap that throws) ignored.
 */
const wordsBetween = (
  from: yuga.Yuga,
  to: yuga.Yuga,
  locale: string,
  withoutSuffix: boolean | RelativeTimeOptions | undefined,
  options: RelativeTimeConfig
): string => {
  try {
    return wordsOf(from, to, locale, withoutSuffix, options);
  } catch {
    return wordsOf(from, to, locale, undefined, options);
  }
};

/**
 * Relative time, Day.js's `relativeTime` plugin: `fromNow`, `from`, `toNow` and `to`.
 *
 * ```ts
 * yuga.with([relativeTime, { thresholds, rounding }]);
 * ```
 *
 * NOTE: `en` is Day.js's English ("a few seconds ago"), other locales use `Intl.RelativeTimeFormat`
 * ("il y a 2 heures") unless they have a `relativeTime` object. `numeric` picks words or counts in
 * every locale (`"a minute ago"`, `"1 minute ago"` or `"minutes ago"`).
 */
export const relativeTime: Addon<RelativeTimeConfig | undefined, "relativeTime" | "diff"> =
  defineAddon<RelativeTimeConfig | undefined, "relativeTime" | "diff">(
    (config, Class, factory) => {
      configureWords(factory, config);

      // NOTE: Now in the instance's zone, locale and chronology, so its month difference needs no
      // conversion.
      const now = (instance: yuga.Yuga): yuga.Yuga =>
        Class.create(Date.now(), instance.$z, instance.$l, instance.$k);
      const prototype = <yuga.Mutable<"relativeTime">>Class.prototype;
      prototype.fromNow = function (withoutSuffix) {
        return wordsBetween(this, now(this), this.$l, withoutSuffix, wordsOptions(factory));
      };
      prototype.from = function (date, withoutSuffix) {
        return wordsBetween(this, factory(date), this.$l, withoutSuffix, wordsOptions(factory));
      };
      prototype.toNow = function (withoutSuffix) {
        return wordsBetween(now(this), this, this.$l, withoutSuffix, wordsOptions(factory));
      };
      prototype.to = function (date, withoutSuffix) {
        return wordsBetween(factory(date), this, this.$l, withoutSuffix, wordsOptions(factory));
      };
    },
    [diff]
  );
