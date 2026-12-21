import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { pluralGetSet } from "@/addons/plural-get-set/index.js";
import { toArray } from "@/addons/to-array/index.js";
import { toObject } from "@/addons/to-object/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { type yuga as Types, yuga as base } from "@/index.js";
import dayjs from "dayjs";
import dayOfYearPlugin from "dayjs/plugin/dayOfYear.js";
import isLeapYearPlugin from "dayjs/plugin/isLeapYear.js";
import isoWeekPlugin from "dayjs/plugin/isoWeek.js";
import pluralGetSetPlugin from "dayjs/plugin/pluralGetSet.js";
import quarterOfYear from "dayjs/plugin/quarterOfYear.js";
import timezone from "dayjs/plugin/timezone.js";
import toArrayPlugin from "dayjs/plugin/toArray.js";
import toObjectPlugin from "dayjs/plugin/toObject.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it } from "vitest";

const yuga = base.with(weeks, dayOfYear, isLeapYear, toArray, toObject, pluralGetSet);
// NOTE: The class of the factory's instances, the root class has none of its addons.
const Yuga = <Types.YugaClass>yuga().constructor;

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeekPlugin);
dayjs.extend(quarterOfYear);
dayjs.extend(dayOfYearPlugin);
dayjs.extend(isLeapYearPlugin);
dayjs.extend(toArrayPlugin);
dayjs.extend(toObjectPlugin);
dayjs.extend(pluralGetSetPlugin);

/**
 * Compares the helper extensions against Day.js's `dayOfYear`, `isLeapYear`, `toArray`, `toObject`
 * and `pluralGetSet` plugins, in leap and common years (centuries included), around the year ends
 * and the DST changes, in the system's time zone ("America/New_York") and others.
 */

const years = [1900, 1999, 2000, 2023, 2024, 2025, 2100];
const dates = [
  "-01-01T00:00:00",
  "-02-28T23:59:59.999",
  "-03-01T12:30:15.123",
  "-12-31T23:59:59.999",
];
const wall = years.flatMap((year) => dates.map((date) => `${year}${date}`));
// NOTE: DST days in New York, and an evening that is already the next year in Tokyo.
const extra = ["2024-03-10T03:30:00", "2024-11-03T01:30:00", "2024-12-31T20:00:00"];
// NOTE: The instants of the wall clocks in the system's time zone (a wall clock its DST skips
// moves forward).
const instants = [...wall, ...extra].map(
  (value) =>
    Temporal.PlainDateTime.from(value).toZonedDateTime(Temporal.Now.timeZoneId(), {
      disambiguation: "compatible",
    }).epochMilliseconds
);
/**
 * The instant in a time zone, as Temporal reads it.
 */
const inZone = (epoch: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);
/**
 * The locale week of a zoned date in `en`: weeks start on Sunday and the one with January 1st is
 * week 1 (the days of its December are in it), from the date's day of the week and of the year.
 */
const localeWeek = (zoned: Temporal.ZonedDateTime) => {
  const sunday = zoned.dayOfYear - (zoned.dayOfWeek % 7);
  // NOTE: The week's Saturday is in the next year.
  if (sunday + 6 > zoned.daysInYear) return 1;

  // NOTE: January 1st's day of the week (Sunday is 0) from the date's.
  const first = ((((zoned.dayOfWeek % 7) - (zoned.dayOfYear - 1)) % 7) + 7) % 7;

  return Math.floor((zoned.dayOfYear - 1 + first) / 7) + 1;
};
const zones = ["America/New_York", "UTC", "Asia/Tokyo", "Pacific/Honolulu", "Europe/London"];

// NOTE: Day.js's `week()` needs `weekOfYear` (the locale's week), its ISO week is `isoWeek()`,
// which is what yugajs's `week()` is.
const dayjsOf = (date: dayjs.Dayjs, plural: string) =>
  (date as unknown as Record<string, (value?: number) => number & dayjs.Dayjs>)[
    plural === "weeks" || plural === "isoWeeks" ? "isoWeek" : plural
  ]!.bind(date);

describe("dayOfYear", () => {
  for (const value of [...wall, ...extra]) {
    it(`${value} getter and setter`, () => {
      const plain = Temporal.PlainDateTime.from(value);

      expect(yuga(value).dayOfYear()).toBe(plain.dayOfYear);

      // NOTE: The day of the year moves the date and keeps the time, in the system's time zone (a
      // wall clock its DST skips moves forward) with the offset Temporal reads there, rounded to 15
      // minutes the same as Day.js's API (see `utcOffset`).
      for (const day of [1, 60, 100, 365, 366, 0, -5, 400]) {
        const moved = plain.with({ month: 1, day: 1 }).add({ days: day - 1 });
        const offset =
          moved.toZonedDateTime(Temporal.Now.timeZoneId(), { disambiguation: "compatible" })
            .offsetNanoseconds / 6e10;
        const rounded = -Math.round(-offset / 15) * 15 + 0;
        const sign = rounded < 0 ? "-" : "+";
        const expected = `${moved.toString({ fractionalSecondDigits: 3 })}${sign}${String(
          Math.floor(Math.abs(rounded) / 60)
        ).padStart(2, "0")}:${String(Math.abs(rounded) % 60).padStart(2, "0")}`;

        expect(yuga(value).dayOfYear(day).format("YYYY-MM-DDTHH:mm:ss.SSSZ")).toBe(expected);
      }
    });
  }

  for (const zone of zones) {
    it(`in ${zone}`, () => {
      for (const epoch of instants) {
        expect(yuga.tz(epoch, zone).dayOfYear()).toBe(inZone(epoch, zone).dayOfYear);
      }
    });
  }

  it("is NaN when invalid and doesn't change the original", () => {
    expect(yuga("nope").dayOfYear()).toBeNaN();
    expect(yuga("nope").dayOfYear(5).isValid()).toBe(false);

    const original = yuga("2024-05-15");

    original.dayOfYear(1);
    expect(original.format("YYYY-MM-DD")).toBe("2024-05-15");
  });
});

