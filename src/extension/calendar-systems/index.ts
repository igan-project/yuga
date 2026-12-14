import type { yuga } from "yugajs";
import { dayOf, isoOf } from "./days.js";

type Instance = yuga.Yuga;

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * The calendar of the instance (`"persian"`, `"islamic-umalqura"`, `"hebrew"`, `"gregory"`,
       * `"iso8601"`…, every calendar `Temporal` has), `"iso8601"` by default. Temporal's
       * `calendarId`, see `withCalendar` to change it.
       */
      calendarId(): string;

      /**
       * The same moment in another calendar (`"persian"`, `"islamic-umalqura"`, `"hebrew"`,
       * `"gregory"`, `"iso8601"`…, every calendar `Temporal` has), Temporal's `withCalendar`: its
       * years, months and dates are the calendar's (`year()`, `month()`, `date()`, `daysInMonth()`,
       * their setters, `startOf`, `endOf`, `add`, `subtract`, `diff`, `format` and the parsing of
       * `custom-parse-format`). The calendar is part of the instance's locale (`"en-u-ca-persian"`,
       * which `locale()` returns), and a locale such as `"fa-IR-u-ca-persian"` sets it. A locale
       * without a calendar keeps the instance's: `withCalendar("hebrew").locale("he")` is
       * `"he-u-ca-hebrew"`, use `withCalendar("iso8601")` (or `"he-u-ca-iso8601"`) to leave it.
       *
       * NOTE: Months are 0-based like the core's, `month()` is the ordinal month of the year (the
       * Hebrew Adar I is 5 in a leap year) and `monthCode()` names it. The time and the day of the
       * week are the same in every calendar. These are ISO's: the weeks (`week()`, `isoWeek()`,
       * `weekYear()`, the `W` and `w` tokens), `toPlainDate()`, `toTemporal()`, `toString()`, the
       * default `format()` and the recurrences of `yugajs/plugin/recurrence` (RFC 5545 has the ISO
       * calendar only), `diff(…, "year")` is whole months over 12 (the months are the calendar's),
       * and `exact: true` counts ISO months. In the repeated hour of a fall back, setting a date
       * keeps the earlier offset. A two-digit `YY` of a parsed format is read as a year of the ISO
       * century (`"03"` is the year 2003 of the calendar), use `YYYY`.
       *
       * NOTE: Not named `calendar(id)`: that is the calendar time of `yugajs/extension/calendar`
       * ("Tomorrow at 10:20 AM"), both extensions can be installed together.
       *
       * NOTE: An unknown calendar is an invalid instance (Temporal throws a `RangeError`).
       */
      withCalendar(id: "iso8601"): yuga.Yuga;
      withCalendar(id: "gregory"): yuga.Yuga;
      withCalendar(id: "persian"): yuga.Yuga;
      withCalendar(id: "islamic"): yuga.Yuga;
      withCalendar(id: "islamic-civil"): yuga.Yuga;
      withCalendar(id: "islamic-tbla"): yuga.Yuga;
      withCalendar(id: "islamic-umalqura"): yuga.Yuga;
      withCalendar(id: "hebrew"): yuga.Yuga;
      withCalendar(id: "chinese"): yuga.Yuga;
      withCalendar(id: "dangi"): yuga.Yuga;
      withCalendar(id: "japanese"): yuga.Yuga;
      withCalendar(id: "buddhist"): yuga.Yuga;
      withCalendar(id: "roc"): yuga.Yuga;
      withCalendar(id: "coptic"): yuga.Yuga;
      withCalendar(id: "ethiopic"): yuga.Yuga;
      withCalendar(id: "ethioaa"): yuga.Yuga;
      withCalendar(id: "indian"): yuga.Yuga;
      withCalendar(id: string): yuga.Yuga;

      /**
       * The code of the instance's month (`"M05L"` is a leap month), the same in every year, where
       * `month()` is the position in the year. `"M01"` to `"M12"` in the ISO calendar, empty when
       * invalid.
       */
      monthCode(): string;
    }

    export interface Factory {
      /**
       * The calendar of new instances, ISO by default (the same as the global `locale`, which it
       * sets: `yuga.calendar("persian")` is `yuga.locale("en-u-ca-persian")` in `en`). Returns the
       * calendar in use. An unknown calendar is ignored.
       */
      calendar(id?: string): string;
    }
  }
}

