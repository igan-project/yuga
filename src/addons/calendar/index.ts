import { defineAddon, type yuga, type Addon } from "yugajs";
import { format } from "yugajs/addons/format";
import { templateFor } from "../../helpers/localized-format.js";
import { intlNameOf, rtfOf } from "../../helpers/relative-words.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the calendar addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      calendar: {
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
  lastDay?: CalendarFormat;
  sameDay?: CalendarFormat;
  nextDay?: CalendarFormat;
  nextWeek?: CalendarFormat;
  lastWeek?: CalendarFormat;
  sameElse?: CalendarFormat;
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
 * import { calendar } from "yugajs/addons/calendar";
 *
 * const yuga = base.with(calendar);
 * yuga("2024-05-15T10:20").calendar("2024-05-14"); // "Tomorrow at 10:20 AM"
 * ```
 */
export const calendar: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, Class, factory) => {
    const { $ } = factory;

    (<yuga.Mutable<Id>>Class.prototype).calendar = <yuga.Yuga<Id>["calendar"]>(
      function (this: yuga.Yuga<Id>, referenceTime?: yuga.Parsable, formats?: CalendarFormats) {
        // NOTE: perf, the day difference is wall-clock math (the ISO wall clocks as UTC, the same in
        // every calendar, years 0-99 as written) against the start of the reference's day in the
        // instance's zone, not `startOf` and `diff`. A falsy reference is now, the same as Day.js's
        // `referenceTime || undefined`.
        const { fromWall, isoWallOf } = $;
        const reference = Class.create($.epoch(referenceTime || undefined), this.$z);
        const diff =
          (fromWall(isoWallOf(this), "UTC") - fromWall(isoWallOf(reference).fill(0, 3), "UTC")) /
          864e5;
        const bucket: Bucket =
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
        const locale = <yuga.Locale<Id>>$.localeOf(this);
        const set = formats ?? locale.calendar;
        // NOTE: Like Day.js, an empty format (`""`, `null`) is English's.
        let own: CalendarFormats[Bucket] | undefined;

        // NOTE: Formats that can't be read (a revoked proxy, a trap that throws) are English's.
        try {
          own = set ? set[bucket] || english[bucket] : undefined;
        } catch {
          own = english[bucket];
        }

        // NOTE: A format that can't be called or read (a revoked proxy, a function that throws) is
        // what an invalid format gives, the invalid date's text.
        try {
          if (typeof own === "function") return own.call(this, factory());
          if (own !== undefined) return this.format(own);
        } catch {
          return Class.create(NaN, this.$z).format();
        }

        // NOTE: A locale `Intl` has no data for (a custom locale's "x_y") uses English, the same as Day.js,
        // and so does `en` in any chronology (see `intlNameOf`).
        const name = intlNameOf(locale.name);

        if (name === "en") return this.format(english[bucket]);
        if (bucket === "sameElse") return this.format(templateFor(locale, "L"));

        const time = templateFor(locale, "LT");

        if (bucket === "nextWeek" || bucket === "lastWeek") return this.format(`dddd ${time}`);

        // NOTE: The day buckets' offsets are their floors, -1, 0 and 1.
        const word = rtfOf(name, true).format(Math.floor(diff), "day");

        return `${word.charAt(0).toLocaleUpperCase(name)}${word.slice(1)} ${this.format(time)}`;
      }
    );
  },
  [format]
);
