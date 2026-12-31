import { conversions } from "@/addons/conversions/index.js";
import { setters } from "@/addons/setters/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
// cspell:ignore août
import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { advancedFormat } from "@/addons/advanced-format/index.js";
import { format } from "@/addons/format/index.js";
import { yuga as base } from "@/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { periods } from "@/addons/periods/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { stubSystemZone } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(
  base.with(
    bounds,
    weeks,
    dayOfYear,
    isLeapYear,
    chronology,
    inputs,
    get,
    zoneNames,
    periods,
    conversions,
    preciseDiff
  )
);

type Periods = base.Periods;

/**
 * An instance with periods at a wall clock in UTC (or another zone).
 */
const at = (input: string, periodStarts?: Periods, zone = "UTC") =>
  yuga.periods(input, periodStarts, { zone });

/**
 * `[year, month, date, hour]` of an instance.
 */
const parts = (value: base.Yuga) => [value.year, value.month - 1, value.day, value.hour];

const iso = (value: base.Yuga) => value.toISOString();

describe("Year", () => {
  it("should add milliseconds to a number without a unit", () => {
    expect(iso(at("2024-08-12", { year: "08-01" }).add(1000))).toBe("2024-08-12T00:00:01.000Z");
  });

  it("should name a year after the calendar year it ends in", () => {
    const value = at("2024-08-12", { year: "08-01" });

    expect(value.year).toBe(2025);
    expect(at("2024-07-31", { year: "08-01" }).year).toBe(2024);
    expect(iso(value.startOf("year"))).toBe("2024-08-01T00:00:00.000Z");
    expect(iso(value.endOf("year"))).toBe("2025-07-31T23:59:59.999999999Z");
    expect(at("2024-08-12", { year: "01-01" }).year).toBe(2024);
    expect(at("2024-08-12", {}).year).toBe(2024);
  });

  it("should start the UK tax year on April 6", () => {
    const periodStarts = { year: "04-06" };

    expect(parts(at("2024-04-05", periodStarts))).toEqual([2024, 11, 31, 0]);
    expect(parts(at("2024-04-06", periodStarts))).toEqual([2025, 0, 1, 0]);
    expect(iso(at("2024-05-15", periodStarts).startOf("year"))).toBe("2024-04-06T00:00:00.000Z");
    expect(iso(at("2024-05-15", periodStarts).endOf("year"))).toBe(
      "2025-04-05T23:59:59.999999999Z"
    );
    expect(at("2024-05-15", periodStarts).quarter).toBe(1);
    expect(at("2024-07-05", periodStarts).quarter).toBe(1);
    expect(at("2024-07-06", periodStarts).quarter).toBe(2);
  });

  it("should start the US federal fiscal year on October 1", () => {
    const periodStarts = { year: "10-01" };

    expect(parts(at("2024-10-01", periodStarts))).toEqual([2025, 0, 1, 0]);
    expect(parts(at("2024-09-30", periodStarts))).toEqual([2024, 11, 30, 0]);
    expect(at("2024-09-30", periodStarts).quarter).toBe(4);
    expect(at("2024-10-01", periodStarts).quarter).toBe(1);
    expect(at("2025-01-01", periodStarts).quarter).toBe(2);
    expect(iso(at("2025-02-10", periodStarts).startOf("quarter"))).toBe("2025-01-01T00:00:00.000Z");
    expect(iso(at("2025-02-10", periodStarts).endOf("quarter"))).toBe(
      "2025-03-31T23:59:59.999999999Z"
    );
  });

  it("should start the year on the first month start on or after the year when they differ", () => {
    const periodStarts = { year: "08-01", month: 11 };

    expect(iso(at("2024-08-12", periodStarts).startOf("year"))).toBe("2024-08-11T00:00:00.000Z");
    expect(iso(at("2024-08-12", periodStarts).endOf("year"))).toBe(
      "2025-08-10T23:59:59.999999999Z"
    );
    expect(at("2024-08-12", periodStarts).year).toBe(2025);
    expect(at("2024-08-10", periodStarts).year).toBe(2024);
    expect(parts(at("2024-08-10", periodStarts))).toEqual([2024, 11, 31, 0]);
    // NOTE: A year of 12 whole months, never 13 pieces.
    expect(iso(at("2024-08-15", { year: "08-15", month: 11 }).startOf("year"))).toBe(
      "2023-09-11T00:00:00.000Z"
    );
    expect(iso(at("2024-09-15", { year: "08-15", month: 11 }).startOf("year"))).toBe(
      "2024-09-11T00:00:00.000Z"
    );
    expect(at("2024-12-31", { year: "12-31", month: 15 }).year).toBe(2025);
  });

  it("should have the custom year's day of the year and leap year", () => {
    const periodStarts = { year: "08-01" };
    const value = at("2024-08-12", periodStarts);

    // NOTE: August 1st 2024 to July 31st 2025 has no February 29th.
    expect(value.isLeapYear()).toBe(false);
    expect(at("2024-02-10", periodStarts).isLeapYear()).toBe(true);
    expect(at("2024-08-01", periodStarts).isLeapYear()).toBe(false);
    expect(at("2023-08-01", periodStarts).isLeapYear()).toBe(true);
    expect(value.dayOfYear).toBe(12);
    expect(at("2025-07-31", periodStarts).dayOfYear).toBe(365);
  });
});

describe("Month", () => {
  it("should be the position in the custom year, named after the month it starts in", () => {
    const value = at("2024-08-12", { year: "08-01" });

    expect(value.month).toBe(1);
    expect(value.format("MMMM MMM")).toBe("August Aug");
    expect(value.format("D MMMM")).toBe("12 August");
    expect(at("2025-07-31", { year: "08-01" }).month).toBe(12);
    expect(at("2025-07-31", { year: "08-01" }).format("MMMM")).toBe("July");
  });

  it("should count dates from the start of the custom month", () => {
    const periodStarts = { year: "08-01", month: 11 };
    const value = at("2024-08-12", periodStarts);

    expect(value.month).toBe(1);
    expect(value.day).toBe(2);
    expect(at("2024-08-11", periodStarts).day).toBe(1);
    expect(at("2024-08-10", periodStarts).format("MMMM")).toBe("July");
    expect(at("2024-08-10", periodStarts).day).toBe(31);
    expect(value.format("MMMM")).toBe("August");
    expect(value.daysInMonth).toBe(31);
    expect(at("2024-09-12", periodStarts).daysInMonth).toBe(30);
    expect(iso(value.startOf("month"))).toBe("2024-08-11T00:00:00.000Z");
    expect(iso(value.endOf("month"))).toBe("2024-09-10T23:59:59.999999999Z");
  });

  it("should start a month on its last day when it is shorter than the start day", () => {
    const periodStarts = { month: 31 };

    expect(parts(at("2024-02-28", periodStarts))).toEqual([2025, 0, 29, 0]);
    expect(at("2024-02-28", periodStarts).format("MMMM")).toBe("January");
    expect(parts(at("2024-02-29", periodStarts))).toEqual([2025, 1, 1, 0]);
    expect(at("2024-02-29", periodStarts).format("MMMM")).toBe("February");
    // NOTE: The 28th in a common year.
    expect(parts(at("2023-02-28", periodStarts))).toEqual([2024, 1, 1, 0]);
    expect(iso(at("2023-03-10", periodStarts).startOf("month"))).toBe("2023-02-28T00:00:00.000Z");
    expect(iso(at("2023-03-10", periodStarts).endOf("month"))).toBe(
      "2023-03-30T23:59:59.999999999Z"
    );
    expect(at("2023-04-30", periodStarts).month).toBe(4);
    expect(at("2023-04-29", periodStarts).month).toBe(3);
  });

  it("should set the custom values", () => {
    const value = at("2024-08-12", { year: "08-01", month: 11 });

    expect(iso(value.set("month", 1).set("day", 1))).toBe("2024-08-11T00:00:00.000Z");
    expect(iso(value.set("month", 3).set("day", 5))).toBe("2024-10-15T00:00:00.000Z");
    expect(iso(value.set("year", 2026))).toBe("2025-08-12T00:00:00.000Z");
    expect(iso(value.set("quarter", 3))).toBe("2025-02-12T00:00:00.000Z");
    // NOTE: A value past the end is the last, as Temporal's `with`.
    expect(iso(value.set("day", 40))).toBe("2024-09-10T00:00:00.000Z");
    expect(iso(value.set("month", 15))).toBe("2025-07-12T00:00:00.000Z");
    expect(value.set("day", 40, { overflow: "reject" }).isValid()).toBe(false);
  });

  it("should add months, quarters and years in custom terms", () => {
    const value = at("2024-08-31", { year: "08-01", month: 11 });

    // NOTE: August 31st is the 21st of the month, which has 30 days in September.
    expect(parts(value)).toEqual([2025, 0, 21, 0]);
    expect(iso(value.add(1, "month"))).toBe("2024-10-01T00:00:00.000Z");
    expect(iso(value.add(1, "quarter"))).toBe("2024-12-01T00:00:00.000Z");
    expect(iso(value.add(1, "year"))).toBe("2025-08-31T00:00:00.000Z");
    expect(iso(value.subtract(1, "month"))).toBe("2024-07-31T00:00:00.000Z");
    expect(iso(at("2024-08-30", { month: 31 }).add(1, "month"))).toBe("2024-09-29T00:00:00.000Z");
    // NOTE: The date clamps to the month's length (a month from March 31st's start is 30 days).
    expect(iso(at("2023-02-28", { month: 31 }).add(1, "month").startOf("month"))).toBe(
      "2023-03-31T00:00:00.000Z"
    );
    expect(iso(at("2023-03-30", { month: 31 }).add(-1, "month"))).toBe("2023-02-27T00:00:00.000Z");
  });

  it("should measure the difference in custom months", () => {
    const periodStarts = { year: "08-01", month: 11 };

    expect(at("2024-08-12", periodStarts).diff("2025-08-12T00:00:00Z", "month")).toBe(-12);
    expect(at("2025-08-12", periodStarts).diff("2024-08-12T00:00:00Z", "year")).toBe(1);
    expect(at("2024-08-12", periodStarts).diff("2024-07-12T00:00:00Z", "month")).toBe(1);
    expect(
      at("2024-08-12", periodStarts).diff("2024-08-10T00:00:00Z", "month", true)
    ).toBeGreaterThan(0);
    expect(at("2024-08-12", periodStarts).diff("2024-08-10T00:00:00Z", "month", true)).toBeLessThan(
      0.1
    );
    expect(at("2024-08-12", periodStarts).diff("2024-02-12T00:00:00Z", "quarter")).toBe(2);
    expect(at("2024-08-12", periodStarts).diff("2024-08-10T00:00:00Z", "day")).toBe(2);
  });
});

