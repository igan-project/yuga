import { setters } from "@/addons/setters/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { iso } from "@/addons/iso/index.js";
import { yuga as base } from "@/index.js";
import { parseZone } from "@/addons/parse-zone/index.js";
import { test } from "@fast-check/vitest";
import * as arb from "./arbitraries.js";
import * as fc from "fast-check";
import moment from "moment";
import { describe, expect, it, onTestFinished } from "vitest";
import { utcOffsetOf, useSystemZone } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const withZone = valid(base.with(locales, formatAddon, lenientParse, rfc2822, parseZone, setters));
const yuga = withZone;

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * An offset in minutes written the way `form` says: `±HH:mm`, `±HHmm`, `±HH` (whole hours only) or
 * `Z` (0 only).
 */
const offsetText = (minutes: number, form: "colon" | "basic" | "hours" | "Z") => {
  const absolute = Math.abs(minutes);
  const sign = minutes < 0 ? "-" : "+";
  const hours = `${sign}${pad(Math.floor(absolute / 60))}`;

  return form === "Z"
    ? "Z"
    : form === "hours"
      ? hours
      : `${hours}${form === "colon" ? ":" : ""}${pad(absolute % 60)}`;
};

/**
 * The ISO 8601 wall clock of a wall clock (`YYYY-MM-DDTHH:mm:ss.SSS`).
 */
const isoWall = ([y, M, D, h, m, s, ms]: arb.WallClock) =>
  new Date(Date.UTC(y, M, D, h, m, s, ms)).toISOString().slice(0, -1);

/**
 * Offsets in 15-minute steps from -12:00 to +14:00 (`utcOffset()` rounds to 15 minutes, the same as
 * Day.js, Moment.js doesn't), 0 often.
 */
const offsets = fc.oneof(
  fc.integer({ min: -48, max: 56 }).map((quarter) => quarter * 15),
  fc.constant(0)
);

/**
 * The same results as Moment.js's `parseZone`.
 */
const checkMoment = (factory: typeof withZone, input: string, format?: string) => {
  const instance = format ? factory.parseZone(input, format) : factory.parseZone(input);
  const expected = format ? moment.parseZone(input, format) : moment.parseZone(input);

  const results = (that: typeof instance | typeof expected) => [
    input,
    that.isValid(),
    that.valueOf(),
    "offset" in that ? utcOffsetOf(that) : that.utcOffset(),
    that.format(),
    that.format("YYYY-MM-DD HH:mm:ss.SSS Z"),
  ];

  expect(results(instance)).toEqual(results(expected));
};

