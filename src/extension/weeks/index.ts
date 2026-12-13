import { yuga } from "yugajs";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * The day of the week by the locale's `weekStart`, 0 is the first day of the locale's week
       * (Sunday in `en`, Monday in `en-gb`). The setter moves within the week the same as
       * `day(n)`.
       */
      weekday(): number;
      weekday(value: number): yuga.Yuga;

      /**
       * The ISO day of the week, Monday is 1 and Sunday is 7. The setter moves within the Monday to
       * Sunday week.
       */
      isoWeekday(): number;
      isoWeekday(value: number): yuga.Yuga;

      /**
       * The ISO week of the year, an alias of `week()` for Day.js code.
       */
      isoWeek(): number;
      isoWeek(value: number): yuga.Yuga;

      /**
       * The year the ISO week belongs to (December 30th 2024 is in 2025).
       */
      isoWeekYear(): number;

      /**
       * The year the week belongs to by the locale's `weekStart` and `yearStart`.
       *
       * NOTE: There are two week rules. ISO weeks start on Monday and the first one has January 4
       * (`week()`, `isoWeek()`, `isoWeekYear()`, `W`), the locale's weeks start on its `weekStart`
       * and the first one has January `yearStart` (`weekYear()`, `w`).
       */
      weekYear(): number;

      /**
       * The number of ISO weeks in the year, 52 or 53. 52 for an invalid instance (it is always a
       * number of weeks, never `NaN`).
       */
      isoWeeksInYear(): 52 | 53;
    }
  }
}

/**
 * The year the week of an instance belongs to, for weeks starting on `weekStart` (0 is Sunday)
 * whose first week of the year has at least `yearStart` days in it (the same arguments as
 * `yuga.$.weekOfYear`, ISO weeks are 1 and 4). `NaN` when invalid.
 *
 * NOTE: Derived from the week number, so the week and its year can't disagree: the first week of
 * January that is numbered 52 or 53 belongs to the previous year, and week 1 in December to the
 * next.
 */
export const weekYear = (instance: Instance, weekStart: number, yearStart: number): number => {
  const week = yuga.$.weekOfYear(instance, weekStart, yearStart);
  // NOTE: The ISO year and month, the weeks are the same in every calendar.
  const [y, M] = <[number, number]>yuga.$.isoWallOf(instance);

  return M === 11 && week === 1 ? y + 1 : M === 0 && week > 51 ? y - 1 : y;
};

/**
 * The first day of the week of an instance's locale (0 is Sunday).
 */
const weekStartOf = (instance: Instance): number => yuga.$.localeOf(instance).weekStart ?? 0;

/**
 * The week of the year of an instance in a locale's weeks (its `weekStart` and `yearStart`).
 */
const localeWeek = (instance: Instance, { weekStart, yearStart }: yuga.Locale): number =>
  yuga.$.weekOfYear(instance, weekStart ?? 0, yearStart ?? 1);

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * Parses `w` and `ww`: moves the date to that week of the year, within the year of the date, in the
 * locale's weeks.
 *
 * NOTE: The wall clock is in the locale's calendar (`yugajs/extension/calendar-systems`), its ISO
 * date has the week: the weeks are ISO's in every calendar. `fromWall` keeps years 0-99 as written,
 * and the date can overflow its month.
 */
const parseWeek = (wall: number[], raw: string, locale: yuga.Locale): void => {
  const date = [wall[0]!, wall[1]!, wall[2]!, 0, 0, 0, 0];
  const epoch =
    yuga.$.calendar.fromWall?.(<yuga.Config>{ locale: locale.name }, date, "UTC") ??
    yuga.$.fromWall(date, "UTC");

  wall[2] = wall[2]! + (+raw - localeWeek(yuga.utc(epoch), locale)) * 7;
};

/**
 * Week getters and setters from Day.js's `weekday`, `isoWeek`, `weekYear` and `isoWeeksInYear`
 * plugins, and the week format tokens of its `weekOfYear` and `isoWeek` plugins: `w` and `ww` (the
 * locale's week, Moment.js's `w`, also parsed with `custom-parse-format`) and `W` and `WW` (the ISO
 * week, `week()`). `yugajs/extension/weeks`.
 */
export const weeks: yuga.Extension<undefined> = (_, Yuga) => {
  const { prototype } = Yuga;
  // NOTE: Any order, tokens are read longest first (`ww` before `w`).
  const parseTokens = (yuga.$.parseTokens ??= {});

  yuga.$.formatToken("w", localeWeek);
  yuga.$.formatToken("ww", (instance, locale) => pad(localeWeek(instance, locale)));
  yuga.$.formatToken("W", ({ w }) => w);
  yuga.$.formatToken("WW", ({ w }) => pad(w));
  parseTokens["ww"] = ["(\\d{2})", parseWeek];
  parseTokens["w"] = ["(\\d{1,2})", parseWeek];

  prototype.weekday = function (this: Instance, value?: number): number | Instance {
    const weekday = (this.d - weekStartOf(this) + 7) % 7;

    // NOTE: A value that isn't a number (a bigint is its number) is an invalid instance.
    return value === undefined ? weekday : this.add(yuga.$.number(value) - weekday, "day");
  } as Instance["weekday"];

  prototype.isoWeekday = function (this: Instance, value?: number): number | Instance {
    // NOTE: Invalid is `NaN` (Day.js's `day() || 7` reads it as Sunday).
    const weekday = this.d || (this.isValid() ? 7 : NaN);

    return value === undefined ? weekday : this.add(yuga.$.number(value) - weekday, "day");
  } as Instance["isoWeekday"];

  // NOTE: Core's `week()` is the ISO week and has the same setter.
  prototype.isoWeek = prototype.week;

  prototype.isoWeekYear = function (this: Instance): number {
    return weekYear(this, 1, 4);
  };

  prototype.weekYear = function (this: Instance): number {
    const { weekStart, yearStart } = yuga.$.localeOf(this);

    return weekYear(this, weekStart ?? 0, yearStart ?? 1);
  };

  prototype.isoWeeksInYear = function (this: Instance): 52 | 53 {
    // NOTE: A year has 53 ISO weeks when it ends on a Thursday, or on a Friday in a leap year (the
    // same test as `yugajs/extension/is-leap-year`'s, see the helper policy in `src/extension/index.ts`).
    // NOTE: The ISO year (see `weekYear`).
    const y = yuga.$.isoWallOf(this)[0]!;
    const end = new Date(0);

    end.setUTCFullYear(y, 11, 31);

    const last = end.getUTCDay();

    return last === 4 || (last === 5 && !(y % 4) && (y % 100 || !(y % 400))) ? 53 : 52;
  };
};