describe("Day", () => {
  const periodStarts = { day: "06:00" };

  it("should start the day at its time", () => {
    const value = at("2024-01-02T03:00", periodStarts);

    expect(value.hour).toBe(21);
    expect(value.day).toBe(1);
    expect(value.dayOfWeek).toBe(1);
    expect(parts(at("2024-01-02T06:00", periodStarts))).toEqual([2024, 0, 2, 0]);
    expect(parts(at("2024-01-02T05:59:59.999", periodStarts))).toEqual([2024, 0, 1, 23]);
    expect(iso(value.startOf("day"))).toBe("2024-01-01T06:00:00.000Z");
    expect(iso(value.endOf("day"))).toBe("2024-01-02T05:59:59.999999999Z");
    expect(value.format("YYYY-MM-DD HH:mm dddd")).toBe("2024-01-01 21:00 Monday");
    expect(at("2024-01-01T03:00", periodStarts).year).toBe(2023);
    expect(at("2024-01-01T03:00", periodStarts).format("YYYY-MM-DD")).toBe("2023-12-31");
  });

  it("should set and add in custom values", () => {
    const value = at("2024-01-02T03:00", periodStarts);

    expect(iso(value.set("hour", 0))).toBe("2024-01-01T06:00:00.000Z");
    expect(iso(value.set("day", 5))).toBe("2024-01-06T03:00:00.000Z");
    expect(iso(value.add(1, "day"))).toBe("2024-01-03T03:00:00.000Z");
    expect(iso(value.subtract(1, "week"))).toBe("2023-12-26T03:00:00.000Z");
    expect(iso(value.add(1, "month"))).toBe("2024-02-02T03:00:00.000Z");
    expect(iso(value.set("hour", 23).set("minute", 59))).toBe("2024-01-02T05:59:00.000Z");
    expect(iso(value.add(2, "hour"))).toBe("2024-01-02T05:00:00.000Z");
    expect(iso(value.startOf("hour"))).toBe("2024-01-02T03:00:00.000Z");
  });

  it("should keep the start of a day across spring forward", () => {
    const zone = "America/New_York";
    const value = at("2024-03-10T12:00", periodStarts, zone);

    // NOTE: The day of March 9th (from 06:00 EST) is 23 hours long.
    expect(iso(at("2024-03-10T03:00", periodStarts, zone).startOf("day"))).toBe(
      "2024-03-09T11:00:00.000Z"
    );
    expect(iso(at("2024-03-10T03:00", periodStarts, zone).endOf("day"))).toBe(
      "2024-03-10T09:59:59.999999999Z"
    );
    expect(iso(value.startOf("day"))).toBe("2024-03-10T10:00:00.000Z");
    expect(iso(value.endOf("day"))).toBe("2024-03-11T09:59:59.999999999Z");
    expect(at("2024-03-10T03:00", periodStarts, zone).hour).toBe(21);
    expect(value.format("YYYY-MM-DD HH:mm Z")).toBe("2024-03-10 06:00 -04:00");
    expect(value.add(1, "day").format("YYYY-MM-DD HH:mm Z")).toBe("2024-03-11 06:00 -04:00");
    expect(iso(at("2024-03-09T12:00", periodStarts, zone).add(1, "day"))).toBe(
      "2024-03-10T16:00:00.000Z"
    );
    expect(iso(at("2024-03-09T12:00", periodStarts, zone).add(1, "day").add(-1, "day"))).toBe(
      iso(at("2024-03-09T12:00", periodStarts, zone))
    );
  });

  it("should keep the start of a day across fall back", () => {
    const zone = "America/New_York";

    // NOTE: The day of November 2nd (from 06:00 EDT) is 25 hours long.
    expect(iso(at("2024-11-03T03:00", periodStarts, zone).startOf("day"))).toBe(
      "2024-11-02T10:00:00.000Z"
    );
    expect(iso(at("2024-11-03T03:00", periodStarts, zone).endOf("day"))).toBe(
      "2024-11-03T10:59:59.999999999Z"
    );
    expect(iso(at("2024-11-03T12:00", periodStarts, zone).startOf("day"))).toBe(
      "2024-11-03T11:00:00.000Z"
    );
    expect(
      at("2024-11-03T12:00", periodStarts, zone).add(1, "day").format("YYYY-MM-DD HH:mm Z")
    ).toBe("2024-11-04 06:00 -05:00");
    expect(
      at("2024-11-02T12:00", periodStarts, zone).add(1, "day").format("YYYY-MM-DD HH:mm Z")
    ).toBe("2024-11-03 06:00 -05:00");
    expect(at("2024-11-02T12:00", periodStarts, zone).diff("2024-11-01T12:00Z", "day")).toBe(1);
    expect(at("2024-11-03T12:00", periodStarts, zone).isSame("2024-11-03T12:00Z", "day")).toBe(
      true
    );
  });

  it("should start a day that the time zone skips at the first moment after the gap", () => {
    const zone = "America/New_York";
    const skipped = { day: "02:30" };

    expect(iso(at("2024-03-10T12:00", skipped, zone).startOf("day"))).toBe(
      "2024-03-10T07:00:00.000Z"
    );
    expect(iso(at("2024-03-10T01:00", skipped, zone).endOf("day"))).toBe(
      "2024-03-10T06:59:59.999999999Z"
    );
    expect(iso(at("2024-03-09T12:00", skipped, zone).endOf("day"))).toBe(
      "2024-03-10T06:59:59.999999999Z"
    );
    expect(iso(at("2024-03-10T12:00", { day: "00:00" }, zone).startOf("day"))).toBe(
      iso(yuga("2024-03-10T12:00", { zone }).startOf("day"))
    );
  });

  it("should start a month whose first day the time zone skips at the first moment after the gap", () => {
    const value = yuga.periods(Date.UTC(2011, 11, 30, 10), { month: 30 }, { zone: "Pacific/Apia" });

    expect(iso(value.startOf("month"))).toBe("2011-12-30T10:00:00.000Z");
    expect(value.startOf("month").day).toBe(2);
    expect(value.day).toBe(2);
  });

  it("should start a day at its own start where the same wall clock as UTC is out of range", () => {
    const value = yuga.periods("+275760-09-13T06:00", { day: "05:00" }, { zone: "Asia/Tokyo" });

    expect(iso(value.startOf("day"))).toBe("+275760-09-12T20:00:00.000Z");
  });

  it("should start a system day at its own start where the same wall clock as UTC is out of range", () => {
    stubSystemZone("Asia/Tokyo");

    const value = yuga.periods("+275760-09-13T06:00", { day: "05:00" });

    expect(iso(value.startOf("day"))).toBe("+275760-09-12T20:00:00.000Z");
  });

  it("should accept a day with seconds", () => {
    expect(at("2024-01-02T06:00:30", { day: "06:00:30" }).hour).toBe(0);
    expect(at("2024-01-02T06:00:29", { day: "06:00:30" }).day).toBe(1);
  });
});

describe("Week", () => {
  it("should start on the weekday of the week start", () => {
    const value = at("2024-08-14", { week: 1 });

    // NOTE: A Wednesday.
    expect(iso(value.startOf("week"))).toBe("2024-08-12T00:00:00.000Z");
    expect(iso(value.endOf("week"))).toBe("2024-08-18T23:59:59.999999999Z");
    expect(iso(at("2024-08-14", { week: 3 }).startOf("week"))).toBe("2024-08-14T00:00:00.000Z");
    expect(iso(at("2024-08-14", { week: 4 }).startOf("week"))).toBe("2024-08-08T00:00:00.000Z");
    expect(iso(at("2024-08-14").startOf("week"))).toBe("2024-08-11T00:00:00.000Z");
    expect(at("2024-08-14", { week: 6 }).isSame("2024-08-10T00:00:00Z", "week")).toBe(true);
    expect(at("2024-08-14", { week: 1 }).isSame("2024-08-11T00:00:00Z", "week")).toBe(false);
  });

  it("should use the locale's week by default", () => {
    const value = yuga.periods("2024-08-14", {}, { zone: "UTC", locale: "en-gb" });

    expect(iso(value.startOf("week"))).toBe("2024-08-12T00:00:00.000Z");
    expect(iso(value.locale("en").startOf("week"))).toBe("2024-08-11T00:00:00.000Z");
    expect(iso(value.startOf("isoWeek"))).toBe("2024-08-12T00:00:00.000Z");
    expect(iso(at("2024-08-14", { week: 3 }).startOf("isoWeek"))).toBe("2024-08-12T00:00:00.000Z");
  });

  it("should number the weeks from the week of the first day of the year", () => {
    const periodStarts = { year: "08-01", week: 1 };

    // NOTE: August 1st 2024 is a Thursday, week 1 is Monday July 29th to Sunday August 4th.
    expect(at("2024-08-01", periodStarts).weekOfYear).toBe(1);
    expect(at("2024-08-04", periodStarts).weekOfYear).toBe(1);
    expect(at("2024-08-05", periodStarts).weekOfYear).toBe(2);
    expect(at("2025-07-31", periodStarts).weekOfYear).toBe(53);
    expect(at("2024-08-12", { year: "08-01" }).weekOfYear).toBe(3);
    expect(at("2024-08-12", periodStarts).format("w ww")).toBe("3 03");
    expect(iso(at("2024-08-12", periodStarts).set("weekOfYear", 1))).toBe(
      "2024-07-29T00:00:00.000Z"
    );
    expect(iso(at("2024-08-12", periodStarts).set("weekOfYear", 5))).toBe(
      "2024-08-26T00:00:00.000Z"
    );
  });

  it("should keep the ISO weeks", () => {
    const value = at("2024-08-12", { year: "08-01", month: 11, week: 3 });
    const normal = yuga("2024-08-12", { zone: "UTC" });

    expect(value.format("W WW")).toBe(normal.format("W WW"));
    expect(value.withoutPeriods().weekOfYear).toBe(normal.weekOfYear);
    expect(value.dayOfWeek).toBe(normal.dayOfWeek);
    expect(value.yearOfWeek).toBe(normal.yearOfWeek);
    expect(iso(value.endOf("isoWeek"))).toBe(iso(normal.endOf("isoWeek")));
  });
});