describe("isLeapYear", () => {
  for (const year of [1, 4, 100, 400, 1900, 1999, 2000, 2023, 2024, 2025, 2100, 2400]) {
    it(`${year}`, () => {
      const value = `${String(year).padStart(4, "0")}-06-15T12:00:00`;

      expect(yuga(value).isLeapYear()).toBe(dayjs(value).isLeapYear());
    });
  }

  it("reads the year in the instance's time zone", () => {
    // NOTE: 2024-12-31 20:00 in New York is already 2025 in Tokyo.
    const instant = "2024-12-31T20:00:00-05:00";

    expect(yuga(instant).tz("America/New_York").isLeapYear()).toBe(true);
    expect(yuga(instant).tz("Asia/Tokyo").isLeapYear()).toBe(false);
  });

  it("is false when invalid", () => {
    expect(yuga("nope").isLeapYear()).toBe(false);
  });
});

describe("toArray and toObject", () => {
  for (const zone of zones) {
    it(`in ${zone}`, () => {
      for (const epoch of instants) {
        const them = inZone(epoch, zone);
        const fields = {
          years: them.year,
          months: them.month - 1,
          date: them.day,
          hours: them.hour,
          minutes: them.minute,
          seconds: them.second,
          milliseconds: them.millisecond,
        };

        expect(yuga.tz(epoch, zone).toArray()).toEqual(Object.values(fields));
        expect(yuga.tz(epoch, zone).toObject()).toEqual(fields);
      }
    });
  }

  for (const value of wall) {
    it(`${value}`, () => {
      expect(yuga(value).toArray()).toEqual(dayjs(value).toArray());
      expect(yuga(value).toObject()).toEqual(dayjs(value).toObject());
    });
  }

  it("has explicit values", () => {
    const instance = yuga("2024-05-15T10:20:30.040");

    expect(instance.toArray()).toEqual([2024, 4, 15, 10, 20, 30, 40]);
    expect(instance.toObject()).toEqual({
      years: 2024,
      months: 4,
      date: 15,
      hours: 10,
      minutes: 20,
      seconds: 30,
      milliseconds: 40,
    });
  });
});

describe("pluralGetSet", () => {
  const plurals = [
    "milliseconds",
    "seconds",
    "minutes",
    "hours",
    "days",
    "weeks",
    "isoWeeks",
    "months",
    "quarters",
    "years",
    "dates",
  ] as const;
  for (const value of [
    "2024-02-29T10:20:30.040",
    "2025-12-31T23:59:59.999",
    "2021-01-03T00:00:00",
  ]) {
    it(`${value} getters and setters`, () => {
      for (const plural of plurals) {
        expect(yuga(value)[plural]()).toBe(dayjsOf(dayjs(value), plural)());

        for (const n of [1, 3, 7, 25]) {
          expect(yuga(value)[plural](n).format()).toBe(dayjsOf(dayjs(value), plural)(n).format());
        }
      }
    });
  }

  it("are aliases of the singular methods", () => {
    expect(Yuga.prototype.hours).toBe(Yuga.prototype.hour);
    expect(Yuga.prototype.dates).toBe(Yuga.prototype.date);
    expect(Yuga.prototype.isoWeeks).toBe(Yuga.prototype.isoWeek);
  });

  it("in other time zones", () => {
    for (const zone of zones) {
      const epoch = Temporal.PlainDateTime.from("2024-12-31T23:30:00").toZonedDateTime(
        Temporal.Now.timeZoneId(),
        { disambiguation: "compatible" }
      ).epochMilliseconds;
      const a = yuga.tz(epoch, zone);
      const b = inZone(epoch, zone);
      const expected = {
        milliseconds: b.millisecond,
        seconds: b.second,
        minutes: b.minute,
        hours: b.hour,
        days: b.dayOfWeek % 7,
        weeks: localeWeek(b),
        isoWeeks: b.weekOfYear!,
        months: b.month - 1,
        quarters: Math.ceil(b.month / 3),
        years: b.year,
        dates: b.day,
      };

      for (const plural of plurals) expect(a[plural]()).toBe(expected[plural]);
    }
  });
});

describe("Bad input", () => {
  it("should be invalid for a weekday, ISO weekday or day of the year that isn't a number", () => {
    const date = yuga("2024-05-15");

    expect(date.weekday(<never>Symbol("s")).isValid()).toBe(false);
    expect(date.isoWeekday(<never>{}).isValid()).toBe(false);
    expect(date.dayOfYear(<never>Symbol("s")).isValid()).toBe(false);
  });

  it("should read a bigint as its number", () => {
    const date = yuga("2024-05-15");

    expect(date.weekday(<never>0n).format("YYYY-MM-DD")).toBe("2024-05-12");
    expect(date.isoWeekday(<never>1n).format("YYYY-MM-DD")).toBe("2024-05-13");
    expect(date.dayOfYear(<never>1n).format("YYYY-MM-DD")).toBe("2024-01-01");
  });
});
