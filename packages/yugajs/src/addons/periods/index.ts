import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { pad } from "../../text.js";
import { diff } from "yugajs/addons/diff";
import { format as formatAddon } from "yugajs/addons/format";
import { setters } from "yugajs/addons/setters";
import { weekOfYear } from "../../shared/week-year.js";
import { wallOf, fieldsAt, hasCalendar, type Writable } from "../../internal.js";
import { dayOf, isoOf } from "../../shared/days.js";
import { weekdayOf } from "../../shared/weekday.js";
import { propertyOf } from "../../shared/property-of.js";
import { settingsOf, weekOfYearSetting } from "../../shared/set-field.js";

type Instance = yugaType.Yuga;
type WithPeriods = yugaType.Yuga<Id>;
type Hooks = yugaType.Utils["calendar"];

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

/**
 * `00` to `59`, the minutes and seconds.
 */
type Sixty = `${"0" | "1" | "2" | "3" | "4" | "5"}${Digit}`;

/**
 * `D` when it's a time of day, `"HH:mm"` or `"HH:mm:ss"`, and a type that names the form otherwise.
 */
type DayStart<D extends string> = D extends `${infer Hour}:${infer Rest}`
  ? Hour extends `${"0" | "1"}${Digit}` | `2${"0" | "1" | "2" | "3"}`
    ? (Rest extends `${infer Minute}:${infer Second}` ? [Minute, Second] : [Rest, "00"]) extends [
        Sixty,
        Sixty,
      ]
      ? D
      : "HH:mm" | "HH:mm:ss"
    : "HH:mm" | "HH:mm:ss"
  : "HH:mm" | "HH:mm:ss";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A day of the month, 1 to 31 (`Periods` `month`).
     */
    export type DayOfMonth =
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7
      | 8
      | 9
      | 10
      | 11
      | 12
      | 13
      | 14
      | 15
      | 16
      | 17
      | 18
      | 19
      | 20
      | 21
      | 22
      | 23
      | 24
      | 25
      | 26
      | 27
      | 28
      | 29
      | 30
      | 31;

    /**
     * The first day of a year, `"MM-DD"`: a day some year has (`"02-29"` too).
     */
    export type YearStart =
      | `${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12"}-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | `1${Digit}` | `2${Digit}`}`
      | `${"01" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12"}-30`
      | `${"01" | "03" | "05" | "07" | "08" | "10" | "12"}-31`;

    /**
     * The argument of `yuga.periods`: where the periods of an instance start, when that isn't where
     * the calendar's do. Every start is optional, an omitted one is the calendar's boundary.
     *
     * The type parameters are the types of the starts, any `number` or `string` by default.
     * `yuga.periods` infers them from a literal, so that one that isn't allowed (`month: 32`,
     * `week: 8`, `year: "02-30"`, `day: "24:00"`) is a type error, while a wide `number` or
     * `string` (a variable) type-checks and an invalid start is an invalid instance at runtime.
     */
    export interface Periods<
      M extends number = number,
      W extends number = number,
      Year extends string = string,
      Day extends string = string,
    > {
      /**
       * The first day of the year, `"MM-DD"` (`"04-06"` is the UK tax year, `"10-01"` the US
       * federal fiscal year). A year is named by the calendar year it ends in: with `"08-01"`,
       * August 1st 2024 to July 31st 2025 is the year 2025. `"02-29"` starts on February 28th in
       * common years.
       */
      year?:
        | ({} extends Record<Year, 1> ? Year : Year extends YearStart ? Year : YearStart)
        | undefined;

      /**
       * The day of the month a month starts on, an integer from 1 to 31 (`11` is the 11th to the
       * 10th). A month with fewer days starts on its last day (`31` starts February on the 28th or
       * 29th). The day the year starts on by default (the 1st without a `year`), so that `{ year:
       * "04-06" }` is a year of whole months, from the 6th to the 5th. With a `month` that doesn't
       * line up with the `year`, the year starts on the first month start on or after it (`{ year:
       * "08-01", month: 11 }` starts on August 11th).
       */
      month?:
        | (number extends yugaType.Unbranded<M> ? number : M extends DayOfMonth ? M : DayOfMonth)
        | undefined;

      /**
       * The time of day a day starts at, `"HH:mm"` or `"HH:mm:ss"` (`"06:00"`).
       */
      day?: ({} extends Record<Day, 1> ? Day : DayStart<Day>) | undefined;

      /**
       * The day of the week a week starts on, as `dayOfWeek`: 1 (Monday) to 7 (Sunday). The
       * locale's `weekStart` by default.
       */
      week?:
        | (number extends yugaType.Unbranded<W> ? number : W extends DayOfWeek ? W : DayOfWeek)
        | undefined;
    }

    /**
     * What the `periods` addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      periods: {
        Requires: Id;
        Units: yuga.Unit.Field<"weekOfYear">;
        Factory: {
          /**
           * Create an instance whose year, month, day and week start somewhere other than the
           * calendar's boundaries (see `Periods`), `options` is the same as `yuga(parsable,
           * options)`'s.
           *
           * An instance with periods that start elsewhere has the same API as any other: every
           * unit-based method uses the periods of the instance.
           *
           * - Fields and `set` (`year`, `quarter`, `month`, `day`, `dayOfWeek`, `hour`, `weekOfYear`,
           *   `get`…), `startOf`, `endOf`, `add`, `subtract`, `diff` (`exact: true`, of the
           *   `precise-diff` addon, counts ISO periods), `daysInMonth`, `dayOfYear` and
           *   `isLeapYear` (the custom year's length), the comparisons with a unit and the numeric
           *   format tokens (`YYYY`, `Q`, `MM`, `DD`, `HH`, `w`…) count in those periods. `month`
           *   is the position in the custom year (1 for the first month), `day` counts from the
           *   start of the custom month and `hour` from the start of the custom day.
           * - The names stay real: `MMMM` is the calendar month the custom month starts in.
           * - Input and output are the real instant: `toISOString()`, `toJSON()`, `valueOf()`,
           *   `toDate()`, the Temporal methods, `toString()`, `toPlainDate()` and `format()`
           *   without a template. The input is the real moment (`"2025-01-02"` is January 2nd),
           *   while setters and `add` take the values of those periods (`set({ month: 1, day: 1 })`
           *   goes to the first day of the custom year).
           * - The ISO week (`W`, `WW`, `yearOfWeek`) is the ISO week of the periods' day, the starts
           *   of the year, month and week don't change it. `weekOfYear` and the `w` tokens are the
           *   custom weeks.
           * - `.tz()`, `.utc()` and `.locale()` keep the periods, `withoutPeriods()` drops it.
           *
           * Invalid starts (`year: "02-30"`, `month: 0`, `month: 32`, `day: "25:00"`, a `week` that
           * isn't 0 to 6, a key that isn't a period, anything but an object) and an input in a
           * non-ISO calendar (`yugajs/addons/chronology`) are an invalid instance.
           *
           * @example
           *   // NOTE: The UK tax year, from April 6th.
           *   yuga.periods("2024-05-15", { year: "04-06" }).or(null)?.year; // 2025
           *
           * @example
           *   yuga.periods("2024-08-12", { year: "08-01", month: 11 }).or(null)?.day; // 2 (August 11th is 1)
           */
          // NOTE: From a date, with starts and a zone written in the code.
          periods<
            M extends DayOfMonth = never,
            W extends DayOfWeek = never,
            Year extends yugaType.YearStart = never,
            Day extends string = never,
            Zone extends string = never,
          >(
            parsable?: yugaType.Known<Ids>,
            periods?: {
              year?: Year;
              month?: number extends yugaType.Unbranded<M> ? never : M;
              day?: string extends Day ? never : DayStart<Day>;
              week?: number extends yugaType.Unbranded<W> ? never : W;
            },
            options?: yugaType.Options<Ids> & {
              zone?: string extends Zone ? never : Zone | undefined;
            } & yugaType.Sure<Ids>
          ): yugaType.Yuga<Ids>;
          periods<
            M extends number = DayOfMonth,
            W extends number = DayOfWeek,
            Year extends string = string,
            Day extends string = string,
          >(
            parsable?: yugaType.Readable<Ids>,
            periods?: yugaType.Periods<M, W, Year, Day>,
            options?: yugaType.Options<Ids>
          ): yugaType.Yuga.Unchecked<Ids>;
        };
        Yuga: {
          /**
           * The same moment as an instance without periods (and in the ISO calendar), itself when
           * it has none.
           */
          withoutPeriods<T extends yugaType.Yuga<Ids>>(this: T): T;

          /**
           * The week of the year of the custom weeks (week 1 is the one with the first day of the
           * custom year), the ISO week of an instance without periods.
           */
          readonly weekOfYear: number;
        };
      };
    }
  }
}