describe("What is custom", () => {
  const periodStarts = { year: "08-01", month: 11, day: "06:00", week: 1 };

  it("should format the custom numbers and the real names", () => {
    const value = at("2024-08-12T09:15:30.250", periodStarts);

    expect(value.format("YYYY YY Q M MM D DD Do H HH h hh m s SSS")).toBe(
      "2025 25 1 1 01 2 02 2nd 3 03 3 03 15 30 250"
    );
    expect(value.format("MMMM MMM dddd ddd dd d")).toBe("August Aug Monday Mon Mo 1");
    expect(at("2024-08-12T02:00", periodStarts).format("dddd d")).toBe("Sunday 0");
    expect(value.format("A a")).toBe("AM am");
    expect(value.format("Z ZZ")).toBe("+00:00 +0000");
  });

  it("should output the real instant", () => {
    const value = at("2024-08-12T09:15:30.250", periodStarts);
    const real = yuga("2024-08-12T09:15:30.250", { zone: "UTC" });

    expect(value.toISOString()).toBe("2024-08-12T09:15:30.250Z");
    expect(value.toJSON()).toBe("2024-08-12T09:15:30.25+00:00[UTC]");
    expect(value.valueOf()).toBe(real.valueOf());
    expect(value.toDate().getTime()).toBe(real.valueOf());
    expect(value.unix()).toBe(real.unix());
    expect(value.format()).toBe(real.format());
    expect(value.toString()).toBe(real.toString());
    expect(value.toPlainDate()?.toString()).toBe("2024-08-12");
    expect(value.toTemporal()?.toString()).toBe(real.toTemporal()?.toString());
    expect(value.toInstant()?.epochMilliseconds).toBe(real.valueOf());
    expect(yuga.periods("2025-01-02", { year: "08-01" }).toISOString()).toBe(
      yuga("2025-01-02").toISOString()
    );
    expect(yuga.periods(1e12, periodStarts).valueOf()).toBe(1e12);
    expect(yuga.periods(new Date(1e12), periodStarts).valueOf()).toBe(1e12);
  });

  it("should compare with normal instances by instants", () => {
    const value = at("2024-08-12T03:00", periodStarts);

    expect(value.isSame(yuga("2024-08-12T03:00", { zone: "UTC" }))).toBe(true);
    expect(value.isBefore(yuga("2024-08-12T03:00:00.001", { zone: "UTC" }))).toBe(true);
    expect(value.isAfter("2024-08-12T02:59Z")).toBe(true);
    expect(value.diff(yuga("2024-08-12T02:00", { zone: "UTC" }), "hour")).toBe(1);
    expect(value.isSame("2024-08-11T20:00Z", "day")).toBe(true);
    expect(value.isSame("2024-08-12T20:00Z", "day")).toBe(false);
    expect(value.isSame(yuga("2024-08-12T20:00", { zone: "UTC" }).withoutPeriods(), "month")).toBe(
      true
    );
    expect(value.isSameOrBefore("2024-08-12T05:59Z", "day")).toBe(true);
    expect(value.isSameOrAfter("2024-08-11T06:00Z", "day")).toBe(true);
    expect(value.isBefore("2024-08-12T06:00Z", "day")).toBe(true);
    expect(value.isAfter("2024-08-12T06:00Z", "day")).toBe(false);
    expect(value.isSame(at("2024-08-12T03:00", { year: "04-06" }))).toBe(true);
    expect(value.isSame(at("2024-08-12T20:00", { day: "21:00" }), "day")).toBe(false);
  });

  it("should keep the periodStarts through zones, UTC offsets and locales", () => {
    const value = at("2024-08-12T03:00", periodStarts);

    expect(value.tz("Asia/Tokyo").hour).toBe(6);
    expect(value.tz("Asia/Tokyo").year).toBe(2025);
    expect(value.tz("America/New_York").format("YYYY-MM-DD HH:mm")).toBe("2025-01-01 17:00");
    expect(iso(value.tz("America/New_York").startOf("day"))).toBe("2024-08-11T10:00:00.000Z");
    expect(value.utc().hour).toBe(21);
    expect(value.local().year).toBe(yuga.periods(value.valueOf(), periodStarts).year);
    expect(value.utcOffset(180).hour).toBe(0);
    expect(value.tz("Asia/Tokyo", true).valueOf()).toBe(value.valueOf() - 9 * 36e5);
    expect(value.locale("fr").format("MMMM")).toBe("août");
    expect(value.locale("fr").year).toBe(2025);
    expect(value.locale("fr").hour).toBe(21);
    expect(value.clone().hour).toBe(21);
    expect(yuga(value).hour).toBe(21);
    expect(yuga.utc(value).hour).toBe(21);
    expect(yuga(value, { zone: "Asia/Tokyo" }).hour).toBe(6);
    expect(yuga.periods(value, { year: "04-06" }).hour).toBe(3);
    expect(yuga.periods(value, {}, { zone: "America/New_York" }).hour).toBe(23);
    expect(value.calendarId).toBe("iso8601");
    expect(value.chronology("gregory").hour).toBe(21);
  });

  it("should give an unshifted instance of the same moment", () => {
    const value = at("2024-08-12T03:00", periodStarts);
    const normal = value.withoutPeriods();

    expect(normal.valueOf()).toBe(value.valueOf());
    expect(normal.hour).toBe(3);
    expect(normal.year).toBe(2024);
    expect(normal.timeZoneId).toBe("UTC");
    expect(normal.withoutPeriods()).toBe(normal);
    expect(normal.add(1, "day").hour).toBe(3);
    expect(normal.format("MMMM")).toBe("August");
    expect(yuga("2024-08-12").withoutPeriods().valueOf()).toBe(yuga("2024-08-12").valueOf());
    expect(yuga.periods("x", periodStarts).withoutPeriods().isValid()).toBe(false);
  });

  it("should narrow with isValid", () => {
    const value = at("2024-08-12", periodStarts);

    const narrowed = value.isValid() ? value : null;
    const real: Temporal.ZonedDateTime | undefined = narrowed?.toTemporal();
    const unshifted: base.Yuga | undefined = narrowed?.withoutPeriods();

    expect(real?.year).toBe(2024);
    expect(unshifted?.toJSON()).toBe(value.toJSON());
  });

  it("should parse the input in the real calendar", () => {
    const value = yuga.periods("2025-01-02", { year: "08-01" }, { zone: "UTC" });

    expect(value.toISOString()).toBe("2025-01-02T00:00:00.000Z");
    expect([value.year, value.month, value.day]).toEqual([2025, 6, 2]);
    expect(yuga.periods("02/01/2025", { year: "08-01" }, { zone: "UTC" }).isValid()).toBe(
      yuga("02/01/2025").isValid()
    );
    expect(yuga.periods(undefined, periodStarts).isValid()).toBe(true);
    expect(Math.abs(yuga.periods(undefined, periodStarts).diff(yuga(), "second"))).toBeLessThan(2);
    expect(yuga.periods(null, periodStarts).isValid()).toBe(false);
  });

  it("should show the custom day in the system's zone too", () => {
    const value = yuga.periods(yuga("2024-08-12T03:00").valueOf(), periodStarts);

    expect(value.hour).toBe(21);
    expect(iso(value.startOf("day"))).toBe(iso(yuga("2024-08-11T06:00")));
    expect(iso(value.add(1, "day"))).toBe(iso(yuga("2024-08-13T03:00")));
  });
});

