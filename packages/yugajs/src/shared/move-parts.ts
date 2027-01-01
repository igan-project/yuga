import type { yuga } from "yugajs";
import { hasCalendar } from "../internal.js";

const day = 864e5;

/**
 * The milliseconds of a number of a unit of `length` milliseconds. A result a rounding error away
 * from a whole number is that number: `1.005` seconds are 1005 ms, not `1004.9999999999999`.
 */
export const msOf = (value: number, length: number): number => {
  const ms = value * length;
  const whole = Math.round(ms);

  return Math.abs(ms - whole) <= Math.abs(ms) * Number.EPSILON ? whole : ms;
};

/**
 * The number of the day of a date (0-indexed month, overflowing into the year), from 1970-01-01.
 *
 * NOTE: Plain arithmetic for any year (H. Hinnant's `days_from_civil`), `Date.UTC` reads years 0 to
 * 99 as 1900 to 1999 and is `NaN` past its range, which a wall clock can be when its instant
 * isn't.
 */
const dayCount = (year: number, month: number, date: number): number => {
  const years = year + Math.floor(month / 12) - (month - Math.floor(month / 12) * 12 < 2 ? 1 : 0);
  const era = Math.floor(years / 400);
  const ofEra = years - era * 400;
  // NOTE: The year starts in March, its leap day last.
  const ofYear =
    Math.floor((153 * ((month - Math.floor(month / 12) * 12 + 10) % 12) + 2) / 5) + date - 1;

  return (
    era * 146_097 + ofEra * 365 + Math.floor(ofEra / 4) - Math.floor(ofEra / 100) + ofYear - 719_468
  );
};

/**
 * An instance moved by years, months and days, its wall clock resolved once at the new date.
 *
 * NOTE: The date is clamped to the end of the month once, after the years and months, the same as
 * Temporal (February 29 minus 5 years and 1 month is January 29, Day.js's January 28 clamps after
 * the years too). A date of another calendar (`yugajs/addons/chronology`) moves its years and
 * months in a copy in UTC, its months aren't ISO's.
 */
const moveDate = (instance: yuga.Yuga, years: number, months: number, days: number): yuga.Yuga => {
  if (years || months) {
    // NOTE: perf, years or months alone are one move of the instance, already resolved once.
    if (!days && !years !== !months)
      return years ? instance.add(<0>years, "y") : instance.add(<0>months, "M");

    if (hasCalendar(instance)) {
      const wall = instance.utc(true);
      let moved = wall.add(<0>years, "y").add(<0>months, "M");

      if (years && months && moved.day < wall.day)
        moved = moved.add(<0>(Math.min(wall.day, moved.daysInMonth) - moved.day), "d");
      days += Math.round((moved.valueOf() - wall.valueOf()) / 864e5);
    } else {
      const year = instance.year;
      const month = instance.month - 1;
      const date = instance.day;
      const target = (year + years) * 12 + month + months;
      const last = dayCount(0, target + 1, 1) - dayCount(0, target, 1);

      days += dayCount(0, target, Math.min(date, last)) - dayCount(year, month, date);
    }
  }

  // NOTE: `NaN` days (an invalid instance or duration) make the instance invalid.
  return days === 0 ? instance : instance.add(<0>days, "d");
};

// NOTE: The nearest whole number, a half away from zero (`Math.round` takes it up), so what is added
// is subtracted as it was.
export const roundOut = (value: number): number => Math.trunc(value + (value % 1));

/**
 * The parts of a `Temporal.Duration` by short unit (its `valueOf` throws, it's no number), with the
 * milliseconds and what is below them as the caller reads them.
 */
export const partsOfTemporal = (
  duration: Temporal.Duration,
  finer: Partial<Record<string, number>>
): Record<string, number> => ({
  y: duration.years,
  M: duration.months,
  w: duration.weeks,
  d: duration.days,
  h: duration.hours,
  m: duration.minutes,
  s: duration.seconds,
  ...(<Record<string, number>>finer),
});

/**
 * An instance moved by the parts of a duration (by short unit, `sign` -1 subtracts them): the date
 * by the whole years, months, weeks and days, the wall clock resolved once at the new date
 * (Temporal's `add`), then the time and the fractions of those as absolute time, exact to the
 * nanosecond (only the fractions of years, months, weeks and days are rounded, to the nearest
 * millisecond), Luxon's `plus`. `yugajs/addons/interval` computes its ends with it, and
 * `yugajs/addons/inputs` adds an object and a `Temporal.Duration` with it.
 *
 * NOTE: The years and months move the date fields (`dayCount`), not the instance: moved in its time
 * zone, a date whose time a DST gap skips would move the wall clock forward for the parts after it.
 * The days between the two dates are then added to the instance, the one resolve.
 *
 * NOTE: Raw parts rather than the getters, `weeks` is the total's weeks (a duration of 10 days has 1)
 * and `milliseconds` is the total modulo 1000. perf, no temporary arrays or copies.
 */
export const moveParts = (
  instance: yuga.Yuga,
  d: Partial<Record<string, number>>,
  sign: 1 | -1
): yuga.Yuga => {
  const us = d["us"] || 0;
  const ns = d["ns"] || 0;
  // NOTE: Whole milliseconds, and apart from them what is below one: one number would lose it. The
  // rest goes first, a quotient past 2 ** 53 parts of a millisecond rounds up to the next one.
  let time = (us - (us % 1e3)) / 1e3 + (ns - (ns % 1e6)) / 1e6;
  // NOTE: In nanoseconds.
  let below = (us % 1e3) * 1e3 + (ns % 1e6);

  for (const part of [
    msOf(d["h"] || 0, 36e5),
    msOf(d["m"] || 0, 6e4),
    msOf(d["s"] || 0, 1e3),
    d["ms"] || 0,
  ]) {
    time += Math.trunc(part);
    below += (part - Math.trunc(part)) * 1e6;
  }

  const nanoseconds = roundOut(below * sign) || 0;
  const y = (d["y"] || 0) * sign;
  const M = (d["M"] || 0) * sign;
  const w = (d["w"] || 0) * sign;
  const days = (d["d"] || 0) * sign;

  // NOTE: A fraction of a calendar part is time with Luxon's lengths, the same as `add(0.5, "d")`.
  const rest = (y % 1) * 365 * day + (M % 1) * 30 * day + (w % 1) * 7 * day + (days % 1) * day;

  const moved = moveDate(
    instance,
    Math.trunc(y),
    Math.trunc(M),
    Math.trunc(w) * 7 + Math.trunc(days)
  );
  const left = time * sign + Math.round(rest) || 0;
  // NOTE: perf, no second instance without time to add. `NaN` isn't 0, it makes the instance invalid.
  const timed = left === 0 ? moved : moved.add(<0>left);

  return nanoseconds === 0 ? timed : timed.add(<0>nanoseconds, "ns");
};
