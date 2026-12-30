import type { yuga } from "../../index.js";
import {
  calendarOf,
  daysInMonth,
  fromEpoch,
  fieldsAt,
  fieldsOf,
  fromWall,
  hasCalendar,
  isDateBacked,
  lengths,
  sameWindow,
  shortUnit,
  timeClip,
  wallOf,
  systemWindowOf,
  type Wall,
} from "../../internal.js";

/**
 * Whether a unit that `shortUnit` reads as a week is an ISO week (`"isoWeek"`), whose bounds start
 * on Monday rather than on the locale's `weekStart`.
 */
const isoWeek = (uglyUnit: string | undefined): boolean => /^iso/i.test(uglyUnit!);

/**
 * The time of the day in milliseconds, from the fields.
 */
// NOTE: The milliseconds into its day of an instance's fields (see `fieldsAt`).
// NOTE: The same as `timeOf` of `yugajs/addons/precise-diff`: a shared module made this addon 39 B
// of brotli bigger and precise-diff 52 B.
const timeOf = (c: number[]): number => ((c[3]! * 60 + c[4]!) * 60 + c[5]!) * 1e3 + c[6]!;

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
  const at = (ms: number) => fromEpoch(ms, timeZone);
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
 * The bounds of a unit shorter than a day close to a transition of a system time zone `Temporal`
 * doesn't have, from `Date`'s offsets: the wall-clock unit of the instance (floored) and the next
 * one, each with the offset of the instance when `Date` has it (see `fromWall`), the same bounds as
 * `wallBoundsOf`.
 */
const dateBoundsOf = (instance: yuga.Yuga, size: number): [number, number] => {
  const floor = Math.floor((instance.$e + fieldsOf(instance)[8]! * 1e3) / size) * size;
  // NOTE: The fields of UTC are the wall clock as it is.
  const epochOf = (wall: number) => fromWall(<Wall>fieldsAt(wall, "UTC"), undefined, instance);

  return [epochOf(floor), epochOf(floor + size) - 1];
};

/**
 * The `[start, end]` of a unit in epoch milliseconds (the end is the start of the next unit minus 1
 * ms, the last millisecond of the unit: `endOf` adds its nanoseconds) in the instance's time zone:
 * only the start (`which` 1), only the end (2, the start is `NaN`) or both (3). `ms` and a missing
 * unit are the epoch, an unknown unit is `NaN`.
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
  const unit = shortUnit(uglyUnit);
  const epoch = instance.$e;
  const size = unit ? lengths[unit]! : NaN;

  // NOTE: In milliseconds, microseconds and nanoseconds are the epoch.
  if (unit === "us" || unit === "ns") return [epoch, epoch];

  // NOTE: Units shorter than a day are absolute time while the offset doesn't change.
  if (size < 864e5) {
    const $z = instance.$z;
    let start = epoch - (timeOf(fieldsOf(instance)) % size);
    let next = start + size;
    let window;

    // NOTE: Close to a transition (Lord Howe's 30-minute DST, LMT offsets in seconds) they are
    // wall-clock units, see `wallBoundsOf`. At the ends of the range, a bound past it is invalid,
    // the same as `add`.
    return size > 1 &&
      ($z
        ? fieldsOf(instance)[9]
        : epoch === epoch &&
          ((window = systemWindowOf(instance)), start < window[0] || next >= window[1]))
      ? $z || !isDateBacked()
        ? wallBoundsOf(epoch, $z, size)
        : dateBoundsOf(instance, size)
      : start < -8.64e15 || next > 8.64e15
        ? [timeClip(start), timeClip(next - 1)]
        : [start, next - 1];
  }

  // NOTE: A missing unit is the epoch and an unknown one `NaN` (nothing is in it), without reading
  // the fields.
  if (!unit) return uglyUnit == null ? [epoch, epoch] : [NaN, NaN];

  if (unit === "w" && isoWeek(uglyUnit)) weekStart = 1;

  // NOTE: Days and longer units in another calendar (see `yuga.$.calendar`): their fields were built
  // when the instance was created, with the ISO date after the calendar's.
  if (hasCalendar(instance)) return calendarOf(instance).bounds!(instance, unit, weekStart, which);

  // NOTE: perf, inside one offset window the start of a day, week or month is the epoch minus the
  // time since it (and the end the next start minus 1 ms), without `Date`. The wall clock of the
  // start must not be repeated by a fall back, see `sameWindow`. Quarters and years start in
  // another window half of the time, they take the path below.
  if (unit === "d" || unit === "w" || unit === "M") {
    const c = fieldsOf(instance);
    const y = c[0]!,
      M = c[1]!,
      D = c[2]!,
      d = c[7]!;
    const days = unit === "w" ? (d - weekStart + 7) % 7 : unit === "M" ? D - 1 : 0;
    const begin = epoch - days * 864e5 - timeOf(c);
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
    wall[2] -= (instance.dayOfWeek - weekStart + 7) % (step = 7);
  }

  wall.fill(0, 3);

  const start = which === 2 ? NaN : fromWall(wall, instance.$z);

  if (which === 1) return [start, NaN];

  wall[index] += step;

  return [start, fromWall(wall, instance.$z) - 1];
};
