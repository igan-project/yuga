import { advancedFormat } from "@/extension/advanced-format/index.js";
import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { weeks } from "@/extension/weeks/index.js";
import { yuga } from "@/index.js";
import { describe, expect, it } from "vitest";

yuga.extend(advancedFormat);
yuga.extend(dayOfYear);
yuga.extend(isLeapYear);
yuga.extend(weeks);

/**
 * Pins the helpers extensions duplicate rather than import (see the helper policy in
 * `src/extension/index.ts`): every copy of the leap-year test and of `weekYear` gives the same as
 * the others, and as Temporal.
 */

/**
 * A date of a year in UTC, years 0-99 and negative ones as written.
 */
const utc = (year: number, month: number, day: number): yuga.Yuga =>
  yuga(Temporal.PlainDate.from({ year, month, day }).toZonedDateTime("UTC"));

describe("the leap-year test", () => {
  it("should agree between isLeapYear, dayOfYear, daysInMonth and isoWeeksInYear", () => {
    // NOTE: Every year of two 400-year cycles and the years around 0, the centuries among them.
    for (let year = -401; year <= 2800; year += 1) {
      const last = utc(year, 12, 31);
      const expected = Temporal.PlainDate.from({ year, month: 12, day: 31 });

      expect({
        year,
        isLeapYear: last.isLeapYear(),
        dayOfYear: last.dayOfYear(),
        daysInFebruary: utc(year, 2, 1).daysInMonth(),
        isoWeeksInYear: last.isoWeeksInYear(),
      }).toEqual({
        year,
        isLeapYear: expected.inLeapYear,
        dayOfYear: expected.daysInYear,
        daysInFebruary: expected.inLeapYear ? 29 : 28,
        // NOTE: December 28th is always in the last ISO week of its year.
        isoWeeksInYear: expected.with({ day: 28 }).weekOfYear,
      });
    }
  });

  it("should be false, and the day of the year NaN, when invalid", () => {
    expect(yuga(null).isLeapYear()).toBe(false);
    expect(yuga(null).dayOfYear()).toBeNaN();
  });
});

describe("the year of a week", () => {
  // NOTE: Every `weekStart` (Sunday `en`, Monday `en-gb` and `fr`, Saturday `ar`) and both
  // `yearStart`s.
  const locales = ["en", "en-gb", "fr", "de", "ar", "he"];

  it("should format gggg and GGGG as weekYear() and isoWeekYear() around every New Year", () => {
    for (const name of locales) {
      for (let year = 1995; year <= 2035; year += 1) {
        for (let day = -8; day <= 8; day += 1) {
          const instance = utc(year, 1, 1).add(day, "day").locale(name);

          expect({
            name,
            date: instance.toISOString(),
            values: instance.format("gggg GGGG"),
          }).toEqual({
            name,
            date: instance.toISOString(),
            values: `${instance.weekYear()} ${instance.isoWeekYear()}`,
          });
        }
      }
    }
  });

  it("should give the ISO week year of Temporal", () => {
    for (let year = 1995; year <= 2035; year += 1) {
      for (let day = -8; day <= 8; day += 1) {
        const instance = utc(year, 1, 1).add(day, "day");

        expect([instance.toISOString(), instance.format("GGGG")]).toEqual([
          instance.toISOString(),
          String(instance.toPlainDate().yearOfWeek),
        ]);
      }
    }
  });
});
