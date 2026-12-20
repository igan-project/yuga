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
 * The calendars read so far by owner (the registered calendar's object, or the `Yuga` class) and
 * id, so a rule made from another (`with`, `tz`) or many of the same calendar don't read its years
 * and months again.
 */
const kept = new WeakMap<object, Map<string, Calendar>>();

const keep = (owner: object, id: string, build: () => Calendar): Calendar => {
  let own = kept.get(owner);

  if (!own) kept.set(owner, (own = new Map()));

  let calendar = own.get(id);

  if (!calendar) {
    own.set(id, (calendar = build()));
  }

  return calendar;
};

const PlainDate = () => (<{ Temporal: typeof Temporal }>(<unknown>globalThis)).Temporal.PlainDate;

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
  daysInMonth: (year: number, month: number) => number,
  source?: (id: string) => object | undefined
): Calendar | undefined => {
  if (typeof id !== "string") return undefined;

  const name = id.trim().toLowerCase();

  if (name === "gregorian" || name === "gregory" || name === "iso8601") {
    return keep(Yuga, "gregory", () => gregorian(daysInMonth));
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

  // NOTE: A registered calendar is kept by its own object (one registered again under the id is
  // read afresh), the others (Temporal's, which don't change) by the `Yuga` class.
  return keep(source?.(canonical) ?? Yuga, canonical, () => {
    const at = (day: number) => make(day, canonical);
    const years = new Map<number, CalendarYear | null>();
    const codes = new Map<number, boolean>();
    const blocks = new Map<number, Set<number>>();
    let temporal: boolean | undefined;
    const calendar: Calendar = {
      id: canonical,
      gregorian: false,
      has: (num, leap, around) => {
        const key = num * 2 + +leap;

        if (num >= 1 && num <= 12 && !leap) return true;
        if (!(num >= 1 && num <= 13)) return false;

        if (temporal === undefined) {
          try {
            // NOTE: Temporal knows the calendar, or throws for it (an id of a custom calendar).
            PlainDate().from({ year: 2024, month: 1, day: 1, calendar: canonical });
            temporal = true;
          } catch {
            temporal = false;
          }
        }

        if (temporal) {
          let found = codes.get(key);

          if (found === undefined) {
            const monthCode = `M${String(num).padStart(2, "0")}${leap ? "L" : ""}`;

            found = false;

            // NOTE: Temporal rejects a month code the calendar never has, in the year it doesn't.
            for (let year = 1600; !found && year <= 2400; year++) {
              try {
                PlainDate().from(
                  { year, monthCode, day: 1, calendar: canonical },
                  { overflow: "reject" }
                );
                found = true;
              } catch {
                // NOTE: Not in this year.
              }
            }

            codes.set(key, found);
          }

          return found;
        }

        // NOTE: A calendar Temporal doesn't know has its years read, all the month codes of the 600
        // around the century once (a month that comes once in 300 years is found).
        const block = Math.floor(around / 100);
        let seen = blocks.get(block);

        if (!seen) {
          seen = new Set();

          for (let year = block * 100 - 200; year < block * 100 + 400; year++) {
            for (const month of calendar.year(year)?.months ?? [])
              seen.add(month.num * 2 + +month.leap);
          }

          blocks.set(block, seen);
        }

        return seen.has(key);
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

    return calendar;
  });
};