describe("Never throwing", () => {
  const bad: [string, Record<string, number | string | boolean>][] = [
    ["a day of the year", { year: "02-30" }],
    ["a month of the year", { year: "13-01" }],
    ["a year in other words", { year: "August 1" }],
    ["a short year", { year: "8-1" }],
    ["month 0", { month: 0 }],
    ["month 32", { month: 32 }],
    ["a month that isn't an integer", { month: 1.5 }],
    ["a month of NaN", { month: NaN }],
    ["a day of 25 hours", { day: "25:00" }],
    ["a day of 60 minutes", { day: "06:60" }],
    ["a day without minutes", { day: "6" }],
    ["a week of 0", { week: 0 }],
    ["a week of 8", { week: 8 }],
    ["a negative week", { week: -1 }],
    ["an unknown key", { quarter: 1 }],
    ["an unknown key with a period", { year: "08-01", fiscal: true }],
  ];

  it.each(bad)("should be an invalid instance for %s", (_, periodStarts) => {
    const value = yuga.periods("2024-08-12", periodStarts);

    expect(value.isValid()).toBe(false);
    expect(value.year).toBeNaN();
    expect(value.valueOf()).toBeNaN();
    expect(value.format()).toBe("Invalid Date");
    expect(value.format("YYYY MMMM")).toBe("Invalid Date");
    expect(value.toJSON()).toBeNull();
    expect(value.startOf("year").isValid()).toBe(false);
    expect(value.add(1, "month").isValid()).toBe(false);
    expect(value.diff("2024-01-01T00:00:00Z", "month")).toBeNaN();
    expect(value.withoutPeriods().isValid()).toBe(false);
  });

  it("should treat omitted periodStarts as none", () => {
    for (const periodStarts of [
      undefined,
      {},
      { year: undefined, month: undefined },
      { day: null },
    ])
      expect(yuga.periods("2024-08-12", <Periods>periodStarts).year).toBe(2024);
  });

  it("should be invalid for invalid input and options", () => {
    const periodStarts = { year: "08-01" };

    expect(yuga.periods("nope", periodStarts).isValid()).toBe(false);
    expect(yuga.periods("2024-08-12", periodStarts, { zone: "Not/AZone" }).isValid()).toBe(false);
    expect(yuga.periods(NaN, periodStarts).isValid()).toBe(false);
    expect(yuga.periods(8.64e15 + 1, periodStarts).isValid()).toBe(false);
    expect(yuga.periods("2024-08-12", periodStarts, <never>"YYYY").isValid()).toBe(false);
    expect(read(at("2024-08-12", periodStarts).set("weekOfYear", NaN)).isValid()).toBe(false);
    expect(read(at("2024-08-12", periodStarts).add(NaN, "day")).isValid()).toBe(false);
    expect(read(at("2024-08-12", periodStarts).add(Infinity, "week")).isValid()).toBe(false);
    expect(at("2024-08-12", periodStarts).add(1e300, "month").isValid()).toBe(false);
    expect(
      at("2024-08-12", periodStarts)
        .add(1, <never>"nope")
        .isValid()
    ).toBe(false);
    // NOTE: An integer past the end is the last, as Temporal's `with`.
    expect(at("2024-08-12", periodStarts).set("month", 1e300).month).toBe(12);
    expect(at("2024-08-12", periodStarts).set("year", 1e300).isValid()).toBe(false);
    expect(read(at("2024-08-12", periodStarts).set("day", Infinity)).isValid()).toBe(false);
  });

  it("should work at the ends of the range of dates", () => {
    const periodStarts = { year: "08-01", month: 11, day: "06:00", week: 1 };

    for (const epoch of [-8.64e15, 8.64e15, -8.64e15 + 1, 8.64e15 - 1]) {
      const value = yuga.periods(epoch, periodStarts, { zone: "UTC" });

      expect(value.isValid()).toBe(true);
      for (const unit of <const>["day", "week", "month", "quarter", "year"]) {
        expect(() => [value.startOf(unit), value.endOf(unit), value.add(1, unit)]).not.toThrow();
        expect(() => value.diff(yuga(0), unit)).not.toThrow();
      }
      expect(() => [
        value.format("YYYY MMMM w"),
        value.set("weekOfYear", 1),
        value.isLeapYear(),
      ]).not.toThrow();
    }
  });
});

describe("Calendars", () => {
  it("should be invalid in another calendar", () => {
    const periodStarts = { year: "08-01" };
    const value = at("2024-08-12", periodStarts);

    expect(yuga("2024-08-12").chronology("persian").isValid()).toBe(true);
    expect(yuga.periods(yuga("2024-08-12").chronology("persian"), periodStarts).isValid()).toBe(
      false
    );
    expect(yuga.periods("2024-08-12", periodStarts, { locale: "fa-u-ca-persian" }).isValid()).toBe(
      false
    );
    expect(value.chronology("persian").isValid()).toBe(false);
    expect(value.chronology("hebrew").year).toBeNaN();
    expect(value.locale("he-u-ca-hebrew").isValid()).toBe(false);
    // NOTE: An invalid date has no nanoseconds past its milliseconds.
    const finer = value.add(500, "ns");

    expect(yuga(finer, { locale: "fa-u-ca-persian" }).isValid()).toBe(false);
    expect(yuga(finer, { locale: "fa-u-ca-persian" }).$n).toBe(-3);
    expect(yuga(finer, { chronology: "hebrew" }).$n).toBe(-3);
    expect(yuga(value, { chronology: "hebrew" }).isValid()).toBe(false);
    expect(yuga(value, { locale: "fa-u-ca-persian" }).isValid()).toBe(false);
    expect(value.chronology(<never>"nope").year).toBe(2025);
    expect(value.chronology("iso8601").year).toBe(2025);
    expect(value.locale("he").year).toBe(2025);
  });

  it("should leave other instances to the chronology", () => {
    const persian = yuga("2024-08-12", { zone: "UTC" }).chronology("persian");

    expect(persian.year).toBe(1403);
    expect(persian.add(1, "month").month - 1).toBe(persian.month);
    expect(persian.startOf("year").format("YYYY-MM-DD")).toBe("1403-01-01");
    expect(persian.dayOfYear).toBe(146);
    expect(at("2024-08-12", { year: "08-01" }).dayOfYear).toBe(12);
    expect(persian.isLeapYear()).toBe(true);
    expect(persian.format("MMMM")).not.toBe("August");
    expect(at("2024-08-12", { year: "08-01" }).format("MMMM")).toBe("August");
  });
});

describe("Properties", () => {
  const shiftsArb: fc.Arbitrary<Periods> = fc.record(
    {
      year: fc
        .tuple(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
        .map(([m, d]) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`),
      month: fc.integer({ min: 1, max: 31 }),
      day: fc
        .tuple(fc.integer({ min: 0, max: 23 }), fc.constantFrom(0, 15, 30, 45))
        .map(([h, m]) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`),
      week: fc.integer({ min: 1, max: 7 }),
    },
    { requiredKeys: [] }
  );
  const epochs = fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) });
  const units = fc.constantFrom(...(<const>["day", "week", "month", "quarter", "year"]));
  const zones = fc.constantFrom(
    "UTC",
    "America/New_York",
    "Europe/London",
    "Australia/Lord_Howe",
    "Asia/Kolkata",
    "Pacific/Apia"
  );

  test.prop([epochs, shiftsArb, zones, units], { numRuns: 400 })(
    "should have units that contain the moment and follow each other",
    (epoch, periodStarts, zone, unit) => {
      const value = yuga.periods(epoch, periodStarts, { zone });
      const start = value.startOf(unit);
      const end = value.endOf(unit);

      expect(start.valueOf()).toBeLessThanOrEqual(epoch);
      expect(end.valueOf()).toBeGreaterThanOrEqual(epoch);
      expect(start.startOf(unit).valueOf()).toBe(start.valueOf());
      expect(end.startOf(unit).valueOf()).toBe(start.valueOf());
      expect(start.endOf(unit).valueOf()).toBe(end.valueOf());
      expect(end.add(1, "millisecond").startOf(unit).valueOf()).toBe(end.valueOf() + 1);
      expect(value.isSame(start, unit)).toBe(true);
      expect(value.isSame(end, unit)).toBe(true);
      expect(value.isSame(end.add(1, "millisecond"), unit)).toBe(false);
      expect(value.isSame(start.add(-1, "millisecond"), unit)).toBe(false);
    }
  );

  it("should keep the second of a repeated hour when set to the values it has", () => {
    // NOTE: 2051-10-29T01:00Z, London's clocks read 01:00 the second time.
    const value = base
      .with(setters, zoneNames, periods)
      .periods(2_582_154_000_000, { day: "00:15" }, { zone: "Europe/London" });

    for (const unit of <const>["year", "month", "day"])
      expect(read(read(value).set(unit, read(value)[unit])).valueOf()).toBe(value.valueOf());
  });

  test.prop([epochs, shiftsArb, zones], { numRuns: 400 })(
    "should set the values it reads",
    (epoch, periodStarts, zone) => {
      const value = yuga.periods(epoch, periodStarts, { zone });

      for (const unit of <const>["year", "quarter", "month", "day", "hour", "minute", "weekOfYear"])
        expect([unit, read(value.set(unit, value[unit])).valueOf()]).toEqual([unit, epoch]);
      expect(value.withoutPeriods().valueOf()).toBe(epoch);
      expect(value.tz("Asia/Tokyo").valueOf()).toBe(epoch);
      expect(value.startOf("year").year).toBe(value.year);
      expect(value.startOf("year").month).toBe(1);
      expect(value.startOf("year").day).toBe(1);
      // NOTE: The start day can be one the zone skips (Samoa's December 30, 2011): the month then
      // starts at the first moment after the gap, the custom month's second date.
      expect(value.startOf("month").day).toBeLessThanOrEqual(2);
      expect((value.startOf("quarter").month - 1) % 3).toBe(0);
      expect(value.startOf("day").hour).toBeLessThanOrEqual(1);
      expect(value.startOf("month").month).toBe(value.month);
      expect(value.endOf("year").month).toBe(12);
      expect(value.quarter).toBe(Math.floor((value.month - 1) / 3) + 1);
    }
  );

  test.prop([epochs, shiftsArb, fc.integer({ min: -30, max: 30 })], { numRuns: 300 })(
    "should move days one by one in UTC",
    (epoch, periodStarts, days) => {
      const value = yuga.periods(epoch, periodStarts, { zone: "UTC" });

      expect(read(value.add(days, "day")).valueOf()).toBe(epoch + days * 864e5);
      expect(read(value.add(days, "week")).valueOf()).toBe(epoch + days * 7 * 864e5);
      expect(read(value.add(days, "day")).hour).toBe(value.hour);
      expect(read(value.add(days, "day")).minute).toBe(value.minute);
      expect(read(value.add(days, "day")).add(-days, "day").valueOf()).toBe(epoch);
      const day = value.day + days;
      const set = read(value.set("day", day));

      expect(set.valueOf()).toBe(
        day < 1 ? NaN : epoch + (Math.min(day, value.daysInMonth) - value.day) * 864e5
      );
    }
  );

  test.prop([epochs, shiftsArb], { numRuns: 300 })(
    "should read the fields of a calendar of custom months",
    (epoch, periodStarts) => {
      const value = yuga.periods(epoch, periodStarts, { zone: "UTC" });
      const monthDate = periodStarts.month ?? Number(periodStarts.year?.slice(3) ?? 1);
      const [yearMonth, yearDate] = (periodStarts.year ?? "01-01").split("-").map(Number) as [
        number,
        number,
      ];
      const time =
        (periodStarts.day
          ? Number(periodStarts.day.slice(0, 2)) * 60 + Number(periodStarts.day.slice(3))
          : 0) * 6e4;
      // NOTE: Independent of the plugin: the start of the custom month a day is in, by `Date`.
      const dayOf = new Date(epoch - time);
      const monthStart = (year: number, month: number) =>
        Date.UTC(
          year,
          month,
          Math.min(monthDate, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())
        );
      const day = Date.UTC(dayOf.getUTCFullYear(), dayOf.getUTCMonth(), dayOf.getUTCDate());
      const year = dayOf.getUTCFullYear();
      let month = dayOf.getUTCMonth();

      if (day < monthStart(year, month)) month--;

      const start = monthStart(year, month);
      // NOTE: The first month of the year, a month of the year start or the one after it.
      const first = monthDate >= yearDate ? yearMonth - 1 : yearMonth;
      const index = year * 12 + month;
      const position = (((index - first) % 12) + 12) % 12;

      expect(value.month - 1).toBe(position);
      expect(value.day).toBe((day - start) / 864e5 + 1);
      expect(value.hour).toBe(Math.floor(((((epoch - time) % 864e5) + 864e5) % 864e5) / 36e5));
      expect(value.format("MMMM")).toBe(
        new Date(Date.UTC(2000, ((index % 12) + 12) % 12)).toLocaleString("en", {
          month: "long",
          timeZone: "UTC",
        })
      );
      expect(value.startOf("month").valueOf()).toBe(start + time);
    }
  );
});

