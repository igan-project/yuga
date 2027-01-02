import type { yuga as yugaType } from "yugajs";
import { pad } from "../../text.js";
import { wallOf } from "../../internal.js";
import type { RecurrenceCalendar } from "../../shared/recurrence-calendar.js";
import type { Calendar, CalendarMonth, CalendarYear } from "../recurrence/calendar.js";

// NOTE: `Temporal` is read when called (a polyfill may arrive later). Without it this is core's
// `ReferenceError`, read outside the `try`s below.
const PlainDate = () => Temporal.PlainDate;

const dayOf = (instance: yugaType.Yuga) => Math.floor(instance.$e / 864e5);

/**
 * The calendar of a rule that isn't Gregorian, `name` in lower case (see `calendarOf` of the
 * recurrence addon).
 *
 * NOTE: A calendar's days are read through instances of the chronology at noon UTC (the calendar
 * date of a wall day doesn't depend on the time zone), so the arithmetic is the chronology's own,
 * the one behind `year`, `month` and `startOf()`.
 */
export const recurrenceCalendar: RecurrenceCalendar = (name, Yuga, keep) => {
  const make = (day: number, chronology: string) =>
    <yugaType.Yuga<"chronology" | "bounds" | "setters">>(
      Yuga.create(day * 864e5 + 432e5, "UTC", "en", chronology)
    );
  // NOTE: The `chronology` method (the addon's) validates the id, `create` takes any. Without
  // the addon, or for an unknown id, the instance stays in the ISO calendar.
  const probe = make(0, "iso8601");
  const canonical =
    typeof probe.chronology === "function"
      ? probe.chronology(<yugaType.Chronology>name).calendarId
      : "";

  if (!canonical || canonical === "iso8601") return undefined;

  return keep(Yuga, canonical, () => {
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
          const dates = PlainDate();

          try {
            // NOTE: Temporal knows the calendar, or throws for it (an id of a custom calendar).
            dates.from({ year: 2024, month: 1, day: 1, calendar: canonical });
            temporal = true;
          } catch {
            temporal = false;
          }
        }

        if (temporal) {
          let found = codes.get(key);

          if (found === undefined) {
            const monthCode = `M${pad(num)}${leap ? "L" : ""}`;

            found = false;

            // NOTE: Temporal rejects a month code the calendar never has, in the year it doesn't.
            const dates = PlainDate();

            for (let year = 1600; !found && year <= 2400; year++) {
              try {
                dates.from(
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
        const first = at(1e4)
          .set("year", <0>year)
          .startOf("year");
        const end = first.endOf("year");
        const from = dayOf(first);
        const to = dayOf(end) + 1;
        const months: CalendarMonth[] = [];

        for (let day = from; day < to && months.length < 400;) {
          const month = at(day);
          const code = month.monthCode;
          const length = month.daysInMonth;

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
        const [y, M, D] = wallOf(at(day));

        return [y, M, D];
      },
    };

    return calendar;
  });
};
