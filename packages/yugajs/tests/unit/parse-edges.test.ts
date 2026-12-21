import { lenientParse } from "@/addons/lenient-parse/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";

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

const yuga = base.with(lenientParse);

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

describe("nonexistent days in UTC or with an offset", () => {
  it.each([
    ["2024-02-30T00:00:00Z", Date.UTC(2024, 2, 1)],
    ["2024-02-31T00:00:00Z", Date.UTC(2024, 2, 2)],
    ["2023-02-29T00:00:00Z", Date.UTC(2023, 2, 1)],
    ["2024-04-31T10:00:00+02:00", Date.UTC(2024, 4, 1, 8)],
    ["2024-04-31 10:00:00.500-02:00", Date.UTC(2024, 4, 1, 12, 0, 0, 500)],
    ["2024-02-30t00:00:00z", Date.UTC(2024, 2, 1)],
  ])("should overflow %s to the next month like the local form", (value, expected) => {
    expect(yuga(value).$e).toBe(expected);
  });

  it("should read the same as the local form", () => {
    expect(yuga("2024-02-30T00:00:00Z").$e).toBe(yuga.utc("2024-02-30T00:00:00").$e);
  });

  it.each([
    ["2024-02-29T00:00:00Z", Date.UTC(2024, 1, 29)],
    ["2024-01-31T00:00:00Z", Date.UTC(2024, 0, 31)],
    ["2024-13-30T00:00:00Z", NaN],
    ["2024-05-32T00:00:00Z", NaN],
  ])("should keep %s as it is", (value, expected) => {
    expect(yuga(value).$e).toBe(expected);
  });
});
