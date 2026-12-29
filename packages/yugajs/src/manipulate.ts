import type { yuga } from "./index.js";
import {
  calendarOf,
  daysInMonth,
  fromWall,
  hasCalendar,
  isoWallOf,
  lengths,
  sameWindow,
  shortUnit,
  timeClip,
  toNumber,
} from "./internal.js";

/**
 * The epoch milliseconds of an instance with an amount of a unit added, Day.js core's `add` (see
 * `Yuga#add`).
 *
 * - `y`, `q` and `M` move the wall clock and clamp the date to the end of the month (Jan 31 + 1 month
 *   is Feb 29 in 2024).
 * - `w` and `d` (or `D`) move the wall clock by whole days, keeping the time across DST.
 * - The whole part of an amount of those units moves first, then a fraction of one is absolute time
 *   with Luxon's lengths (365, 30 and 7 days, 24 hours), to the nearest millisecond. `set` keeps
 *   the rounding of `Date`'s setters (whole days rounded, months and years truncated).
 * - `h`, `m`, `s` and `ms` (or a missing unit) are absolute time. An amount with a fraction of a
 *   millisecond is `NaN` when `prefer` is `false` (`Yuga#add` moves its nanoseconds apart).
 * - An unknown unit, or a value that isn't a number (a bigint is its number), is `NaN`.
 *
 * Adding no days is the instance itself, the same as Temporal (the second 01:30 of a DST fall back
 * isn't the first one).
 *
 * @param prefer - Keeps the instance's offset when it's valid for the new wall clock (`set`, see
 *   `fromWall`), `add` is `"compatible"` the same as Temporal's.
 */
export const valueOfAdd = (
  instance: yuga.Yuga,
  value: number | bigint,
  uglyUnit?: yuga.Unit,
  prefer?: boolean
): number => {
  const number = toNumber(value);
  const unit = shortUnit(uglyUnit);
  // NOTE: Hours, minutes, seconds and milliseconds (or a missing unit) are absolute time, the same
  // as Day.js. perf, comparing the unit is faster than looking it up in `lengths`.
  const isDays = unit === "w" || unit === "d" || unit === "D";

  if (!isDays && unit !== "y" && unit !== "q" && unit !== "M") {
    const ms = number * (lengths[unit!] ?? (uglyUnit == null ? 1 : NaN));

    // NOTE: A fraction of a millisecond is nanoseconds, `add` moves those apart (`NaN` here).
    // perf, `ms % 1` is a slow `fmod` for a large number.
    return prefer === false && Math.round(ms) - ms ? NaN : timeClip(instance.$e + ms);
  }

  // NOTE: `prefer` is `set`, which moves by the difference to a value that may have a fraction.
  if (!prefer && number % 1) {
    const amount = unit === "q" ? number * 3 : number;
    const rest = amount % 1;
    const whole = amount - rest;
    // NOTE: No whole amount is no move, a calendar of another addon may have none for the date.
    const epoch = whole ? valueOfAdd(instance, whole, unit === "q" ? "M" : unit) : instance.$e;
    const size = unit === "y" ? 365 : unit === "w" ? 7 : isDays ? 1 : 30;

    return timeClip(epoch + Math.round(rest * size * 864e5));
  }

  const days = Math.round(number * (unit === "w" ? 7 : 1));

  if (isDays) {
    // NOTE: perf, inside one offset window moving the wall clock by days is moving the epoch.
    const epoch = instance.$e + days * 864e5;

    if (days === 0) return instance.$e;
    if (sameWindow(instance, epoch, epoch, 1.728e8)) return epoch;
  }

  // NOTE: Months and years in another calendar (see `yuga.$.calendar`). A day is the same in every
  // calendar: days move the wall clock with the ISO date.
  if (!isDays && hasCalendar(instance))
    return calendarOf(instance).add!(instance, number, unit, prefer);

  const wall = isoWallOf(instance);
  const [year, month, date] = wall;

  if (isDays) {
    wall[2] += days;
  } else {
    // NOTE: Truncated the same as `Date`'s setters, `$M + number` is what Day.js sets.
    if (unit === "y") wall[0] = Math.trunc(wall[0] + number);
    else wall[1] = Math.trunc(wall[1] + number * (unit === "q" ? 3 : 1));

    // NOTE: The month overflows into the year in `fromWall`.
    wall[2] = Math.min(wall[2], daysInMonth(wall[0], wall[1]));
  }

  return wall[0] === year && wall[1] === month && wall[2] === date
    ? instance.$e
    : fromWall(wall, instance.$z, prefer ? instance : undefined);
};
