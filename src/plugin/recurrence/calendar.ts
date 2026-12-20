import type { yuga as yugaType } from "yugajs";
import { dateOf, dayNumber } from "./days.js";

/**
 * A month of a calendar year: its first day (since the Unix Epoch), its length, and its number and
 * whether it is a leap month (the code `M05L` of the chronology extension is `5` and `true`).
 */
export type CalendarMonth = { first: number; length: number; num: number; leap: boolean };

/**
 * A year of a calendar: its first day, the day after its last, and its months in order.
 */
export type CalendarYear = { year: number; first: number; end: number; months: CalendarMonth[] };

/**
 * The view of a calendar the expansion of `rscale` reads: days since the Unix Epoch (of the wall
 * date, whatever the time zone) to the calendar's year, ordinal month (from 0) and date, and the
 * months of a year.
 */
export type Calendar = {
  id: string;
  gregorian: boolean;
  year: (year: number) => CalendarYear | undefined;
  of: (day: number) => [year: number, month: number, date: number] | undefined;
};

const gregorian = (daysInMonth: (year: number, month: number) => number): Calendar => ({
  id: "gregory",
  gregorian: true,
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

const kept = new Map<string, Calendar>();

/**
 * The calendar a `rscale` names (case-insensitive, with the CLDR aliases), `undefined` when it
 * can't be used: `yugajs/extension/chronology` isn't installed, or the id is unknown. Gregorian
 * always works.
 *
 * NOTE: A calendar's days are read through instances of the chronology at noon UTC (the calendar
 * date of a wall day doesn't depend on the time zone), so the arithmetic is the chronology's own,
 * the one behind `year()`, `month()` and `startOf()`.
 */
export const calendarOf = (
  id: unknown,
  Yuga: yugaType.YugaClass,
  daysInMonth: (year: number, month: number) => number
): Calendar | undefined => {
  if (typeof id !== "string") return undefined;

  const name = id.trim().toLowerCase();

  if (name === "gregorian" || name === "gregory" || name === "iso8601") {
    return (
      kept.get("gregory") ?? (kept.set("gregory", gregorian(daysInMonth)), kept.get("gregory"))
    );
  }

  const make = (day: number, chronology: string) =>
    <yugaType.Yuga>(<unknown>Yuga.create(day * 864e5 + 432e5, "UTC", "en", <never>chronology));
  let canonical = "";

  try {
    // NOTE: The `chronology` method (the extension's) validates the id, `create` takes any. Without
    // the extension, or for an unknown id, the instance stays in the ISO calendar.
    const probe = make(0, "iso8601");

    canonical =
      typeof probe.chronology === "function" && typeof probe.monthCode === "function"
        ? String(probe.chronology(<never>name).chronology())
        : "";
  } catch {
    canonical = "";
  }

  if (!canonical || canonical === "iso8601") return undefined;

  const at = (day: number) => make(day, canonical);

  const found = kept.get(canonical);

  if (found) return found;

  const years = new Map<number, CalendarYear | null>();
  const dayOf = (instance: yugaType.Yuga) => Math.floor(instance.$e / 864e5);
  const calendar: Calendar = {
    id: canonical,
    gregorian: false,
    year: (year) => {
      if (years.has(year)) return years.get(year) ?? undefined;

      let built: CalendarYear | null = null;

      try {
        // NOTE: A day of the year, then its first day.
        const first = <yugaType.Yuga>(<unknown>at(1e4).year(year).startOf("year"));
        const end = <yugaType.Yuga>(<unknown>first.endOf("year"));
        const from = dayOf(first);
        const to = dayOf(end) + 1;
        const months: CalendarMonth[] = [];

        for (let day = from; day < to && months.length < 40;) {
          const month = at(day);
          const code = /^M(\d+)(L?)$/.exec(month.monthCode());
          const length = month.daysInMonth();

          if (!code || !(length > 0) || month.y !== year) {
            months.length = 0;
            break;
          }

          months.push({ first: day, length, num: +code[1]!, leap: !!code[2] });
          day += length;
        }

        if (months.length && months.reduce((sum, { length }) => sum + length, from) === to) {
          built = { year, first: from, end: to, months };
        }
      } catch {
        built = null;
      }

      if (years.size > 999) years.clear();
      years.set(year, built);

      return built ?? undefined;
    },
    of: (day) => {
      try {
        const { y, M, D } = at(day);

        return y === y ? [y, M, D] : undefined;
      } catch {
        return undefined;
      }
    },
  };

  if (kept.size > 99) kept.clear();
  kept.set(canonical, calendar);

  return calendar;
};
