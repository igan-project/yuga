import { defineAddon, type yuga, type Addon } from "yugajs";
import { pad } from "../../text.js";
import { wallOf, fieldsAt, type Writable } from "../../internal.js";
import { locales } from "yugajs/addons/locales";
import { format as formatAddon } from "yugajs/addons/format";
import { dayOf, isoOf } from "../../shared/days.js";
import { intlName, intlTag } from "../locales/intl-name.js";
import { extension } from "../../shared/locale-extension.js";
import { propertyOf } from "../../shared/property-of.js";
import { type Setting, settingsOf } from "../../shared/set-field.js";
import { setMonthCode } from "../../shared/plain-month-code.js";
import { setRecurrenceCalendar } from "../../shared/recurrence-calendar.js";
import { recurrenceCalendar } from "./recurrence-calendar.js";

const { abs: mathAbs, min: mathMin, trunc: mathTrunc } = Math;

// NOTE: The calendars of a rule, read by the recurrence addon when it is there.
setRecurrenceCalendar(recurrenceCalendar);

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The ids of the chronologies (the calendars of `yugajs/addons/chronology`), its keys: the
     * calendars Temporal has rules for in every engine (V8, SpiderMonkey and JavaScriptCore) and
     * the aliases it reads (`"islamicc"` is `"islamic-civil"`, `"ethiopic-amete-alem"` is
     * `"ethioaa"`). An addon that adds calendars adds their ids to it (declaration merging):
     *
     * ```ts
     * declare module "yugajs" {
     *   export namespace yuga {
     *     export interface Chronologies {
     *       "my-calendar": true;
     *     }
     *   }
     * }
     * ```
     *
     * NOTE: Not `"islamic"` and `"islamic-rgsa"`: no engine's Temporal reads them (and
     * `Intl.supportedValuesOf("calendar")` doesn't list them), so they are unknown ids, ignored at
     * runtime (the ISO calendar).
     */
    export interface Chronologies {
      buddhist: true;
      chinese: true;
      coptic: true;
      dangi: true;
      ethioaa: true;
      "ethiopic-amete-alem": true;
      ethiopic: true;
      gregory: true;
      hebrew: true;
      indian: true;
      "islamic-civil": true;
      "islamic-tbla": true;
      "islamic-umalqura": true;
      islamicc: true;
      iso8601: true;
      japanese: true;
      persian: true;
      roc: true;
    }

    /**
     * The id of a chronology (`"persian"`, `"hebrew"`…), a key of `Chronologies`.
     */
    export type Chronology = Extract<keyof Chronologies, string>;

    /**
     * What the chronology addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      chronology: {
        Requires: Id;
        Yuga: {
          /**
           * The same moment in another calendar (`"persian"`, `"islamic-umalqura"`, `"hebrew"`,
           * `"gregory"`, `"iso8601"`…, every calendar `Temporal` has), Temporal's `withCalendar`:
           * its years, months and dates are the calendar's (`year`, `month`, `day`, `daysInMonth`,
           * `set`, `startOf`, `endOf`, `add`, `subtract`, `diff`, `format` and the parsing of
           * `custom-parse-format`). The chronology is apart from the locale, which is the language
           * only: `locale("he")` keeps it, and a locale tag that names a calendar sets it
           * (`locale("he-u-ca-hebrew")` is the language `"he"` in the Hebrew calendar).
           *
           * NOTE: Months are 1-based like the core's, `month` is the ordinal month of the year (the
           * Hebrew Adar I is 5 in a leap year) and `monthCode` names it. The time and the day of
           * the week are the same in every calendar. `toTemporal()`, `toPlainDate()`, `toString()`
           * and `toLocaleString()` keep the chronology. These are ISO's: the weeks ( `weekOfYear`,
           * `localeWeekYear`, the `W` and `w` tokens), the default `format()` and the dates of the
           * recurrences of `yugajs/addons/recurrence` (its rules recur in the ISO calendar, or in
           * another one with `calendar`, RFC 7529), `diff(…, "year")` is whole months over 12 (the
           * months are the calendar's), and `exact: true` (an option of `diff` that needs the
           * `precise-diff` addon) counts ISO months. In the repeated hour of a fall back, setting a
           * date keeps the earlier offset. A two-digit `YY` of a parsed format is read as a year of
           * the ISO century (`"03"` is the year 2003 of the calendar), use `YYYY`.
           *
           * NOTE: Not `calendar(id)`: that is the calendar time of `yugajs/addons/calendar`
           * ("Tomorrow at 10:20 AM"), both addons can be installed together.
           *
           * NOTE: An unknown calendar is ignored, the copy keeps the instance's.
           */
          chronology(id: Chronology): yuga.Yuga<Ids>;

          /**
           * The code of the instance's month (`"M05L"` is a leap month), the same in every year,
           * where `month` is the position in the year. `"M01"` to `"M12"` in the ISO calendar,
           * `null` when invalid.
           */
          readonly monthCode: string;
        };
        Factory: {
          /**
           * The chronology of the instances the factory makes that don't name one, ISO by default
           * (a locale tag with a calendar sets it too: `yuga.locale("fa-u-ca-persian")`).
           */
          chronology(): Chronology;
          /**
           * A new factory whose chronology (the one of new instances that don't name one) is `id`,
           * the factory it's called on is left as it is. An unknown calendar is ignored: the result
           * is the same factory.
           *
           * @example
           *   const hebrew = yuga.chronology("hebrew");
           *   hebrew("2024-05-15").or(null)?.year; // 5784
           */
          chronology(id: Chronology): Factory<Ids>;
        };
        Options: {
          /**
           * The chronology of the instance (`"persian"`, `"hebrew"`…). The calendar its `locale`
           * names (`"he-u-ca-hebrew"`) by default, the chronology of a parsed instance, or the
           * global one. An unknown calendar is ignored.
           */
          chronology?: Chronology | undefined;
        };
      };
    }
  }
}

/**
 * The month of `first`'s year with a `monthCode`, `null` when there is none.
 */
const byMonthCode: Setting = (first, value, values, reject) => {
  const code = String(value);
  const id = first.calendarId;
  const common = reject
    ? ""
    : id === "hebrew"
      ? code === "M05L" && "M06"
      : (id === "chinese" || id === "dangi") &&
        /^M(0[1-9]|1[0-2])L$/.test(code) &&
        code.slice(0, 3);
  let found: Instance | null = null;

  for (let date = first; date.year === first.year; date = date.add(1, "month")) {
    const { monthCode } = <Instance & { monthCode: string }>date;

    if (monthCode === common) found = date;
    if (monthCode === code) {
      found = date;
      break;
    }
  }

  const { month, quarter } = values;

  // NOTE: A month given with the code has to be the same one.
  return quarter === undefined && (month === undefined || month === found?.month) ? found : null;
};

// NOTE: For the parts of a plain value, see `shared/plain-month-code.ts`.
setMonthCode(byMonthCode);

/**
 * The calendar of the keys of a `-u` extension (`-ca-persian`), the first one (`Intl`'s).
 */
const CA = /-ca((-\w{3,})+)/;

/**
 * The value of a key in a cache of at most 1000, built and kept when missing (a build that throws
 * keeps nothing).
 */