/**
 * The period starts of an instance, checked and in the numbers the hooks use.
 */
interface Params {
  /**
   * The chronology id of the instance (`"periods:08-01|11|06:00|1"`), its period starts in the
   * order year, month, day, week, an omitted one is empty.
   */
  id: string;
  /**
   * The month (0-11) and the date of the start of the year (`"08-01"`).
   */
  yearMonth: number;
  yearDate: number;
  /**
   * The day of the month a month starts on, the date of the start of the year by default.
   */
  monthDate: number;
  /**
   * The start of a day in milliseconds since midnight.
   */
  dayTime: number;
  /**
   * The weekday a week starts on, -1 for the locale's.
   */
  weekDay: number;
  /**
   * The month index (of 12) the first month of a year is in: the year starts on the first month
   * start on or after the start of the year, in this calendar month or the next (it is 12 at the
   * end of the year).
   */
  first: number;
  /**
   * The years from the calendar year a custom year starts in to the one it ends in, which names it
   * (0 or 1).
   */
  named: number;
}

const { floor, trunc } = Math;

const PREFIX = "periods:";
const YEAR = /^(\d\d)-(\d\d)$/;
const DAY = /^(\d\d):(\d\d)(?::(\d\d))?$/;

/**
 * The days in a month of an ISO year (core's `yuga.$.daysInMonth`).
 */
