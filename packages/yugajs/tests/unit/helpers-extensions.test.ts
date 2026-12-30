import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { toArray } from "@/addons/to-array/index.js";
import { toObject } from "@/addons/to-object/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import dayOfYearPlugin from "dayjs/plugin/dayOfYear.js";
import isLeapYearPlugin from "dayjs/plugin/isLeapYear.js";
import timezone from "dayjs/plugin/timezone.js";
import toArrayPlugin from "dayjs/plugin/toArray.js";
import toObjectPlugin from "dayjs/plugin/toObject.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it } from "vitest";
import { valid, read } from "../shared/valid.js";

const yuga = valid(base.with(weeks, dayOfYear, isLeapYear, toArray, toObject));

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(dayOfYearPlugin);
dayjs.extend(isLeapYearPlugin);
dayjs.extend(toArrayPlugin);
dayjs.extend(toObjectPlugin);

/**
 * Compares the helper extensions against Day.js's `dayOfYear`, `isLeapYear`, `toArray`, and
 * `toObject` addons, in leap and common years (centuries included), around the year ends and the
 * DST changes, in the system's time zone ("America/New_York") and others.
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
const zones = ["America/New_York", "UTC", "Asia/Tokyo", "Pacific/Honolulu", "Europe/London"];

describe("dayOfYear", () => {
  for (const value of [...wall, ...extra]) {
    it(`${value} getter and setter`, () => {
      const plain = Temporal.PlainDateTime.from(value);

      expect(yuga(value).dayOfYear).toBe(plain.dayOfYear);

      // NOTE: The day of the year moves the date and keeps the time, in the system's time zone (a
      // wall clock its DST skips moves forward) with the offset Temporal reads there, rounded to 15
      // minutes the same as Day.js's API (see `utcOffset`).
      for (const day of [1, 60, 100, 365, 366, 0, -5, 400]) {
        const date = read(yuga(value).set("dayOfYear", day));

        // NOTE: A day past the year's last is the last, one below 1 is none.
        expect(date.isValid()).toBe(day >= 1);
        if (day < 1) continue;

        const moved = plain
          .with({ month: 1, day: 1 })
          .add({ days: Math.min(day, plain.daysInYear) - 1 });
        const offset =
          moved.toZonedDateTime(Temporal.Now.timeZoneId(), { disambiguation: "compatible" })
            .offsetNanoseconds / 6e10;
        const rounded = -Math.round(-offset / 15) * 15 + 0;
        const sign = rounded < 0 ? "-" : "+";
        const expected = `${moved.toString({ fractionalSecondDigits: 3 })}${sign}${String(
          Math.floor(Math.abs(rounded) / 60)
        ).padStart(2, "0")}:${String(Math.abs(rounded) % 60).padStart(2, "0")}`;

        expect(date.format("YYYY-MM-DDTHH:mm:ss.SSSZ")).toBe(expected);
      }
    });
  }

  for (const zone of zones) {
    it(`in ${zone}`, () => {
      for (const epoch of instants) {
        expect(yuga.tz(epoch, zone).dayOfYear).toBe(inZone(epoch, zone).dayOfYear);
      }
    });
  }

  it("is NaN when invalid and doesn't change the original", () => {
    expect(yuga("nope").dayOfYear).toBeNaN();
    expect(yuga("nope").set("dayOfYear", 5).isValid()).toBe(false);

    const original = yuga("2024-05-15");

    original.set("dayOfYear", 1);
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
          year: them.year,
          month: them.month,
          day: them.day,
          hour: them.hour,
          minute: them.minute,
          second: them.second,
          millisecond: them.millisecond,
          microsecond: 0,
          nanosecond: 0,
        };

        expect(yuga.tz(epoch, zone).toObject()).toEqual(fields);
        expect(yuga.tz(epoch, zone).toArray()).toEqual(Object.values(fields).slice(0, 7));
      }
    });
  }

  for (const value of wall) {
    it(`${value}`, () => {
      const theirs = dayjs(value).toArray();

      theirs[1]! += 1;

      const [year, month, day, hour, minute, second, millisecond] = theirs;

      expect(yuga(value).toArray()).toEqual(theirs);
      expect(yuga(value).toObject()).toEqual({
        year,
        month,
        day,
        hour,
        minute,
        second,
        millisecond,
        microsecond: 0,
        nanosecond: 0,
      });
    });
  }

  it("has explicit values", () => {
    const instance = yuga("2024-05-15T10:20:30.040050060");

    expect(instance.toArray()).toEqual([2024, 5, 15, 10, 20, 30, 40]);
    expect(instance.toObject()).toEqual({
      year: 2024,
      month: 5,
      day: 15,
      hour: 10,
      minute: 20,
      second: 30,
      millisecond: 40,
      microsecond: 50,
      nanosecond: 60,
    });
  });
});

describe("Bad input", () => {
  it("should read a bigint as its number", () => {
    const date = yuga("2024-05-15");

    expect(date.set("localeDayOfWeek", <never>1n).format("YYYY-MM-DD")).toBe("2024-05-12");
    expect(date.set("dayOfWeek", <never>1n).format("YYYY-MM-DD")).toBe("2024-05-13");
    expect(date.set("dayOfYear", <never>1n).format("YYYY-MM-DD")).toBe("2024-01-01");
  });
});