const addons = { chronology, weeks, periods };

/**
 * A factory with the addons installed in an order.
 */
const fresh = (order: ("chronology" | "weeks" | "periods")[]): typeof yuga =>
  <typeof yuga>(
    order.reduce(
      (factory, name) => valid(factory.with(addons[name])),
      base.with(bounds, setters, zoneNames)
    )
  );

describe("Installing", () => {
  it("should parse with a format while periods is installed", () => {
    const core = valid(base.with(customParseFormat, periods));

    expect(core("2024-05-17 10:20", "YYYY-MM-DD HH:mm").valueOf()).toBe(
      core("2024-05-17T10:20").valueOf()
    );
    expect(core.utc("2024-05-17", "YYYY-MM-DD").toISOString()).toBe("2024-05-17T00:00:00.000Z");
  });

  it.each([
    ["chronology", "weeks", "periods"],
    ["periods", "chronology", "weeks"],
    ["periods", "weeks", "chronology"],
    ["weeks", "periods", "chronology"],
    ["weeks", "chronology", "periods"],
    ["chronology", "periods", "weeks"],
  ] as const)("should work with chronology and weeks in the order %s, %s, %s", (...order) => {
    const lib = fresh([...order]);
    const value = lib.periods(
      "2024-08-12T03:00",
      { year: "08-01", month: 11, week: 1 },
      { zone: "UTC" }
    );
    const persian = lib("2024-08-12", { zone: "UTC" }).chronology("persian");

    expect(value.year).toBe(2025);
    expect(value.hour).toBe(3);
    expect(value.day).toBe(2);
    expect(value.startOf("month").toISOString()).toBe("2024-08-11T00:00:00.000Z");
    expect(value.format("MMMM")).toBe("August");
    expect(value.add(1, "month").month).toBe(2);
    expect(value.weekOfYear).toBe(2);
    expect(value.format("W")).toBe(lib("2024-08-12T03:00", { zone: "UTC" }).format("W"));
    expect(persian.year).toBe(1403);
    expect(persian.startOf("month").format("YYYY-MM-DD")).toBe("1403-05-01");
    expect(persian.format("MMMM")).not.toBe("August");
    expect(persian.dayOfYear).toBeUndefined();
    expect(lib.periods(persian, {}).isValid()).toBe(false);
    expect(value.withoutPeriods().year).toBe(2024);
  });

  it("should read and set the ISO week of an instance that isn't custom, without weeks", () => {
    const lib = fresh(["periods"]);
    const value = lib.periods("2024-08-12", { year: "08-01", week: 1 }, { zone: "UTC" });

    expect(value.weekOfYear).toBe(3);
    expect(value.format("w [W]")).toBe("3 W");
    expect(lib("2024-08-12").format("w")).toBe("w");
    expect(lib("2024-08-12").weekOfYear).toBe(33);
    expect(lib("2024-08-12").set("weekOfYear", 34).format("YYYY-MM-DD")).toBe("2024-08-19");
    expect(lib(null).weekOfYear).toBeNaN();
    expect(
      (<ReturnType<typeof lib> & { isoWeek?: number }>lib("2024-08-12")).isoWeek
    ).toBeUndefined();
  });

  it.each([["periods", "weeks"] as const, ["weeks", "periods"] as const])(
    "should keep the custom weeks and the ISO week with %s then %s",
    (...order) => {
      const lib = fresh([...order]);
      const value = lib.periods("2024-08-12", { year: "08-01", week: 1 }, { zone: "UTC" });

      expect(value.weekOfYear).toBe(3);
      expect(value.format("W")).toBe("33");
      expect(lib("2024-08-12").weekOfYear).toBe(33);
      expect(lib("2024-08-12").format("w")).toBe("33");
    }
  );

  it("should not change the factory it was installed on, and change each factory on its own", () => {
    const plainFactory = fresh(["chronology"]);
    const lib = valid(plainFactory.with(periods));

    expect("custom" in plainFactory).toBe(false);
    expect(lib.periods("2024-08-12", { year: "08-01" }, { zone: "UTC" }).year).toBe(2025);
    expect(plainFactory("2024-08-12", { zone: "UTC" }).chronology("persian").year).toBe(1403);
    expect(lib("2024-08-12", { zone: "UTC" }).chronology("persian").year).toBe(1403);
  });
});

describe("Addon order", () => {
  const options = { year: "08-01" } as const;
  const orders = [
    ["periods", "chronology", "weeks", "advancedFormat"],
    ["chronology", "weeks", "advancedFormat", "periods"],
  ] as const;
  const byName = { periods, chronology, weeks, advancedFormat };

  describe.each(orders)("%s, %s, %s, %s", (...order) => {
    const lib = valid(base.with(format, customParseFormat, ...order.map((name) => byName[name])));
    const date = () => lib.periods("2024-03-15", options, { zone: "UTC" });

    it("should print the week of the date's own periods", () => {
      expect(date().weekOfYear).toBe(33);
      expect(date().format("w ww wo gggg")).toBe("33 33 33rd 2024");
      expect(date().format("W GGGG")).toBe("11 2024");
      expect(date().tz("Asia/Tokyo").format("w gggg")).toBe("33 2024");
      expect(date().add(1, "week").format("w ww")).toBe("34 34");
      expect(date().locale("en").format("w wo")).toBe("33 33rd");
      expect(
        lib.periods("2024-11 2024", options, { format: "YYYY-w YYYY", zone: "UTC" }).isValid()
      ).toBe(true);
    });

    it("should read a week in text as the locale's week", () => {
      expect(lib.periods("2022-01-02", { week: 1 }, { zone: "UTC" }).format("YYYY-MM-DD w")).toBe(
        "2022-01-02 1"
      );

      const parsed = lib("2022-01-02 1", "YYYY-MM-DD w");

      expect(parsed.isValid()).toBe(false);
      expect(Reflect.get(parsed, "reason")).toBe("unreadable");
    });

    it("should keep the locale's week for a date without its own periods", () => {
      expect(lib("2024-03-15", { zone: "UTC" }).format("w ww wo gggg")).toBe("11 11 11th 2024");
      expect(date().withoutPeriods().format("w")).toBe("11");
      expect(lib(null).format("w")).toBe("Invalid Date");
    });

    it.each([
      ["chronology(hebrew)", (d: ReturnType<typeof date>) => d.chronology("hebrew")],
      ["locale(he-u-ca-hebrew)", (d: ReturnType<typeof date>) => d.locale("he-u-ca-hebrew")],
    ])("should be invalid after %s", (_, change) => {
      const changed = change(date());

      expect(changed.isValid()).toBe(false);
      expect(Reflect.get(changed, "reason")).toBe("unknown-calendar");
    });

    it("should keep the periods in the ISO and Gregorian calendars, and for an unknown one", () => {
      for (const id of ["iso8601", "gregory", "nope"] as const) {
        const changed = date().chronology(<"gregory">id);

        expect(changed.year).toBe(2024);
        expect(changed.weekOfYear).toBe(33);
      }

      const changed = date().locale("en-u-ca-gregory");

      expect(changed.weekOfYear).toBe(33);
    });

    it("should change the calendar of a date without its own periods", () => {
      expect(lib("2024-03-15", { zone: "UTC" }).chronology("hebrew").year).toBe(5784);
      expect(lib("2024-03-15", { zone: "UTC" }).locale("he-u-ca-hebrew").year).toBe(5784);
    });
  });

  it("should not depend on the order with `with` in two steps", () => {
    for (const lib of [
      valid(base.with(format, periods).with(weeks, chronology)),
      valid(base.with(format, weeks, chronology).with(periods)),
    ]) {
      const date = lib.periods("2024-03-15", options, { zone: "UTC" });

      expect(date.format("w")).toBe("33");
      expect(Reflect.get(date.chronology("hebrew"), "reason")).toBe("unknown-calendar");
    }
  });
});

/**
 * A normal instance.
 */
const plain = () => yuga("2024-02-10T08:00", { zone: "UTC" });