let daysIn: (year: number, month: number) => number;

/**
 * The first day, in days since 1970-01-01, of the custom month that starts in a calendar month. The
 * custom months are counted by the month index of the calendar month (`year * 12 + month`).
 */
const monthStart = (p: Params, index: number): number => {
  const year = floor(index / 12);
  const month = index - year * 12;

  return dayOf(year, month + 1, Math.min(p.monthDate, daysIn(year, month)));
};

/**
 * The calendar year that names the year that starts in a calendar year, the one it ends in.
 */
const nameOf = (p: Params, start: number): number =>
  isoOf(monthStart(p, start * 12 + p.first + 12) - 1)[0];

/**
 * The index of the custom month a day (days since 1970-01-01) is in.
 */
const monthOf = (p: Params, day: number): number => {
  const [year, month] = isoOf(day);
  const index = year * 12 + month - 1;

  return day < monthStart(p, index) ? index - 1 : index;
};

/**
 * The period starts, checked, `undefined` for any that isn't valid.
 */
const read = <M extends number, W extends number>(
  periods: yugaType.Periods<M, W>
): Params | undefined => {
  const { year, month, day, week, ...rest } = periods;

  if (Object.keys(rest).length) return undefined;

  let yearMonth = 0;
  let yearDate = 1;
  let monthDate = 0;
  let dayTime = 0;
  let weekDay = -1;

  if (year != null) {
    const match = YEAR.exec(year);

    yearMonth = match ? +match[1]! - 1 : -1;
    yearDate = match ? +match[2]! : 0;

    // NOTE: February 29th is valid (the leap year 2000 has it).
    if (yearMonth < 0 || yearMonth > 11 || yearDate < 1 || yearDate > daysIn(2000, yearMonth))
      return undefined;
  }

  if (month != null) {
    if (!Number.isInteger(month) || <number>month < 1 || <number>month > 31) return undefined;
    monthDate = month;
  } else {
    // NOTE: Months start on the day the year does (the UK tax year's months run from the 6th), so
    // a year is always whole months.
    monthDate = yearDate;
  }

  if (day != null) {
    const match = DAY.exec(day);

    if (!match || +match[1]! > 23 || +match[2]! > 59 || +(match[3] ?? 0) > 59) return undefined;
    dayTime = ((+match[1]! * 60 + +match[2]!) * 60 + +(match[3] ?? 0)) * 1e3;
  }

  if (week != null) {
    if (!Number.isInteger(week) || <number>week < 1 || <number>week > 7) return undefined;
    // NOTE: Sunday is 0 inside.
    weekDay = week % 7;
  }

  const p: Params = {
    id: `${PREFIX}${year ?? ""}|${month ?? ""}|${day ?? ""}|${week ?? ""}`,
    yearMonth,
    yearDate,
    monthDate,
    dayTime,
    weekDay,
    // NOTE: Compared before the dates are clamped, so it is the same in every year.
    first: monthDate >= yearDate ? yearMonth : yearMonth + 1,
    named: 0,
  };

  p.named = nameOf(p, 2001) - 2001;

  return p;
};

