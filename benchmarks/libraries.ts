import { yuga } from "yugajs";
import { TZDate, tz } from "@date-fns/tz";
import {
  add,
  addDays,
  addHours,
  addMilliseconds,
  addMonths,
  addQuarters,
  addYears,
  differenceInDays,
  differenceInHours,
  differenceInMilliseconds,
  differenceInMonths,
  differenceInWeeks,
  differenceInYears,
  endOfHour,
  endOfMonth,
  format,
  fromUnixTime,
  getDate,
  getDay,
  getDaysInMonth,
  getHours,
  getISOWeek,
  getMilliseconds,
  getMinutes,
  getMonth,
  getQuarter,
  getSeconds,
  getTime,
  getUnixTime,
  getYear,
  isAfter,
  isBefore,
  isEqual,
  isSameDay,
  isSameHour,
  isSameISOWeek,
  isSameMonth,
  isSameWeek,
  isSameYear,
  isValid,
  parse,
  parseISO,
  set,
  setDate,
  setDay,
  setHours,
  setISOWeek,
  setMilliseconds,
  setMinutes,
  setMonth,
  setQuarter,
  setSeconds,
  setYear,
  startOfDay,
  startOfHour,
  startOfISOWeek,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  toDate,
} from "date-fns";
import { fr } from "date-fns/locale";
import dayjs from "dayjs";
import "dayjs/locale/fr.js";
import { DateTime, Settings } from "luxon";
import moment from "moment";
import "moment/locale/fr.js";
import type { TestContext } from "vitest";

// NOTE: Day.js's plugins and yugajs's extensions are installed by each benchmark file, only the
// ones its benchmarks use: a plugin wraps core methods (`advancedFormat` wraps `format`, `utc` wraps
// parsing and offsets), installing one a file doesn't use would slow every benchmark in it. Vitest
// runs each file in its own module graph, so one file's plugins don't reach another's.

// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

/**
 * NOTE: Vitest turns module exports into getters, destructure these once outside of the benchmarked
 * functions so the getter isn't part of the measurement.
 */
export const libraries: {
  yuga: typeof yuga;
  dayjs: typeof dayjs;
  DateTime: typeof DateTime;
  Settings: typeof Settings;
  moment: typeof moment;
} = { yuga, dayjs, DateTime, Settings, moment };

/**
 * NOTE: date-fns is plain functions over native `Date`, imported one by one (no instance, nothing
 * to install). Time zones go through `@date-fns/tz`'s `TZDate`, a `Date` whose fields read in its
 * time zone, which every function accepts. Its benchmarks call these on the fixtures' own `Date`s,
 * or on a `new TZDate(+date, zone)`.
 */
export const dateFns: {
  add: typeof add;
  addDays: typeof addDays;
  addHours: typeof addHours;
  addMilliseconds: typeof addMilliseconds;
  addMonths: typeof addMonths;
  addQuarters: typeof addQuarters;
  addYears: typeof addYears;
  differenceInDays: typeof differenceInDays;
  differenceInHours: typeof differenceInHours;
  differenceInMilliseconds: typeof differenceInMilliseconds;
  differenceInMonths: typeof differenceInMonths;
  differenceInWeeks: typeof differenceInWeeks;
  differenceInYears: typeof differenceInYears;
  endOfHour: typeof endOfHour;
  endOfMonth: typeof endOfMonth;
  format: typeof format;
  fromUnixTime: typeof fromUnixTime;
  getDate: typeof getDate;
  getDay: typeof getDay;
  getDaysInMonth: typeof getDaysInMonth;
  getHours: typeof getHours;
  getISOWeek: typeof getISOWeek;
  getMilliseconds: typeof getMilliseconds;
  getMinutes: typeof getMinutes;
  getMonth: typeof getMonth;
  getQuarter: typeof getQuarter;
  getSeconds: typeof getSeconds;
  getTime: typeof getTime;
  getUnixTime: typeof getUnixTime;
  getYear: typeof getYear;
  isAfter: typeof isAfter;
  isBefore: typeof isBefore;
  isEqual: typeof isEqual;
  isSameDay: typeof isSameDay;
  isSameHour: typeof isSameHour;
  isSameISOWeek: typeof isSameISOWeek;
  isSameMonth: typeof isSameMonth;
  isSameWeek: typeof isSameWeek;
  isSameYear: typeof isSameYear;
  isValid: typeof isValid;
  parse: typeof parse;
  parseISO: typeof parseISO;
  set: typeof set;
  setDate: typeof setDate;
  setDay: typeof setDay;
  setHours: typeof setHours;
  setISOWeek: typeof setISOWeek;
  setMilliseconds: typeof setMilliseconds;
  setMinutes: typeof setMinutes;
  setMonth: typeof setMonth;
  setQuarter: typeof setQuarter;
  setSeconds: typeof setSeconds;
  setYear: typeof setYear;
  startOfDay: typeof startOfDay;
  startOfHour: typeof startOfHour;
  startOfISOWeek: typeof startOfISOWeek;
  startOfMonth: typeof startOfMonth;
  startOfWeek: typeof startOfWeek;
  startOfYear: typeof startOfYear;
  subMonths: typeof subMonths;
  toDate: typeof toDate;
  TZDate: typeof TZDate;
  tz: typeof tz;
  fr: typeof fr;
} = {
  add,
  addDays,
  addHours,
  addMilliseconds,
  addMonths,
  addQuarters,
  addYears,
  differenceInDays,
  differenceInHours,
  differenceInMilliseconds,
  differenceInMonths,
  differenceInWeeks,
  differenceInYears,
  endOfHour,
  endOfMonth,
  format,
  fromUnixTime,
  getDate,
  getDay,
  getDaysInMonth,
  getHours,
  getISOWeek,
  getMilliseconds,
  getMinutes,
  getMonth,
  getQuarter,
  getSeconds,
  getTime,
  getUnixTime,
  getYear,
  isAfter,
  isBefore,
  isEqual,
  isSameDay,
  isSameHour,
  isSameISOWeek,
  isSameMonth,
  isSameWeek,
  isSameYear,
  isValid,
  parse,
  parseISO,
  set,
  setDate,
  setDay,
  setHours,
  setISOWeek,
  setMilliseconds,
  setMinutes,
  setMonth,
  setQuarter,
  setSeconds,
  setYear,
  startOfDay,
  startOfHour,
  startOfISOWeek,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  toDate,
  TZDate,
  tz,
  fr,
};

