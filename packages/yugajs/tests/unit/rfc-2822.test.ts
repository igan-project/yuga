import { format } from "@/addons/format/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { yuga as base } from "@/index.js";
import { parseZone } from "@/addons/parse-zone/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import moment from "moment";
import { describe, expect, it } from "vitest";
import { utcOffsetOf, checkRatio } from "./helpers.js";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(parseZone, rfc2822, format));

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (value: number) => String(value).padStart(2, "0");
const rfc = (input: string) => moment(input, moment.RFC_2822);

// NOTE: The zones Moment.js reads, the military letters (except `Z`) are invalid in it.
const zones = [
  "UT",
  "GMT",
  "Z",
  "EST",
  "EDT",
  "CST",
  "CDT",
  "MST",
  "MDT",
  "PST",
  "PDT",
  "+0000",
  "-0000",
  "+0530",
  "-0330",
  "+1400",
  "-1200",
];

/**
 * If the system zone has the calendar day of a UTC date: Kiritimati skipped 31 December 1994.
 * Moment.js asks the system zone for a day's weekday, so it reads a skipped day's wrong.
 */
const isLocalDay = (date: Date) =>
  new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()).getDate() ===
  date.getUTCDate();

/**
 * An RFC 2822 string: a date (1950-2049, or any day of 1000-9999 when the year has 4 digits), its
 * weekday (right, wrong or none), seconds or none, folding whitespace, comments, a two-digit year.
 */
const rfcString = fc
  .record({
    date: fc
      .date({
        min: new Date("1950-01-01T00:00:00Z"),
        max: new Date("2049-12-31T23:59:59Z"),
        noInvalidDate: true,
      })
      .filter(isLocalDay),
    weekday: fc.constantFrom("right", "wrong", "none"),
    wrongBy: fc.integer({ min: 1, max: 6 }),
    seconds: fc.boolean(),
    short: fc.boolean(),
    zone: fc.constantFrom(...zones),
    comment: fc.boolean(),
    space: fc.constantFrom(" ", "  ", "\t", "\r\n "),
    comma: fc.boolean(),
  })
  .map((parts) => {
    const { date, space } = parts;
    const year = date.getUTCFullYear();
    const day = date.getUTCDay();
    const weekday =
      parts.weekday === "none"
        ? ""
        : `${DAYS[parts.weekday === "right" ? day : (day + parts.wrongBy) % 7]}${parts.comma ? "," : ""}${space}`;
    const seconds = parts.seconds ? `:${pad(date.getUTCSeconds())}` : "";
    const comment = parts.comment ? " (a comment)" : "";

    return {
      input: `${weekday}${date.getUTCDate()}${space}${MONTHS[date.getUTCMonth()]}${space}${parts.short ? pad(year % 100) : year}${space}${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}${seconds}${space}${parts.zone}${comment}`,
      right: parts.weekday !== "wrong",
    };
  });

