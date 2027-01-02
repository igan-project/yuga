// cspell:ignore Hhmsk
import { intlTag } from "../locales/intl-name.js";
import { defineAddon, type yuga, type Addon } from "yugajs";
import { format } from "yugajs/addons/format";
import { templateFor } from "../../shared/localized-format.js";
import { setPlainCalendar } from "../../shared/plain-calendar.js";
import { dayWord, intlNameOf, rtfOf } from "../../shared/rtf.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the calendar addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      calendar: {
        Requires: Id;
        Locale: {
          /**
           * The formats of `calendar()`, the same as Day.js's locales' `calendar`. They win over
           * the words built from `Intl`.
           *
           * Available with `yugajs/addons/calendar`.
           */
          calendar?: CalendarFormats;
        };
        Yuga: {
          /**
           * The instance in calendar words relative to a reference time (`"Today at 10:20 AM"`,
           * `"Last Monday at 9:00 AM"`, `"05/15/2024"`), Day.js's `calendar` plugin. The bucket is
           * the day difference from the start of the reference's day, in the instance's time zone.
           *
           * @param referenceTime - What to compare with, now by default.
           * @param formats - The format of each bucket, a template or a function; they win over the
           *   locale's.
           */
          calendar(referenceTime?: yuga.Parsable<Ids>, formats?: CalendarFormats): string;
        };
      };
    }
  }
}

/**
 * A format of a bucket: a template, or a function that gets now and has the instance as `this` and
 * returns the text.
 */
export type CalendarFormat = string | ((this: yuga.Yuga, now: yuga.Yuga) => string);

/**
 * The format of each bucket: `lastDay` (yesterday), `sameDay`, `nextDay`, `nextWeek` (2 to 6 days
 * ahead), `lastWeek` (2 to 6 days back) and `sameElse` (anything farther).
 */
export interface CalendarFormats {
  lastDay?: CalendarFormat | undefined;
  sameDay?: CalendarFormat | undefined;
  nextDay?: CalendarFormat | undefined;
  nextWeek?: CalendarFormat | undefined;
  lastWeek?: CalendarFormat | undefined;
  sameElse?: CalendarFormat | undefined;
}

type Bucket = keyof CalendarFormats;

/**
 * Day.js's English formats, used by `en` and by locales `Intl` can't build.
 */
const english: Record<Bucket, string> = {
  lastDay: "[Yesterday at] h:mm A",
  sameDay: "[Today at] h:mm A",
  nextDay: "[Tomorrow at] h:mm A",
  nextWeek: "dddd [at] h:mm A",
  lastWeek: "[Last] dddd [at] h:mm A",
  sameElse: "MM/DD/YYYY",
};

const bucketOf = (diff: number): Bucket =>
  diff < -6
    ? "sameElse"
    : diff < -1
      ? "lastWeek"
      : diff < 0
        ? "lastDay"
        : diff < 1
          ? "sameDay"
          : diff < 2
            ? "nextDay"
            : diff < 7
              ? "nextWeek"
              : "sameElse";

/**
 * "Yesterday", "Today" or "Tomorrow" from `Intl`, `name` is its name of the locale. The day
 * buckets' offsets are their floors, -1, 0 and 1.
 */
const dayName = (locale: yuga.Locale, name: string, diff: number): string => {
  const word =
    (<yuga.Locale & { relativeWords?: yuga.RelativeWords }>locale).relativeWords?.day?.auto?.[
      Math.floor(diff) + 1
    ] ?? dayWord(rtfOf(name, true).format(Math.floor(diff), "day"), name, diff < 0);

  return `${word.charAt(0).toLocaleUpperCase(name)}${word.slice(1)}`;
};

/**
 * `english` without the times, a plain date's.
 */
const englishDates: Record<Bucket, string> = {
  lastDay: "[Yesterday]",
  sameDay: "[Today]",
  nextDay: "[Tomorrow]",
  nextWeek: "dddd",
  lastWeek: "[Last] dddd",
  sameElse: "MM/DD/YYYY",
};

/**
 * `calendar()` of a plain date: `date` and `reference` are midnights in UTC. A locale's format with
 * a time is left out, the words are built as for a locale without one.
 */