describe("Fallbacks", () => {
  it("should leave a normal instance to core", () => {
    expect(plain().daysInMonth).toBe(29);
    expect(plain().set("month", 1).format("YYYY-MM-DD")).toBe("2024-01-10");
    expect(plain().diff(yuga("2024-05-10T08:00", { zone: "UTC" }), "month")).toBe(-3);
    expect(plain().format("w")).toBe(String(plain().weekOfYear));
    expect(plain().set("hour", 5.5).isValid()).toBe(false);
    expect(plain().add(1, "month").format("YYYY-MM-DD")).toBe("2024-03-10");
    expect(plain().startOf("month").format("YYYY-MM-DD")).toBe("2024-02-01");
  });

  it("should count the months to a normal, an invalid and another custom instance", () => {
    const value = at("2024-08-12");

    expect(Number.isFinite(value.diff(plain(), "month"))).toBe(true);
    expect(Number.isNaN(value.diff(yuga.periods("nope", {}), "month"))).toBe(true);
    for (const [a, b] of [
      [at("2024-08-12", { month: 5 }), at("2024-10-02", { month: 20 })],
      [at("2024-10-02", { month: 20 }), at("2024-08-12", { month: 5 })],
    ] as const)
      expect(typeof a.diff(b, "month")).toBe("number");
  });

  it("should count the exact difference in the ISO calendar's periods", () => {
    const value = at("2024-08-12", { year: "08-01" });
    const later = at("2024-10-12", { year: "08-01" });

    expect(value.diff(later, "month", { exact: true })).toBe(
      value.withoutPeriods().diff(later.withoutPeriods(), "month", { exact: true })
    );
    expect(value.diff(later, "day", { exact: false })).toBe(-61);
  });

  it("should count the exact difference when precise-diff is installed before periods", () => {
    const early = valid(base.with(preciseDiff, periods));
    const value = early.periods("2024-08-12", { year: "08-01" }, { zone: "UTC" });
    const later = early.periods("2024-10-12", { year: "08-01" }, { zone: "UTC" });

    for (const unit of ["day", "week", "month", "quarter", "year"] as const)
      expect(value.diff(later, unit, { exact: true, float: true })).toBe(
        value.withoutPeriods().diff(later.withoutPeriods(), unit, { exact: true, float: true })
      );

    expect(value.diff(later, "month", { exact: true })).toBe(-2);
    expect(value.diff(later, "day", { float: true })).toBe(-61);
  });

  it("should add an object as core does", () => {
    const value = <never>{ days: 1 };

    expect(String(at("2024-02-10T08:00", { year: "08-01" }).add(value))).toBe(
      String(plain().add(value))
    );
  });

  it("should keep the periodStarts of an instance read again in the ISO or the Gregorian calendar", () => {
    const value = at("2024-08-12", { year: "08-01" });

    expect(yuga(value, { chronology: "iso8601" }).year).toBe(2025);
    expect(yuga(value, { chronology: "gregory" }).year).toBe(2025);
    expect(yuga(value, { chronology: "persian" }).isValid()).toBe(false);
  });

  it("should forget the periodStarts it parsed after a thousand of them", () => {
    for (let day = 1; day <= 28; day++)
      for (let month = 1; month <= 31; month++)
        for (const week of [0, 1, 2])
          at("2024-08-12", { month, week, year: `01-${String(day).padStart(2, "0")}` });
    expect(at("2024-08-12", { year: "08-01" }).year).toBe(2025);
  });

  it("should name a month a locale doesn't have as an empty string", () => {
    yuga.define({
      locales: {
        "periods-empty": { ...yuga.en, name: "periods-empty", months: [], monthsShort: undefined },
      },
    });

    const value = at("2024-08-12", { year: "08-01" }).locale("periods-empty");

    expect(value.format("MMMM|MMM")).toBe("|");
  });

  it("should be invalid when the calendar's hooks were replaced", () => {
    const hooks = <Record<string, PropertyDescriptor>>(
      Object.getOwnPropertyDescriptors((<typeof yuga & { $: { calendar: object } }>yuga).$.calendar)
    );
    const calendar = (<typeof yuga & { $: { calendar: object } }>yuga).$.calendar;

    try {
      Object.defineProperty(calendar, "fields", { configurable: true, value: undefined });
      expect(at("2024-08-12", { year: "08-01" }).isValid()).toBe(false);
    } finally {
      Object.defineProperty(calendar, "fields", hooks["fields"]!);
    }
    expect(at("2024-08-12", { year: "08-01" }).year).toBe(2025);
  });
});

describe("Skipped days", () => {
  test.prop(
    [
      fc.integer({ min: Date.UTC(2011, 11, 28), max: Date.UTC(2012, 0, 3) }),
      fc.constantFrom(
        {},
        { day: "06:00" },
        { day: "00:00", month: 15 },
        { week: 1, year: "12-30" }
      ),
      fc.constantFrom("day", "week", "month", "year"),
    ],
    { numRuns: 300 }
  )(
    "should contain the moment in Samoa, which skipped December 30th 2011",
    (epoch, periodStarts, unit) => {
      const value = yuga.periods(epoch, periodStarts, { zone: "Pacific/Apia" });

      expect(value.startOf(unit).valueOf()).toBeLessThanOrEqual(epoch);
      expect(value.endOf(unit).valueOf()).toBeGreaterThanOrEqual(epoch);
      expect(value.startOf(unit).startOf(unit).valueOf()).toBe(value.startOf(unit).valueOf());
    }
  );
});

describe("A skipped start of the day in a named zone", () => {
  it("should start the day at the transition", () => {
    // NOTE: Sao Paulo's 2018-11-04 started at 01:00 (midnight was skipped), 03:00Z.
    const value = yuga.periods("2018-11-04T15:00:00Z", {}, { zone: "America/Sao_Paulo" });

    expect(iso(value.startOf("day"))).toBe("2018-11-04T03:00:00.000Z");
  });
});

describe("The cached system time zone", () => {
  it("should start a skipped day in the zone core cached, not the live one", () => {
    stubSystemZone("Europe/Berlin");

    expect(iso(yuga.periods("2024-03-31T12:00", { day: "02:30" }).startOf("day"))).toBe(
      "2024-03-31T01:00:00.000Z"
    );
  });
});