/**
 * The period starts of a chronology id, cached (at most 1000), `undefined` when it isn't one of a
 * periods' instance.
 */
const cache = new Map<string, Params | undefined>();

const paramsOf = (id: string | undefined): Params | undefined => {
  if (!id?.startsWith(PREFIX)) return undefined;

  let params = cache.get(id);

  if (params === undefined && !cache.has(id)) {
    const [year, month, day, week] = id.slice(PREFIX.length).split("|");

    params = read({
      year: year || undefined,
      month: month ? +month : undefined,
      day: day || undefined,
      week: week ? +week : undefined,
    });
    if (cache.size > 999) cache.clear();
    cache.set(id, params);
  }

  return params;
};

/**
 * The index of the custom month in the fields of an instance, the month index of the calendar month
 * it starts in is `% 12`.
 */
const MONTH = 14;

/**
 * The fields of an instance, `undefined` for an invalid or a normal one.
 */
const fieldsOf = (instance: Instance): number[] => (<Writable>instance).$c!;

/**
 * The period starts and the fields of an instance with periods.
 */
const valid = (instance: Instance): Params | undefined =>
  instance.$v ? paramsOf(instance.$k) : undefined;

type Id = "periods" | "diff" | "format" | "locales" | "setters";

/**
 * WithPeriods periods: `yuga.periods(input, { year: "08-01", month: 11, day: "06:00", week: 1 })`,
 * an instance whose year starts on August 1st, months on the 11th, days at 06:00 and weeks on
 * Monday. `yugajs/addons/periods`.
 *
 * ```ts
 * import { periods } from "yugajs/addons/periods";
 *
 * const fiscal = yuga.with(periods);
 * fiscal.periods("2024-08-12", { year: "08-01" }).or(null)?.year; // 2025
 * ```
 *
 * NOTE: An instance carries its period starts in its chronology (`$k`,
 * `"periods:08-01|11|06:00|1"`), so every method that creates an instance keeps them, and its
 * fields are the values of its periods (with the real ISO date of the custom day at indexes 10 to
 * 12, see `yuga.$.calendar`). The hooks wrap the ones `yugajs/addons/chronology` has, which can be
 * installed in any order, though the chronology's `chronology(id)` method (and `locale`) is only
 * wrapped when it is installed first. Install `weeks` before it too, for the custom `w` and `ww`
 * tokens.
 */