const ofDate = (
  factory: yuga.Factory,
  date: yuga.Yuga,
  reference: yuga.Yuga,
  formats: CalendarFormats | undefined,
  now: yuga.Yuga
): string => {
  const diff = (date.$e - reference.$e) / 864e5;
  const bucket = bucketOf(diff);
  const locale = <yuga.Locale<Id>>(<yuga.Factory<Id>>(<object>factory)).$.localeOf(date);
  const set = formats ?? locale.calendar;
  let own = set ? set[bucket] || englishDates[bucket] : undefined;

  if (!formats && typeof own === "string" && /LTS?|[Hhmsk]/.test(own.replace(/\[[^\]]*]/g, ""))) {
    own = undefined;
  }

  // NOTE: A locale's function gets today in UTC, as `date` is.
  if (typeof own === "function") return own.call(date, now);

  const write = (template: string): string =>
    (<yuga.Yuga<"format">>(<object>date)).format(template);

  if (own !== undefined) return write(own);

  const name = intlNameOf(intlTag(locale));

  if (name === "en") return write(englishDates[bucket]);
  if (bucket === "sameElse") return write(templateFor(locale, "L"));

  return bucket === "nextWeek" || bucket === "lastWeek"
    ? write("dddd")
    : dayName(locale, name, diff);
};

// NOTE: A function of the formats has the plain value as `this` and gets today's, one of a locale
// has the instances in UTC behind them (a date's is `ofDate`'s). A date-time is written as an
// ordinary date.
setPlainCalendar((factory, value, today, reference, formats) => {
  const set =
    formats ??
    (value.$plain === "date"
      ? undefined
      : (<yuga.Locale<Id>>(<yuga.Factory<Id>>(<object>factory)).$.localeOf(value.$u)).calendar);
  const [self, now] = formats ? [value, today] : [value.$u, today.$u];
  const given =
    set &&
    <CalendarFormats>(
      Object.fromEntries(
        Object.entries(set).map(([key, of]) => [
          key,
          typeof of === "function"
            ? () => (<(this: object, now: object) => string>(<object>of)).call(self, now)
            : of,
        ])
      )
    );

  return value.$plain === "date"
    ? ofDate(factory, value.$u, reference, given, today.$u)
    : (<yuga.Yuga<Id>>(<object>value.$u)).calendar(reference, given);
});

type Id = "calendar" | "format" | "locales";

/**
 * Adds `calendar(referenceTime?, formats?)`, Day.js's `calendar` plugin.
 *
 * - `en` has Day.js's templates exactly, with no need for localized formats.
 * - A locale with a `calendar` object uses it (a missing or empty format is English's, the same as
 *   Day.js). Any other locale is built from `Intl`: "today", "tomorrow" and "yesterday" from
 *   `Intl.RelativeTimeFormat` (`numeric: "auto"`, capitalized), the weekday name for the days
 *   around, each followed by the locale's `LT`, and `L` for anything farther. It reads less
 *   naturally than Day.js's hand-written locale files, `Intl` has no "at" or "Last". The `LT` and
 *   `L` templates are the ones of `yugajs/addons/localized-format`, which needn't be installed.
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { calendar } from "yugajs/addons/calendar";
 *
 * const yuga = base.with(calendar);
 * yuga("2024-05-15T10:20").or(null)?.calendar("2024-05-14"); // "Tomorrow at 10:20 AM"
 * ```
 */
export const calendar: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "calendar",
  requires: [format],
  install({ Class, yuga: factory }) {
    const { $ } = factory;

    (<yuga.Mutable<Id>>Class.prototype).calendar = function (
      this: yuga.Yuga<Id>,
      referenceTime?: yuga.Parsable,
      formats?: CalendarFormats
    ) {
      // NOTE: perf, the day difference is wall-clock math (the ISO wall clocks as UTC, the same in
      // every calendar, years 0-99 as written) against the start of the reference's day in the
      // instance's zone, not `startOf` and `diff`. A falsy reference is now, the same as Day.js's
      // `referenceTime || undefined`.
      const { fromWall, isoWallOf } = $;
      const reference = Class.create($.epoch(referenceTime || undefined), this.$z);
      const diff =
        (fromWall(isoWallOf(this), "UTC") - fromWall(isoWallOf(reference).fill(0, 3), "UTC")) /
        864e5;
      const bucket = bucketOf(diff);
      const locale = <yuga.Locale<Id>>$.localeOf(this);
      const set = formats ?? locale.calendar;
      // NOTE: Like Day.js, an empty format (`""`) is English's.
      const own = set ? set[bucket] || english[bucket] : undefined;

      if (typeof own === "function") return own.call(this, factory());
      if (own !== undefined) return this.format(own);

      // NOTE: A locale `Intl` has no data for (a custom locale's "x_y") uses English, the same as Day.js,
      // and so does `en` in any chronology (see `intlNameOf`).
      const name = intlNameOf(intlTag(locale));

      if (name === "en") return this.format(english[bucket]);
      if (bucket === "sameElse") return this.format(templateFor(locale, "L"));

      const time = templateFor(locale, "LT");

      if (bucket === "nextWeek" || bucket === "lastWeek") return this.format(`dddd ${time}`);

      return `${dayName(locale, name, diff)} ${this.format(time)}`;
    };
  },
});
