import type { yuga } from "./index.js";
import {
  calendar,
  daysInMonth,
  daysInYear,
  fromEpoch,
  fromWall,
  isUndefined,
  lengths,
  sameWindow,
  shortUnit,
  timeClip,
  wallOf,
  systemWindowOf,
  type Writable,
} from "./internal.js";

/**
 * The epoch milliseconds of an instance with an amount of a unit added, Day.js core's `add` (see
 * `Yuga#add`).
 *
 * - `y`, `q` and `M` move the wall clock and clamp the date to the end of the month (Jan 31 + 1 month
 *   is Feb 29 in 2024), fractions of the resulting month or year are truncated.
 * - `w` and `d` (or `D`) move the wall clock by whole days (rounded), keeping the time across DST.
 * - `h`, `m`, `s` and `ms` (or a missing or unknown unit) are absolute time.
 *
 * Adding no days is the instance itself, the same as Temporal (the second 01:30 of a DST fall back
 * isn't the first one).
 *
 * @param prefer - Keeps the instance's offset when it's valid for the new wall clock (`set`, see
 *   `fromWall`), `add` is `"compatible"` the same as Temporal's.
 */
export const valueOfAdd = (
  instance: yuga.Yuga,
  value: number,
  uglyUnit?: yuga.Unit,
  prefer?: boolean
): number => {
  const number = Number(value);
  const unit = shortUnit(<yuga.Unit>uglyUnit);
  // NOTE: Hours, minutes, seconds and milliseconds (or a missing or unknown unit) are absolute time,
  // the same as Day.js. perf, comparing the unit is faster than looking it up in `lengths`.
  const isDays = unit === "w" || unit === "d" || unit === "D";

  if (!isDays && unit !== "y" && unit !== "q" && unit !== "M")
    return timeClip(instance.$e + number * (lengths[unit] ?? 1));

  const days = Math.round(number * (unit === "w" ? 7 : 1));

  if (isDays) {
    // NOTE: perf, inside one offset window moving the wall clock by days is moving the epoch.
    const epoch = instance.$e + days * 864e5;

    if (days === 0) return instance.$e;
    if (sameWindow(instance, epoch, epoch, 1.728e8)) return epoch;
  }

  // NOTE: Months and years (and days across a transition) in another calendar (see
  // `yuga.$.calendar`), a day is the same in every calendar.
  if (hasCalendar(instance)) return calendar.add!(instance, number, unit, prefer);

  const wall = wallOf(instance);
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

/**
 * Whether an instance is in another calendar than the ISO one: its fields were built when it was
 * created and have the ISO date after the calendar's (see `yuga.$.calendar`).
 */
const hasCalendar = (instance: yuga.Yuga): boolean => ((<Writable>instance).$c?.length ?? 0) > 10;

/**
 * The `[start, end]` of a unit shorter than a day as wall-clock units: Temporal's `round` with
 * `"floor"` (the instance's offset when it's valid), and the end is before the first instant after
 * the epoch that is its own floor (the next wall-clock unit, or a repeated one before it).
 *
 * A transition where the unit of the wall clock changes is a bound too, the unit's first instant:
 *
 * - When it skips the start of a unit (the same as a day whose midnight is skipped). Temporal moves
 *   the skipped start forward by the whole gap instead: Africa/Abidjan went from 00:00:00 to
 *   00:16:08 on 1912-01-01, the floor of 00:16:30 to the minute, 00:16:00, would be 00:32:08, and
 *   America/Creston's hour of 00:00 ends at its jump from 00:01 to 01:01 on 1944-04-01.
 * - When it goes back to the middle of another unit (Africa/Algiers went back from 00:00:00 to
 *   23:57:09 on 1891-03-16): the minute before it ends there, and the floor of the one after it,
 *   23:57:00, is before the transition, three minutes earlier.
 *
 * A transition back that stays in the unit isn't one: 01:30+10:30 on Lord Howe (back from
 * 02:00+11:00) is in the hour of 01:00+11:00.
 *
 * NOTE: A floor that doesn't move back ends the search: when a transition skips the wall-clock
 * unit, its floor moves forward to the next one, the same instant again.
 */
const wallBoundsOf = (
  epoch: number,
  timeZone: string | undefined,
  size: number
): [number, number] => {
  const smallestUnit = size > 6e4 ? "hour" : size > 1e3 ? "minute" : "second";
  const at = (ms: number) => fromEpoch(ms, timeZone)!;
  const floorOf = (instant: Temporal.ZonedDateTime) =>
    instant.round({ smallestUnit, roundingMode: "floor" });
  // NOTE: The wall clock truncated to the unit, as a number of units (the offsets are in seconds and
  // the units divide a day, the same as the fields).
  const unitOf = (instant: Temporal.ZonedDateTime) =>
    Math.floor((instant.epochMilliseconds + instant.offsetNanoseconds / 1e6) / size);
  // NOTE: A transition where the unit of the wall clock changes, `NaN` for any other.
  const bound = (transition: Temporal.ZonedDateTime | null) =>
    transition && unitOf(at(transition.epochMilliseconds - 1)) !== unitOf(transition)
      ? transition.epochMilliseconds
      : NaN;
  const instant = at(epoch);
  const floor = floorOf(instant);
  const skipped = unitOf(floor) !== unitOf(instant);
  let start = floor.epochMilliseconds;
  let next = at(epoch + 1).round({ smallestUnit, roundingMode: "ceil" }).epochMilliseconds;
  let before;

  while ((start = floorOf((before = at(next - 1))).epochMilliseconds) > epoch && start < next) {
    next = start;
  }

  start = floor.epochMilliseconds;

  // NOTE: perf, the transitions are only looked up when the offset changes within the unit. `NaN`
  // compares false, a transition that isn't a bound changes nothing.
  const first =
    skipped || floor.offsetNanoseconds !== instant.offsetNanoseconds
      ? bound(at(epoch + 1).getTimeZoneTransition("previous"))
      : NaN;
  const last =
    before.offsetNanoseconds === instant.offsetNanoseconds
      ? NaN
      : bound(instant.getTimeZoneTransition("next"));

  return [
    first > start || (skipped && first === first) ? first : start,
    (last < next ? last : next) - 1,
  ];
};

/**
 * The `[start, end]` of a unit (the end is the start of the next unit minus 1 ms) in the instance's
 * time zone: only the start (`which` 1), only the end (2, the start is `NaN`) or both (3). Unknown
 * units, `ms` and a missing unit are the epoch.
 *
 * - `y`, `q`, `M`, `w` and `d` (or `D`) are wall-clock midnights, a midnight the time zone skips
 *   moves forward.
 * - `h`, `m` and `s` are absolute time, except close to a transition where they are wall-clock units
 *   (see `wallBoundsOf`): they keep the offset of the instance (the second 01:30 of a DST fall back
 *   starts its hour at the second 01:00), and 01:30+10:30 on Lord Howe starts at 01:00+11:00.
 *
 * @param weekStart - The first day of the week for `w` (0 is Sunday). `isoWeek` starts on Monday.
 *
 *   NOTE: Both read the fields and resolve the unit once, comparisons by unit need both.
 */
export const boundsOf = (
  instance: yuga.Yuga,
  uglyUnit: yuga.Unit | "isoWeek" | undefined,
  weekStart: number,
  which: 1 | 2 | 3
): [number, number] => {
  let unit = shortUnit(<yuga.Unit>uglyUnit);
  const epoch = instance.$e;
  const size = lengths[unit]!;

  // NOTE: Units shorter than a day are absolute time while the offset doesn't change.
  if (size < 864e5) {
    const { h, m, s, ms, $z } = instance;
    let start = epoch - ((((h * 60 + m) * 60 + s) * 1e3 + ms) % size);
    let next = start + size;
    let window;

    // NOTE: Close to a transition (Lord Howe's 30-minute DST, LMT offsets in seconds) they are
    // wall-clock units, see `wallBoundsOf`. At the ends of the range, a bound past it is invalid,
    // the same as `add`.
    return size > 1 &&
      ($z
        ? (<Writable>instance).$c![9]
        : epoch === epoch &&
          ((window = systemWindowOf(instance)), start < window[0] || next >= window[1]))
      ? wallBoundsOf(epoch, $z, size)
      : start < -8.64e15 || next > 8.64e15
        ? [timeClip(start), timeClip(next - 1)]
        : [start, next - 1];
  }

  if (!unit) {
    // NOTE: Unknown units are the epoch, without reading the fields.
    if (!/^isoWeeks?$/i.test(<string>uglyUnit)) return [epoch, epoch];

    unit = "w";
    weekStart = 1;
  }

  // NOTE: Days and longer units in another calendar (see `yuga.$.calendar`): their fields were built
  // when the instance was created, with the ISO date after the calendar's.
  if (hasCalendar(instance)) return calendar.bounds!(instance, unit, weekStart, which);

  // NOTE: perf, inside one offset window the start of a day, week or month is the epoch minus the
  // time since it (and the end the next start minus 1 ms), without `Date`. The wall clock of the
  // start must not be repeated by a fall back, see `sameWindow`. Quarters and years start in
  // another window half of the time, they take the path below.
  if (unit === "d" || unit === "D" || unit === "w" || unit === "M") {
    const { y, M, D, d, h, m, s, ms } = instance;
    const days = unit === "w" ? (d - weekStart + 7) % 7 : unit === "M" ? D - 1 : 0;
    const begin = epoch - days * 864e5 - (((h * 60 + m) * 60 + s) * 1e3 + ms);
    const until = begin + 864e5 * (unit === "w" ? 7 : unit === "M" ? daysInMonth(y, M) : 1);

    if (sameWindow(instance, begin, which === 1 ? begin : until, 1.728e8))
      return [which === 2 ? NaN : begin, which === 1 ? NaN : until - 1];
  }

  const wall = wallOf(instance);

  // NOTE: The end steps the index of the unit by its size.
  let index: 0 | 1 | 2 = 2;
  let step = 1;

  if (unit === "y" || unit === "q" || unit === "M") {
    if (unit === "y") {
      index = wall[1] = 0;
    } else {
      index = 1;
      if (unit === "q") wall[1] -= wall[1] % (step = 3);
    }
    wall[2] = 1;
  } else if (unit === "w") {
    wall[2] -= (instance.d - weekStart + 7) % (step = 7);
  }

  wall.fill(0, 3);

  const start = which === 2 ? NaN : fromWall(wall, instance.$z);

  if (which === 1) return [start, NaN];

  if (which === 3 && isUndefined(instance.$z)) {
    // NOTE: In the system's time zone, the start plus the days of the unit is cheaper than another
    // `Date` from fields. It is the end (plus 1 ms) when it lands on the expected local midnight,
    // otherwise the offset changed (DST) and the next start is built from the wall clock below.
    const [year, month, date] = wall;
    const days =
      index === 2
        ? step
        : index === 1
          ? daysInMonth(year, month) +
            (step === 3 ? daysInMonth(year, month + 1) + daysInMonth(year, month + 2) : 0)
          : daysInYear(year);
    const next = new Date(start + days * 864e5);
    const expected =
      index === 2
        ? date + step - (date + step > daysInMonth(year, month) ? daysInMonth(year, month) : 0)
        : 1;

    if (!(next.getHours() || next.getMinutes() || next.getSeconds()) && next.getDate() === expected)
      return [start, next.getTime() - 1];
  }

  wall[index] += step;

  return [start, fromWall(wall, instance.$z) - 1];
};
