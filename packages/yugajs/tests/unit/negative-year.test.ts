import { conversions } from "@/addons/conversions/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { yuga as base } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

const yuga = base.with(customParseFormat, conversions);

// NOTE: The expected values are built with the `Date` setters and Temporal, not by parsing: WebKit's
// `Date` reads expanded negative years (`-000001`) as positive ones.

/**
 * The epoch of a wall clock in UTC, `offset` minutes ahead of it.
 */
const utc = (year: number, month: number, day: number, h = 0, m = 0, s = 0, offset = 0): number => {
  const date = new Date(Date.UTC(2000, month, day, h, m, s));

  date.setUTCFullYear(year, month, day);

  return date.getTime() - offset * 6e4;
};

/**
 * The epoch of a wall clock in the system's time zone.
 */
const local = (year: number, month: number, day: number, h = 0, m = 0, s = 0): number => {
  const date = new Date(2000, month, day);

  date.setFullYear(year, month, day);

  return date.setHours(h, m, s, 0);
};

/**
 * The epoch of a wall clock in a time zone.
 */
const zoned = (year: number, month: number, day: number, h: number, m: number, zone: string) =>
  new Temporal.PlainDateTime(year, month + 1, day, h, m).toZonedDateTime(zone).epochMilliseconds;

describe("negativeYear", () => {
  // NOTE: ISO 8601 expanded years read like 4-digit years: the wall clock in the instance's time
  // zone, or at the offset (Day.js parses them with `Date`, see the intentional differences).
  it.each([
    ["-002024-05-15", [-2024, 4, 15]],
    ["-000001-01-01", [-1, 0, 1]],
    ["-000001-01-01T10:00", [-1, 0, 1, 10, 0]],
    ["-000100-06-15T10:20:30", [-100, 5, 15, 10, 20, 30]],
    ["-002024-05-15T10:20:30.123", [-2024, 4, 15, 10, 20, 30]],
    ["+010000-01-01T10:00", [10000, 0, 1, 10, 0]],
  ] as const)("should parse %s", (input, wall) => {
    const [y, M, D, h = 0, m = 0, s = 0] = wall;
    const ms = input.endsWith(".123") ? 123 : 0;

    expect(yuga(input).valueOf()).toBe(local(y, M, D, h, m, s) + ms);
    expect(yuga.utc(input).valueOf()).toBe(utc(y, M, D, h, m, s) + ms);
    expect(yuga.tz(input, "Asia/Tokyo").valueOf()).toBe(
      zoned(y, M, D, h, m, "Asia/Tokyo") + s * 1e3 + ms
    );
    expect(yuga.utc(input).year()).toBe(y);
    expect(yuga.utc(input).hour()).toBe(h);
  });

  it.each([
    ["-002024-05-15T10:20:30Z", utc(-2024, 4, 15, 10, 20, 30)],
    ["-002024-05-15T10:20:30+02:00", utc(-2024, 4, 15, 10, 20, 30, 120)],
    ["-000001-01-01T10:00Z", utc(-1, 0, 1, 10)],
    ["-000001-01-01T10:00-0530", utc(-1, 0, 1, 10, 0, 0, -330)],
    ["-000001-01-01T10:00:00.123z", utc(-1, 0, 1, 10) + 123],
    ["-000001-01-01T10:00:00.5Z", utc(-1, 0, 1, 10) + 500],
    ["-000001-01-01T10:00:00.05+02:00", utc(-1, 0, 1, 10, 0, 0, 120) + 50],
    ["-000001-01-01T10:00:00.123456789Z", utc(-1, 0, 1, 10) + 123],
    ["+010000-01-01T00:00Z", utc(10000, 0, 1)],
  ])("should parse %s at its offset", (input, epoch) => {
    expect(yuga(input).valueOf()).toBe(epoch);
    expect(yuga.utc(input).valueOf()).toBe(epoch);
    expect(yuga.tz(input, "Asia/Tokyo").valueOf()).toBe(epoch);
  });

  it("should read the fraction of a local time like Day.js", () => {
    // NOTE: Without an offset, the first 3 digits are read as is ("5" is 5ms), the same as 4-digit
    // years.
    expect(yuga.utc("-000001-01-01T10:00:00.5").millisecond()).toBe(5);
    expect(yuga.utc("2024-01-01T10:00:00.5").millisecond()).toBe(5);
  });

  it("should format the year as ISO 8601", () => {
    expect(yuga.utc("-002024-05-15").format("YYYY-MM-DD")).toBe("-002024-05-15");
    expect(yuga.utc("-000001-01-01").format("YYYY-MM-DD")).toBe("-000001-01-01");
    expect(yuga.utc("-000100-01-01").format("YYYY")).toBe("-000100");
    expect(yuga.utc("+010000-01-01").format("YYYY")).toBe("+010000");
    expect(yuga.utc("0000-01-01").format("YYYY")).toBe("0000");
    expect(yuga.utc("9999-01-01").format("YYYY")).toBe("9999");
  });

  it("should format the last 2 digits of the year, with the sign of a negative one", () => {
    expect(yuga.utc("-000001-01-01").format("YY")).toBe("-01");
    expect(yuga.utc("-002024-05-15").format("YY")).toBe("-24");
    expect(yuga.utc("-000100-01-01").format("YY")).toBe("00");
    expect(yuga.utc("+010000-01-01").format("YY")).toBe("00");
  });

  it("should format like toISOString and Temporal", () => {
    for (const input of ["-000001-01-01T10:20:30Z", "+010000-01-01T10:20:30Z"]) {
      const instance = yuga.utc(input);
      const iso = instance.toISOString();

      expect(instance.format()).toBe(iso.replace(".000Z", "Z"));
      expect(instance.format("YYYY-MM-DDTHH:mm:ss.SSS[Z]")).toBe(iso);
      expect(instance.toJSON()).toBe(iso);
      expect(iso).toBe(instance.toInstant()!.toString().replace("Z", ".000Z"));
    }
  });

  it("should parse what it formats", () => {
    for (const input of ["-000001-01-01", "+010000-06-15", "2024-05-15"]) {
      const instance = yuga.utc(input);

      expect(+yuga.utc(instance.format("YYYY-MM-DD"), "YYYY-MM-DD")).toBe(+instance);
      expect(+yuga(instance.format())).toBe(+instance);
    }
  });

  it("should parse normal years", () => {
    expect(yuga("2024-05-15").valueOf()).toBe(new Date(2024, 4, 15).getTime());
  });

  // NOTE: Random wall clocks from the year -200000 to 200000 (4-digit and expanded years), written
  // by Temporal with 3 fraction digits and checked against Temporal.
  const wallClock = fc
    .record({
      year: fc.integer({ min: -2e5, max: 2e5 }),
      month: fc.integer({ min: 1, max: 12 }),
      day: fc.integer({ min: 1, max: 28 }),
      hour: fc.integer({ min: 0, max: 23 }),
      minute: fc.integer({ min: 0, max: 59 }),
      second: fc.integer({ min: 0, max: 59 }),
      millisecond: fc.integer({ min: 0, max: 999 }),
      microsecond: fc.integer({ min: 0, max: 999 }),
      nanosecond: fc.integer({ min: 0, max: 999 }),
    })
    .map((fields) => Temporal.PlainDateTime.from(fields));
  const offset = fc.integer({ min: -14 * 60, max: 14 * 60 });
  const fractionDigits = fc.constantFrom(1, 2, 3, 4, 5, 6, 7, 8, 9);
  // NOTE: The seed is the shared one (see `setup.ts`).
  const options = { numRuns: 200 };

  // NOTE: With an offset, the fraction (1 to 9 digits) is read as ISO 8601 and truncated to
  // milliseconds, the same as Temporal. 4-digit years go through `Date.parse`, and WebKit's rounds
  // more than 3 digits toward the epoch before 1970, so they keep 3 digits at most.
  test.prop([wallClock, offset, fractionDigits], options)(
    "should parse random years and fractions at their offset like Temporal",
    (wall, minutes, digits) => {
      const iso = wall.toString({
        fractionalSecondDigits: wall.year >= 0 && wall.year < 1e4 && digits > 3 ? 3 : digits,
      });
      const sign = minutes < 0 ? "-" : "+";
      const hh = String(Math.trunc(Math.abs(minutes) / 60)).padStart(2, "0");
      const mm = String(Math.abs(minutes) % 60).padStart(2, "0");

      for (const input of [`${iso}Z`, `${iso}${sign}${hh}:${mm}`]) {
        expect(yuga(input).valueOf()).toBe(Temporal.Instant.from(input).epochMilliseconds);
      }
    }
  );

  test.prop([wallClock], options)("should format random years like Temporal", (wall) => {
    const iso = wall.toString({ fractionalSecondDigits: 3 });

    expect(yuga.utc(`${iso}Z`).format("YYYY-MM-DDTHH:mm:ss.SSS")).toBe(iso);
  });

  test.prop([wallClock], options)(
    "should parse random years as the wall clock in the time zone",
    (wall) => {
      const iso = wall.toString({ fractionalSecondDigits: 3 });

      expect(yuga.utc(iso).valueOf()).toBe(wall.toZonedDateTime("UTC").epochMilliseconds);
      expect(yuga.tz(iso, "Asia/Tokyo").valueOf()).toBe(
        wall.toZonedDateTime("Asia/Tokyo").epochMilliseconds
      );
      expect(yuga.tz(iso, "Asia/Tokyo").format("YYYY-MM-DDTHH:mm:ss.SSS")).toBe(iso);
      expect(+yuga.utc(yuga.utc(iso).format("YYYY-MM-DD HH:mm"), "YYYY-MM-DD HH:mm")).toBe(
        wall.with({ second: 0, millisecond: 0 }).toZonedDateTime("UTC").epochMilliseconds
      );
    }
  );
});