describe("RFC 2822 parsing", () => {
  test.prop([rfcString], { numRuns: 1000 })("should match Moment.js", ({ input, right }) => {
    const expected = rfc(input);
    const actual = yuga(input);

    expect(actual.isValid()).toBe(expected.isValid());
    expect(actual.valueOf()).toBe(expected.valueOf());
    expect(actual.isValid()).toBe(right);
  });

  test.prop([rfcString], { numRuns: 300 })("should keep the offset", ({ input, right }) => {
    const instance = yuga.parseZone(input);
    const expected = rfc(input);

    expect(instance.isValid()).toBe(right);
    expect(instance.valueOf()).toBe(expected.valueOf());
  });

  test.prop(
    [
      fc.date({
        min: new Date("0000-01-01T00:00:00Z"),
        max: new Date("9999-12-31T23:59:59Z"),
        noInvalidDate: true,
      }),
    ],
    { numRuns: 500 }
  )("should read toUTCString", (date) => {
    date.setUTCMilliseconds(0);

    // NOTE: Years before 1000 are written with fewer digits (and `toUTCString` pads them in some
    // engines only), they're not RFC 2822.
    if (date.getUTCFullYear() < 1000) return;
    expect(yuga(date.toUTCString()).valueOf()).toBe(date.getTime());
    expect(yuga.parseZone(date.toUTCString()).isUTC()).toBe(true);
  });

  it("should read the zones", () => {
    const stamp = "Mon, 01 Jan 2024 10:00:00";

    for (const [zone, offset] of [
      ["UT", 0],
      ["GMT", 0],
      ["Z", 0],
      ["z", 0],
      ["EST", -300],
      ["EDT", -240],
      ["CST", -360],
      ["CDT", -300],
      ["MST", -420],
      ["MDT", -360],
      ["PST", -480],
      ["PDT", -420],
      ["est", -300],
      ["+0530", 330],
      ["-0330", -210],
      // NOTE: The military letters are read as `-0000`, unknown (RFC 2822).
      ["A", 0],
      ["M", 0],
      ["k", 0],
    ] as const) {
      const instance = yuga(`${stamp} ${zone}`);

      expect([zone, instance.valueOf()]).toEqual([zone, Date.UTC(2024, 0, 1, 10) - offset * 6e4]);
      expect([zone, utcOffsetOf(yuga.parseZone(`${stamp} ${zone}`))]).toEqual([zone, offset]);
    }
  });

  it("should check the weekday of a day the system zone skipped (Kiritimati, 1994)", () => {
    expect(yuga("Sat, 31 Dec 1994 00:00 GMT").valueOf()).toBe(Date.UTC(1994, 11, 31));
    expect(yuga("Sun, 31 Dec 1994 00:00 GMT").isValid()).toBe(false);
  });

  it("should read a comment right before the zone", () => {
    expect(yuga("Mon, 01 Jan 2024 10:00:00(c)GMT").valueOf()).toBe(Date.UTC(2024, 0, 1, 10));
  });

  it("should keep GMT as Z for the formatted offset", () => {
    expect(yuga.parseZone("Mon, 01 Jan 2024 10:00:00 GMT").format()).toBe("2024-01-01T10:00:00Z");
  });

  it("should read the limits of the offset, +2300 and +0059", () => {
    expect(yuga("Mon, 01 Jan 2024 10:00:00 +2300").valueOf()).toBe(Date.UTC(2023, 11, 31, 11));
    expect(yuga("Mon, 01 Jan 2024 10:00:00 +0059").valueOf()).toBe(Date.UTC(2024, 0, 1, 9, 1));
  });

  it("should read the optional parts", () => {
    const epoch = Date.UTC(2024, 0, 1, 10);

    for (const input of [
      "Mon, 01 Jan 2024 10:00:00 GMT",
      "Mon, 1 Jan 2024 10:00 GMT",
      "1 Jan 2024 10:00 GMT",
      "01 JAN 24 10:00 gmt",
      "mon,\r\n 01 jan 2024\t10:00:00 +0000 (UTC)",
      "  Mon 01 Jan 2024 10:00:00 GMT  ",
      "Mon, 01 Jan 2024 (a comment) 10:00:00 GMT",
      "Mon,01 Jan 2024 10:00:00 Z",
      "(a comment) Mon, 01 Jan 2024 10:00:00 Z",
      "(x)1 Jan 2024 10:00 GMT",
      "1(23)Jan 2024 10:00 Z",
      "01(2) Jan 2024 10:00 GMT",
      "01 Jan 2024 10:00 GMT (a (b) c)",
      "01 Jan 2024 10:00 GMT (a \\) b)",
      "01 Jan 2024 10:00 GMT (a (b (c)) \\( d)",
    ]) {
      expect([input, yuga(input).valueOf()]).toEqual([input, epoch]);
    }
  });

  it("should read two-digit years as RFC 2822 does", () => {
    for (const [year, expected] of [
      ["00", 2000],
      ["49", 2049],
      ["50", 1950],
      ["99", 1999],
    ] as const) {
      // NOTE: The year in UTC, 10:00 GMT is still the year before west of -10:00 (American Samoa).
      expect(yuga(`01 Jan ${year} 10:00 GMT`).utc().year).toBe(expected);
      expect(yuga(`01 Jan ${year} 10:00 GMT`).valueOf()).toBe(
        rfc(`01 Jan ${year} 10:00 GMT`).valueOf()
      );
    }
  });

  it("should be invalid out of range, or with the wrong weekday", () => {
    for (const input of [
      "Tue, 01 Jan 2024 10:00:00 GMT",
      "31 Feb 2024 10:00 GMT",
      "29 Feb 2023 10:00 GMT",
      "01 Foo 2024 10:00 GMT",
      "Foo, 01 Jan 2024 10:00 GMT",
      "01 Jan 2024 24:00 GMT",
      "01 Jan 2024 10:60 GMT",
      "01 Jan 2024 10:00:61 GMT",
      "32 Jan 2024 10:00 GMT",
      "00 Jan 2024 10:00 GMT",
      "Tue, 01 Jan 2024 10:00:00 GMT (a (b) c)",
      "01 Jan 2024 10:00 GMT)",
      "01 Jan 2024 10:00 \u212a",
      "01 Jan 2024 10:00 +9999",
      "01 Jan 2024 10:00 +2400",
      "01 Jan 2024 10:00 +0560",
      "01 Jan 2024 10:00 J",
      // NOTE: Out of the grammar these go to `Date`, which reads some (`10:00` alone, an unknown zone).
    ]) {
      expect([input, yuga(input).isValid()]).toEqual([input, false]);
    }
  });

  it("should read a leap second as the last of the minute", () => {
    expect(yuga("Mon, 01 Jan 2024 10:00:60 GMT").valueOf()).toBe(Date.UTC(2024, 0, 1, 10, 0, 59));
  });

  it("should read English names whatever the locale", () => {
    expect(yuga("Mon, 01 Jan 2024 10:00:00 GMT", { locale: "fr" }).valueOf()).toBe(
      Date.UTC(2024, 0, 1, 10)
    );
    expect(yuga("lun, 01 jan 2024 10:00:00 GMT", { locale: "fr" }).isValid()).toBe(false);
  });

  it("should leave ISO 8601 and the other strings alone", () => {
    expect(yuga("2024-01-01T10:00:00Z").valueOf()).toBe(Date.UTC(2024, 0, 1, 10));
    expect(yuga("2024-01-01T10:00:00+02:00").valueOf()).toBe(Date.UTC(2024, 0, 1, 8));
    // NOTE: Not RFC 2822 (a long date), `lenientParse` reads them as `Date` does.
    const lenient = valid(base.with(parseZone, rfc2822, lenientParse));

    expect(lenient("January 1, 2024 10:00:00 GMT").valueOf()).toBe(Date.UTC(2024, 0, 1, 10));
    expect(lenient("Mon Jan 01 2024 10:00:00 GMT+0530").valueOf()).toBe(
      Date.UTC(2024, 0, 1, 4, 30)
    );
  });

  it("should read long runs of whitespace in linear time", () => {
    // NOTE: A run 8 times as long takes 8 times as long, 64 when each space or `(` scans to the end.
    for (const input of <((length: number) => string)[]>[
      (length) => `${" ".repeat(length)}x`,
      (length) => `Mon,${" ".repeat(length)}x`,
      (length) => "(".repeat(length),
      (length) => `1 Jan 2024 10:00 GMT${"(".repeat(length)}`,
      (length) => "(".repeat(length) + ")".repeat(length),
      (length) => `${"(a\\".repeat(length)}`,
      (length) =>
        `1${" ".repeat(length)}Jan${" ".repeat(length)}2024${" ".repeat(length)}10:00${" ".repeat(length)}`,
    ]) {
      checkRatio(
        () => yuga(input(8e3)),
        () => yuga(input(1e3)),
        24
      );
      yuga(input(5e4));
    }
  });
});

describe("The rfc2822 addon", () => {
  it("should read ISO strings the same on a factory without it", () => {
    expect(base("2024-05-15T10:20:30Z").valueOf()).toBe(yuga("2024-05-15T10:20:30Z").valueOf());
  });

  it("should read an RFC 2822 date and its offset with the addon", () => {
    const date = yuga("Wed, 15 May 2024 10:20:30 +0200");

    expect(date.valueOf()).toBe(Date.UTC(2024, 4, 15, 8, 20, 30));
    expect(date.isValid()).toBe(true);
    expect(yuga("Tue, 15 May 2024 10:20:30 +0200").isValid()).toBe(false);
  });

  it("should read no fraction from a comment", () => {
    const date = yuga.utc("Wed, 15 May 2024 10:00:00 +0000 (at 12:00:00.123456)");

    expect(date.toISOString()).toBe("2024-05-15T10:00:00.000Z");
  });
});
