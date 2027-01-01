import { defineAddon, type yuga, type Addon } from "yugajs";
import { leapDay } from "../../internal.js";
import { format } from "yugajs/addons/format";
import { setters } from "yugajs/addons/setters";
import { localeWeek, weekOfYear, weekYear, yearStartOf } from "../../shared/week-year.js";
import {
  localeDayOfWeekSetting,
  localeWeekSetting,
  settingsOf,
  weekOfYearSetting,
} from "../../shared/set-field.js";
import { pad } from "../../text.js";
import { setWeekTokens } from "../../shared/week-tokens.js";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the weeks addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      weeks: {
        Requires: Id;
        /**
         * `get` and `set` take the weeks and the locale's day of the week with this addon only.
         */
        Units: yuga.Unit.Week | yuga.Unit.Field<"weekOfYear" | "localeWeek" | "localeDayOfWeek">;

        Yuga: {
          /**
           * The ISO week of the year (weeks start on Monday, the first week contains January 4th),
           * the same as Temporal's. `NaN` when invalid.
           *
           * NOTE: Not Day.js's `week()`, which is the week of the locale (`localeWeek`).
           * `format("W")` is this week, `format("w")` the locale's.
           */
          readonly weekOfYear: number;

          /**
           * The year the ISO week belongs to (December 30th 2024 is in 2025), Temporal's.
           */
          readonly yearOfWeek: number;

          /**
           * The number of ISO weeks in `yearOfWeek`, 52 or 53. `NaN` when invalid.
           */
          readonly weeksInYear: 52 | 53;

          /**
           * The week of the year by the locale's `weekStart` and `yearStart`, also on a date with
           * its own periods (`yugajs/addons/periods`).
           */
          readonly localeWeek: number;

          /**
           * The year `localeWeek` belongs to, the locale's on a date with its own periods too.
           */
          readonly localeWeekYear: number;

          /**
           * The day of the locale's week, 1 (its `weekStart`) to 7.
           */
          readonly localeDayOfWeek: number;
        };
      };
    }
  }
}

type Id = "weeks" | "format" | "locales" | "setters";

// NOTE: The customParseFormat addon reads it when a factory has both, see `shared/week-tokens.ts`.
setWeekTokens((factory) => {
  const { $ } = factory;

  /**
   * Parses `w` and `ww`: the date of the format moves to that week of the year, in the locale's
   * weeks.
   *
   * - A format with a date (a day, with or without the month and year) keeps it when it is in that
   *   week, and is invalid when it isn't (a week and a date that disagree).
   * - A format with a month and no day reads the first day of the month in that week, invalid when no
   *   day of the month is.
   * - A format with no month and no day moves to that week within the year (the same weekday as
   *   January 1st, the date can overflow its month).
   *
   * NOTE: The wall clock is in the config's chronology (`yugajs/addons/chronology`), its ISO date
   * has the week: the weeks are ISO's in every calendar. `fromWall` keeps years 0-99 as written.
   */
  const parseWeek = (
    wall: number[],
    raw: string,
    locale: yuga.Locale,
    config: yuga.Config,
    read: readonly (number | undefined)[]
  ): void => {
    const week = +raw;
    const weekOn = (date: number): number =>
      localeWeek($, <yuga.Yuga>factory.utc(epochOf(config, [wall[0]!, wall[1]!, date])), locale);

    if (read[2] !== undefined) {
      if (weekOn(wall[2]!) !== week) wall[2] = NaN;
    } else if (read[1] === undefined) {
      wall[2] = wall[2]! + (week - weekOn(wall[2]!)) * 7;
    } else {
      // NOTE: A month's length is the distance to the first of the next, in every calendar.
      const first = epochOf(config, [wall[0]!, wall[1]!, 1]);
      const days = Math.round((epochOf(config, [wall[0]!, wall[1]! + 1, 1]) - first) / 864e5);
      let date = 1;

      while (date <= days && weekOn(date) !== week) date += 1;
      wall[2] = date > days ? NaN : date;
    }
  };

  /**
   * The epoch milliseconds of a date in the config's chronology, in UTC.
   */
  const epochOf = (config: yuga.Config, [y, M, D]: number[]): number => {
    const date = [y!, M!, D!, 0, 0, 0, 0];

    return $.calendar.fromWall?.(config, date, "UTC") ?? $.fromWall(date, "UTC");
  };

  // NOTE: Any order, tokens are read longest first (`ww` before `w`). An entry another addon set
  // stays.
  const parseTokens = ($.parseTokens ??= {});

  parseTokens["ww"] ??= ["(\\d{2})", parseWeek];
  parseTokens["w"] ??= ["(\\d{1,2})", parseWeek];
});