describe("parseZone", () => {
  it("should keep the offset of the string", () => {
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00").format()).toBe("2024-01-01T10:00:00+05:00");
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00").offset).toBe("+05:00");
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00").timeZoneId).toBe("+05:00");
    expect(yuga.parseZone("2024-01-01T10:00:00-0330").timeZoneId).toBe("-03:30");
    expect(yuga.parseZone("2024-01-01 10:00:00.5-03:30").format("HH:mm:ss.SSS Z")).toBe(
      "10:00:00.500 -03:30"
    );
    expect(yuga.parseZone("Mon, 01 Jan 2024 10:00:00 +0530").format()).toBe(
      "2024-01-01T10:00:00+05:30"
    );
  });

  it("should read a fraction of a second without an offset as a fraction", () => {
    expect(
      ["2024-01-01T10:00:00.5", "2024-01-01 10:00:00.12"].map((value) =>
        yuga.parseZone(value).format("ss.SSS")
      )
    ).toEqual(["00.500", "00.120"]);
  });

  it("should keep the offset of a string that starts with T and ends with one", () => {
    expect(yuga.parseZone("Tue Jan 01 2024 10:00:00 +01:00").offset).toBe("+01:00");
  });

  it("should be the same as utcOffset", () => {
    const input = "2024-05-15T10:20:30.400+09:30";

    expect(yuga.parseZone(input).toTemporal().equals(yuga(input).utcOffset(570).toTemporal())).toBe(
      true
    );
  });

  it("should be in UTC for Z, +00:00 and strings without an offset", () => {
    for (const input of [
      "2024-01-01T10:00:00Z",
      "2024-01-01t10:00:00z",
      "2024-01-01T10:00:00+00:00",
      "2024-01-01T10:00:00-00:00",
      "2024-01-01T10:00:00",
      "2024-01-01 10:00",
    ]) {
      const instance = yuga.parseZone(input);

      expect([
        input,
        instance.isUTC(),
        instance.offset,
        instance.format("YYYY-MM-DD HH:mm"),
      ]).toEqual([input, true, "+00:00", "2024-01-01 10:00"]);
    }
    expect(yuga.parseZone("2024-01-01").toISOString()).toBe("2024-01-01T00:00:00.000Z");
  });

  it("should read expanded years at their offset", () => {
    const instance = yuga.parseZone("+010000-01-01T10:00:00+02:00");

    expect(instance.offset).toBe("+02:00");
    expect(instance.format("YYYY-MM-DD HH:mm")).toBe("+010000-01-01 10:00");
    expect(yuga.parseZone("-000001-01-01T10:00:00Z").isUTC()).toBe(true);
  });

  it("should be the same as yuga for anything other than a string", () => {
    const date = new Date(Date.UTC(2024, 0, 1, 10));
    const zoned = Temporal.ZonedDateTime.from("2024-01-01T10:00:00+09:00[Asia/Tokyo]");
    const instance = yuga("2024-01-01T10:00:00+05:00");

    for (const parsable of [date, date.getTime(), zoned, instance, undefined]) {
      const expected = yuga(parsable);
      const actual = yuga.parseZone(parsable);

      expect(actual.timeZoneId).toBe(expected.timeZoneId);
      expect(Math.abs(actual.valueOf() - expected.valueOf())).toBeLessThan(1000);
    }
    expect(yuga.parseZone(null).isValid()).toBe(false);
    expect(yuga.parseZone(date, undefined, "fr").localeName).toBe("fr");
  });

  it("should keep the locale", () => {
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00").localeName).toBe("en");
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00", undefined, "fr").localeName).toBe("fr");
    expect(yuga.parseZone("2024-01-01T10:00:00+05:00", undefined, "not a locale").localeName).toBe(
      "en"
    );
  });

  it("should have the global locale's name for an unknown one, not null", () => {
    const unknown = withZone
      .with(chronology)
      .parseZone("2024-01-01T10:00:00+05:00", undefined, "not a locale");

    expect((<typeof unknown & { $l: string }>unknown).$l).toBe("en");
    // NOTE: The calendar's locale is named after it (`null` threw a `TypeError`).
    expect(unknown.chronology("persian").format("YYYY-MM-DD")).toBe("1402-10-11");
  });

  it("should keep the offset through add (a fixed offset has no DST)", () => {
    // NOTE: New York's DST starts at 2024-03-10 02:00 (-05:00 to -04:00).
    const input = "2024-03-10T01:30:00-05:00";
    const instance = yuga.parseZone(input).add(1, "hour");
    const expected = moment.parseZone(input).add(1, "hour");

    expect(instance.format()).toBe("2024-03-10T02:30:00-05:00");
    expect(instance.format()).toBe(expected.format());
    expect(instance.add(1, "day").format()).toBe(expected.add(1, "day").format());
  });

  // NOTE: Core doesn't read an annotation, only a factory with `iso` does.
  const annotated = yuga.parseZone("2024-03-10T10:00:00-04:00[America/New_York]").isValid();

  it("should be invalid for invalid strings, never a throw", () => {
    // NOTE: Core reads an annotation, without `iso`.
    expect(annotated).toBe(true);

    for (const input of [
      "",
      "invalid",
      "2024-13-01T10:00:00+05:00",
      "2024-01-01T25:00:00+05:00",
      "2024-01-01T10:00:00+25:00",
      "+010000-01-01T10:00:00+25:00",
    ]) {
      expect([input, yuga.parseZone(input).isValid()]).toEqual([input, false]);
    }
  });

  it("should match Moment.js around DST transitions", () => {
    for (const input of [
      "2024-03-10T01:59:59-05:00",
      "2024-03-10T03:00:00-04:00",
      "2024-11-03T01:30:00-04:00",
      "2024-11-03T01:30:00-05:00",
      "2024-03-31T01:00:00+00:00",
      "2024-03-31T03:00:00+02:00",
      "2024-10-27T02:30:00+02:00",
      "2024-10-27T02:30:00+01:00",
      "2024-01-01T10:20:30.123Z",
      "1969-12-31T23:59:59.999-12:00",
    ]) {
      checkMoment(yuga, input);
    }
  });

  it("should read a string without an offset as a wall clock in UTC", () => {
    // NOTE: Temporal's UTC wall clock, not the system's time zone: the repeated 01:30 and the dates
    // of the transitions are ordinary there.
    for (const input of [
      "2024-11-03T01:30:00",
      "2024-03-10T02:30:00",
      "2024-01-01",
      "2024-01-01 10:20",
    ]) {
      const wall = Temporal.PlainDateTime.from(input.replace(" ", "T"));
      const expected = wall.toZonedDateTime("UTC");

      expect([input, +yuga.parseZone(input), yuga.parseZone(input).format()]).toEqual([
        input,
        expected.epochMilliseconds,
        `${wall.toString({ smallestUnit: "second" })}Z`,
      ]);
    }
  });

  test.prop([arb.wallClock(), offsets, fc.constantFrom("colon", "basic")])(
    "should match Moment.js for ±HH:mm and ±HHmm",
    (wall, minutes, form) => {
      checkMoment(yuga, `${isoWall(wall)}${offsetText(minutes, form)}`);
    }
  );

  test.prop([arb.wallClock()])("should match Moment.js for Z", (wall) => {
    checkMoment(yuga, `${isoWall(wall)}Z`);
  });

  test.prop([arb.wallClock(), fc.integer({ min: -1439, max: 1439 })])(
    "should keep the moment of any offset",
    (wall, minutes) => {
      const input = `${isoWall(wall)}${offsetText(minutes, "colon")}`;
      const instance = yuga.parseZone(input);

      expect(instance.valueOf()).toBe(yuga(input).valueOf());
      expect(instance.timeZoneId).toBe(minutes ? offsetText(minutes, "colon") : "UTC");
      // NOTE: Moment.js's offsets stop at -12:00 and +14:00 (it's invalid past them), yugajs reads
      // the same as `yuga()`.
      if (minutes >= -720 && minutes <= 840) {
        expect(instance.valueOf()).toBe(moment.parseZone(input).valueOf());
      }
    }
  );

  it("should keep the offsets of strings only Date reads", () => {
    // NOTE: Moment.js falls back to `Date` for these, and warns about it once. The fallback is what
    // the test compares against, the warning is only noise.
    const { suppressDeprecationWarnings } = moment;

    moment.suppressDeprecationWarnings = true;
    onTestFinished(() => {
      moment.suppressDeprecationWarnings = suppressDeprecationWarnings;
    });

    for (const input of [
      "Mon Jan 01 2024 10:00:00 GMT+0530 (India Standard Time)",
      "Mon Jan 01 2024 10:00:00 GMT-0330",
    ]) {
      checkMoment(yuga, input);
    }
    // NOTE: Moment.js doesn't read the US zone names of these (it's local time), `Date` does.
    for (const [zone, offset] of [
      ["EST", "-05:00"],
      ["EDT", "-04:00"],
      ["CST", "-06:00"],
      ["CDT", "-05:00"],
      ["MST", "-07:00"],
      ["MDT", "-06:00"],
      ["PST", "-08:00"],
      ["PDT", "-07:00"],
    ]) {
      expect(yuga.parseZone(`Mon Jan 01 2024 10:00:00 ${zone}`).format()).toBe(
        `2024-01-01T10:00:00${offset}`
      );
    }
    expect(yuga.parseZone("Jan 01 2024 10:00:00 UTC").isUTC()).toBe(true);
  });

  it("should keep the offsets of RFC 2822 strings", () => {
    for (const input of [
      "Mon, 01 Jan 2024 10:00:00 EST",
      "Mon, 01 Jan 2024 10:00:00 EDT",
      "Mon, 01 Jan 2024 10:00:00 CST",
      "Mon, 01 Jan 2024 10:00:00 CDT",
      "Mon, 01 Jan 2024 10:00:00 MST",
      "Mon, 01 Jan 2024 10:00:00 MDT",
      "Mon, 01 Jan 2024 10:00:00 PST",
      "Mon, 01 Jan 2024 10:00:00 PDT",
      "Mon, 01 Jan 2024 10:00:00 GMT",
      "Mon, 01 Jan 2024 10:00:00 UT",
      "Mon, 01 Jan 2024 10:00:00 +0530",
    ]) {
      checkMoment(yuga, input);
    }
    expect(yuga.parseZone("Mon, 01 Jan 2024 10:00:00 EST").format()).toBe(
      "2024-01-01T10:00:00-05:00"
    );
    expect(yuga.parseZone("01 Jan 2024 10:00 +9999").isValid()).toBe(false);
  });

  it("should read the RFC 2822 zone Z in every engine", () => {
    // NOTE: The rfc2822 addon reads it itself, WebKit's `Date` doesn't read the zone `Z`.
    const instance = yuga.parseZone("Mon, 01 Jan 2024 10:00:00 Z");

    expect(instance.format()).toBe("2024-01-01T10:00:00Z");
    expect(instance.isUTC()).toBe(true);
    expect(moment.parseZone("Mon, 01 Jan 2024 10:00:00 Z").format()).toBe("2024-01-01T10:00:00Z");
  });

  it("should read a wall clock without an offset only Date reads in UTC", () => {
    // NOTE: `Date` reads it in the system's time zone, the wall clock is kept.
    for (const input of ["May 15 2024 10:00", "Mon, 01 Jan 2024 10:00:00", "2024/01/01 10:00"]) {
      checkMoment(yuga, input);
    }
    expect(yuga.parseZone("May 15 2024 10:00").format()).toBe("2024-05-15T10:00:00Z");
    // NOTE: only `Date` reads this one, and `UT` is a zero offset like `UTC`.
    expect(yuga.parseZone("Jan 1 2024 10:00 UT").format()).toBe("2024-01-01T10:00:00Z");
  });

  it("should read a wall clock without an offset as written, in UTC", () => {
    // NOTE: 02:30 doesn't exist in New York on 2024-03-10, Moment.js reads it in the system's time
    // zone first (03:30 where it's skipped) and keeps that wall clock in UTC, yugajs keeps the
    // string's own. Temporal's reading of the wall clock in UTC is the string's own.
    // NOTE: The pin is for the data (the gap of 2024-03-10 exists in New York), not for Moment.js.
    useSystemZone("America/New_York");

    const input = "2024-03-10T02:30:00";
    const plain = Temporal.PlainDateTime.from(input);
    const system = plain.toZonedDateTime(Temporal.Now.timeZoneId(), {
      disambiguation: "compatible",
    });

    expect(yuga.parseZone(input).format()).toBe("2024-03-10T02:30:00Z");
    expect(yuga.parseZone(input).valueOf()).toBe(plain.toZonedDateTime("UTC").epochMilliseconds);
    // NOTE: Moment.js's reading is the system's wall clock (moved forward where it's skipped).
    expect(system.hour).toBe(3);
    expect(moment.parseZone(input).format()).toBe(
      `${system.toPlainDateTime().toString({ smallestUnit: "second" })}Z`
    );
  });
});