const cached = <T>(cache: Map<string, T>, key: string, build: () => T): T => {
  let value = cache.get(key);

  if (value === undefined) {
    value = build();
    if (cache.size > 999) cache.clear();
    cache.set(key, value);
  }

  return value;
};

/**
 * Temporal's ids of the calendar ids read (`"islamicc"` is `"islamic-civil"`), at most 1000.
 *
 * NOTE: perf, a Temporal date took 165 ns of the 400 of `chronology(id)`.
 */
const canonicals = new Map<string, string>();

/**
 * Whether the missing calendar of a limited `Temporal` was reported (see `canonical`).
 */
let isWarned = false;

/**
 * The calendar a string names (`[u-ca=hebrew]`, not one read by a format), `undefined` without one.
 */
const annotation = ({ parsable, format }: yuga.Config): string | undefined =>
  typeof parsable === "string" && !format ? /\[!?u-ca=([^\]]*)\]/i.exec(parsable)?.[1] : undefined;

/**
 * The instance as a zoned date time in its calendar. It must be valid.
 */
const zonedOf = (instance: Instance, id: string): Temporal.ZonedDateTime =>
  instance.$T!.withCalendar(id);

const { floor } = Math;

/**
 * A calendar of arithmetic rules: the day (since 1970-01-01) a year starts on, the lengths of the
 * months of a year of so many days, the mean length of a year, its months (0 for the Hebrew
 * calendar's 12 or 13, see `monthsBefore`), the last year the rules are Temporal's, the day the
 * year 1 starts on and the first year they are Temporal's again.
 */
type Arithmetic = [
  start: (year: number) => number,
  lengths: (days: number) => number[],
  mean: number,
  months: number,
  last: number,
  epoch: number,
  resume: number,
];

const define = (
  start: Arithmetic[0],
  lengths: Arithmetic[1],
  mean: number,
  months = 12,
  until = Infinity,
  resume = Infinity
): Arithmetic => {
  // NOTE: perf, the lengths of a year of so many days are built once (a calendar has 2, Hebrew 6).
  const built: number[][] = [];

  return [start, (days) => (built[days] ??= lengths(days)), mean, months, until, start(1), resume];
};

/**
 * Whether a year of a calendar is Temporal's rather than the rules' (between `last` and `resume`).
 */
const outside = (calendar: Arithmetic, year: number): boolean =>
  year > calendar[4] && year < calendar[6];

/**
 * The ISO calendar's months, with years `offset` after ISO's (the Japanese year is the ISO year,
 * its eras are apart).
 */