describe("Periods mutation gaps", () => {
  describe("The periodStarts it accepts", () => {
    it("should refuse a year that doesn't start on a date of the calendar", () => {
      for (const year of ["00-01", "13-01", "01-00", "02-30", "04-31", "06-31", "12-32"])
        expect(at("2024-08-12", { year: year }).isValid()).toBe(false);
      for (const year of ["02-29", "12-31", "01-01", "04-30"])
        expect(at("2024-08-12", { year: year }).isValid()).toBe(true);
    });

    it("should take the last minute and second of an hour", () => {
      expect(at("2024-08-12T07:30", { day: "06:59" }).hour).toBe(0);
      expect(at("2024-08-12T07:30", { day: "06:59" }).minute).toBe(31);
      expect(at("2024-08-12T06:01:00", { day: "06:00:59" }).second).toBe(1);
      expect(at("2024-08-12T06:01:00", { day: "06:00:59" }).minute).toBe(0);
      expect(at("2024-08-12T23:59:59", { day: "23:59:59" }).isValid()).toBe(true);
    });

    it("should refuse a minute or a second of 60", () => {
      for (const day of ["06:60", "06:00:60", "00:00:60", "24:00", "06:99:00"])
        expect(at("2024-08-12", { day: day }).isValid()).toBe(false);
    });
  });

  describe("Adding", () => {
    it("should keep the time of the day when it moves months, quarters and years", () => {
      const value = at("2024-08-12T09:15:30.250", { year: "08-01" });

      expect(iso(value.add(1, "month"))).toBe("2024-09-12T09:15:30.250Z");
      expect(iso(value.subtract(1, "month"))).toBe("2024-07-12T09:15:30.250Z");
      expect(iso(value.add(1, "quarter"))).toBe("2024-11-12T09:15:30.250Z");
      expect(iso(value.add(1, "year"))).toBe("2025-08-12T09:15:30.250Z");
      expect(iso(at("2024-08-12T09:15:30.250", { day: "06:00" }).add(1, "month"))).toBe(
        "2024-09-12T09:15:30.250Z"
      );
    });

    it("should keep the instant when it adds nothing, also in the repeated hour", () => {
      const zone = "America/New_York";
      // NOTE: 01:30 happened twice on 2024-11-03, this is the second (EST).
      const value = yuga.periods("2024-11-03T06:30:00Z", { year: "08-01" }, { zone });

      expect(value.hour).toBe(1);
      for (const unit of <const>["month", "quarter", "year", "day", "week"])
        expect(iso(value.add(0, unit))).toBe("2024-11-03T06:30:00.000Z");
      expect(iso(value.add(0.4, "month"))).toBe("2024-11-15T06:30:00.000Z");
      expect(iso(value.add(0.5, "day"))).toBe("2024-11-03T18:30:00.000Z");
    });

    it("should add dates and weeks as days of the custom calendar", () => {
      const value = at("2024-08-12T09:15:30.250", { day: "06:00", week: 1 });

      expect(iso(value.add(1, "day"))).toBe("2024-08-13T09:15:30.250Z");
      expect(iso(value.subtract(2, "day"))).toBe("2024-08-10T09:15:30.250Z");
      expect(iso(value.add(1, "week"))).toBe("2024-08-19T09:15:30.250Z");
      expect(iso(value.subtract(1, "w"))).toBe("2024-08-05T09:15:30.250Z");
      expect(iso(value.add(1, "day"))).toBe("2024-08-13T09:15:30.250Z");
    });

    it("should add a week across a change of the clock as the same time of the custom day", () => {
      // NOTE: 2024-03-10 22:00 in New York is 02:00 of the custom day that started at 20:00 on the 9th.
      const zone = "America/New_York";
      const value = yuga.periods("2024-03-03T12:00:00Z", { day: "06:00" }, { zone });

      expect(iso(value.add(1, "week"))).toBe(iso(yuga("2024-03-10T12:00:00Z").add(-1, "hour")));
      expect(iso(value.add(1, "day"))).toBe("2024-03-04T12:00:00.000Z");
    });

    it("should add days and weeks to the ends of the range of dates", () => {
      const periodStarts = { month: 15, day: "06:00", week: 1 };
      const first = at("1970-01-01", periodStarts);
      const last = yuga.periods(8.64e15, periodStarts, { zone: "UTC" });

      expect(first.add(1e8, "day").valueOf()).toBe(8.64e15);
      expect(first.subtract(1e8, "day").valueOf()).toBe(-8.64e15);
      expect(first.add(1e8, "day").valueOf()).toBe(8.64e15);
      expect(last.subtract(1, "week").valueOf()).toBe(8.64e15 - 7 * 864e5);
      expect(first.add(1e8, "week").isValid()).toBe(false);
      expect(read(first.add(1e8 + 0.5, "day")).isValid()).toBe(false);
    });

    it("should add a fraction of a day or week as time after the whole custom days", () => {
      const value = at("2024-08-12T09:15:30.250", { day: "06:00", week: 1 });

      for (const [amount, unit, days, time] of [
        [1.5, "day", 1, 12 * 36e5],
        [-1.5, "d", -1, -12 * 36e5],
        [1.5, "week", 7, 84 * 36e5],
        [-0.25, "w", 0, -42 * 36e5],
      ] as const) {
        expect(+value.add(amount, unit)).toBe(+value.add(days, "day") + time);
        expect(+read(value.subtract(-amount, unit))).toBe(+value.add(days, "day") + time);
      }
    });

    it("should keep the nanoseconds when it adds days", () => {
      const value = at("2024-08-12T09:15:30.250", { day: "06:00" }).add(5, "ns");

      expect(value.add(1, "day").nanosecond).toBe(5);
      expect(value.add(0.5, "day").nanosecond).toBe(5);
    });

    it("should add an object as core does, whatever the unit", () => {
      const periodStarts = { year: "08-01", day: "06:00" };
      const value = <never>{ days: 1, hours: 2 };
      const real = plain().add(value);

      expect(real.isValid()).toBe(true);
      expect(iso(at("2024-02-10T08:00", periodStarts).add(value))).toBe(iso(real));
      expect(iso(at("2024-02-10T08:00", periodStarts).add(value, <never>"day"))).toBe(iso(real));
      expect(iso(at("2024-02-10T08:00", periodStarts).add(value, <never>"week"))).toBe(iso(real));
      expect(iso(at("2024-02-10T08:00", periodStarts).subtract(value, <never>"date"))).toBe(
        iso(plain().subtract(value))
      );
    });
  });

  describe("The months between", () => {
    it("should count the custom months, not the calendar ones", () => {
      const a = at("2024-08-12", { month: 5 });
      const b = at("2024-10-02", { month: 20 });

      // NOTE: August 12th is in the month that started on August 5th, October 2nd in the one that
      // started on September 20th.
      expect(a.diff(b, "month")).toBe(-1);
      expect(b.diff(a, "month")).toBe(1);
      expect(at("2024-08-20", { month: 15 }).diff("2024-10-12T00:00:00Z", "month")).toBe(-1);
      expect(at("2024-08-20", { month: 15 }).diff(at("2024-10-12", { month: 15 }), "month")).toBe(
        -1
      );
    });

    it("should count the exact difference in calendar months", () => {
      const value = at("2024-01-31", { month: 31 });
      const later = at("2024-02-29", { month: 31 });

      // NOTE: The custom month that starts on January 31st ends on February 28th (it is shorter), a
      // calendar month has not passed.
      expect(value.diff(later, "month")).toBe(-1);
      expect(value.diff(later, "month", { exact: true })).toBe(0);
      expect(value.diff(later, "month", { exact: true })).toBe(
        value.withoutPeriods().diff(later.withoutPeriods(), "month", { exact: true })
      );
    });

    it("should count the exact difference in the ISO days of a custom day", () => {
      const periodStarts = { month: 15, day: "06:00", week: 1 };
      const value = at("1970-01-01", periodStarts);
      const later = at("1970-02-10", periodStarts);

      expect(value.diff(later, "day", { exact: true })).toBe(-40);
      expect(value.diff(later, "day", { exact: true })).toBe(
        value.withoutPeriods().diff(later.withoutPeriods(), "day", { exact: true })
      );
      expect(
        plain().diff(yuga("2024-05-10T08:00", { zone: "UTC" }), "month", { exact: true })
      ).toBe(-3);
    });

    it("should read an option that isn't an object as no option", () => {
      const value = at("2024-01-31", { month: 31 });
      const later = at("2024-02-29", { month: 31 });

      for (const options of [null, undefined, 0, "", {}, { exact: false }])
        expect(value.diff(later, "month", <never>options)).toBe(-1);
      expect(value.diff(later, "month", true)).toBe(-1);
    });
  });

  describe("The year", () => {
    it("should count the day of the custom year", () => {
      expect(at("2024-10-12", { year: "08-01" }).dayOfYear).toBe(73);
      expect(at("2025-03-01", { year: "08-01" }).dayOfYear).toBe(213);
    });

    it("should be a leap year when it has the 29th of February", () => {
      // NOTE: The year that starts on February 15th and ends in 2025 has February 29th of 2024.
      expect(at("2024-03-01", { year: "02-15" }).year).toBe(2025);
      expect(at("2024-03-01", { year: "02-15" }).isLeapYear()).toBe(true);
      expect(at("2023-12-01", { year: "02-15" }).year).toBe(2024);
      expect(at("2023-12-01", { year: "02-15" }).isLeapYear()).toBe(false);
      expect(at("2024-03-01", { year: "08-01" }).isLeapYear()).toBe(true);
      expect(at("2024-09-01", { year: "08-01" }).isLeapYear()).toBe(false);
    });
  });

  describe("The week", () => {
    it("should start on the week day of the periodStarts, also Sunday in a Monday locale", () => {
      yuga.define({
        locales: { "shift-monday": { ...yuga.en, name: "shift-monday", weekStart: 1 } },
      });

      const value = at("2024-08-14T12:00", { week: 7 }).locale("shift-monday");

      expect(iso(value.startOf("week"))).toBe("2024-08-11T00:00:00.000Z");
      expect(iso(value.endOf("week"))).toBe("2024-08-17T23:59:59.999999999Z");
      expect(iso(at("2024-08-14T12:00", { week: 3 }).startOf("week"))).toBe(
        "2024-08-14T00:00:00.000Z"
      );
    });

    it("should start on the week day of the locale without one", () => {
      yuga.define({
        locales: { "shift-monday": { ...yuga.en, name: "shift-monday", weekStart: 1 } },
      });

      const value = at("2024-08-14T12:00", { year: "08-01" });

      expect(iso(value.startOf("week"))).toBe("2024-08-11T00:00:00.000Z");
      expect(iso(value.locale("shift-monday").startOf("week"))).toBe("2024-08-12T00:00:00.000Z");
    });

    it("should number the weeks by the week day of the periodStarts or of the locale", () => {
      yuga.define({
        locales: { "shift-monday": { ...yuga.en, name: "shift-monday", weekStart: 1 } },
      });

      const sunday = at("2024-08-11", { year: "08-01" });

      expect(sunday.weekOfYear).toBe(3);
      expect(sunday.locale("shift-monday").weekOfYear).toBe(2);
      expect(at("2024-08-11", { year: "08-01", week: 7 }).locale("shift-monday").weekOfYear).toBe(
        3
      );
      expect(at("2024-08-11", { year: "08-01", week: 1 }).weekOfYear).toBe(2);
    });
  });

  describe("The bounds", () => {
    it("should start and end a date and a day", () => {
      const value = at("2024-08-12T09:15", { day: "06:00" });

      for (const unit of <const>["day", "d"]) {
        expect(iso(value.startOf(unit))).toBe("2024-08-12T06:00:00.000Z");
        expect(iso(value.endOf(unit))).toBe("2024-08-13T05:59:59.999999999Z");
      }
    });
  });

  describe("The names of the months", () => {
    it("should name the short month of a date from the locale", () => {
      const value = at("2024-08-12", { year: "08-01" });

      expect(value.locale("fr").format("D MMM")).toBe(
        yuga("2024-08-12").locale("fr").format("D MMM")
      );
      expect(value.locale("fr").format("MMM")).toBe(yuga("2024-08-12").locale("fr").format("MMM"));
      expect(value.locale("fr").format("MMM")).not.toBe("Aug");
    });

    it("should keep the locale of an instance", () => {
      const value = at("2024-08-12", { year: "08-01" });

      expect(value.localeName).toBe("en");
      expect(value.locale("fr").localeName).toBe("fr");
      expect(plain().localeName).toBe("en");
    });
  });

  describe("A formatted instance", () => {
    it("should format with a template only when it is a text", () => {
      const value = at("2024-08-12T09:15:30", { year: "08-01", day: "06:00" });
      const real = yuga("2024-08-12T09:15:30", { zone: "UTC" });

      expect(value.format("")).toBe(real.format());
      expect(value.format(<never>null)).toBe(real.format());
      expect(value.format(<never>5)).toBe(real.format());
      expect(value.format(<never>{})).toBe(real.format());
      expect(value.format("HH")).toBe("03");
    });

    it("should print the real moment, whatever it is given", () => {
      const value = at("2024-08-12T09:15:30", { year: "08-01", day: "06:00" });
      const real = yuga("2024-08-12T09:15:30", { zone: "UTC" });

      expect((<(x: string) => string>value.toString)("x")).toBe(real.toString());
      expect((<(x: string) => { toString(): string }>value.toPlainDate)("x")?.toString()).toBe(
        "2024-08-12"
      );
    });
  });

  describe("The custom constructor", () => {
    it("should read the instance in the Gregorian calendar", () => {
      const value = yuga.periods(
        "2024-08-12",
        { year: "08-01" },
        { zone: "UTC", chronology: "gregory" }
      );

      expect(value.isValid()).toBe(true);
      expect(value.year).toBe(2025);
      expect(
        yuga
          .periods("2024-08-12", { year: "08-01" }, { zone: "UTC", chronology: "persian" })
          .isValid()
      ).toBe(false);
    });
  });
});

