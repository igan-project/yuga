import type { yuga as yugaType } from "yugajs";
import { dateOf, dayNumber } from "./days.js";

/**
 * A month of a calendar year: its first day (since the Unix Epoch), its length, and its number and
 * whether it is a leap month (the code `M05L` of the chronology extension is `5` and `true`).
 */
type CalendarMonth = { first: number; length: number; num: number; leap: boolean };

/**
 * A year of a calendar: its first day, the day after its last, and its months in order.
 */
type CalendarYear = { year: number; first: number; end: number; months: CalendarMonth[] };

/**
 * The view of a calendar the expansion of `rscale` reads: days since the Unix Epoch (of the wall
 * date, whatever the time zone) to the calendar's year, ordinal month (from 0) and date, and the
 * months of a year.
 */
export type Calendar = {
  id: string;
  gregorian: boolean;
  /**
   * Whether the calendar can have a month with this number (`M01` to `M13`) and leap flag in some
   * year: what Temporal says of its month codes (over the years 1600 to 2400) or, for a calendar it
   * doesn't know, the years around the present.
   */
  has: (num: number, leap: boolean) => boolean;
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

const kept = new Map<string, Calendar>();

const dayOf = (instance: yugaType.Yuga) => Math.floor(instance.$e / 864e5);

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
  // NOTE: The `chronology` method (the extension's) validates the id, `create` takes any. Without
  // the extension, or for an unknown id, the instance stays in the ISO calendar.
  const probe = make(0, "iso8601");
  const canonical =
    typeof probe.chronology === "function"
      ? String(probe.chronology(<never>name).chronology())
      : "";

  if (!canonical || canonical === "iso8601") return undefined;

  const at = (day: number) => make(day, canonical);
  const years = new Map<number, CalendarYear | null>();
  const codes = new Map<number, boolean>();
  const calendar: Calendar = {
    id: canonical,
    gregorian: false,
    has: (num, leap) => {
      const key = num * 2 + +leap;
      let found = codes.get(key);

      if (found === undefined) {
        found = num >= 1 && num <= 12 && !leap;

        if (!found && num >= 1 && num <= 13) {
          const monthCode = `M${String(num).padStart(2, "0")}${leap ? "L" : ""}`;

          try {
            // NOTE: Temporal rejects a month code the calendar never has, in the year it doesn't.
            const { PlainDate } = (<{ Temporal: typeof Temporal }>(<unknown>globalThis)).Temporal;

            PlainDate.from({ year: 2024, month: 1, day: 1, calendar: canonical });

            for (let year = 1600; !found && year <= 2400; year++) {
              try {
                PlainDate.from(
                  { year, monthCode, day: 1, calendar: canonical },
                  { overflow: "reject" }
                );
                found = true;
              } catch {
                // NOTE: Not in this year.
              }
            }
          } catch {
            // NOTE: Without Temporal's knowledge of it (a custom calendar), the years around now.
            const around = calendar.of(Math.floor(Date.now() / 864e5))[0];

            for (let year = around - 100; !found && year <= around + 100; year++) {
              found = !!calendar
                .year(year)
                ?.months.some((month) => month.num === num && month.leap === leap);
            }
          }
        }

        codes.set(key, found);
      }

      return found;
    },
    year: (year) => {
      if (years.has(year)) return years.get(year) ?? undefined;

      let built: CalendarYear | null = null;
      // NOTE: A day of the year, then its first day (the instances don't throw, an invalid one is
      // `NaN`).
      const first = <yugaType.Yuga>(<unknown>at(1e4).year(year).startOf("year"));
      const end = <yugaType.Yuga>(<unknown>first.endOf("year"));
      const from = dayOf(first);
      const to = dayOf(end) + 1;
      const months: CalendarMonth[] = [];

      for (let day = from; day < to && months.length < 400;) {
        const month = at(day);
        const code = month.monthCode();
        const length = month.daysInMonth();

        months.push({
          first: day,
          length,
          num: parseInt(code.slice(1)),
          leap: code.endsWith("L"),
        });
        day += length;
      }

      // NOTE: The months add up to the year (a read that failed is `NaN`).
      if (months.reduce((sum, { length }) => sum + length, from) === to) {
        built = { year, first: from, end: to, months };
      }

      if (years.size > 999) years.clear();
      years.set(year, built);

      return built ?? undefined;
    },
    of: (day) => {
      const { y, M, D } = at(day);

      return [y, M, D];
    },
  };

  kept.set(canonical, calendar);

  return calendar;
};
