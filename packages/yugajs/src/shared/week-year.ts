import { type yuga } from "yugajs";
import { fieldsOf, hasCalendar, inRange, isoWallOf, leapDay } from "../internal.js";

/**
 * The days of the new year a locale's first week needs, `1` unless its `yearStart` is an integer
 * from 1 to 7 (the same as `yuga.$.weekStart`, a value that isn't one is the default rather than a
 * week that starts nowhere).
 */
export const yearStartOf = ({ yearStart }: yuga.Locale): number => inRange(yearStart, 1, 7, 1);

/**
 * The week of the year of a date, for weeks starting on `weekStart` (0 is Sunday) where the first
 * week is the first one with at least `minimalDays` days in the year (Moment.js's `w`, Day.js's
 * `weekOfYear` with its `yearStart`). ISO weeks start on Monday with 4 minimal days.
 *
 * NOTE: A week belongs to the year of its day `7 - minimalDays` (the Thursday of ISO weeks), it is
 * the week of that day in its year. Pure arithmetic on the fields, it doesn't depend on the time
 * zone. `NaN` when invalid.
 *
 * NOTE: perf, reads the fields cache once rather than through four accessors (see `wallOf`), and
 * integer arithmetic only (`| 0` on values that are never negative): a chain of float divisions and
 * rounding costs several nanoseconds a call on CPUs with a smaller out-of-order window than Apple's
 * (CI's Xeon). Invalid fields are all `NaN`.
 */
export const weekOfYear = (instance: yuga.Yuga, weekStart: number, minimalDays: number): number => {
  const fields = fieldsOf(instance);
  // NOTE: In another calendar the ISO date is after the calendar's.
  const at = hasCalendar(instance) ? 10 : 0;
  const y = fields[at]!;
  const M = fields[at + 1]!;

  if (y !== y) return NaN;

  // NOTE: perf, the days in the year are computed once.
  const days = 365 + leapDay(y);
  // NOTE: The days before the month in a common year are `⌊(367 × M + 5) / 12⌋` (minus 2 after
  // February), and the day of the year (0-indexed) of that day of the week.
  let day =
    (((367 * M + 5) / 12) | 0) +
    (M > 1 ? days - 367 : 0) +
    fields[at + 2]! -
    ((fields[7]! - weekStart + 7) % 7) +
    6 -
    minimalDays;

  if (day < 0) day += 365 + leapDay(y - 1);
  else if (day >= days) day -= days;

  return ((day / 7) | 0) + 1;
};

/**
 * The week of the year of an instance in a locale's weeks (its `weekStart`, read with the factory's
 * `yuga.$`, and `yearStart`).
 */
export const localeWeek = (
  { weekStart }: yuga.Utils,
  instance: yuga.Yuga,
  locale: yuga.Locale
): number => weekOfYear(instance, weekStart(locale), yearStartOf(locale));

/**
 * The year the week of an instance belongs to, for weeks starting on `weekStart` (0 is Sunday)
 * whose first week of the year has at least `yearStart` days in it (the same arguments as
 * `weekOfYear`, ISO weeks are 1 and 4). `NaN` when invalid.
 *
 * NOTE: Derived from the week number, so the week and its year can't disagree: the first week of
 * January that is numbered 52 or 53 belongs to the previous year, and week 1 in December to the
 * next.
 */
export const weekYear = (instance: yuga.Yuga, weekStart: number, yearStart: number): number => {
  const week = weekOfYear(instance, weekStart, yearStart);
  // NOTE: The ISO year and month, the weeks are the same in every calendar.
  const [y, M] = isoWallOf(instance);

  return M === 11 && week === 1 ? y + 1 : M === 0 && week > 51 ? y - 1 : y;
};
