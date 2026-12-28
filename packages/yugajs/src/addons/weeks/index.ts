import { defineAddon, type yuga, type Addon } from "yugajs";
import { format } from "yugajs/addons/format";
import { setters } from "yugajs/addons/setters";
import { weekOfYear, weekYear, yearStartOf } from "../../shared/week-year.js";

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
         * `get` and `set` take the week (`"week"`, `"isoWeek"`) with this addon only.
         */
        Units: yuga.Unit.Week;

        Yuga: {
          /**
           * The day of the week by the locale's `weekStart`, 0 is the first day of the locale's
           * week (Sunday in `en`, Monday in `en-gb`). The setter moves within the week the same as
           * `day(n)`.
           */
          weekday(): number;
          weekday(value: number): yuga.Yuga<Ids>;

          /**
           * The ISO day of the week, Monday is 1 and Sunday is 7. The setter moves within the
           * Monday to Sunday week.
           */
          isoWeekday(): number;
          isoWeekday(value: number): yuga.Yuga<Ids>;

          /**
           * The ISO week of the year (weeks start on Monday, the first week contains January 4th).
           * The setter moves to that week, keeping the day of the week.
           *
           * NOTE: Not Day.js's `weekOfYear`, which is the week of the locale
           * (`dayjs("2023-01-01").week()` is 1, `yuga("2023-01-01").week()` is 52). `format("w")`
           * is the locale's week while `week()` stays the ISO week, the same as `format("W")`.
           */
          week(): number;
          week(value: number): yuga.Yuga<Ids>;

          /**
           * The ISO week of the year, an alias of `week()` for Day.js code.
           */
          isoWeek(): number;
          isoWeek(value: number): yuga.Yuga<Ids>;

          /**
           * The year the ISO week belongs to (December 30th 2024 is in 2025).
           */
          isoWeekYear(): number;

          /**
           * The year the week belongs to by the locale's `weekStart` and `yearStart`.
           *
           * NOTE: There are two week rules. ISO weeks start on Monday and the first one has January
           * 4 (`week()`, `isoWeek()`, `isoWeekYear()`, `W`), the locale's weeks start on its
           * `weekStart` and the first one has January `yearStart` (`weekYear()`, `w`).
           */
          weekYear(): number;

          /**
           * The number of ISO weeks in the year, 52 or 53. 52 for an invalid instance (it is always
           * a number of weeks, never `NaN`).
           */
          isoWeeksInYear(): 52 | 53;
        };
      };
    }
  }
}

const pad = (value: number): string => String(value).padStart(2, "0");

type Id = "weeks" | "format" | "locales" | "setters";

/**
 * Week getters and setters from Day.js's `weekday`, `isoWeek`, `weekYear` and `isoWeeksInYear`
 * plugins, and the week format tokens of its `weekOfYear` and `isoWeek` plugins: `w` and `ww` (the
 * locale's week, Moment.js's `w`, also parsed with `custom-parse-format`) and `W` and `WW` (the ISO
 * week, `week()`). `yugajs/addons/weeks`.
 */
export const weeks: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, Class, factory) => {
    const { $ } = factory;

    /**
     * The first day of the week of an instance's locale (0 is Sunday).
     */
    const weekStartOf = (instance: Instance): number => $.weekStart($.localeOf(instance));

    /**
     * The week of the year of an instance in a locale's weeks (its `weekStart` and `yearStart`).
     */
    const localeWeek = (instance: Instance, locale: yuga.Locale): number =>
      weekOfYear(instance, $.weekStart(locale), yearStartOf(locale));

    /**
     * Parses `w` and `ww`: the date of the format moves to that week of the year, in the locale's
     * weeks.
     *
     * - A format with a date (a day, with or without the month and year) keeps it when it is in that
     *   week, and is invalid when it isn't (a week and a date that disagree).
     * - A format with a month and no day reads the first day of the month in that week, invalid when
     *   no day of the month is.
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
        localeWeek(factory.utc(epochOf(config, [wall[0]!, wall[1]!, date])), locale);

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

    const prototype = <yuga.Mutable<Id>>Class.prototype;
    // NOTE: Any order, tokens are read longest first (`ww` before `w`).
    const parseTokens = ($.parseTokens ??= {});

    $.formatToken("w", localeWeek);
    $.formatToken("ww", (instance, locale) => pad(localeWeek(instance, locale)));
    $.formatToken("W", ({ w }) => w!);
    $.formatToken("WW", ({ w }) => pad(w!));
    parseTokens["ww"] = ["(\\d{2})", parseWeek];
    parseTokens["w"] = ["(\\d{1,2})", parseWeek];

    prototype.weekday = function (this: Instance, value?: number): number | Instance {
      const weekday = (this.d - weekStartOf(this) + 7) % 7;

      // NOTE: A value that isn't a number (a bigint is its number) is an invalid instance.
      return value === undefined ? weekday : this.add(Math.round($.number(value) - weekday), "day");
    } as yuga.Yuga<Id>["weekday"];

    prototype.isoWeekday = function (this: Instance, value?: number): number | Instance {
      // NOTE: Invalid is `NaN` (Day.js's `day() || 7` reads it as Sunday).
      const weekday = this.d || (this.isValid() ? 7 : NaN);

      return value === undefined ? weekday : this.add(Math.round($.number(value) - weekday), "day");
    } as yuga.Yuga<Id>["isoWeekday"];

    // NOTE: The ISO week of the ISO date, so it holds in every locale and calendar. The getter `week()`
    // and the format tokens read `w`, `yugajs/addons/setters` adds the setter of `week(n)`.
    Object.defineProperty(prototype, "w", {
      configurable: true,
      get(this: Instance): number {
        return weekOfYear(this, 1, 4);
      },
    });

    const isoWeek = function (this: Instance, value?: number): number | Instance {
      return value === undefined ? this.w! : (<yuga.Yuga<Id>>this).set("week", value);
    } as yuga.Yuga<Id>["week"];

    // NOTE: A `week` another addon installed first stays (`yugajs/addons/periods`'s: custom weeks),
    // `isoWeek` is always the ISO week.
    prototype.week ??= isoWeek;
    prototype.isoWeek = isoWeek;

    prototype.isoWeekYear = function (this: Instance): number {
      return weekYear(this, 1, 4);
    };

    prototype.weekYear = function (this: Instance): number {
      const locale = $.localeOf(this);

      return weekYear(this, $.weekStart(locale), yearStartOf(locale));
    };

    prototype.isoWeeksInYear = function (this: Instance): 52 | 53 {
      // NOTE: A year has 53 ISO weeks when it ends on a Thursday, or on a Friday in a leap year (the
      // same test as `yugajs/addons/is-leap-year`'s, see the helper policy in `src/addons/index.ts`).
      // NOTE: The ISO year (see `weekYear`).
      const y = $.isoWallOf(this)[0]!;
      const end = new Date(0);

      end.setUTCFullYear(y, 11, 31);

      const last = end.getUTCDay();

      return last === 4 || (last === 5 && !(y % 4) && (y % 100 || !(y % 400))) ? 53 : 52;
    };
  },
  [format, setters]
);
