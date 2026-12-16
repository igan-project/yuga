import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { pluralGetSet } from "@/extension/plural-get-set/index.js";
import { toArray } from "@/extension/to-array/index.js";
import { toObject } from "@/extension/to-object/index.js";
import { weeks } from "@/extension/weeks/index.js";
import { Yuga, yuga } from "@/index.js";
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
import { offsetHasSeconds } from "./helpers.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeekPlugin);
dayjs.extend(quarterOfYear);
dayjs.extend(dayOfYearPlugin);
dayjs.extend(isLeapYearPlugin);
dayjs.extend(toArrayPlugin);
dayjs.extend(toObjectPlugin);
dayjs.extend(pluralGetSetPlugin);
yuga.extend(weeks);
yuga.extend(dayOfYear);
yuga.extend(isLeapYear);
yuga.extend(toArray);
yuga.extend(toObject);
yuga.extend(pluralGetSet);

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
// NOTE: Day.js's `tz` is wrong for local mean time (before 1900s) and for a wall time skipped by a
// DST change, so zones are compared by converting the same instants, from 1999.
const instants = [...wall, ...extra]
  .filter((value) => +value.slice(0, 4) >= 1999)
  .map((value) => +dayjs(value));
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
      expect(yuga(value).dayOfYear()).toBe(dayjs(value).dayOfYear());

      // NOTE: Day.js's offset is off where the system zone's has seconds (see `offsetHasSeconds`),
      // the wall clock is compared there.
      const template = offsetHasSeconds(+dayjs(value)) ? "YYYY-MM-DDTHH:mm:ss.SSS" : undefined;

      for (const day of [1, 60, 100, 365, 366, 0, -5, 400]) {
        expect(yuga(value).dayOfYear(day).format(template)).toBe(
          dayjs(value).dayOfYear(day).format(template)
        );
      }
    });
  }

  for (const zone of zones) {
    it(`in ${zone}`, () => {
      for (const epoch of instants) {
        expect(yuga.tz(epoch, zone).dayOfYear()).toBe(dayjs(epoch).tz(zone).dayOfYear());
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
        expect(yuga.tz(epoch, zone).toArray()).toEqual(dayjs(epoch).tz(zone).toArray());
        expect(yuga.tz(epoch, zone).toObject()).toEqual(dayjs(epoch).tz(zone).toObject());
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
      const epoch = +dayjs("2024-12-31T23:30:00");
      const a = yuga.tz(epoch, zone);
      const b = dayjs(epoch).tz(zone);

      for (const plural of plurals) expect(a[plural]()).toBe(dayjsOf(b, plural)());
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
