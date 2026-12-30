import { lenientParse } from "@/addons/lenient-parse/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";
import { valid } from "../shared/valid.js";

// NOTE: The expected values are built with `Date.UTC`, not by parsing: the engines differ on these.

describe("expanded years with an offset", () => {
  it.each(["+275760-09-13T00:00:00-01:00", "-271821-04-20T00:00:00+01:00"])(
    "should be invalid when the offset moves %s out of range",
    (value) => {
      const date = yuga(value);

      expect(date.isValid()).toBe(false);
      expect(date.$e).toBeNaN();
    }
  );

  it("should read the limits that are in range", () => {
    expect(yuga("+275760-09-13T00:00:00+00:00").$e).toBe(8.64e15);
    expect(yuga("+275760-09-12T23:00:00-01:00").$e).toBe(8.64e15);
  });
});

describe("fractions in UTC or with an offset", () => {
  it.each([
    ["2024-12-31T23:59:59.9999999Z", Date.UTC(2024, 11, 31, 23, 59, 59, 999)],
    ["2024-06-30T12:00:30.1239999Z", Date.UTC(2024, 5, 30, 12, 0, 30, 123)],
    ["2024-06-30T12:00:30.1239+02:00", Date.UTC(2024, 5, 30, 10, 0, 30, 123)],
    ["2024-06-30 12:00:30.9999-05:00", Date.UTC(2024, 5, 30, 17, 0, 30, 999)],
    ["2024-06-30T12:00:30.123456789Z", Date.UTC(2024, 5, 30, 12, 0, 30, 123)],
    ["2024-06-30T12:00:30.9999999999Z", Date.UTC(2024, 5, 30, 12, 0, 30, 999)],
  ])("should truncate the fraction of %s to the milliseconds", (value, expected) => {
    expect(yuga(value).$e).toBe(expected);
  });
});

const yuga = valid(base.with(lenientParse));

describe("strings with dots", () => {
  it.each([
    "05.15.2024 10:20:30+0100",
    "05.15.2024 10:20:30.5+0100",
    "05.15.2024 10:20:30.1239999+0100",
  ])("should not truncate the date of %s", (value) => {
    // NOTE: Not every engine reads these, none reads them as another date (the year 202).
    expect(yuga(value).$e).toBe(new Date(value).getTime());
  });
});

describe("expanded years at the limits of the range", () => {
  it.each([
    ["+275760-09-13T01:00:00+01:00", 8.64e15],
    ["+275760-09-13T00:00:00.000+00:00", 8.64e15],
    ["-271821-04-19T23:00:00-01:00", -8.64e15],
    ["-271821-04-20T00:00:00+00:00", -8.64e15],
    ["+275760-09-13T01:00:00+00:59", NaN],
    ["-271821-04-19T23:00:00-00:59", NaN],
  ])("should read the instant of %s", (value, expected) => {
    expect(yuga(value).$e).toBe(expected);
  });
});

const pad = (value: number) => String(value).padStart(2, "0");
// NOTE: Temporal is the oracle, it rejects a string with a field out of range.
const exists = (text: string) => {
  try {
    Temporal.PlainDateTime.from(text);

    return true;
  } catch {
    return false;
  }
};
// NOTE: Every suffix is a different way core reads a string. A date alone takes no offset.
const forms = (date: string) => [
  date,
  `${date} 10:20`,
  `${date}t10:20:30`,
  `${date}T10:20:30.123Z`,
  `${date}T10:20:30+02:00`,
  `${date}Z`,
];

describe("dates and times that don't exist", () => {
  it.each(["1900", "2000", "2023", "2024", "2100", "2400", "+010000", "-000004"])(
    "should read every day of every month of %s as Temporal does",
    (year) => {
      for (const core of [base, yuga]) {
        for (let month = 0; month <= 13; month++) {
          for (let day = 0; day <= 32; day++) {
            const date = `${year}-${pad(month)}-${pad(day)}`;

            for (const text of forms(date)) {
              // NOTE: A date alone with `Z` is not ISO 8601, so it's invalid without an addon (core
              // reads an expanded year at any offset).
              const zulu = text === `${date}Z` && /^\d/.test(date);

              if (zulu && core === yuga) continue;
              expect([text, core(text).isValid()]).toEqual([text, !zulu && exists(date)]);
            }
          }
        }
      }
    }
  );

  it.each([
    "00:00",
    "23:59:59",
    "23:59:60",
    "24",
    "24:00",
    "24:00:00.000",
    "25:00",
    "99:00",
    "10:60",
    "10:99",
    "10:20:61",
    "10:20:99.000",
  ])("should read the time %s as Temporal does", (time) => {
    const expected = exists(`2024-05-15T${time}`);

    for (const core of [base, yuga]) {
      for (const text of [`2024-05-15T${time}`, `2024-05-15 ${time}`]) {
        expect([text, core(text).isValid()]).toEqual([text, expected]);
      }
      // NOTE: An offset after an hour alone is a shape core doesn't read.
      const zoned = time.length > 2 ? [`2024-05-15T${time}Z`, `2024-05-15T${time}+02:00`] : [];

      for (const text of zoned) {
        expect([text, core(text).isValid()]).toEqual([text, expected]);
      }
    }
  });

  it.each(["+24:00", "+99:99", "-05:60", "+0560", "+23:59", "-00:59"])(
    "should read the offset %s of an expanded year as Temporal does",
    (offset) => {
      const text = `+010000-01-01T00:00${offset}`;
      // NOTE: `Instant`, a date and time with an offset.
      const read = () => Temporal.Instant.from(text).epochMilliseconds;
      const expected = /23:59|00:59/.test(offset) ? read() : NaN;

      expect(base(text).valueOf()).toBe(expected);
    }
  );

  it.each(["2024-02-30", "2024-13-01 10:00", "2024-03-08 25:00", "2024-02-30T10:00:00Z"])(
    "should read %s as invalid in UTC and in a time zone",
    (text) => {
      expect(base.utc(text).isValid()).toBe(false);
      expect(base.tz(text, "Europe/Paris").isValid()).toBe(false);
    }
  );
});