describe("parseZone with custom-parse-format", () => {
  const withFormat = valid(withZone.with(customParseFormat));

  it("should keep the offset of the Z and ZZ tokens", () => {
    expect(withFormat.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z").format()).toBe(
      "2024-01-01T10:00:00+05:00"
    );
    expect(withFormat.parseZone("2024-01-01 10:00 -0330", "YYYY-MM-DD HH:mm ZZ").offset).toBe(
      "-03:30"
    );
    expect(withFormat.parseZone("01/01/2024 10:00 Z", "DD/MM/YYYY HH:mm Z").isUTC()).toBe(true);
    expect(withFormat.parseZone("01/01/2024 10:00", "DD/MM/YYYY HH:mm").format()).toBe(
      "2024-01-01T10:00:00Z"
    );
    expect(
      withFormat.parseZone("2024-01-01 10:00 +05:00", ["DD/MM/YYYY", "YYYY-MM-DD HH:mm Z"]).offset
    ).toBe("+05:00");
  });

  it("should read strictly at the offset of the string", () => {
    expect(
      withFormat.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", true).format()
    ).toBe("2024-01-01T10:00:00+05:00");
    expect(
      withFormat.parseZone("2024-01-01 10:00 +0500", "YYYY-MM-DD HH:mm ZZ", "fr", true).localeName
    ).toBe("fr");
    // NOTE: Strict `Z` and `-00:00` are invalid, `format` writes `+00:00` in UTC (the strict check
    // of `custom-parse-format`, `withFormat.utc` is the same). Moment.js reads them.
    expect(withFormat.parseZone("2024-01-01 10:00 Z", "YYYY-MM-DD HH:mm Z", true).isValid()).toBe(
      false
    );
    expect(
      withFormat.parseZone("2024-01-01 10:00 -00:00", "YYYY-MM-DD HH:mm Z", true).isValid()
    ).toBe(false);
    expect(moment.parseZone("2024-01-01 10:00 Z", "YYYY-MM-DD HH:mm Z", true).isValid()).toBe(true);
    expect(
      withFormat
        .parseZone("2024-01-01 10:00 +05:00", ["YYYY-MM-DD HH:mm", "YYYY-MM-DD HH:mm Z"], true)
        .format()
    ).toBe("2024-01-01T10:00:00+05:00");
    expect(
      withFormat.parseZone("2024-02-30 10:00 +05:00", "YYYY-MM-DD HH:mm Z", true).isValid()
    ).toBe(false);
    expect(withFormat.parseZone("2024-01-01 10:00", "YYYY-MM-DD HH:mm", true).isUTC()).toBe(true);
  });

  it("should keep only the offset of the format that parsed", () => {
    // NOTE: The first format reads the offset and then fails on its name, the second has none: the
    // string is read in UTC.
    for (const name of ["MMMM", "dddd"]) {
      const input = "2024-01-01 10:00 +05:00 Foo";
      const formats = [`YYYY-MM-DD HH:mm Z ${name}`, "YYYY-MM-DD HH:mm"];

      expect(withFormat.parseZone(input, formats).format()).toBe("2024-01-01T10:00:00Z");
      // NOTE: Moment.js finds the offset in the string again (`+05:00`) and moves the 10:00 it read
      // in the system's time zone to it, a wall clock that isn't in the string either.
      expect(moment.parseZone(input, formats).format()).toBe(
        Temporal.PlainDateTime.from("2024-01-01T10:00")
          .toZonedDateTime(Temporal.Now.timeZoneId())
          .withTimeZone("+05:00")
          .toString({ timeZoneName: "never", smallestUnit: "second" })
      );
    }
  });

  it("should read an offset after X and x", () => {
    for (const [input, format] of [
      ["1704103200 +05:00", "X Z"],
      ["+05:00 1704103200", "Z X"],
      ["1704103200000 +0500", "x ZZ"],
    ] as const) {
      expect([input, withFormat.parseZone(input, format).format()]).toEqual([
        input,
        "2024-01-01T15:00:00+05:00",
      ]);
      expect(withFormat.parseZone(input, format).format()).toBe(
        moment.parseZone(input, format).format()
      );
    }
    expect(withFormat.parseZone("1704103200 Foo", "X MMMM").isValid()).toBe(false);
  });

  it("should be invalid for an offset of a day or more", () => {
    expect(() =>
      withFormat.parseZone("2024-01-01 10:00 +99:00", "YYYY-MM-DD HH:mm Z")
    ).not.toThrow();
    expect(withFormat.parseZone("2024-01-01 10:00 +99:00", "YYYY-MM-DD HH:mm Z").isValid()).toBe(
      false
    );
    expect(
      withFormat.parseZone("2024-01-01 10:00 +24:00", "YYYY-MM-DD HH:mm Z").timeZoneId
    ).toBeNull();
  });

  test.prop([arb.wallClock(), offsets, fc.constantFrom("colon", "basic")])(
    "should match Moment.js",
    (wall, minutes, form) => {
      const input = `${isoWall(wall).replace("T", " ")} ${offsetText(minutes, form)}`;

      checkMoment(withFormat, input, `YYYY-MM-DD HH:mm:ss.SSS ${form === "colon" ? "Z" : "ZZ"}`);
    }
  );
});

