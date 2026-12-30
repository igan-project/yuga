// NOTE: The day arithmetic of `yugajs/addons/recurrence`, months 0-indexed, over the day numbers of
// `src/shared/days.ts`.

import { dayOf, isoOf } from "../../shared/days.js";

/**
 * The remainder of a division, of the sign of the divisor.
 */
export const mod = (value: number, divisor: number): number =>
  value - Math.floor(value / divisor) * divisor;

/**
 * The days since the Unix Epoch of a date (the month 0-indexed, it may overflow into the year).
 */
export const dayNumber = (year: number, month: number, date: number): number =>
  dayOf(year + Math.floor(month / 12), mod(month, 12) + 1, date);

/**
 * The year, month (0-indexed) and date of a day since the Unix Epoch, `dayNumber` reversed.
 */
export const dateOf = (day: number): [number, number, number] => {
  const date = isoOf(day);

  date[1]--;

  return date;
};