/**
 * The calendar of a locale name (`-u-ca-persian`, with the values of other keywords before it), the
 * part before it, and the one after. Read in the part before `beforePrivateUse` only.
 */
const CA = /(-u(?:-[a-z\d]{2,8})*?)-ca((?:-[a-z\d]{3,8})+)/;

/**
 * The part of a locale name before its private use part (`-x-`, its `-u-ca` isn't an extension).
 */
const beforePrivateUse = (name: string): string => {
  const at = name.indexOf("-x-");

  // NOTE: perf, a name without one (most) isn't copied.
  return at < 0 ? name : name.slice(0, at);
};

/**
 * The calendar ids of locale names for the hooks, `""` for the ISO calendar (and Gregorian, whose
 * fields are the same). Bounded by the locales.
 */
const ids = new Map<string, string>();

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
 * NOTE: perf, a Temporal date took 165 ns of the 400 of `withCalendar(id)`.
 */
const canonicals = new Map<string, string>();

/**
 * Temporal's id of a calendar (`"islamicc"` is `"islamic-civil"`), `""` for an unknown one (or
 * anything but a string, where Temporal throws). Unknown ids aren't kept.
 */
const canonical = (id: string): string => {
  try {
    return cached(canonicals, id, () => new Temporal.PlainDate(1970, 1, 1, id).calendarId);
  } catch {
    return "";
  }
};

/**
 * The calendar of a locale name, `undefined` for none or an unknown one (`Intl` ignores those).
 */
const known = (name: string): string | undefined => {
  const id = CA.exec(beforePrivateUse(name))?.[2]!.slice(1);

  // NOTE: perf, a name without a calendar isn't looked up (2 µs).
  return (id && canonical(id)) || undefined;
};

/**
 * The last name `idOf` read and its calendar.
 */
let last = "";
let lastId = "";

/**
 * `known` for the hooks (called on every `add` and `startOf` of a year or month, instances in the
 * ISO calendar pay a lookup), `""` when its fields are ISO's.
 *
 * NOTE: perf, most instances have the locale of the last one.
 */
const idOf = (name: string): string => {
  if (name === last) return lastId;

  let id = ids.get(name);

  if (id === undefined) {
    id = known(name);
    ids.set(name, (id = id === "gregory" || id === "iso8601" ? "" : (id ?? "")));
  }

  return ((last = name), (lastId = id));
};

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
  if (outside(calendar, year) || !(Math.abs(index) < 1e8)) return undefined;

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
 * The months (see `lunarYears`) of the Chinese or Dangi year that has a day (since 1970-01-01),
 * looked up in `year` and the one before it, `undefined` where Temporal can't read them (past the
 * range of dates).
 */