describe("parseZone with iso", () => {
  const withIso = valid(withZone.with(iso));

  it.each([
    "2026-13-01",
    "2026-02-30 10:00",
    "2026-02-30T10:00:00Z",
    "2026-02-30T10:00:00+01:00",
    "2026-03-08T25:00:00+01:00",
    "2026-02-30T10:00[Europe/Paris]",
  ])("should read %s as invalid", (value) => {
    expect(withIso.parseZone(value).isValid()).toBe(false);
  });

  it("should keep the time zone of an annotation", () => {
    const instance = withIso.parseZone("2024-03-10T10:00:00-04:00[America/New_York]");

    expect(instance.timeZoneId).toBe("America/New_York");
    expect(instance.format()).toBe("2024-03-10T10:00:00-04:00");
    // NOTE: DST ends on 2024-11-03, the named time zone follows it.
    expect(instance.add(240, "day").format()).toBe("2024-11-05T10:00:00-05:00");
    expect(withIso.parseZone("2024-01-01T10:00:00+05:30[+05:30]").timeZoneId).toBe("+05:30");
    expect(withIso.parseZone("2024-01-01T10:00:00+05:00[Not/AZone]").isValid()).toBe(false);
    expect(withIso.parseZone("2024-01-01T10:00:00+05:00[America/New_York]").isValid()).toBe(false);
  });

  it("should keep the offset of the strings it reads", () => {
    // NOTE: Moment.js warns (once a process, so a shuffled run may reach it first) that it reads the
    // offset with seconds below with `Date`. Only the verdict is compared, the warning is noise.
    const { suppressDeprecationWarnings } = moment;

    moment.suppressDeprecationWarnings = true;
    onTestFinished(() => {
      moment.suppressDeprecationWarnings = suppressDeprecationWarnings;
    });

    expect(withIso.parseZone("2024-01-01T10:00+05").format()).toBe("2024-01-01T10:00:00+05:00");
    expect(withIso.parseZone("20240101T100000-0330").offset).toBe("-03:30");
    expect(withIso.parseZone("2024-01-01T10:00:00,5+05:30").format("HH:mm:ss.SSS Z")).toBe(
      "10:00:00.500 +05:30"
    );
    // NOTE: An offset time zone is whole minutes, an offset with seconds is invalid (Moment.js
    // doesn't read it either).
    for (const input of ["2024-01-01T10:00:00+05:30:15", "20240101T100000+053015"]) {
      expect([
        input,
        withIso.parseZone(input).isValid(),
        withIso.parseZone(input).format(),
      ]).toEqual([input, false, "Invalid Date"]);
    }
    expect(moment.parseZone("2024-01-01T10:00:00+05:30:15").isValid()).toBe(false);
    expect(withIso.parseZone("2024-W01-1T10:00-02:00").format()).toBe("2024-01-01T10:00:00-02:00");
    expect(withIso.parseZone("2024-001T10:00z").isUTC()).toBe(true);
    expect(withIso.parseZone("2024-01-01T10:00:00").isUTC()).toBe(true);
  });

  test.prop([arb.wallClock(), offsets, fc.constantFrom("colon", "basic", "hours", "Z")])(
    "should match Moment.js for ±HH:mm, ±HHmm, ±HH and Z",
    (wall, minutes, form) => {
      const hours = form === "hours" ? Math.trunc(minutes / 60) * 60 : minutes;

      checkMoment(withIso, `${isoWall(wall)}${offsetText(form === "Z" ? 0 : hours, form)}`);
    }
  );
});