const gregorian = (offset: number): Arithmetic =>
  define(
    (year) => dayOf(year - offset, 1, 1),
    (days) => [31, days - 337, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
    365.2425
  );

/**
 * Twelve months of 30 days and 5 or 6 more every fourth year (Coptic, Ethiopic), from the day of
 * the epoch, `offset` years later for the Ethiopic Amete Alem.
 */
const coptic = (epoch: number, offset = 0): Arithmetic =>
  define(
    (year) => epoch + 365 * (year - offset - 1) + floor((year - offset) / 4),
    (days) => [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, days - 360],
    365.25,
    13
  );

/**
 * The tabular Islamic calendar: months of 30 and 29 days, 11 leap years in 30 (the last month has
 * 30), from the day of the epoch (a Friday for civil, a Thursday for `tbla`), Temporal's from the
 * year after `until` to the one before `resume`.
 */
const islamic = (epoch: number, until?: number, resume?: number): Arithmetic =>
  define(
    (year) => epoch + 354 * (year - 1) + floor((3 + 11 * year) / 30),
    (days) => [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, days - 325],
    10631 / 30,
    12,
    until,
    resume
  );

/**
 * The days from the Hebrew epoch to the molad of a year's Tishrei, a day later when that is a
 * Sunday, Wednesday or Friday.
 */
const elapsed = (year: number): number => {
  const months = floor((235 * year - 234) / 19);
  const days = 29 * months + floor((12084 + 13753 * months) / 25920);

  return 3 * (days + 1) - 7 * floor((3 * (days + 1)) / 7) < 3 ? days + 1 : days;
};

/**
 * The calendars computed with arithmetic (from Calendrical Calculations, Reingold and Dershowitz),
 * the same dates as Temporal's (see the tests). The others are Temporal's: Chinese and Dangi are
 * astronomical, Umm al-Qura's years 1300 to 1600 are a table, and in the Persian years after 1501
 * Temporal corrects the 33-year rule (1502 ends on 2124-03-19, a day before the rule's).
 *
 * NOTE: perf, Temporal takes about 150 ns to build any object (an ISO `PlainDate` too), the
 * arithmetic a few.
 */
const arithmetic: Record<string, Arithmetic | undefined> = {
  // NOTE: Own ids only (`valueOf` is a registered calendar's id too). `never` because the checker
  // doesn't read `__proto__: null` in a typed literal as the null prototype.
  __proto__: <never>null,
  japanese: gregorian(0),
  buddhist: gregorian(543),
  roc: gregorian(-1911),
  coptic: coptic(-615558),
  ethiopic: coptic(-716367),
  ethioaa: coptic(-716367, 5500),
  "islamic-civil": islamic(-492148),
  "islamic-tbla": islamic(-492149),
  // NOTE: Outside its table (the years 1300 to 1600), Umm al-Qura's years are civil ones, the rules
  // stop a year short of it on each side. WebKit on Linux counts the years from 1 to find a date
  // after the table, 50 ms a date at the end of the range.
  "islamic-umalqura": islamic(-492148, 1299, 1602),
  persian: define(
    (year) => -492268 + 365 * (year - 1) + floor((8 * year + 21) / 33),
    (days) => [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, days - 336],
    12053 / 33,
    12,
    1501
  ),
  // NOTE: Chaitra 1 is the 81st day of the ISO year, March 22 (21 in a leap year).
  indian: define(
    (year) => dayOf(year + 78, 1, 1) + 80,
    (days) => [days - 335, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30],
    365.2425
  ),
  // NOTE: A year starts a day or two after its molad when the year would be too long or too short.
  // Its length tells the months: Heshvan and Kislev have 29 or 30 days, a leap year (383 to 385)
  // has Adar I as its 6th month.
  hebrew: define(
    (year) => {
      const before = elapsed(year - 1);
      const days = elapsed(year);
      const after = elapsed(year + 1);

      return days - 2092590 + (after - days === 356 ? 2 : days - before === 382 ? 1 : 0);
    },
    (days) => {
      const kind = days % 10;
      const lengths = [
        30,
        kind > 4 ? 30 : 29,
        kind > 3 ? 30 : 29,
        29,
        30,
        29,
        30,
        29,
        30,
        29,
        30,
        29,
      ];

      if (days > 380) lengths.splice(5, 0, 30);

      return lengths;
    },
    35975351 / 98496,
    0
  ),
};

/**
 * The months before a year, for counting months across years: a Hebrew leap year has 13 months, 7
 * years in 19.
 */
const monthsBefore = (calendar: Arithmetic, year: number): number =>
  calendar[3] ? calendar[3] * year : floor((235 * year - 234) / 19);

/**
 * The months of a year, 13 in a Hebrew leap year.
 */
const monthsIn = (calendar: Arithmetic, year: number): number =>
  monthsBefore(calendar, year + 1) - monthsBefore(calendar, year);

/**
 * The `[year, month, date]` (the month from 1) of days since 1970-01-01, `undefined` past the last
 * year of the rules.
 */
const dateOf = (calendar: Arithmetic, day: number): number[] | undefined => {
  const [startOf, lengthsOf, mean, , , epoch] = calendar;
  let year = floor((day - epoch) / mean) + 1;
  let start = startOf(year);
  let next = startOf(year + 1);

  // NOTE: The mean puts the year at most one off.
  while (start > day) {
    next = start;
    start = startOf(--year);
  }
  while (next <= day) {
    start = next;
    next = startOf(++year + 1);
  }

  if (outside(calendar, year)) return undefined;

  const lengths = lengthsOf(next - start);
  let rest = day - start;
  let month = 0;

  while (rest >= lengths[month]!) rest -= lengths[month++]!;

  return [year, month + 1, rest + 1];
};

/**
 * The first day (since 1970-01-01) and the length of a month counted across years (see
 * `monthsBefore`), `undefined` past the last year of the rules.
 */
const monthAt = (calendar: Arithmetic, index: number): number[] | undefined => {
  const [startOf, lengthsOf, , months] = calendar;
  const year = floor(months ? index / months : (19 * index + 252) / 235);

  // NOTE: Far past the range of dates (about 7 million months), the months of a year are lost to
  // the precision of doubles and the loop below would never end.
  if (outside(calendar, year) || !(mathAbs(index) < 1e8)) return undefined;

  let day = startOf(year);
  const lengths = lengthsOf(startOf(year + 1) - day);
  let month = index - monthsBefore(calendar, year);
  const length = lengths[month]!;

  while (month > 0) day += lengths[--month]!;

  return [day, length];
};

/**
 * Whether a calendar (`idOf`) is Chinese or Dangi, lunisolar: its months start on new moons, a year
 * has 12 or 13 (see `hooks.months` and `hooks.add`), and they are read once a year (see
 * `lunarYearOf`). Whether the engine's months are lunar to the end of the range is `isLunar`.
 */
const lunar = (id: string): boolean => id === "chinese" || id === "dangi";

/**
 * Whether the engine can't add months to a day (since 1970-01-01) of the Chinese or Dangi calendar
 * `id`: WebKit's can't far from now (about 80,000 years on), and nothing can in the last month of
 * the range of dates.
 */
const cantAdd = (id: string, day: number): boolean => {
  try {
    lunarAt(id, day).add({ months: 1 });

    return false;
  } catch {
    return true;
  }
};

/**
 * Whether the engine's months of the Chinese (or Dangi) calendar are lunar to the end of the range,
 * by calendar. WebKit's (macOS and Linux) are ISO's past about 10,000 years, its `add` and `until`
 * count those (and take no time there). An engine that can't build the date isn't counted on
 * either.
 */
const lunarEngine: Record<string, boolean> = {};

const isLunar = (id: string): boolean =>
  (lunarEngine[id] ??= (() => {
    try {
      return new Temporal.PlainDate(275759, 1, 15, id).daysInMonth < 31;
    } catch {
      return false;
    }
  })());

/**
 * The days since 1970-01-01 of a Temporal date.
 */
const daysOf = (date: Temporal.PlainDate): number => {
  const { year, month, day } = date.withCalendar("iso8601");

  return dayOf(year, month, day);
};

/**
 * Whether days since 1970-01-01 are a date of Temporal's range (-271821-04-19 to 275760-09-13).
 */
const inRange = (day: number): boolean => day >= -100000001 && day <= 1e8;

/**
 * The arithmetic rules of a calendar (`idOf`) when they have the year, `undefined` for the
 * calendars and the years that are Temporal's.
 */
const rulesOf = (id: string, year: number): Arithmetic | undefined => {
  const calendar = arithmetic[id];

  return calendar && !outside(calendar, year) ? calendar : undefined;
};

/**
 * The months of the Chinese and Dangi years read so far, by calendar and year (at most 500): the
 * year, then the first day (since 1970-01-01) of each of its months and of the next year (only the
 * first and the next for a year whose months are Temporal's, see `lunarYearOf`).
 *
 * NOTE: perf, WebKit reads a Chinese date's `month` in 340 µs and its `year` in 160 µs far from
 * 2024 (45 and 20 µs in 2024), its `day` and `dayOfYear` in 17 µs. A year's months are read once,
 * with `year` once and `day` once or twice a month (about 500 µs, what a date took), then a date of
 * the year is a lookup.
 */
const lunarYears = new Map<string, number[]>();

/**
 * The Temporal date of a day (since 1970-01-01) in the Chinese or Dangi calendar `id`, it throws
 * past the range of dates.
 */
const lunarAt = (id: string, day: number): Temporal.PlainDate => {
  const [isoYear, isoMonth, isoDate] = isoOf(day);

  return new Temporal.PlainDate(isoYear, isoMonth, isoDate, id);
};

/**
 * The days of the Chinese or Dangi month that starts on a day (since 1970-01-01): its 30th day is
 * the next month's first, or its own 30th and the next day a first, `NaN` for any other (see
 * `lunarYearOf`). It throws where the month ends past the range of dates.
 */
const monthLength = (id: string, start: number): number => {
  const thirtieth = lunarAt(id, start + 29).day;

  return thirtieth === 1 ? 29 : thirtieth === 30 && lunarAt(id, start + 30).day === 1 ? 30 : NaN;
};

/**
 * The months (see `lunarYears`) of the Chinese or Dangi year that has a day (since 1970-01-01),
 * looked up in `year` and the one before it, `undefined` where Temporal can't read them (past the
 * range of dates).
 */
const lunarYearOf = (id: string, day: number, year: number): number[] | undefined => {
  for (const kept of [lunarYears.get(id + year), lunarYears.get(id + (year - 1))])
    if (kept && day >= kept[1]! && day < kept[kept.length - 1]!)
      return kept.length > 3 ? kept : undefined;

  const at = (of: number) => lunarAt(id, of);
  let months: number[] = [];
  let start = NaN;
  let end = NaN;

  try {
    const date = at(day);

    start = day - date.dayOfYear + 1;
    end = start + date.daysInYear;
    months = [date.year, start];

    // NOTE: A month has 29 or 30 days: its 30th day is the next month's first, or its own 30th and
    // the next day a first. Otherwise the year's months are Temporal's: far from now WebKit's months
    // are the ISO ones (where `isLunar` is false, its years near now are still lunar and kept), and
    // a few of its months have a day 0 (2057-09-28 is the Chinese M09 0).
    while (start < end) {
      const length = monthLength(id, start);

      months.push((start += length));
    }
  } catch {
    // NOTE: A month past the range of dates (the ends of the range), the year is Temporal's.
    start = NaN;
  }

  if (!months.length) return undefined;
  if (lunarYears.size > 499) lunarYears.clear();
  // NOTE: perf, a year whose months aren't kept is known too (its first and next first days), it
  // isn't read again.
  lunarYears.set(id + months[0], start === end ? months : [months[0]!, months[1]!, end]);

  return start === end ? months : undefined;
};

/**
 * The `[year, month, date]` (the month from 1) of a day (since 1970-01-01) in the ISO year `year`,
 * in the Chinese or Dangi calendar `id`, `undefined` where Temporal can't read the year (see
 * `lunarYearOf`).
 */
const lunarDateOf = (id: string, day: number, year: number): number[] | undefined => {
  const months = lunarYearOf(id, day, year);
  let month = 1;

  if (!months) return undefined;
  while (months[month + 1]! <= day) month++;

  return [months[0]!, month, day - months[month]! + 1];
};

/**
 * The first day (since 1970-01-01) of a month counted from the first of a Chinese or Dangi year
 * (from 0, past the year's months it is the next year's), `undefined` 1200 months away or more (or
 * `NaN`) or where Temporal can't read the years (see `lunarYearOf`).
 *
 * NOTE: The year is the one July of the same ISO year is in (or it is Temporal's).
 */
const lunarMonthAt = (id: string, year: number, index: number): number | undefined => {
  const step = (months: number[], by: number) =>
    lunarYearOf(id, by > 0 ? months[months.length - 1]! : months[1]! - 1, months[0]! + by);
  // NOTE: More than 100 years away (or `NaN`) is Temporal's, without reading the years between.
  let months = mathAbs(index) < 1200 ? lunarYearOf(id, dayOf(year, 7, 1), year) : undefined;

  if (months?.[0] === year)
    for (let steps = 0; months && steps < 100; steps++) {
      const count = months.length - 2;

      if (index >= 0 && index < count) return months[index + 1];
      if (index < 0) {
        months = step(months, -1);
        index += months ? months.length - 2 : 0;
      } else {
        index -= count;
        months = step(months, 1);
      }
    }

  return undefined;
};

/**
 * The first day (since 1970-01-01) of a month counted from the first of the Chinese or Dangi year
 * (from 0) of the earliest date of the range, `undefined` for any other year, a month before the
 * one of the earliest date or more than 13 months after it.
 *
 * NOTE: That year starts before the range, where Temporal can't read it (see `lunarYearOf`). The
 * first of the month of the earliest date is its day minus its date, the months after it follow
 * from their lengths (read in the range). The first of a month can be before the range, as the
 * arithmetic calendars' can: only the day it adds up to has to be within it.
 */
const lunarEarliest = (id: string, year: number, index: number): number | undefined => {
  // NOTE: Nothing is built for an index far from the year's months (or `NaN`).
  if (!(index >= 0 && index < 26)) return undefined;

  try {
    const { year: kept, month, day } = lunarAt(id, -100000001);
    let first = -100000001 - day + 1;

    if (year !== kept || index < month - 1 || index > month + 12) return undefined;
    // NOTE: Only WebKit reaches the fallback: its Temporal gives ISO-style months (31 days) this far
    // out, where a month isn't a lunar one, so `monthLength` is `NaN`.
    for (let ordinal = month - 1; ordinal < index; ordinal++)
      /* v8 ignore next -- @preserve */
      first += monthLength(id, first) || lunarAt(id, Math.max(first, -100000001)).daysInMonth;

    return first;
  } catch {
    return undefined;
  }
};

type Id = "chronology" | "locales" | "format";

/**
 * Adds `chronology()` and `chronology(id)` to instances, `yuga.chronology(id?)` and the
 * `chronology` of a config: the calendars of every `Temporal` calendar, and what `month`, `date`
 * and `year` need to work in them. `yugajs/addons/chronology`.
 *
 * Core reads and writes the wall clock through `yuga.$.calendar`, the hooks it has for another
 * calendar's fields, so the methods that move through years, months and dates (`set`, `add`,
 * `startOf`…) are core's. An instance keeps its calendar in a field of its own (`$k`, apart from
 * the locale, its language), so every method that returns an instance keeps it too, and `Intl`
 * writes the names of both (a formatter by locale and calendar).
 *
 * `dayOfYear()` of `yugajs/addons/day-of-year` and `isLeapYear()` of `yugajs/addons/is-leap-year`
 * are the calendar's (through `yuga.$.calendar`), whichever order the addons are installed in.
 */
export const chronology: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "chronology",
  requires: [locales, formatAddon],
  install({ Class: Yuga, yuga: factory }) {
    const prototype = <yuga.Mutable<Id>>Yuga.prototype;
    const { calendar: hooks, formatToken, isoWallOf, previous } = factory.$;

    const calendars = hooks;
    const guess: (epoch?: number) => string = factory.tz.guess;

    /**
     * `yuga.$.calendar`, set when the addon is installed (`known` and `names` are read from it).
     */

    /**
     * Temporal's id of a calendar (`"islamicc"` is `"islamic-civil"`), `""` for an unknown one.
     * Unknown ids aren't kept.
     */
    const canonical = (id: string | undefined): string => {
      try {
        // NOTE: perf, nothing (most configs) isn't looked up, Temporal throws for it.
        return id
          ? /^iso8601$/i.test(id) || calendars.known?.(id)
            ? id.toLowerCase()
            : cached(canonicals, id, () => new Temporal.PlainDate(1970, 1, 1, id).calendarId)
          : "";
      } catch {
        // NOTE: Without `Temporal` this throws, the id isn't read as unknown.
        void Temporal.PlainDate;

        // NOTE: `temporal-polyfill/global` has ISO and Gregorian only, a calendar it can't make
        // would be ignored without a word. As `locales` warns: bundlers replace the text
        // `process.env.NODE_ENV`, and without a `process` it throws, which is caught.
        try {
          if (
            // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for a bracket access.
            process.env.NODE_ENV !== "production" &&
            !isWarned &&
            /^(buddhist|chinese|coptic|dangi|ethioaa|ethiopic(-amete-alem)?|hebrew|indian|islamic(c|-civil|-tbla|-umalqura)|japanese|persian|roc)$/i.test(
              id!
            )
          ) {
            // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it.
            const { warn } = console;

            isWarned = true;
            warn(
              `yugajs: this Temporal has no "${id}" calendar, so it's ignored. With temporal-polyfill, load temporal-polyfill/full/global rather than temporal-polyfill/global`
            );
          }
        } catch {}

        return "";
      }
    };

    /**
     * Temporal's id of the calendar of a locale tag (see `CA`), `""` for none or an unknown one
     * (`Intl` ignores those).
     */
    const tagged = (tag: string | undefined): string => {
      const keys = typeof tag === "string" && extension.exec(tag.toLowerCase());

      // NOTE: perf, a name without a calendar isn't looked up.
      // NOTE: `false` and `null` (no tag, or one with a calendar) are none for `canonical`, like `undefined`.
      return canonical(<string | undefined>(keys && !keys[1] && CA.exec(keys[0])?.[1]!.slice(1)));
    };

    /**
     * The last chronology `idOf` read and its calendar.
     */
    let last = "";
    let lastId = "";

    /**
     * The calendar of a chronology for the hooks (called on every `add` and `startOf` of a year or
     * month, instances in the ISO calendar pay a lookup), `""` when its fields are ISO's (the ISO
     * and Gregorian calendars, and an unknown id of `Yuga.create`).
     *
     * NOTE: perf, most instances have the chronology of the last one.
     */
    const idOf = (kind: string): string => {
      if (kind === last) return lastId;

      const id = canonical(kind);

      // NOTE: An unknown id isn't kept, `yuga.define({ calendars })` can make it known.
      return ((last = id ? kind : ""), (lastId = id === "gregory" || id === "iso8601" ? "" : id));
    };

    /**
     * The `Intl` formatters of the names of a locale, calendar and time zone (and style), at most 1000.
     */
    const formatters = new Map<string, Intl.DateTimeFormat>();

    /**
     * `yuga.$.intlName`, set when the addon is installed.
     */

    /**
     * `yuga.tz.guess`, core's system time zone (read once), set when the addon is installed.
     */

    /**
     * A part of the date of epoch milliseconds as `Intl` writes it in a locale, calendar and time
     * zone, `undefined` where `Intl` can't (ICU's Chinese calendar throws near the end of the
     * range).
     *
     * NOTE: The names come from `Intl`, a formatter for each locale, calendar, time zone and style.
     */
    const partOf = (
      locale: yuga.Locale,
      calendar: string,
      zone: string,
      epoch: number,
      type: "month" | "era",
      style: "long" | "short" | "narrow",
      withDay?: boolean
    ): string | undefined => {
      let parts: Intl.DateTimeFormatPart[];

      try {
        parts = cached(
          formatters,
          `${locale.name}|${calendar}|${zone}|${type}|${style}|${withDay}`,
          () =>
            new Intl.DateTimeFormat(intlName(intlTag(locale)), {
              calendar,
              timeZone: zone,
              [type]: style,
              day: withDay ? "numeric" : undefined,
            })
        ).formatToParts(epoch);
      } catch {
        return undefined;
      }

      // NOTE: A month alone has what follows it (Japanese's "5月").
      const from = parts.findIndex((part) => part.type === type);

      return parts
        .filter((__, at) => at === from || (type === "month" && !withDay && at > from))
        .map((part) => part.value)
        .join("");
    };

    /**
     * A part of an instance's date in its locale and calendar, see `partOf`. Where `Intl` can't
     * write it, the month is its number (from 1) and the era is empty.
     */
    const instancePartOf = (
      instance: Instance,
      locale: yuga.Locale,
      type: "month" | "era",
      style: "long" | "short",
      withDay?: boolean
    ): string =>
      calendars.names?.(instance, type, style, withDay, locale.name) ??
      partOf(
        locale,
        idOf(instance.$k) || "gregory",
        instance.$z ?? guess(instance.$e),
        instance.$e,
        type,
        style,
        withDay
      ) ??
      (type === "month" ? String(instance.month) : "");

    /**
     * The month names of a locale and an arithmetic calendar, by style and template form and by the
     * months of the year (a Hebrew leap year has Adar I and II), at most 1000.
     */
    const names = new Map<string, string[]>();

    /**
     * The name of an instance's month in its locale and calendar.
     *
     * NOTE: perf, `formatToParts` takes about 800 ns. The names of an arithmetic calendar are the
     * same every year with the same months, they are written once (from the dates of the instance's
     * year) and read by the month. Before 1583, `Intl` has Julian dates in the Gregorian calendars
     * (its Japanese months aren't Temporal's), the names are read off the instance.
     */
    const monthName = (
      instance: Instance,
      locale: yuga.Locale,
      style: "long" | "short",
      withDay: boolean
    ): string => {
      const id = idOf(instance.$k);
      const [y, M] = wallOf(instance);
      const calendar = rulesOf(id, y);

      // NOTE: `$c` is always set on an instance of a chronology.
      if (!calendar || (<Writable>instance).$c![10]! < 1583)
        return instancePartOf(instance, locale, "month", style, withDay);

      const months = monthsIn(calendar, y);
      const key = `${locale.name}|${id}|${style}|${withDay}|${months}`;
      let list = names.get(key);

      if (!list) {
        list = [];

        // NOTE: A month of the last year can be past the range of dates (`Intl` throws), its own name
        // is read.
        for (let month = 0; month < months; month++) {
          // NOTE: The middle of the month, an engine whose calendar is a day off from the rules
          // (WebKit's Hebrew years on Linux) still names the month, and the 5 or 6 days of the Coptic
          // and Ethiopic 13th month are its own (their 15th was the next year's first month).
          const [first, length] = monthAt(calendar, monthsBefore(calendar, y) + month)!;
          const day = first! + (length! >> 1);
          const name =
            mathAbs(day) <= 1e8 && partOf(locale, id, "UTC", day * 864e5, "month", style, withDay);

          if (typeof name !== "string")
            return instancePartOf(instance, locale, "month", style, withDay);

          list.push(name);
        }

        if (names.size > 999) names.clear();
        names.set(key, list);
      }

      return list[M]!;
    };

    const fromWall: (wall: number[], zone?: string, prefer?: Instance) => number =
      factory.$.fromWall;

    /**
     * The ISO date of an instance as days since 1970-01-01.
     */
    const isoDayOf = (instance: Instance): number => {
      const [year, month, date] = isoWallOf(instance);

      return dayOf(year!, month! + 1, date!);
    };

    /**
     * The epoch milliseconds of a day (since 1970-01-01) and a time in a time zone, see `fromWall`.
     *
     * NOTE: The date is written out rather than overflowing January 1970: past `Date`'s range,
     * `fromWall` moves a wall clock by 400 years toward the year 0, which has to be the date's.
     */
    const epochOf = (day: number, time: number[], zone?: string, prefer?: Instance): number => {
      const [year, month, date] = isoOf(day);

      return fromWall([year, month - 1, date, ...time], zone, prefer);
    };

    /**
     * The chronology of a config: its own, the calendar its locale names, the parsed instance's or
     * the factory's (see `yuga.$.calendar.chronology`). An unknown calendar is the next one.
     */
    const resolve = <() => string>factory.locale;
    const setLocale = <
      (
        input: string | yuga.LocalePack | { readonly default: yuga.LocalePack },
        packs?: readonly yuga.Pack[]
      ) => yuga.Factory<Id>
    >factory.locale;
    /**
     * The calendar of a locale tag core resolves, `""` for the others (an unknown locale keeps the
     * locale, and the chronology too).
     */
    const resolvedTag = (tag: string | undefined): string => {
      const id = tagged(tag);

      return id && factory.$.localeName!(<string>tag) ? id : "";
    };
    /**
     * The calendar a parsable is in: an instance's, the one its text names, or a Temporal value's
     * other than ISO's (a value in ISO's is read in the factory's chronology).
     */
    const ownCalendar = (config: yuga.Config): string => {
      const { parsable } = config;

      if (factory.isYuga(parsable)) return parsable.$k;

      const id = (<Partial<Temporal.PlainDate> | null | undefined>parsable)?.calendarId;

      return canonical(annotation(config) ?? (id === "iso8601" ? undefined : id)) || hooks.id;
    };

    const chronologyOf = (config: yuga.Config & { chronology?: yuga.Chronology }): string =>
      canonical(config.chronology) || resolvedTag(config.locale) || ownCalendar(config);

    hooks.chronology = chronologyOf;

    // NOTE: Called when an instance is created, with the fields of the ISO calendar built first. An
    // instance parsed from a config gets the config's chronology first.
    hooks.fields = (instance, config) => {
      if (config) {
        const writable = <Writable>instance;
        const named = annotation(config);

        writable.$k = chronologyOf(config);

        // NOTE: -3 is "unknown-calendar" (see `Yuga#reason`), an unknown time zone keeps its own.
        if (writable.$n === -1 && named !== undefined && !canonical(named)) writable.$n = -3;
      }

      const id = idOf(instance.$k);

      if (id && instance.$v) {
        const writable = <Writable>instance;

        // NOTE: A call builds the fields, the ISO ones (the wall clock), not a clone's cache.
        const fields = (writable.$c = fieldsAt(writable.$e, writable.$z));
        const calendar = arithmetic[id];

        // NOTE: The ISO date at indexes 10 to 12, after the offset and its window (the system's
        // time zone has neither until they are read).
        fields[10] = fields[0]!;
        fields[11] = fields[1]!;
        fields[12] = fields[2]!;

        // NOTE: The ISO fields are the wall clock, a date in another calendar needs no time zone (and
        // the ends of the range of epochs are inside the range of dates, in any calendar).
        const isoDay = dayOf(fields[0]!, fields[1]! + 1, fields[2]!);
        const [year, month, date] =
          (calendar && dateOf(calendar, isoDay)) ||
          (lunar(id) && lunarDateOf(id, isoDay, fields[0]!)) ||
          (({ year: y, month: M, day }) => [y, M, day])(
            new Temporal.PlainDate(fields[0]!, fields[1]! + 1, fields[2]!, id)
          );

        // NOTE: perf, 32-bit integers keep the cache an array of small integers.
        fields[0] = year! | 0;
        fields[1] = (month! - 1) | 0;
        fields[2] = date! | 0;

        return fields;
      }

      // NOTE: Only the constructor calls this, before `$c` is set, so there are no fields to keep.
      return undefined;
    };

    hooks.fromWall = (of, wall, zone, prefer) => {
      const id = idOf((<Instance>of).$k ?? chronologyOf(<yuga.Config>of));

      if (!id) return undefined;

      // NOTE: Dates overflow the same as `Date`'s (month 12 is the first of the next year): the
      // month is added to the first of the year, then the days to the first of the month. The time
      // is core's, with the ISO date.
      const [year, month, date, ...time] = wall;
      const whole = mathTrunc(year!);
      const calendar = rulesOf(id, whole);
      const start = calendar?.[0](whole);
      const day =
        calendar && monthAt(calendar, monthsBefore(calendar, whole) + mathTrunc(month!))?.[0];

      // NOTE: The first of the year and of the month are day numbers, not Temporal's dates, so they
      // may be past the range (the first of the month of the earliest date is): only the date they
      // add up to has to be within it, `epochOf` writes it out as an ISO date. The epoch is then
      // within the range of epochs. This is what `set("date")` far from the ends gets from core's
      // arithmetic, which skips `fromWall` there (see `sameWindow`).
      if (day !== undefined && start !== undefined) {
        const result = day + mathTrunc(date!) - 1;

        return inRange(result) ? epochOf(result, time, zone, prefer) : NaN;
      }

      // NOTE: The Chinese and Dangi year of the earliest date starts before the range, where Temporal
      // can't read it (see `lunarYearOf`), nor can its first of the year (it throws): the months come
      // from the date of the earliest day instead (see `lunarEarliest`), and only the date they add
      // up to has to be within the range, as in the arithmetic calendars'.
      const index = mathTrunc(month!);
      const first = lunar(id)
        ? (lunarMonthAt(id, whole, index) ?? lunarEarliest(id, whole, index))
        : undefined;

      if (first !== undefined) {
        const result = first + mathTrunc(date!) - 1;

        return inRange(result) ? epochOf(result, time, zone, prefer) : NaN;
      }

      try {
        const iso = Temporal.PlainDate.from({
          calendar: id,
          year: mathTrunc(year!),
          month: 1,
          day: 1,
        })
          .add({ months: mathTrunc(month!) })
          .add({ days: mathTrunc(date!) - 1 })
          .withCalendar("iso8601");

        return fromWall([iso.year, iso.month - 1, iso.day, ...time], zone, prefer);
      } catch {
        return NaN;
      }
    };

    // NOTE: The months between their year months, whatever the dates.
    hooks.months = (a, b) => {
      const id = idOf(a.$k);

      if (!id) return undefined;

      const calendar = arithmetic[id];
      const from = calendar && dateOf(calendar, isoDayOf(a));
      const to = calendar && dateOf(calendar, isoDayOf(b));

      if (from && to)
        return (
          monthsBefore(calendar, to[0]!) + to[1]! - monthsBefore(calendar, from[0]!) - from[1]!
        );

      if (!lunar(id)) return (b.year - a.year) * 12 + b.month - a.month;

      // NOTE: Not Temporal's `until`, whose time grows with the square of the span (a second for
      // 20,000 Chinese years). The other calendars have 12 months a year. A Chinese (and Dangi) month
      // starts on a new moon: the days between the first days of the months over the mean synodic
      // month are within 0.04 of a whole number of months, in the whole range of dates.
      const lunarCount = Math.round((isoDayOf(b) - b.day - isoDayOf(a) + a.day) / 29.530588853);

      // NOTE: An engine whose months aren't lunar (WebKit's ISO ones past about 10,000 years) has
      // them in `hooks.add` (Temporal's): the count is the months its `add` takes to the month of `b`.
      // A month has at most 31 days, the days left over 31 are months that don't pass it (nor the
      // end of the range), a few steps. Not its `until`, which WebKit on Linux doesn't count the same
      // as its `add` (8,000 years short from now to the end of the range), and whose time grows with
      // the square of the span where its months are lunar.
      // NOTE: Where the engine can't add months (WebKit's past about 80,000 years), `hooks.add` moves a
      // date by the mean month: the whole months are the ones it takes to reach `b` from `a`.
      const moon = (): number => {
        const at = (months: number) =>
          a.$e + (mathMin(a.day, 29) - a.day + Math.round(months * 29.530588853)) * 864e5;
        const forward = b.$e >= a.$e;
        let months = Math.trunc((b.$e - at(0)) / (29.530588853 * 864e5));

        // NOTE: The whole months toward `b`: the last date of the steps that doesn't pass it.
        if (forward) {
          while (at(months + 1) <= b.$e) months++;
          while (at(months) > b.$e) months--;
        } else {
          while (at(months - 1) >= b.$e) months--;
          while (at(months) < b.$e) months++;
        }

        return months;
      };

      if (!isLunar(id)) {
        // NOTE: Where the engine can't add months, `hooks.add` moves by the mean month.
        if (cantAdd(id, isoDayOf(a)) || cantAdd(id, isoDayOf(b))) return moon();

        try {
          const start = zonedOf(a, id).toPlainDate();
          const end = zonedOf(b, id).toPlainDate();
          let count = 0;

          for (let tries = 0; tries < 99; tries++) {
            const moved = start.add({ months: count });

            if (moved.year === end.year && moved.monthCode === end.monthCode) return count;

            const days = daysOf(end) - daysOf(moved);

            count += mathTrunc(days / 31) || Math.sign(days);
          }
        } catch {}
      }

      return lunarCount;
    };

    /**
     * The epoch of an instance's time on a day (since 1970-01-01), the date of `hooks.add` clamped
     * to the end of the month (Temporal's `"constrain"`). A set keeps the offset of the instance in
     * a repeated hour (`fromWall`'s `prefer`), `add` is Temporal's `"compatible"`.
     */
    const onDay = (instance: Instance, day: number, prefer?: boolean): number =>
      epochOf(
        day,
        [instance.hour, instance.minute, instance.second, instance.millisecond],
        instance.$z,
        prefer ? instance : undefined
      );

    // NOTE: Years, quarters and months, core moves the days (the same in every calendar).
    hooks.add = (instance, value, unit, prefer) => {
      const id = idOf(instance.$k);
      const [y, M, D] = wallOf(instance);
      // NOTE: The rules of a year that is Temporal's still count its months (12, Hebrew's are always
      // the rules').
      const calendar = arithmetic[id];
      // NOTE: Truncated the same as core (`Date`'s setters): the year and month it lands on.
      const by = (current: number, times: number) => mathTrunc(current + value * times) - current;
      const years = unit === "y" ? by(y, 1) : 0;
      const months = unit === "y" ? 0 : by(M, unit === "q" ? 3 : 1);

      // NOTE: Nothing added is the instance itself (the second 01:30 of a DST fall back too), and far
      // past the range of dates (or `NaN`) is invalid without Temporal.
      if (years === 0 && months === 0) return instance.$e;
      if (!(mathAbs(years * 12 + months) < 1e8)) return NaN;

      if (calendar) {
        const year = y + years;
        let month = M;

        // NOTE: A year keeps the month code (Temporal's `"constrain"`): Adar I (`M05L`) is Adar in a
        // common Hebrew year, the months after it move by one.
        if (!calendar[3] && years) {
          const leap = monthsIn(calendar, y) > 12;
          const to = monthsIn(calendar, year) > 12;

          if (leap && !to && M > 5) month--;
          else if (!leap && to && M > 4) month++;
        }

        const found = monthAt(calendar, monthsBefore(calendar, year) + month + months);

        if (found) return onDay(instance, found[0]! + mathMin(D, found[1]!) - 1, prefer);
      }

      try {
        let date: Temporal.PlainDate;

        if (calendar) {
          // NOTE: perf, the month of a year that is Temporal's (Umm al-Qura's table, the Persian years
          // after 1501) is built from its fields, not Temporal's `add` (whose time grows with the
          // months, half a millisecond for 3 million Umm al-Qura months in V8). A year has 12 months.
          const index = 12 * (y + years) + M + months;
          const year = floor(index / 12);

          date = Temporal.PlainDate.from({
            calendar: id,
            year,
            month: index - 12 * year + 1,
            day: D,
          });
        } else if (months && lunar(id) && isLunar(id)) {
          // NOTE: perf, Temporal's `add` of Chinese (and Dangi) months takes time that grows with
          // them (30 ms for 6.77 million in V8). A month starts on a new moon (see `hooks.months`):
          // the first day of the month so many months on is within 2 days of the mean synodic
          // month's, its 16th day is in it (or the month is past the range of dates). A leap month is
          // a month, the same as Temporal's.
          const estimate = isoDayOf(instance) - D + 1 + Math.round(months * 29.530588853);
          const middle = mathMin(Math.max(estimate + 15, -1e8), 1e8);
          const [year, month, day] = isoOf(middle);
          const read = new Temporal.PlainDate(year, month, day, id);
          const first = middle - read.day + 1;

          return mathAbs(first - estimate) < 9
            ? onDay(instance, first + mathMin(D, read.daysInMonth) - 1, prefer)
            : NaN;
        } else {
          try {
            if (months && lunar(id) && cantAdd(id, isoDayOf(instance))) throw new RangeError();

            date = zonedOf(instance, id)
              .toPlainDate()
              .add(unit === "y" ? { years } : { months });
          } catch (error) {
            if (!(months && lunar(id))) throw error;

            // NOTE: An engine whose months aren't lunar far from now (WebKit's) can't add them past
            // about 80,000 years: the month is the moon's, the mean synodic month (see above).
            return onDay(
              instance,
              isoDayOf(instance) - D + Math.round(months * 29.530588853) + mathMin(D, 29),
              prefer
            );
          }
        }

        const { year, month, day } = date.withCalendar("iso8601");

        return onDay(instance, dayOf(year, month, day), prefer);
      } catch {
        return NaN;
      }
    };

    hooks.bounds = (instance, unit, weekStart, which) => {
      const id = idOf(instance.$k);
      // NOTE: `$c` is always set on an instance of a chronology.
      const fields = (<Writable>instance).$c!;
      const [y, M] = wallOf(instance);
      const calendar = rulesOf(id, y);
      let start: number | undefined;
      let end: number | undefined;
      // NOTE: The fourth quarter has every month from the 10th (some years have 13), it ends with the
      // year.
      const toYearEnd = unit === "y" || (unit === "q" && instance.quarter === 4);
      // NOTE: The position of the first month of the unit in the year.
      const month = unit === "y" ? 0 : unit === "q" ? 3 * instance.quarter - 3 : M;

      if (unit === "w" || unit === "d") {
        // NOTE: A day is the same in every calendar, the ISO date's.
        const days = unit === "w" ? 7 : 1;

        start = isoDayOf(instance) - (days > 1 ? (fields[7]! - weekStart + 7) % 7 : 0);
        end = start + days;
      } else if (calendar) {
        // NOTE: Quarters are 3 months from the first of the year, by position.
        const first = monthsBefore(calendar, y) + month;
        const [day, length] = monthAt(calendar, first)!;

        start = day;
        end =
          unit === "M"
            ? day! + length!
            : monthAt(calendar, toYearEnd ? monthsBefore(calendar, y + 1) : first + 3)?.[0];
      } else if (lunar(id)) {
        // NOTE: perf, Temporal's Chinese and Dangi months are slow in WebKit (see `lunarYears`).
        start = lunarMonthAt(id, y, month);
        end =
          start === undefined
            ? undefined
            : toYearEnd
              ? lunarMonthAt(id, y + 1, 0)
              : lunarMonthAt(id, y, month + (unit === "M" ? 1 : 3));
      }

      // NOTE: Temporal's dates are within its range (the first day, then the next first day when
      // the end is read), and either bound past the range of epochs is both (it throws).
      if (end !== undefined) {
        const at = (day: number) => epochOf(day, [0, 0, 0, 0], instance.$z);
        const from = which === 2 ? NaN : at(start!);
        const to = which === 1 ? NaN : inRange(end) ? at(end) - 1 : NaN;

        return inRange(start!) && (which < 3 || (from === from && to === to))
          ? [from, to]
          : [NaN, NaN];
      }

      try {
        const zoned = zonedOf(instance, id);
        const date = zoned.toPlainDate();
        const newYear = () => date.with({ month: 1, day: 1 });
        const first =
          unit === "y"
            ? newYear()
            : date.with({
                month: unit === "q" ? month + 1 : date.month,
                day: 1,
              });
        // NOTE: Read for the end only, it can be past the range of dates (`Temporal` throws).
        const next = () =>
          toYearEnd ? newYear().add({ years: 1 }) : first.add({ months: unit === "q" ? 3 : 1 });

        const at = (day: Temporal.PlainDate) =>
          day.toZonedDateTime(zoned.timeZoneId).epochMilliseconds;

        return [which === 2 ? NaN : at(first), which === 1 ? NaN : at(next()) - 1];
      } catch {
        return [NaN, NaN];
      }
    };

    prototype.chronology = function (this: Instance, id: string) {
      // NOTE: An unknown calendar is ignored, the copy keeps the instance's.
      const k = canonical(id) || this.$k;

      return (
        <yuga.Yuga<Id> | undefined>calendars.switchCalendar?.(this, k, this) ??
        Yuga.create(this.$e, this.$z, this.$l, k, this.$n)
      );
    };

    // NOTE: An unknown calendar is ignored, the result is the same factory.
    factory.chronology = ((id?: string) =>
      id === undefined
        ? hooks.id
        : factory.$.derive({
            k: canonical(id) || hooks.id,
          })) as yuga.Factory<Id>["chronology"];

    // NOTE: A locale tag with a calendar sets the chronology too (`"he-u-ca-hebrew"`), core keeps the
    // language. An unknown calendar is ignored, the same as an unknown language.
    const localeOf = previous("locale");

    prototype.locale = function (this: Instance, preset?: string) {
      const result = localeOf.f!.call(this, <string>preset);
      const id = resolvedTag(preset);

      return id && id !== this.$k
        ? (<yuga.Yuga<Id> | undefined>calendars.switchCalendar?.(this, id, result) ??
            Yuga.create(this.$e, this.$z, result.$l, id, this.$n))
        : result;
    };

    factory.locale = <yuga.Factory<Id>["locale"]>(
      ((
        input?: string | yuga.LocalePack | { readonly default: yuga.LocalePack },
        packs?: readonly yuga.Pack[]
      ) => {
        if (input === undefined) return resolve();

        // NOTE: A factory has the chronology of the tag too: one factory for the locale and the calendar.
        // An unknown calendar is ignored, the same as an unknown language.
        const pack = typeof input === "object" && input !== null ? input : undefined;
        const tag =
          typeof input === "string"
            ? input
            : pack && "default" in pack
              ? pack.default?.tag
              : pack?.tag;
        const k = typeof tag === "string" ? resolvedTag(tag) : "";
        const loaded = setLocale(input, packs);

        return k ? loaded.chronology(<yuga.Chronology>k) : loaded;
      })
    );

    Object.defineProperty(prototype, "monthCode", {
      configurable: true,
      get(this: Instance): string | null {
        const id = idOf(this.$k);
        const { year: y } = this;
        const calendar = rulesOf(id, y);
        let { month } = this;

        if (!this.$v) return null;
        if (id && !calendar) return zonedOf(this, id).monthCode;

        // NOTE: A Hebrew leap year has Adar I (`M05L`) as its 6th month, the months after it are one
        // later than their codes.
        if (calendar && !calendar[3] && monthsIn(calendar, y) > 12)
          if (month === 6) return "M05L";
          else if (month > 6) month--;

        return `M${pad(month)}`;
      },
    });

    // NOTE: `set`'s month code, from the first day of the year: the first day of its month. A leap
    // month the year lacks is the one Temporal's `"constrain"` takes, Adar (`M06`) for Adar I.
    settingsOf(factory.$)["monthCode"] = byMonthCode;

    // NOTE: The one the class had: ISO's, or another addon's.
    const daysInMonth = propertyOf(prototype, "daysInMonth");

    Object.defineProperty(prototype, "daysInMonth", {
      configurable: true,
      get(this: Instance): number {
        const id = idOf(this.$k);

        if (!id) return <number>daysInMonth.get!.call(this);
        if (!this.$v) return NaN;

        const calendar = rulesOf(id, this.year);

        return (
          (calendar &&
            monthAt(calendar, monthsBefore(calendar, this.year) + this.month - 1)?.[1]) ??
          zonedOf(this, id).daysInMonth
        );
      },
    });

    // NOTE: The default format (ISO 8601) is in the ISO calendar, the fields are the calendar's. A
    // template that isn't a string is the default.
    const formatBefore = previous("format");

    prototype.format = function (this: Instance, template?: string) {
      const own = template || "";

      return idOf(this.$k) && !own
        ? Yuga.create(this.$e, this.$z, this.$l, "iso8601").format()
        : formatBefore.f!.call(this, own || undefined);
    };

    // NOTE: Hooks rather than wrappers of `dayOfYear()` and `isLeapYear()`, read when they are called,
    // so the addons can be installed in any order.
    hooks.dayOfYear = (instance) => {
      const id = idOf(instance.$k);

      if (!id) return undefined;
      if (!instance.$v) return NaN;

      const { year: y } = instance;
      const calendar = rulesOf(id, y);

      return calendar ? isoDayOf(instance) - calendar[0](y) + 1 : zonedOf(instance, id).dayOfYear;
    };
    hooks.inLeapYear = (instance) => {
      const id = idOf(instance.$k);

      if (!id) return undefined;
      if (!instance.$v) return false;

      const { year: y } = instance;
      const calendar = rulesOf(id, y);

      if (!calendar) return zonedOf(instance, id).inLeapYear;
      // NOTE: A leap year has a 13th month in the Hebrew calendar, a day more in the others.
      if (!calendar[3]) return monthsIn(calendar, y) > 12;

      const days = calendar[0](y + 1) - calendar[0](y);

      return days === 355 || days === 366;
    };

    // NOTE: The month names of each template form (`D MMMM` has the names used in a date), for
    // instances in another calendar. The others are the token's own (`formatToken` returns it).
    for (const token of ["MMM", "MMMM"])
      for (const inDate of [false, true]) {
        const style = token === "MMM" ? "short" : "long";
        const other = formatToken(
          token,
          (instance, locale, format) =>
            // NOTE: A calendar with its own names (a registered one, built in or not) comes first.
            calendars.names?.(instance, "month", style, inDate, locale.name) ??
            (idOf(instance.$k)
              ? monthName(instance, locale, style, inDate)
              : other!(instance, locale, format)),
          inDate
        );
      }

    // NOTE: Moment.js's era tokens: `N` the abbreviated era (`AD`), `NNNN` its name, and the era's
    // year (`yyyy`, at least 4 digits). The Gregorian era in the ISO calendar.
    formatToken("N", (instance, locale) => instancePartOf(instance, locale, "era", "short"));
    formatToken("NNNN", (instance, locale) => instancePartOf(instance, locale, "era", "long"));
    formatToken("yyyy", (instance) => {
      const id = idOf(instance.$k);
      const { year: y } = instance;

      // NOTE: perf, the Gregorian era's year is arithmetic (the year 0 is 1 BCE), another calendar's
      // can depend on the date (the Japanese eras).
      return pad(
        id ? (({ eraYear, year }) => eraYear ?? year)(zonedOf(instance, id)) : y > 0 ? y : 1 - y,
        4
      );
    });
  },
});