const lunarYearOf = (id: string, day: number, year: number): number[] | undefined => {
  for (const kept of [lunarYears.get(id + year), lunarYears.get(id + (year - 1))])
    if (kept && day >= kept[1]! && day < kept[kept.length - 1]!)
      return kept.length > 3 ? kept : undefined;

  const at = (of: number) => {
    const [isoYear, isoMonth, isoDate] = isoOf(of);

    return new Temporal.PlainDate(isoYear!, isoMonth!, isoDate!, id);
  };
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
      const thirtieth = at(start + 29).day;
      const length = thirtieth === 1 ? 29 : thirtieth === 30 && at(start + 30).day === 1 ? 30 : NaN;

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
  let months = Math.abs(index) < 1200 ? lunarYearOf(id, dayOf(year, 7, 1), year) : undefined;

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
 * The `Intl` formatters of the names of a locale, calendar and time zone (and style), at most 1000.
 */
const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * `yuga.$.intlName`, set when the extension is installed.
 */
let intlName: yuga.Utils["intlName"];

/**
 * A part of the date of epoch milliseconds as `Intl` writes it in a locale, calendar and time zone,
 * `undefined` where `Intl` can't (ICU's Chinese calendar throws near the end of the range).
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
        new Intl.DateTimeFormat(intlName(locale.name), {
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
    .filter((_, at) => at === from || (type === "month" && !withDay && at > from))
    .map((part) => part.value)
    .join("");
};

/**
 * A part of an instance's date in its locale and calendar, see `partOf`. Where `Intl` can't write
 * it, the month is its number (from 1) and the era is empty.
 */
const instancePartOf = (
  instance: Instance,
  locale: yuga.Locale,
  type: "month" | "era",
  style: "long" | "short",
  withDay?: boolean
): string =>
  partOf(
    locale,
    idOf(instance.$l) || "gregory",
    instance.$z ?? Temporal.Now.timeZoneId(),
    instance.$e,
    type,
    style,
    withDay
  ) ?? (type === "month" ? String(instance.M + 1) : "");

/**
 * The month names of a locale and an arithmetic calendar, by style and template form and by the
 * months of the year (a Hebrew leap year has Adar I and II), at most 1000.
 */
const names = new Map<string, string[]>();

/**
 * The name of an instance's month in its locale and calendar.
 *
 * NOTE: perf, `formatToParts` takes about 800 ns. The names of an arithmetic calendar are the same
 * every year with the same months, they are written once (from the dates of the instance's year)
 * and read by the month. Before 1583, `Intl` has Julian dates in the Gregorian calendars (its
 * Japanese months aren't Temporal's), the names are read off the instance.
 */
const monthName = (
  instance: Instance,
  locale: yuga.Locale,
  style: "long" | "short",
  withDay: boolean
): string => {
  const id = idOf(instance.$l);
  const { y, M } = instance;
  const calendar = rulesOf(id, y);

  if (!calendar || (<{ $c: number[] }>(<unknown>instance)).$c[10]! < 1583)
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
        Math.abs(day) <= 1e8 && partOf(locale, id, "UTC", day * 864e5, "month", style, withDay);

      if (typeof name !== "string")
        return instancePartOf(instance, locale, "month", style, withDay);

      list.push(name);
    }

    if (names.size > 999) names.clear();
    names.set(key, list);
  }

  return list[M]!;
};

/**
 * Adds `withCalendar(id)` and `calendarId()` to instances, the calendars of every `Temporal`
 * calendar, and what `month`, `date` and `year` need to work in them.
 * `yugajs/extension/calendar-systems`.
 *
 * Core reads and writes the wall clock through `yuga.$.calendar`, the hooks it has for another
 * calendar's fields, so the methods that move through years, months and dates (`set`, `add`,
 * `startOf`…) are core's. An instance in another calendar keeps it in its locale (`"fa-u-ca-
 * persian"`), so every method that returns an instance keeps it too.
 *
 * `dayOfYear()` of `yugajs/extension/day-of-year` and `isLeapYear()` of
 * `yugajs/extension/is-leap-year` are the calendar's (through `yuga.$.calendar`), whichever order
 * the extensions are installed in.
 */