/**
 * The week fields (`weekOfYear`, `yearOfWeek`, `weeksInYear`, `localeWeek`, `localeWeekYear`,
 * `localeDayOfWeek`) and the week format tokens of its `weekOfYear` and `isoWeek` plugins: `w` and
 * `ww` (the locale's week, Moment.js's `w`, also parsed with `custom-parse-format`) and `W` and
 * `WW` (the ISO week, `weekOfYear`). `yugajs/addons/weeks`.
 *
 * A date with its own periods (`yugajs/addons/periods`) prints its own week for `w` and `ww`;
 * parsing them reads the locale's week, the text doesn't say whose it is.
 */
export const weeks: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "weeks",
  requires: [format, setters],
  install({ Class, yuga: factory }) {
    const { $ } = factory;

    /**
     * The first day of the week of an instance's locale (0 is Sunday).
     */
    const weekStartOf = (instance: Instance): number => $.weekStart($.localeOf(instance));

    // NOTE: A date with its own weeks (`yugajs/addons/periods`, installed in any order) has them.
    const tokenWeek = (instance: Instance, locale: yuga.Locale): number =>
      $.calendar.week?.(instance) ?? localeWeek($, instance, locale);

    $.formatToken("w", tokenWeek);
    $.formatToken("ww", (instance, locale) => pad(tokenWeek(instance, locale)));
    // NOTE: Not `weekOfYear`: periods' is the week of the custom year, `W` stays the ISO week.
    $.formatToken("W", (instance) => weekOfYear(instance, 1, 4));
    $.formatToken("WW", (instance) => pad(weekOfYear(instance, 1, 4)));

    const field = (name: string, get: (instance: Instance) => number): void => {
      Object.defineProperty(Class.prototype, name, {
        configurable: true,
        get(this: Instance): number {
          return get(this);
        },
      });
    };

    // NOTE: A `weekOfYear` another addon installed first stays (`yugajs/addons/periods`'s: custom
    // weeks).
    const settings = settingsOf($);

    settings["weekOfYear"] = weekOfYearSetting;
    settings["localeWeek"] = localeWeekSetting;
    settings["localeDayOfWeek"] = localeDayOfWeekSetting;

    if (!("weekOfYear" in Class.prototype))
      field("weekOfYear", (instance) => weekOfYear(instance, 1, 4));

    field("yearOfWeek", (instance) => weekYear(instance, 1, 4));

    field("weeksInYear", (instance) => {
      // NOTE: A year has 53 ISO weeks when December 28 is in its 53rd.
      const year = weekYear(instance, 1, 4);
      const end = new Date(0);

      end.setUTCFullYear(year, 11, 31);

      const last = end.getUTCDay();

      // NOTE: A year has 53 ISO weeks when it ends on a Thursday, or on a Friday in a leap year.
      return year !== year ? NaN : last === 4 || (last === 5 && leapDay(year)) ? 53 : 52;
    });

    field("localeWeek", (instance) => localeWeek($, instance, $.localeOf(instance)));

    field("localeWeekYear", (instance) => {
      const locale = $.localeOf(instance);

      return weekYear(instance, $.weekStart(locale), yearStartOf(locale));
    });

    // NOTE: `NaN` when invalid.
    field(
      "localeDayOfWeek",
      (instance) => ((instance.dayOfWeek - weekStartOf(instance) + 7) % 7) + 1
    );
  },
});
