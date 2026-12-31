import { defineAddon, type yuga, type Addon } from "yugajs";
import { diff } from "yugajs/addons/diff";
import { shortUnit } from "../../internal.js";
import {
  configureWords,
  defaultThresholds,
  relativeWords,
  unitWords,
  wordsOptions,
  type RelativeTimeConfig,
  type RelativeTimeOptions,
  type RelativeTimeStrings,
  type RelativeTimeThreshold,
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

// NOTE: The units of a step shorter than a day, by their short names: how many are in a day.
const perDay: Record<string, number> = { h: 24, m: 1440, s: 86400, ms: 864e5, us: 864e8 };

// NOTE: The thresholds of a date, which counts in days and longer: the ones of hours and shorter
// are dropped, and a day or longer one measured in them (`"d"`'s 35 hours) is measured in days.
const dateSteps = (
  thresholds: readonly RelativeTimeThreshold[]
): readonly RelativeTimeThreshold[] => {
  let unit: yuga.Unit | undefined;

  return thresholds.flatMap((step) => {
    unit = step.d ?? unit;

    // NOTE: The labels of seconds, minutes and hours, an upper case "M" is the month.
    if (/^[smh]/.test(step.l)) return [];

    const per = unit && perDay[shortUnit(unit) ?? ""];

    return per ? [{ l: step.l, r: step.r && step.r / per, d: "day" }] : [step];
  });
};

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

  // NOTE: Between plain dates (`$kind`, two midnights in UTC) the days next to each other have names.
  const isDate =
    (<{ $kind?: string }>(<object>from)).$kind === "date" ||
    (<{ $kind?: string }>(<object>to)).$kind === "date";
  const days = ms / 864e5;

  if (isDate && Math.abs(days) <= 1) {
    const plain = settings ? settings.withoutSuffix : <boolean | undefined>withoutSuffix;
    const numeric = settings?.numeric ?? options.numeric;
    const of = <yuga.Locale & { relativeTime?: object; relativeWords?: yuga.RelativeWords }>(
      (locale ?? en)
    );

    // NOTE: An explicit `numeric` wins over the words, on the same day "auto" asks for them. A
    // locale with its own `relativeTime` strings has no such words, its strings are used.
    if (!plain && !of.relativeTime && (!numeric || (!days && numeric === "auto"))) {
      const name = intlNameOf(intlTag(of));

      return (
        of.relativeWords?.day?.named?.[<"0">`${days}`] ??
        dayWord(rtfOf(name, true).format(days, "day"), name, days < 0)
      );
    }

    // NOTE: The same day is a count of 0 days ("in 0 days", as `Intl` writes it), never "a day".
    if (!days) return unitWords("dd", 0, true, locale, plain, numeric);
  }

  // NOTE: A date counts in days and longer, by the thresholds installed too.
  const config = isDate
    ? { ...settings, thresholds: dateSteps(options.thresholds ?? defaultThresholds) }
    : settings;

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
    // NOTE: For thresholds the locale can't write.
    isDate ? { ...options, thresholds: dateSteps(defaultThresholds) } : options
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
  defineAddon<RelativeTimeConfig | undefined, Id>(
    (config, Class, factory) => {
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
    [diff]
  );
