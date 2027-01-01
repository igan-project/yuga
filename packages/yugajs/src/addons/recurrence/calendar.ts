import type { yuga as yugaType } from "yugajs";
import { getRecurrenceCalendar } from "../../shared/recurrence-calendar.js";
import { dateOf, dayNumber } from "./days.js";

/**
 * A month of a calendar year: its first day (since the Unix Epoch), its length, and its number and
 * whether it is a leap month (the code `M05L` of the chronology addon is `5` and `true`).
 */
export type CalendarMonth = { first: number; length: number; num: number; leap: boolean };

/**
 * A year of a calendar: its first day, the day after its last, and its months in order.
 */
export type CalendarYear = { year: number; first: number; end: number; months: CalendarMonth[] };

/**
 * The view of a calendar the expansion of a rule's `calendar` reads: days since the Unix Epoch (of
 * the wall date, whatever the time zone) to the calendar's year, ordinal month (from 0) and date,
 * and the months of a year.
 */
export type Calendar = {
  id: string;
  gregorian: boolean;
  /**
   * Whether the calendar can have a month with this number (`M01` to `M13`) and leap flag: what
   * Temporal says of its month codes (over the years 1600 to 2400) or, for a calendar it doesn't
   * know, its years from 200 before to 400 after the century of `year` (the rule's start's year in
   * it), so the answer never depends on the clock.
   */
  has: (num: number, leap: boolean, year: number) => boolean;
  year: (year: number) => CalendarYear | undefined;
  of: (day: number) => [year: number, month: number, date: number];
};

const gregorian = (daysInMonth: (year: number, month: number) => number): Calendar => ({
  id: "gregory",
  gregorian: true,
  has: (num, leap) => !leap && num >= 1 && num <= 12,
  year: (year) => {
    const first = dayNumber(year, 0, 1);
    const months: CalendarMonth[] = [];
    let at = first;

    for (let month = 0; month < 12; month++) {
      const length = daysInMonth(year, month);

      months.push({ first: at, length, num: month + 1, leap: false });
      at += length;
    }

    return { year, first, end: at, months };
  },
  of: (day) => dateOf(day),
});

/**
 * The calendars read so far by `Yuga` class (a module loaded again has its own) and id, so a rule
 * made from another (`with`, `tz`) or many of the same calendar don't read its years and months
 * again.
 */
const kept = new WeakMap<object, Map<string, Calendar>>();

export type Keep = (owner: object, id: string, build: () => Calendar) => Calendar;

const keep: Keep = (owner, id, build) => {
  let own = kept.get(owner);

  if (!own) kept.set(owner, (own = new Map()));

  let calendar = own.get(id);

  if (!calendar) {
    own.set(id, (calendar = build()));
  }

  return calendar;
};

/**
 * The calendar an id names (case-insensitive, with the CLDR aliases), `undefined` when it can't be
 * used: `yugajs/addons/chronology` isn't installed, or the id is unknown. Gregorian always works.
 *
 * NOTE: The others are the chronology addon's code (`chronology/recurrence-calendar.ts`).
 */
export const calendarOf = (
  id: string | undefined,
  Yuga: yugaType.YugaClass,
  daysInMonth: (year: number, month: number) => number
): Calendar | undefined => {
  if (typeof id !== "string") return undefined;

  const name = id.trim().toLowerCase();

  if (name === "gregorian" || name === "gregory" || name === "iso8601") {
    return keep(Yuga, "gregory", () => gregorian(daysInMonth));
  }

  return getRecurrenceCalendar()?.(name, Yuga, keep);
};