describe("parseZone in another chronology", () => {
  const withCalendar = valid(withZone.with(customParseFormat, chronology));

  // NOTE: The chronology the string is read in, the same as `withCalendar(text, format, locale)`
  // (`yugajs/addons/chronology`): the instance was ISO.
  it("should keep the chronology of the config", () => {
    const hebrew = withCalendar.parseZone(
      "5784-08-07 10:00 +02:00",
      "YYYY-MM-DD HH:mm Z",
      "he-u-ca-hebrew"
    );
    const persian = withCalendar.parseZone(
      "1403-02-10 10:00 +03:30",
      "YYYY-MM-DD HH:mm Z",
      "en-u-ca-persian"
    );

    expect([hebrew.calendarId, hebrew.localeName, hebrew.format("YYYY-MM-DD Z")]).toEqual([
      "hebrew",
      "he",
      "5784-08-07 +02:00",
    ]);
    expect(+hebrew).toBe(
      +withCalendar("5784-08-07 10:00 +02:00", "YYYY-MM-DD HH:mm Z", "he-u-ca-hebrew")
    );
    expect([persian.calendarId, persian.format("YYYY-MM-DD Z")]).toEqual([
      "persian",
      "1403-02-10 +03:30",
    ]);
    expect(withCalendar.parseZone("2024-05-15 +02:00", "YYYY-MM-DD Z").calendarId).toBe("iso8601");
  });
});