describe("periods passed to map", () => {
  it("should ignore the index and the array", () => {
    const values = ["2024-01-01", "2024-02-02", "2024-03-03"];
    const create: (value: string) => ReturnType<typeof yuga.periods> = yuga.periods;

    expect(values.map(create).map(Number)).toEqual(values.map((value) => Number(yuga(value))));
  });
});

describe("nanoseconds with periods", () => {
  const nano = valid(base.with(periods));

  it("should keep the moment", () => {
    const date = nano.periods("2024-05-15T10:00:00.123456789Z", {});

    expect(date.nanosecond).toBe(789);
    expect(date.withoutPeriods().nanosecond).toBe(789);
    expect(date.add(1, "day").nanosecond).toBe(789);
  });
});

describe("set of the week and weekday together", () => {
  const custom = valid(base.with(setters, weeks, periods));

  // NOTE: The week of the default periods starts on Sunday, its 7th ISO day is its first.
  it.each([1, 3, 6, 7])("stays in the week with ISO weekday %i", (dayOfWeek) => {
    for (const day of ["2024-03-10", "2024-03-13", "2024-03-16"]) {
      const date = custom.periods(`${day}T10:00:00Z`, {}, { zone: "UTC" });

      for (const weekOfYear of [10, 26, 40]) {
        const set = read(date.set({ weekOfYear, dayOfWeek }, { overflow: "reject" }));

        expect([read(set).weekOfYear, read(set).dayOfWeek]).toEqual([weekOfYear, dayOfWeek]);
      }
    }
  });
});

describe("set of a week that isn't whole, rejecting", () => {
  const custom = valid(base.with(setters, weeks, periods));
  const reject = { overflow: "reject" } as const;

  it.each<[string, Periods, Record<string, number>]>([
    ["2000-01-19", { week: 7 }, { weekOfYear: 1 }],
    ["2000-01-09", { week: 7 }, { weekOfYear: 1 }],
    ["2000-01-01", { week: 7 }, { weekOfYear: 1, dayOfWeek: 1 }],
    ["2001-01-07", { week: 7 }, { weekOfYear: 53, dayOfWeek: 6 }],
  ])("is invalid for %s %j %j", (day, starts, values) => {
    expect(
      custom.periods(`${day}T12:00:00Z`, starts, { zone: "UTC" }).set(values, reject).isValid()
    ).toBe(false);
  });

  it("finds a weekday that a partial week has and the week of the date's weekday lacks", () => {
    const date = custom.periods("2021-01-18T12:00:00Z", { week: 3 }, { zone: "UTC" });
    const values = { weekOfYear: 53, dayOfWeek: 5 };

    for (const set of [read(date.set(values)), read(date.set(values, reject))])
      expect(read(set).toISOString()).toBe("2021-12-31T12:00:00.000Z");
  });

  it("has exactly the week and weekday asked for, or is invalid", () => {
    let seed = 5;
    const random = (size: number) => (seed = (seed * 48271) % 2147483647) % size;

    for (let i = 0; i < 6000; i++) {
      const starts = [{}, { week: 1 }, { week: 3 }, { week: 7 }, { year: "04-06", week: 6 }][
        random(5)
      ]!;
      // NOTE: A day within 25 days of a new year, or any.
      const epoch =
        Date.UTC(1998 + random(8), 0, 1, 12) + (random(2) ? random(50) - 25 : random(365)) * 864e5;
      const date = custom.periods(epoch, starts, { zone: "UTC" });
      const week = random(2) ? "weekOfYear" : "localeWeek";
      const values: Record<string, number> = {
        [week]: random(3) ? 1 + random(2) * 51 + random(3) : 1 + random(55),
      };

      if (random(2)) values["dayOfWeek"] = 1 + random(7);

      const result = date.set(values, reject);
      const constrained = date.set(values);
      const fields = (of: base.Yuga) =>
        Object.keys(values).map((name) => <number>Reflect.get(of, name));
      const asked = Object.values(values);
      const label = `${new Date(epoch).toISOString()} ${JSON.stringify([starts, values])}`;

      // NOTE: With `localeWeek`, `dayOfWeek` is a day of the locale's week, read by its number.
      expect(result.isValid() ? fields(result) : asked, `${label}`).toEqual(asked);
      expect(result.isValid() ? result.valueOf() : null, `${label}`).toBe(
        String(fields(read(constrained))) === String(asked) ? constrained.valueOf() : null
      );
    }
  });
});

describe("set of a week and a weekday, against the days of the year", () => {
  const custom = valid(base.with(setters, weeks, periods));
  const reject = { overflow: "reject" } as const;

  it.each<Periods>([{}, { week: 1 }, { week: 3 }, { week: 7 }, { year: "04-06", week: 6 }])(
    "is the day with those fields, if there is one: %j",
    (starts) => {
      for (const year of [2000, 2021, 2024]) {
        const first = custom.periods(`${year}-07-01T12:00:00Z`, starts, { zone: "UTC" });
        const days = Array.from({ length: 800 }, (_, i) => read(first.add(i - 400, "day"))).filter(
          (day) => day.year === first.year
        );

        for (const [week, weekday] of [
          ["weekOfYear", "dayOfWeek"],
          ["localeWeek", "localeDayOfWeek"],
        ] as const) {
          const inYear =
            week === "localeWeek"
              ? Array.from({ length: 800 }, (_, i) => read(first.add(i - 400, "day"))).filter(
                  (day) => day.localeWeekYear === first.localeWeekYear
                )
              : days;
          const truth = new Map(
            inYear.map((day) => [`${day[week]}/${day[weekday]}`, day.valueOf()])
          );
          const from = [inYear[0]!, inYear[3]!, inYear[180]!, inYear.at(-2)!];
          const wrong: string[] = [];

          for (let value = 1; value <= 53; value++) {
            for (let day = 1; day <= 7; day++) {
              const date = from[(value + day) % from.length]!;
              const values = { [week]: value, [weekday]: day };
              const expected = truth.get(`${value}/${day}`) ?? null;
              const rejected = date.set(values, reject);
              const got = rejected.isValid() ? rejected.valueOf() : null;
              const constrained = date.set(values).valueOf();
              const given = date.set({ year: date.year, ...values }, reject);

              if (
                got !== expected ||
                (expected !== null && constrained !== expected) ||
                // NOTE: The year given first keeps the month and day, so the week year too.
                (week === "weekOfYear" && (given.isValid() ? given.valueOf() : null) !== expected)
              )
                wrong.push(`${date.toISOString()} ${value}/${day}`);
            }
          }

          expect([week, wrong.slice(0, 5)]).toEqual([week, []]);
        }
      }
    }
  );
});

describe("set with a day start, around transitions", () => {
  const custom = valid(base.with(setters, periods));
  const zones = [
    "America/New_York",
    "Europe/Paris",
    "Australia/Lord_Howe",
    "America/Havana",
    "Pacific/Chatham",
  ];
  const transitions = zones.flatMap((zone) => {
    const found: Array<[string, number]> = [];
    let moment = Temporal.Instant.from("2020-01-01T00:00:00Z").toZonedDateTimeISO(zone);

    for (let i = 0; i < 12; i++) {
      moment = moment.getTimeZoneTransition("next")!;
      found.push([zone, moment.epochMilliseconds]);
    }

    return found;
  });
  const units = ["month", "day", "hour", "minute", "second", "millisecond", "microsecond"] as const;

  it("lands where `with` does on the real clock, a repeated hour keeps the offset", () => {
    let seed = 7;
    const random = (size: number) => (seed = (seed * 48271) % 2147483647) % size;

    for (let i = 0; i < 4000; i++) {
      const [zone, transition] = transitions[random(transitions.length)]!;
      const epoch = transition + random(2 * 26 * 36e5) - 26 * 36e5;
      const date = custom.periods(epoch, { day: "06:00" }, { zone });
      const unit = units[random(units.length)]!;
      const value = {
        month: 1 + random(12),
        day: 1 + random(28),
        hour: random(24),
        minute: random(60),
        second: random(60),
        millisecond: random(1000),
        microsecond: random(1000),
      }[unit];
      // NOTE: The custom clock counts from 06:00, so six hours later is the real one.
      const wall = Temporal.PlainDateTime.from({
        year: date.year,
        month: date.month,
        day: date.day,
        hour: date.hour,
        minute: date.minute,
        second: date.second,
        millisecond: date.millisecond,
      })
        .with({ [unit]: value })
        .add({ hours: 6 });
      const expected = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone).with(
        {
          year: wall.year,
          month: wall.month,
          day: wall.day,
          hour: wall.hour,
          minute: wall.minute,
          second: wall.second,
          millisecond: wall.millisecond,
          microsecond: wall.microsecond,
        },
        { offset: "prefer" }
      );
      const result = read(date.set(unit, value));

      expect(
        BigInt(result.valueOf()) * 1000n + BigInt(result.microsecond),
        `${zone} ${new Date(epoch).toISOString()} ${unit} ${value}`
      ).toBe(expected.epochNanoseconds / 1000n);
    }
  });
});

describe("Reasons of periods (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { periods: addon } = await import("@/addons/periods/index.js");
    const { yuga: loaded } = await import("@/index.js");
    const factory = valid(loaded.with(addon));

    for (const [made, reason] of <const>[
      [factory.periods("2024-01-01", { year: "99-99" }), "unreadable"],
      [factory.periods("nope", { year: "07-01" }), "unreadable"],
      [factory.periods(1e20), "out-of-range"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
