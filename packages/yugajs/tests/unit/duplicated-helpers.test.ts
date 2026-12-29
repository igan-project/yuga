import { conversions } from "@/addons/conversions/index.js";
import { advancedFormat } from "@/addons/advanced-format/index.js";
import { format } from "@/addons/format/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { type yuga as Types, yuga as base } from "@/index.js";
import * as fc from "fast-check";
import { dayOf as shiftDayOf, isoOf as shiftIsoOf } from "@/addons/periods/days.js";
import { isoOf } from "@/shared/days.js";
import { describe, expect, it } from "vitest";

const yuga = base.with(
  format,
  localesAddon,
  advancedFormat,
  dayOfYear,
  isLeapYear,
  weeks,
  chronology,
  conversions
);

/**
 * Pins the helpers addons duplicate rather than import (see the helper policy in
 * `src/shared/README.md`): the leap-year tests give the same as each other and as Temporal,
 * periods' copy of Hinnant's day numbers the same as `src/shared/days.ts`, and the regex of the
 * `-u` extension of chronology the same calendar as `Intl.Locale`. `weekYear` is shared
 * (`src/shared`), the tests of its year of a week are a regression test that `gggg` and `GGGG` of
 * advanced-format agree with `weekYear()` and `isoWeekYear()` of weeks, and with Temporal.
 */

/**
 * A date of a year in UTC, years 0-99 and negative ones as written.
 */
const utc = (
  year: number,
  month: number,
  day: number
): Types.Yuga<
  "format" | "locales" | "advancedFormat" | "dayOfYear" | "isLeapYear" | "weeks" | "chronology"
> => yuga(Temporal.PlainDate.from({ year, month, day }).toZonedDateTime("UTC"));

describe("the leap-year test", () => {
  it("should agree between isLeapYear, dayOfYear, daysInMonth and isoWeeksInYear", () => {
    // NOTE: Every year of two 400-year cycles and the years around 0, the centuries among them.
    for (let year = -401; year <= 2800; year += 1) {
      const last = utc(year, 12, 31);
      const expected = Temporal.PlainDate.from({ year, month: 12, day: 31 });

      expect({
        year,
        isLeapYear: last.isLeapYear(),
        dayOfYear: last.dayOfYear,
        daysInFebruary: utc(year, 2, 1).daysInMonth,
        // NOTE: December 28th is always in its year's last week.
        isoWeeksInYear: utc(year, 12, 28).weeksInYear,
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
    expect(yuga(null).dayOfYear).toBeNaN();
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
            values: `${instance.localeWeekYear} ${instance.yearOfWeek}`,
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
          String((<typeof instance & Types.Yuga<"conversions">>instance).toPlainDate()!.yearOfWeek),
        ]);
      }
    }
  });

  it("should be the ISO week's year in another calendar", () => {
    // NOTE: The weeks are ISO's in every calendar (`yugajs/addons/chronology`), the year of
    // a week too, not the calendar's year.
    for (const calendar of <const>[
      "buddhist",
      "hebrew",
      "persian",
      "islamic-umalqura",
      "ethiopic",
    ]) {
      for (const name of ["en", "en-gb", "ar"]) {
        for (let year = 2020; year <= 2030; year += 1) {
          for (let day = -8; day <= 8; day += 1) {
            const iso = utc(year, 1, 1).add(day, "day").locale(name);
            const instance = iso.chronology(calendar);

            expect({
              calendar,
              name,
              date: instance.toISOString(),
              values: instance.format("gggg GGGG"),
            }).toEqual({
              calendar,
              name,
              date: instance.toISOString(),
              values: `${instance.localeWeekYear} ${instance.yearOfWeek}`,
            });
            expect(instance.format("gggg GGGG")).toBe(iso.format("gggg GGGG"));
          }
        }
      }
    }

    expect(utc(2027, 1, 1).chronology("buddhist").format("GGGG")).toBe("2026");
  });
});

describe("the day numbers of periods", () => {
  // NOTE: A copy of `src/shared/days.ts` (`tests/unit/days.test.ts`). Every day of two 400-year
  // eras around the epoch and the year 0, then samples across Temporal's whole range of dates.
  const days: number[] = [];

  for (let day = -719_528 - 146_097; day <= 146_097; day += 1) days.push(day);
  for (let day = -100_000_001; day <= 100_000_001; day += 9973) days.push(day);

  it("should agree with the shared ones", () => {
    const mismatches: number[] = [];

    for (const day of days) {
      const [year, month, date] = isoOf(day);

      // NOTE: The mismatches only, `expect` for every day is slow.
      if (
        shiftDayOf(year, month, date) !== day ||
        shiftIsoOf(day).join() !== [year, month, date].join()
      )
        mismatches.push(day);
    }

    expect(mismatches).toEqual([]);
  });
});

describe("the calendar of a locale tag in locales and chronology", () => {
  const calendar = fc.constantFrom("hebrew", "persian", "islamic-umalqura", "roc", "ethioaa");
  const keys = fc.array(
    fc.oneof(
      fc.tuple(fc.constantFrom("nu", "hc", "fw", "ca"), fc.constantFrom("latn", "arab", "h23")),
      fc.tuple(fc.constant("ca"), calendar)
    ),
    { maxLength: 3 }
  );
  const tag = fc
    .tuple(
      fc.constantFrom("de", "he", "fr-ca", "zh-hant-tw", "en"),
      keys,
      fc.option(fc.constantFrom("-t-en", "-x-u-ca-roc", "-x-foo", "-x-ca-hebrew"), { nil: "" })
    )
    .map(([language, extension, rest]) =>
      extension.length ? `${language}-u-${extension.flat().join("-")}${rest}` : language + rest
    );

  it("should read the calendar of Intl.Locale, and leave the rest of the tag", async () => {
    await fc.assert(
      fc.property(tag, (name) => {
        const expected = new Intl.Locale(name);
        const language = yuga().locale(name).localeName;
        const id = yuga().locale(name).calendarId;
        // NOTE: `Intl.Locale` ignores a calendar it doesn't know ("latn"), chronology too.
        const known =
          expected.calendar && yuga.utc(0).chronology(<Types.Chronology>expected.calendar);

        expect(id).toBe(known ? known.calendarId : "iso8601");
        expect(new Intl.Locale(language!).calendar).toBeUndefined();
        expect(new Intl.Locale(language!).numberingSystem).toBe(expected.numberingSystem);
        expect(new Intl.Locale(language!).hourCycle).toBe(expected.hourCycle);
        expect(new Intl.Locale(language!).baseName.toLowerCase()).toBe(
          expected.baseName.toLowerCase()
        );
      }),
      { numRuns: 500 }
    );
  });
});