describe("parseZone passed to map", () => {
  // NOTE: Its type takes no number second, `map` calls it with one in JavaScript.
  const parse: (value: string | number) => ReturnType<typeof yuga.parseZone> = yuga.parseZone;

  it("should ignore the index and the array", () => {
    const values = [
      "2024-01-01T10:00:00+05:00",
      "2024-02-02T10:00:00-03:00",
      "2024-03-03T10:00:00+01:00",
    ];

    expect(values.map(parse).map((instance) => utcOffsetOf(read(instance)))).toEqual([
      300, -180, 60,
    ]);
    expect(values.map(parse).map((instance) => read(instance).localeName)).toEqual([
      "en",
      "en",
      "en",
    ]);
  });

  it("should ignore them for numbers too", () => {
    expect([1e12, 2e12].map(parse).map(Number)).toEqual([1e12, 2e12]);
  });
});

describe("parseZone with a list of formats", () => {
  const listed = valid(base.with(formatAddon).with(customParseFormat).with(parseZone));
  const winner = "YYYY-MM-DD HH:mm";

  it("keeps the offset of the format that wins, not of one tried later", () => {
    const zoned = listed.parseZone("2024-01-01 10:00 +05:00 tail", [`${winner} Z`, winner]);
    const whole = listed.parseZone("2024-01-01 10:00 +05:00", [winner, `${winner} Z`]);

    expect(zoned.format("HH:mm Z")).toBe("10:00 +05:00");
    expect(whole.format("HH:mm Z")).toBe("10:00 +05:00");
  });
});

describe("nanoseconds of parsed zones", () => {
  const nano = valid(base.with(parseZone, customParseFormat));

  it("should be read from the string", () => {
    expect(nano.parseZone("2024-05-15T10:00:00.123456789+02:00").nanosecond).toBe(789);
    expect(nano.parseZone("10:00:00.123456 +02:00", "HH:mm:ss.SSSSSS Z", true).microsecond).toBe(
      456
    );
  });
});

describe("Reasons of parse-zone (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { parseZone: addon } = await import("@/addons/parse-zone/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[[factory.parseZone("nope"), "unreadable"]])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("Reasons of an annotation (#733)", () => {
  it("an unknown time zone in the text is unknown-zone", () => {
    const made = base.with(parseZone, iso).parseZone("2024-01-01T10:00:00+05:00[Not/AZone]");

    expect((<{ reason?: string }>(<object>made)).reason).toBe("unknown-zone");
  });
});