export const calendarSystems: yuga.Extension<undefined> = (_, Yuga, factory) => {
  const { prototype } = Yuga;
  const { calendar: hooks, formatToken, isoWallOf } = factory.$;

  intlName = factory.$.intlName;
  const { daysInMonth } = prototype;
  const fromWall = <(wall: number[], zone?: string, prefer?: Instance) => number>factory.$.fromWall;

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

    return fromWall([year!, month! - 1, date!, ...time], zone, prefer);
  };

  /**
   * The names of `named` by locale name and calendar, bounded by the locales (at most 512 built out
   * of `Intl`, and the registered ones) and the calendars.
   *
   * NOTE: perf, building and registering a name took 160 ns of `withCalendar(id)` (new strings to
   * look up), the same name is the same locale.
   */
  const localeNames = new Map<string, Map<string, string>>();

  /**
   * The name of a locale with a calendar (the same locale without it for ISO), registered: a locale
   * of its own that has the data of the one it is made of.
   */
  const named = (base: string, calendar: string): string => {
    let byCalendar = localeNames.get(base);
    let name = byCalendar?.get(calendar);

    if (name === undefined) {
      // NOTE: Every `ca` key of the `-u` extension goes (with or without a value), and so does a
      // `-u` left without keys, `Intl` rejects it. The calendar goes after the `-u` keys (or in a
      // `-u` of its own), before the private use part.
      const before = beforePrivateUse(base);
      const rest = base.slice(before.length);
      const head = before.replace(/-u(?![^-])((?:-[a-z\d]{2,8})*)/, (_match, keys: string) => {
        const kept = keys.replace(/-ca(?![^-])(?:-[a-z\d]{3,8}(?![^-]))*/g, "");

        return kept && `-u${kept}`;
      });
      // NOTE: The locale without the calendar is resolved (built out of `Intl` when it's a tag),
      // the one of the calendar has its data.
      const stripped = factory.locale(head + rest, undefined, true) ?? head + rest;
      const full =
        head.replace(/-u(?![^-])(?:-[a-z\d]{2,8})*|$/, (keys) => `${keys || "-u"}-ca-${calendar}`) +
        rest;

      name =
        calendar === "iso8601"
          ? stripped
          : (factory.locale(
              full,
              factory.locales[full] ??
                Object.create(factory.locales[stripped] ?? factory.en, { name: { value: full } }),
              true
            ) ?? full);

      if (!byCalendar) localeNames.set(base, (byCalendar = new Map()));
      byCalendar.set(calendar, name);
    }

    return name;
  };

  // NOTE: An unknown calendar is ignored (the `calendar` option of a config).
  hooks.locale = (name, id) => {
    const calendar = canonical(id);

    return calendar ? named(name, calendar) : undefined;
  };

  // NOTE: Setting only the language keeps the calendar: `withCalendar("hebrew").locale("he")` is
  // `he-u-ca-hebrew`. A name with a calendar of its own (`-u-ca-gregory`, `-u-ca-iso8601`) sets it.
  hooks.carry = (name, from) => {
    // NOTE: perf, an ISO locale (most of them) has nothing to carry, one lookup of its last name.
    const id = idOf(from) && !CA.test(name) && known(from);

    return id ? named(name, id) : name;
  };

  // NOTE: Called when an instance is created, with the fields of the ISO calendar built first.
  hooks.fields = (instance) => {
    const id = idOf(instance.$l);

    if (id && instance.$v) {
      const writable = <{ $c?: number[] }>(<unknown>instance);

      // NOTE: A call builds the fields, the ISO ones (the wall clock), not a clone's cache.
      writable.$c = undefined;
      instance.year();

      const fields = writable.$c!;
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

      // NOTE: perf, 32-bit integers keep the cache an array of small integers (see `integer`).
      fields[0] = year! | 0;
      fields[1] = (month! - 1) | 0;
      fields[2] = date! | 0;

      return fields;
    }

    // NOTE: perf, ISO fields (a clone's in `locale`) are kept, another calendar's are dropped.
    const fields = (<{ $c?: number[] }>(<unknown>instance)).$c;

    return fields && fields.length > 10 ? undefined : fields;
  };

  hooks.fromWall = (of, wall, zone, prefer) => {
    const id = idOf((<Instance>of).$l ?? factory.$.localeOf(<yuga.Config>(<unknown>of)).name);

    if (!id) return undefined;

    // NOTE: Dates overflow the same as `Date`'s (month 12 is the first of the next year): the
    // month is added to the first of the year, then the days to the first of the month. The time
    // is core's, with the ISO date.
    const [year, month, date, ...time] = wall;
    const whole = Math.trunc(year!);
    const calendar = rulesOf(id, whole);
    const start = calendar?.[0](whole);
    const day =
      calendar && monthAt(calendar, monthsBefore(calendar, whole) + Math.trunc(month!))?.[0];

    // NOTE: Temporal's dates are within its range on the way (the first of the year and of the
    // month), the epoch is within the range of epochs.
    if (day !== undefined && start !== undefined)
      return inRange(start) && inRange(day)
        ? epochOf(day + Math.trunc(date!) - 1, time, zone, prefer)
        : NaN;

    const first = lunar(id) ? lunarMonthAt(id, whole, Math.trunc(month!)) : undefined;

    if (first !== undefined) return epochOf(first + Math.trunc(date!) - 1, time, zone, prefer);

    try {
      const iso = Temporal.PlainDate.from({
        calendar: id,
        year: Math.trunc(year!),
        month: 1,
        day: 1,
      })
        .add({ months: Math.trunc(month!) })
        .add({ days: Math.trunc(date!) - 1 })
        .withCalendar("iso8601");

      return fromWall([iso.year, iso.month - 1, iso.day, ...time], zone, prefer);
    } catch {
      return NaN;
    }
  };

  // NOTE: The months between their year months, whatever the dates.
  hooks.months = (a, b) => {
    const id = idOf(a.$l);

    if (!id) return undefined;

    const calendar = arithmetic[id];
    const from = calendar && dateOf(calendar, isoDayOf(<Instance>a));
    const to = calendar && dateOf(calendar, isoDayOf(<Instance>b));

    if (from && to)
      return (
        monthsBefore(calendar!, to[0]!) + to[1]! - monthsBefore(calendar!, from[0]!) - from[1]!
      );

    if (!lunar(id)) return (b.y - a.y) * 12 + b.M - a.M;

    // NOTE: Not Temporal's `until`, whose time grows with the square of the span (a second for
    // 20,000 Chinese years). The other calendars have 12 months a year. A Chinese (and Dangi) month
    // starts on a new moon: the days between the first days of the months over the mean synodic
    // month are within 0.04 of a whole number of months, in the whole range of dates.
    const lunarCount = Math.round((isoDayOf(b) - b.D - isoDayOf(a) + a.D) / 29.530588853);

    // NOTE: An engine whose months aren't lunar (WebKit's ISO ones past about 10,000 years) has
    // them in `hooks.add` (Temporal's): the count is the months its `add` takes to the month of `b`.
    // A month has at most 31 days, the days left over 31 are months that don't pass it (nor the
    // end of the range), a few steps. Not its `until`, which WebKit on Linux doesn't count the same
    // as its `add` (8,000 years short from now to the end of the range), and whose time grows with
    // the square of the span where its months are lunar.
    if (!isLunar(id)) {
      try {
        const start = zonedOf(<Instance>a, id).toPlainDate();
        const end = zonedOf(<Instance>b, id).toPlainDate();
        let count = 0;

        for (let tries = 0; tries < 99; tries++) {
          let moved: Temporal.PlainDate;

          try {
            moved = start.add({ months: count });
          } catch {
            // NOTE: The date is past the range: the steps don't pass the month of `b`, only its
            // month can be (with a date later than `b`'s at an end of the range).
            return count;
          }

          if (moved.year === end.year && moved.monthCode === end.monthCode) return count;

          const days = daysOf(end) - daysOf(moved);

          count += Math.trunc(days / 31) || Math.sign(days);
        }
      } catch {
        // NOTE: The engine can't (WebKit's dates about 80,000 years on), the moon still can.
      }
    }

    return lunarCount;
  };

  /**
   * The epoch of an instance's time on a day (since 1970-01-01), the date of `hooks.add` clamped to
   * the end of the month (Temporal's `"constrain"`). A set keeps the offset of the instance in a
   * repeated hour (`fromWall`'s `prefer`), `add` is Temporal's `"compatible"`.
   */
  const onDay = (instance: Instance, day: number, prefer?: boolean): number =>
    epochOf(
      day,
      [instance.h, instance.m, instance.s, instance.ms],
      instance.$z,
      prefer ? instance : undefined
    );

  // NOTE: Years, quarters and months, core moves the days (the same in every calendar).
  hooks.add = (instance, value, unit, prefer) => {
    const id = idOf(instance.$l);
    const { y, M, D } = instance;
    // NOTE: The rules of a year that is Temporal's still count its months (12, Hebrew's are always
    // the rules').
    const calendar = arithmetic[id];
    // NOTE: Truncated the same as core (`Date`'s setters): the year and month it lands on.
    const by = (current: number, times: number) => Math.trunc(current + value * times) - current;
    const years = unit === "y" ? by(y, 1) : 0;
    const months = unit === "y" ? 0 : by(M, unit === "q" ? 3 : 1);

    // NOTE: Nothing added is the instance itself (the second 01:30 of a DST fall back too), and far
    // past the range of dates (or `NaN`) is invalid without Temporal.
    if (years === 0 && months === 0) return instance.$e;
    if (!(Math.abs(years * 12 + months) < 1e8)) return NaN;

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

      if (found) return onDay(instance, found[0]! + Math.min(D, found[1]!) - 1, prefer);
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
        const middle = Math.min(Math.max(estimate + 15, -1e8), 1e8);
        const [year, month, day] = isoOf(middle);
        const read = new Temporal.PlainDate(year!, month!, day!, id);
        const first = middle - read.day + 1;

        return Math.abs(first - estimate) < 9
          ? onDay(instance, first + Math.min(D, read.daysInMonth) - 1, prefer)
          : NaN;
      } else
        date = zonedOf(instance, id)
          .toPlainDate()
          .add(unit === "y" ? { years } : { months });

      const { year, month, day } = date.withCalendar("iso8601");

      return onDay(instance, dayOf(year, month, day), prefer);
    } catch {
      return NaN;
    }
  };

  hooks.bounds = (instance, unit, weekStart, which) => {
    const id = idOf(instance.$l);
    const fields = (<{ $c: number[] }>(<unknown>instance)).$c;
    const { y, M } = instance;
    const calendar = rulesOf(id, y);
    let start: number | undefined;
    let end: number | undefined;

    if (unit === "w" || unit === "d" || unit === "D") {
      // NOTE: A day is the same in every calendar, the ISO date's.
      const days = unit === "w" ? 7 : 1;

      start = isoDayOf(instance) - (days > 1 ? (fields[7]! - weekStart + 7) % 7 : 0);
      end = start + days;
    } else if (calendar) {
      // NOTE: Quarters are 3 months from the first of the year, by position.
      const first = monthsBefore(calendar, y) + (unit === "y" ? 0 : M - (unit === "q" ? M % 3 : 0));
      const [day, length] = monthAt(calendar, first)!;

      start = day;
      end =
        unit === "M"
          ? day! + length!
          : monthAt(calendar, unit === "y" ? monthsBefore(calendar, y + 1) : first + 3)?.[0];
    } else if (lunar(id)) {
      // NOTE: perf, Temporal's Chinese and Dangi months are slow in WebKit (see `lunarYears`).
      const first = unit === "y" ? 0 : M - (unit === "q" ? M % 3 : 0);

      start = lunarMonthAt(id, y, first);
      end =
        start === undefined
          ? undefined
          : unit === "y"
            ? lunarMonthAt(id, y + 1, 0)
            : lunarMonthAt(id, y, first + (unit === "M" ? 1 : 3));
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
      let first = date;
      let step: Temporal.DurationLike = { years: 1 };

      if (unit === "M" || unit === "q") {
        first = date.with({
          month: unit === "q" ? date.month - ((date.month - 1) % 3) : date.month,
          day: 1,
        });
        step = { months: unit === "q" ? 3 : 1 };
      } else {
        first = date.with({ month: 1, day: 1 });
      }

      const at = (day: Temporal.PlainDate) =>
        day.toZonedDateTime(zoned.timeZoneId).epochMilliseconds;

      return [which === 2 ? NaN : at(first), which === 1 ? NaN : at(first.add(step)) - 1];
    } catch {
      return [NaN, NaN];
    }
  };

  prototype.calendarId = function (this: Instance) {
    return known(this.$l) ?? "iso8601";
  };

  // NOTE: An unknown calendar is an invalid instance (Temporal throws a `RangeError`).
  prototype.withCalendar = function (this: Instance, id: string) {
    const calendar = canonical(id);

    return calendar
      ? Yuga.create(this.$e, this.$z, named(this.$l, calendar))
      : Yuga.create(NaN, this.$z, this.$l);
  } as Instance["withCalendar"];

  // NOTE: An unknown calendar is ignored, the calendar in use stays.
  factory.calendar = (id?: string) => {
    const calendar = id && canonical(id);
    const { carry } = hooks;

    // NOTE: The ISO calendar is the name without one, which `carry` would give the old calendar.
    hooks.carry = undefined;
    if (calendar) factory.locale(named(factory.locale()!, calendar));
    hooks.carry = carry;

    return known(factory.locale()!) ?? "iso8601";
  };

  prototype.monthCode = function (this: Instance) {
    const id = idOf(this.$l);
    const { y, M } = this;
    const calendar = rulesOf(id, y);
    let month = M + 1;

    if (!this.$v) return "";
    if (id && !calendar) return zonedOf(this, id).monthCode;

    // NOTE: A Hebrew leap year has Adar I (`M05L`) as its 6th month, the months after it are one
    // later than their codes.
    if (calendar && !calendar[3] && monthsIn(calendar, y) > 12)
      if (month === 6) return "M05L";
      else if (month > 6) month--;

    return `M${String(month).padStart(2, "0")}`;
  };

  prototype.daysInMonth = function (this: Instance) {
    const id = idOf(this.$l);

    if (!id) return daysInMonth.call(this);
    if (!this.$v) return NaN;

    const calendar = rulesOf(id, this.y);

    return (
      (calendar && monthAt(calendar, monthsBefore(calendar, this.y) + this.M)?.[1]) ??
      zonedOf(this, id).daysInMonth
    );
  };

  // NOTE: The ISO date, `Date`'s string and the default format (ISO 8601) are in the ISO calendar,
  // the fields are the calendar's.
  for (const name of <("toPlainDate" | "toString" | "format")[]>[
    "toPlainDate",
    "toString",
    "format",
  ]) {
    const method = <Function>prototype[name];

    // NOTE: Only `format` takes an argument, a template (one that isn't a string is the default).
    prototype[name] = <never>function (this: Instance, template?: string) {
      const own = name === "format" && typeof template === "string" ? template : "";

      return idOf(this.$l) && !own
        ? Yuga.create(this.$e, this.$z, named(this.$l, "iso8601"))[name]()
        : method.call(this, own || undefined);
    };
  }

  // NOTE: Hooks rather than wrappers of `dayOfYear()` and `isLeapYear()`, read when they are called,
  // so the extensions can be installed in any order.
  hooks.dayOfYear = (instance) => {
    const id = idOf(instance.$l);

    if (!id) return undefined;
    if (!instance.$v) return NaN;

    const { y } = instance;
    const calendar = rulesOf(id, y);

    return calendar ? isoDayOf(instance) - calendar[0](y) + 1 : zonedOf(instance, id).dayOfYear;
  };
  hooks.inLeapYear = (instance) => {
    const id = idOf(instance.$l);

    if (!id) return undefined;
    if (!instance.$v) return false;

    const { y } = instance;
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
          idOf(instance.$l)
            ? monthName(instance, locale, style, inDate)
            : other!(instance, locale, format),
        inDate
      );
    }

  // NOTE: Moment.js's era tokens: `N` the abbreviated era (`AD`), `NNNN` its name, and the era's
  // year (`yyyy`, at least 4 digits). The Gregorian era in the ISO calendar.
  formatToken("N", (instance, locale) => instancePartOf(instance, locale, "era", "short"));
  formatToken("NNNN", (instance, locale) => instancePartOf(instance, locale, "era", "long"));
  formatToken("yyyy", (instance) => {
    const id = idOf(instance.$l);
    const { y } = instance;

    // NOTE: perf, the Gregorian era's year is arithmetic (the year 0 is 1 BCE), another calendar's
    // can depend on the date (the Japanese eras).
    return String(
      id ? (({ eraYear, year }) => eraYear ?? year)(zonedOf(instance, id)) : y > 0 ? y : 1 - y
    ).padStart(4, "0");
  });
};