export const periods: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, yugaClass, factory) => {
    const { prototype } = yugaClass;
    const { calendar: hooks, formatToken, localeOf, previous: inherited } = factory.$;
    const fromWall: (wall: number[], zone?: string, prefer?: Instance) => number =
      factory.$.fromWall;
    const proto = <
      Record<"add" | "subtract" | "locale" | "toString" | "format", Function> & {
        chronology?: Function;
      }
    >prototype;

    daysIn = factory.$.daysInMonth;

    /**
     * Wraps a hook of the calendar: the one it had stays (it takes the others), and one installed
     * later (`yugajs/addons/chronology`) takes its place.
     */
    const hook = <K extends Exclude<keyof Hooks, "id">>(
      name: K,
      make: (previous: NonNullable<Hooks[K]>) => NonNullable<Hooks[K]>
    ) => {
      let previous = <Function | undefined>hooks[name];
      const mine = make(<NonNullable<Hooks[K]>>function () {
        // NOTE: Whatever the hook was called with, handed on as it is.
        return previous?.apply(undefined, arguments);
      });

      Object.defineProperty(hooks, name, {
        configurable: true,
        enumerable: true,
        get: () => mine,
        set: (next) => {
          previous = next;
        },
      });
    };

    /**
     * An invalid instance in the zone and locale of another (it keeps its chronology, so it is
     * still one with periods).
     */
    // NOTE: -1 is "unreadable", -3 "unknown-calendar" (see `Yuga#reason`), an invalid instance
    // keeps its own.
    const invalid = (instance: Instance, reason = -1): Instance =>
      yugaClass.create(
        NaN,
        instance.$z,
        instance.$l,
        instance.$k,
        instance.$v ? reason : instance.$n
      );

    /**
     * The epoch of a time (milliseconds since the start of the day, overflowing) of a custom day
     * (days since 1970-01-01) in a time zone, see `fromWall`.
     */
    const epochOfDay = (
      p: Params,
      day: number,
      time: number,
      zone: string | undefined,
      prefer?: Instance
    ): number => {
      const real = time + p.dayTime;
      const extra = floor(real / 864e5);
      const left = real - extra * 864e5;
      const [year, month, date] = isoOf(day + extra);

      return fromWall(
        [
          year,
          month - 1,
          date,
          floor(left / 36e5),
          floor(left / 6e4) % 60,
          floor(left / 1e3) % 60,
          left % 1e3,
        ],
        zone,
        prefer
      );
    };

    /**
     * The offset in milliseconds of an epoch in the system's time zone, from the wall clock core
     * reads for it (`NaN` for an invalid one).
     */
    const systemOffset = (epoch: number): number =>
      factory.$.fromWall(
        factory.$.isoWallOf(yugaClass.create(epoch, undefined, undefined, "iso8601")),
        "UTC"
      ) - epoch;

    /**
     * The epoch a custom day starts at. When the time zone skips the start of the day, it starts at
     * the first moment after the gap (the transition), where `fromWall` moves the skipped time
     * forward by the gap.
     */
    const dayStart = (p: Params, day: number, zone: string | undefined): number => {
      const epoch = epochOfDay(p, day, 0, zone);

      if (epoch !== epoch) return epoch;

      if (zone === undefined) {
        // NOTE: The system's time zone is read the way core reads it (its fields), also when `Date`
        // backs it and its offset windows are one millisecond wide: the first millisecond with the
        // offset the moved epoch has. `fromWall` moved the skipped wall clock forward by the gap, so
        // the transition is after `epoch - gap` (still the offset before it) and at or before
        // `epoch`, whatever other transitions are near.
        const offset = systemOffset(epoch);
        const gap = epoch + offset - epochOfDay(p, day, 0, "UTC");

        if (offset !== offset || !gap) return epoch;

        let [low, high] = [epoch - gap, epoch];

        while (high - low > 1) {
          const middle = low + Math.floor((high - low) / 2);

          if (systemOffset(middle) === offset) high = middle;
          else low = middle;
        }

        return high;
      }

      const [start, , offset] = factory.$.offsetWindow(epoch, zone);
      const utc = epochOfDay(p, day, 0, "UTC");

      // NOTE: The wall clock of the epoch (as UTC) isn't the one asked for when the zone skipped it.
      // As UTC it can be out of range where the epoch isn't (east of UTC at the end of the range).
      return utc === utc && epoch + offset !== utc ? start : epoch;
    };

    /**
     * The epoch of a custom wall clock `[y, M, D, h, m, s, ms]` (overflowing the same as `Date`'s
     * setters) in a time zone.
     */
    const epochOfWall = (
      p: Params,
      wall: number[],
      zone: string | undefined,
      prefer?: Instance
    ): number => {
      const [y, M, D, h, m, s, ms] = wall.map(trunc);
      const index = (y! - p.named) * 12 + p.first + M!;

      return Math.abs(index) < 1e8 && [D, h, m, s, ms].every(Number.isFinite)
        ? epochOfDay(
            p,
            monthStart(p, index) + D! - 1,
            ((h! * 60 + m!) * 60 + s!) * 1e3 + ms!,
            zone,
            prefer
          )
        : NaN;
    };

    // NOTE: The fields of a new instance, with the real fields built first: the custom wall clock,
    // the custom weekday, the ISO date of the custom day at 10 to 12 (`isoWallOf`, the date the ISO
    // week and the days read) and the custom month at 14, its calendar month at 13.
    hook("fields", (previous) => (instance, config) => {
      const writable = <Writable>instance;

      if (config) {
        const result = previous(instance, config);
        const parsable = config.parsable;

        if (!factory.isYuga(parsable) || !paramsOf(parsable.$k)) return result;

        // NOTE: The periods of an instance are kept, apart from a chronology of the config (the
        // chronology addon reads it first): an instance with periods in another calendar is invalid.
        if (!paramsOf(writable.$k)) {
          if (writable.$k === "iso8601" || writable.$k === "gregory") writable.$k = parsable.$k;
          else {
            writable.$e = NaN;
            writable.$n = -3;

            return undefined;
          }
        }
      } else if (!paramsOf(writable.$k)) return previous(instance);

      const p = paramsOf(writable.$k)!;

      // NOTE: An invalid instance has the invalid fields.
      if (!instance.$v) return undefined;

      const f = (writable.$c = fieldsAt(writable.$e, writable.$z));
      const day = dayOf(f[0]!, f[1]! + 1, f[2]!);
      let time = ((f[3]! * 60 + f[4]!) * 60 + f[5]!) * 1e3 + f[6]! - p.dayTime;
      let start = day;

      if (time < 0) {
        time += 864e5;
        start--;
      }

      const index = monthOf(p, start);
      const year = floor((index - p.first) / 12);
      const [y, M, D] = isoOf(start);

      f[10] = y!;
      f[11] = M - 1;
      f[12] = D!;
      f[13] = index - floor(index / 12) * 12;
      f[MONTH] = index;
      f[0] = (year + p.named) | 0;
      f[1] = (index - p.first - year * 12) | 0;
      f[2] = (start - monthStart(p, index) + 1) | 0;
      f[3] = floor(time / 36e5) | 0;
      f[4] = (floor(time / 6e4) % 60) | 0;
      f[5] = (floor(time / 1e3) % 60) | 0;
      f[6] = (time % 1e3) | 0;
      f[7] = weekdayOf(start);

      return f;
    });

    hook("fromWall", (previous) => (of, wall, zone, prefer) => {
      const p = paramsOf((<Instance>of).$k);

      return p ? epochOfWall(p, wall, zone, prefer) : previous(of, wall, zone, prefer);
    });

    hook("add", (previous) => (instance, value, unit, prefer) => {
      const p = valid(instance);

      if (!p) return previous(instance, value, unit, prefer);

      const [y, M, D] = wallOf(instance);
      // NOTE: Truncated the same as core: the year and month it lands on.
      const by = (current: number, times: number) => trunc(current + value * times) - current;
      const years = unit === "y" ? by(y, 1) : 0;
      const months = unit === "y" ? 0 : by(M, unit === "q" ? 3 : 1);

      if (years === 0 && months === 0) return instance.$e;
      if (!(Math.abs(years * 12 + months) < 1e8)) return NaN;

      // NOTE: The date clamps to the length of the month it lands on (Jan 31 + 1 month).
      const index = fieldsOf(instance)[MONTH]! + years * 12 + months;
      const start = monthStart(p, index);
      const day = start + Math.min(D, monthStart(p, index + 1) - start) - 1;

      return epochOfDay(
        p,
        day,
        ((instance.hour * 60 + instance.minute) * 60 + instance.second) * 1e3 +
          instance.millisecond,
        instance.$z,
        prefer ? instance : undefined
      );
    });

    hook("bounds", (previous) => (instance, unit, weekStart, which) => {
      const p = valid(instance);

      if (!p) return previous(instance, unit, weekStart, which);

      const f = fieldsOf(instance);
      const day = dayOf(f[10]!, f[11]! + 1, f[12]!);
      const index = f[MONTH]!;
      const position = f[1]!;
      let start: number;
      let end: number;

      if (unit === "w") {
        // NOTE: A week that isn't the locale's is `isoWeek`'s (Monday, whatever the periods).
        const first =
          p.weekDay >= 0 && weekStart === (localeOf(instance).weekStart ?? 0)
            ? p.weekDay
            : weekStart;

        start = day - ((f[7]! - first + 7) % 7);
        end = start + 7;
      } else if (unit === "d") {
        start = day;
        end = day + 1;
      } else if (unit === "M") {
        start = monthStart(p, index);
        end = monthStart(p, index + 1);
      } else {
        const from = index - (unit === "q" ? position % 3 : position);

        start = monthStart(p, from);
        end = monthStart(p, from + (unit === "q" ? 3 : 12));
      }

      const zone = instance.$z;
      const first = which === 2 ? NaN : dayStart(p, start, zone);
      const last = which === 1 ? NaN : dayStart(p, end, zone) - 1;

      return [first, last];
    });

    hook("dayOfYear", (previous) => (instance) => {
      const p = valid(instance);

      if (!p) return previous(instance);

      const f = fieldsOf(instance);

      return dayOf(f[10]!, f[11]! + 1, f[12]!) - monthStart(p, f[MONTH]! - f[1]!) + 1;
    });

    hook("inLeapYear", (previous) => (instance) => {
      const p = valid(instance);

      if (!p) return previous(instance);

      const from = fieldsOf(instance)[MONTH]! - (instance.month - 1);

      return monthStart(p, from + 12) - monthStart(p, from) === 366;
    });

    // NOTE: The names of the months are the calendar months those of the periods start in. The formatter
    // that was there (core's, or the chronology's) formats the others.
    for (const token of ["MMM", "MMMM"])
      for (const inDate of [false, true]) {
        const style = token === "MMM";
        const other = formatToken(
          token,
          (instance, locale, format) => {
            if (!valid(instance)) return other!(instance, locale, format);

            const month = fieldsOf(instance)[13]!;
            const long = inDate ? (locale.$months ?? locale.months) : locale.months;
            const short = inDate ? (locale.$monthsShort ?? locale.monthsShort) : locale.monthsShort;

            return style
              ? (short?.[month] ?? locale.months[month]?.slice(0, 3) ?? "")
              : (long[month] ?? "");
          },
          inDate
        );
      }

    // NOTE: The week of the year of the custom weeks: week 1 is the one with the first day of the
    // custom year.
    const weekOf = (instance: Instance, p: Params): number => {
      const f = fieldsOf(instance);
      const first = p.weekDay >= 0 ? p.weekDay : (localeOf(instance).weekStart ?? 0);
      const day = dayOf(f[10]!, f[11]! + 1, f[12]!);
      const begin = monthStart(p, f[MONTH]! - f[1]!);
      // NOTE: The weekday of the year's first day, 1970-01-01 was a Thursday.
      const lead = weekdayOf(begin - first);

      return floor((day - begin + lead) / 7) + 1;
    };

    // NOTE: An instance without periods has the ISO week of `yugajs/addons/weeks`, read from the
    // shared helper: `weeks` is not a dependency. `weeks` installed later keeps this one.
    settingsOf(factory.$)["weekOfYear"] = weekOfYearSetting;

    Object.defineProperty(prototype, "weekOfYear", {
      configurable: true,
      get(this: Instance): number {
        const p = valid(this);

        return p ? weekOf(this, p) : weekOfYear(this, 1, 4);
      },
    });

    // NOTE: The calendar of periods is ISO's.
    Object.defineProperty(prototype, "calendarId", {
      configurable: true,
      get(this: Instance): string | null {
        return !this.$v ? null : paramsOf(this.$k) ? "iso8601" : this.$k;
      },
    });

    for (const name of ["w", "ww"]) {
      const other = formatToken(name, (instance, locale, format) => {
        const p = valid(instance);

        if (!p) return other ? other(instance, locale, format) : name;

        const value = weekOf(instance, p);

        return name === "w" ? value : pad(value);
      });
    }

    for (const name of <const>["add", "subtract"]) {
      const original = inherited(name);

      proto[name] = function (
        this: Instance,
        value: number | yugaType.DurationInput<Id>,
        unit?: yugaType.Unit
      ) {
        const p = valid(this);
        const short = typeof value === "object" ? null : factory.$.unit(unit ?? "");

        // NOTE: Days and weeks are the same wall-clock time of another custom day, core adds them to
        // the ISO wall clock, whose time isn't that of the periods.
        if (p && typeof value !== "object" && (short === "d" || short === "w")) {
          const amount = factory.$.number(value) * (name === "add" ? 1 : -1);
          const length = short === "w" ? 7 : 1;
          const whole = Math.trunc(amount);
          const days = whole * length;
          // NOTE: A fraction is time after the whole days or weeks, the same as core's `add`.
          const time = Math.round((amount - whole) * length * 864e5);

          if (days === 0 && time === 0) return this;

          const epoch =
            days === 0
              ? this.$e
              : Number.isFinite(days)
                ? epochOfWall(
                    p,
                    [
                      this.year,
                      this.month - 1,
                      this.day + days,
                      this.hour,
                      this.minute,
                      this.second,
                      this.millisecond,
                    ],
                    this.$z
                  )
                : NaN;

          const end = epoch + time;

          // NOTE: The time can pass an end of the range of dates, `create` takes any number.
          return yugaClass.create(
            Math.abs(end) <= 8.64e15 ? end : NaN,
            this.$z,
            this.$l,
            this.$k,
            this.$n
          );
        }

        return original.f!.call(this, <number>value, <yugaType.Unit>unit);
      };
    }

    const daysInMonth = propertyOf(prototype, "daysInMonth");

    Object.defineProperty(prototype, "daysInMonth", {
      configurable: true,
      get(this: Instance): number {
        const p = valid(this);

        if (!p) return <number>daysInMonth.get!.call(this);

        const index = fieldsOf(this)[MONTH]!;

        return monthStart(p, index + 1) - monthStart(p, index);
      },
    });

    // NOTE: The default format is the real moment, the fields are those of the periods (`toPlainDate` of
    // `yugajs/addons/conversions` reads the real ISO date).
    const originalFormat = inherited("format");

    proto["format"] = function (this: Instance, template?: string) {
      return valid(this) && !(typeof template === "string" && template)
        ? (<WithPeriods>this).withoutPeriods().format()
        : originalFormat.f!.call(this, template);
    };

    // NOTE: The calendars are for the ISO calendar: an instance with periods in another one is invalid.
    // NOTE: `chronology` isn't an id of this addon, whether it has the method is checked below.
    const chronology = (<yugaType.Utils<Id | "chronology">>factory.$).previous("chronology");

    if ("chronology" in proto)
      proto.chronology = function (this: Instance, id?: string) {
        if (!paramsOf(this.$k)) return Reflect.apply(chronology.f!, this, [id]);
        const result: Instance = Reflect.apply(
          chronology.f!,
          (<WithPeriods>this).withoutPeriods(),
          [id]
        );

        return result.$k === "iso8601" || result.$k === "gregory" ? this : invalid(this, -3);
      };

    const locale = inherited("locale");

    proto.locale = function (this: Instance, preset?: string | yugaType.Locale) {
      const result = locale.f!.call(this, <string>preset);

      return paramsOf(this.$k) && typeof result === "object" && result.$k !== this.$k
        ? invalid(this, -3)
        : result;
    };

    prototype.withoutPeriods = <typeof prototype.withoutPeriods>function (this: Instance) {
      return paramsOf(this.$k)
        ? yugaClass.create(this.$e, this.$z, this.$l, "iso8601", this.$n)
        : this;
    };

    factory.periods = (
      parsable?: yugaType.Parsable,
      starts?: yugaType.Periods,
      options?: yugaType.Options
    ) => {
      // NOTE: A number is no period starts: `Array#map` passes the index, and the array as options.
      if (typeof starts === "number") starts = options = undefined;

      const p = starts === undefined ? read({}) : read(starts);
      const base = <yugaType.Yuga>factory(parsable, <yugaType.Options>options);
      // NOTE: an instance with periods (or a normal one in the ISO calendar) is at its epoch, in the
      // chronology of the config.
      const iso = paramsOf(base.$k) || base.$k === "iso8601" || base.$k === "gregory";
      const isRead = p && iso;
      const result = yugaClass.create(
        isRead ? base.$e : NaN,
        base.$z,
        base.$l,
        p?.id,
        // NOTE: Valid period starts and another calendar: "unknown-calendar".
        isRead || !base.$v ? base.$n : p ? -3 : -1
      );

      // NOTE: Without the hooks installed (a calendar hook of another addon replaced them) the
      // fields would be the real ones, which isn't an instance with periods.
      return !p || !iso || !result.$v || hasCalendar(result)
        ? result
        : <WithPeriods>invalid(result);
    };
  },
  [diff, formatAddon, setters]
);