export const fixtures: {
  iso: string;
  date: Date;
  later: Date;
  zone: string;
  monthEnd: Date;
  dstDay: Date;
} = {
  iso: "2024-05-15T10:20:30.000Z",
  date: new Date(2024, 4, 15, 10, 20, 30, 40),
  later: new Date(2024, 4, 16, 10, 20, 30, 40),
  // NOTE: A time zone other than the system's, with DST.
  zone: "Europe/Berlin",
  monthEnd: new Date(2024, 0, 31, 10, 20, 30, 40),
  // NOTE: The day before the US springs forward, a DST day in the system time zone of the US.
  dstDay: new Date(2024, 2, 9, 2, 30),
};

/**
 * Reads one field of a benchmark's result, so the work a library defers is timed for every library:
 * yugajs builds the fields of a new instance when one is read (Moment.js reads its `Date`'s getters
 * then), Day.js and luxon when the instance is created. A result nobody reads would leave yugajs's
 * work out and charge the others for theirs. A date of any library reads its day of the month,
 * anything else (a string, a number, a duration) is returned as it is.
 */
export const settle = (result: unknown): unknown => {
  if (typeof result !== "object" || result === null) return result;
  // NOTE: date-fns's native `Date`s and `@date-fns/tz`'s `TZDate`s.
  if (result instanceof Date) return result.getDate();
  // NOTE: yugajs, Day.js and Moment.js.
  if (typeof (<{ date?: unknown }>result).date === "function") {
    return (<{ date: () => number }>result).date();
  }
  // NOTE: luxon's `DateTime`.
  if (result instanceof DateTime) return result.day;

  return result;
};

/**
 * A benchmark comparing the libraries that have an equivalent (keyed by name: yugajs, dayjs, luxon,
 * moment and date-fns), in a short time so the whole suite stays fast. Each result is read (see
 * `settle`). Libraries without an equivalent are left out, a single one runs on its own.
 */
export const compare =
  (fns: Record<string, () => unknown>, time = 50) =>
  async ({ bench }: TestContext): Promise<void> => {
    const [first, ...rest] = Object.entries(fns).map(([name, fn]) =>
      bench(name, () => settle(fn()))
    );

    if (!first) return;
    if (rest.length) await bench.compare(first, ...rest, { time });
    else await first.run({ time });
  };

/**
 * The number of calls in each sample of a `batch` benchmark.
 */
const calls = 100;

/**
 * A function calling another `calls` times.
 *
 * NOTE: Every batch shares this one loop, warmed below with more functions than V8 can inline at a
 * call site, so each call stays a real call: an inlined getter could otherwise be hoisted out of
 * the loop and run once. The call costs the same for every library.
 */
const repeat =
  (fn: () => unknown): (() => unknown) =>
  () => {
    let result: unknown;

    for (let index = 0; index < calls; index++) result = settle(fn());

    return result;
  };

for (const fn of [() => 0, () => "", () => null, () => ({}), () => [], () => true]) repeat(fn)();

/**
 * The same as `compare`, for operations too fast to time one at a time (a few nanoseconds against
 * the timer's ~25 ns per sample): each sample makes `calls` calls, the times are per 100 calls.
 */
export const batch = (
  fns: Record<string, () => unknown>,
  time?: number
): ((context: TestContext) => Promise<void>) =>
  compare(Object.fromEntries(Object.entries(fns).map(([name, fn]) => [name, repeat(fn)])), time);

/**
 * A benchmark function compiled from its own source, where `$` is the given value.
 *
 * NOTE: Closures created in a loop share their type feedback in V8, so the cases of a loop that
 * reads a different property each (`date[name]()`) slow each other down (the accesses become
 * polymorphic). Each compiled function has its own.
 *
 * NOTE: V8 caches `new Function` by its source, and functions compiled from the same source share
 * their feedback too, so every library's `$.date()` (and each of the system, UTC and time zone
 * cases) would share one call site that turns megamorphic across the suite. A counter in a comment
 * keeps every source unique.
 */
let compiled = 0;

export const compile = (source: string, value: unknown): (() => unknown) =>
  (<($: unknown) => () => unknown>new Function("$", `return () => ${source}; // ${compiled++}`))(
    value
  );
