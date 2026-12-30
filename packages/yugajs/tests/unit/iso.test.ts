// cspell:ignore rgsa
import { chronology } from "@/addons/chronology/index.js";
import { format } from "@/addons/format/index.js";
import { iso as isoAddon } from "@/addons/iso/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { yuga as base } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as arb from "./arbitraries.js";
import * as fc from "fast-check";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(lenientParse, format));

/**
 * Epoch milliseconds from 1000 to 9999 (4-digit years), DST transitions included.
 */
const epochs = fc.integer({ min: Date.UTC(1000, 0, 2), max: Date.UTC(9999, 11, 30) });

/**
 * The system's time zone, the one of an instance read without a time zone or an offset.
 */
const system = Temporal.Now.timeZoneId();

/**
 * A wall clock in the system's time zone, by Temporal.
 */
const local = (wall: string) => Temporal.PlainDateTime.from(wall).toZonedDateTime(system);

// NOTE: Core alone, `iso-addon.test.ts` has the forms `yugajs/addons/iso` reads.
describe("ISO 8601 in core", () => {
  it.each([
    // NOTE: Leap seconds, the same as Temporal (WebKit's `Date` reads the next minute).
    ["2024-06-30T23:59:60Z", "2024-06-30T23:59:59.000Z"],
    ["2024-06-30T23:59:60.5Z", "2024-06-30T23:59:59.500Z"],
    ["2024-06-30T23:59:60+02:00", "2024-06-30T21:59:59.000Z"],
    ["2024-06-30T23:59:60", new Date(local("2024-06-30T23:59:59").epochMilliseconds).toISOString()],
    ["2024-06-30 23:59:60", new Date(local("2024-06-30T23:59:59").epochMilliseconds).toISOString()],
    // NOTE: The same in every engine, Firefox's and WebKit's `Date` reject lowercase.
    ["2024-05-15t10:20:30z", "2024-05-15T10:20:30.000Z"],
    ["2024-05-15T10:20:30.040z", "2024-05-15T10:20:30.040Z"],
    ["2024-05-15t10:20-12:00", "2024-05-15T22:20:00.000Z"],
    ["2024-05-15t10:20:30+02:00", "2024-05-15T08:20:30.000Z"],
  ])("should read %s", (input, iso) => {
    expect(yuga(input).toISOString()).toBe(iso);
  });

  it.each([
    "2024-05-15T10:20:30.5",
    "2024-05-15T10:20:30,5",
    "20240515T102030.5",
    "2024-W20-3T10:20:30.5",
    "2024-136T10:20:30.5",
    "2024-05-15T10:20:30.5[Europe/Paris]",
  ])("should read the fraction of %s as half a second", (value) => {
    expect(read(base.with(isoAddon)(value)).millisecond).toBe(500);
  });

  it.each([
    // NOTE: Ordinal dates, Day.js reads them as month 13, day 6.
    "2024-136",
    "2024136",
    "2024-136T10:20",
    "2024136T10:20",
    // NOTE: `yugajs/addons/iso` reads these.
    "2024-W20-3",
    "2024-05-15T10:20:30Z[u-ca=iso8601]",
    "20240515T102030Z",
    "20240515T102030+0200",
    "2024-05-15T10:20:30+02",
    "2024-05-15T10:20:30,5Z",
    "2024-05-15T10:20:30+05:30:15",
  ])("should be invalid for %s", (input) => {
    expect(yuga(input).isValid()).toBe(false);
    expect(yuga(input).timeZoneId).toBeNull();
  });

  it("should keep the hot paths the same as Day.js", () => {
    for (const input of [
      "2024-05-15",
      "2024-05-15T10:20:30",
      "2024-05-15T10:20:30.123",
      "2024-05-15T10:20:30Z",
      "2024-05-15T10:20:30.123Z",
      "2024-05-15T10:20:30+02:00",
      "2024-05-15T10:20:30.5+0200",
      "20240515",
      "2024-5-15 10:20",
      "2024-1365",
      "May 15, 2024 10:20",
    ]) {
      expect(yuga(input).valueOf()).toBe(dayjs(input).valueOf());
    }
  });

  test.prop([
    fc.string(),
    fc.array(
      fc.constantFrom(
        "2024",
        "-",
        "W",
        "T",
        "t",
        "10",
        ":",
        "60",
        ",5",
        ".5",
        "Z",
        "z",
        "+02",
        "-0530",
        "[",
        "]",
        "Europe/Paris",
        " "
      )
    ),
  ])("should never throw on invalid strings", (text, parts) => {
    for (const input of [text, parts.join(""), `2024-05-15T10:20${parts.join("")}`]) {
      expect(() => yuga(input).valueOf()).not.toThrow();
    }
  });
});

describe("toISOString(keepOffset)", () => {
  it("should keep the offset", () => {
    expect(yuga.tz("2024-05-15T10:20:30.04", "Europe/Paris").toISOString(true)).toBe(
      "2024-05-15T10:20:30.040+02:00"
    );
    expect(yuga("2024-05-15T10:20:30").toISOString(true)).toBe(
      `2024-05-15T10:20:30.000${local("2024-05-15T10:20:30").offset}`
    );
    expect(yuga.utc("2024-05-15T10:20:30").toISOString(true)).toBe("2024-05-15T10:20:30.000+00:00");
    expect(yuga.tz("2024-05-15T10:20:30", "Asia/Kolkata").toISOString(true)).toBe(
      "2024-05-15T10:20:30.000+05:30"
    );
    expect(yuga.utc("2024-05-15T10:20:30").toISOString(false)).toBe("2024-05-15T10:20:30.000Z");
    expect(yuga.tz(Date.UTC(12345, 0, 1), "+02:00").toISOString(true)).toBe(
      "+012345-01-01T02:00:00.000+02:00"
    );
    expect(yuga(null).toISOString(true)).toBe("Invalid Date");
  });

  test.prop([epochs, arb.zone])(
    "should be the same moment, at the offset of the Z token",
    (epoch, zone) => {
      const instance = yuga.tz(epoch, zone);
      const output = instance.toISOString(true);

      expect(yuga(output).valueOf()).toBe(epoch);
      expect(Temporal.Instant.from(output).epochMilliseconds).toBe(epoch);
      // NOTE: The `Z` token rounds offsets to 15 minutes (Day.js), `toISOString(true)` cuts them to
      // the minute (seconds of LMT offsets) and the wall clock moves with them.
      if (instance.toTemporal().offsetNanoseconds % 9e11 === 0) {
        expect(output).toBe(instance.format("YYYY-MM-DDTHH:mm:ss.SSSZ"));
      }
    }
  );
});

describe("dates that don't exist with iso and lenient-parse", () => {
  const withBoth = valid(yuga.with(isoAddon));

  it.each([
    "2026-02-30",
    "2026-02-30T10:00[Europe/Paris]",
    "2026-02-30T10:00:00+01:00",
    "2024-W53-1",
    "2023-366",
  ])("should read %s as invalid", (value) => {
    expect(withBoth(value).isValid()).toBe(false);
    expect(base.with(isoAddon)(value).isValid()).toBe(false);
  });

  it.each(["2026/02/30", "20260230", "2026-2-30"])(
    "should roll %s over as Day.js does",
    (value) => {
      expect(yuga(value).valueOf()).toBe(dayjs(value).valueOf());
    }
  );
});

describe("iso fractions", () => {
  it.each([
    ["20240515T102030.123456789Z", "2024-05-15T10:20:30.123456789Z"],
    ["20240515T102030.123456789", "2024-05-15T10:20:30.123456789Z"],
    ["20240515t102030,123456789+0200", "2024-05-15T08:20:30.123456789Z"],
    ["2024-05-15T102030.123456789", "2024-05-15T10:20:30.123456789Z"],
    ["2024-05-15T102030.1234", "2024-05-15T10:20:30.1234Z"],
    ["2024-05-15T102030,12345+02:00", "2024-05-15T08:20:30.12345Z"],
    ["2024136T102030.1234", "2024-05-15T10:20:30.1234Z"],
    ["2024136T10:20:30.123456", "2024-05-15T10:20:30.123456Z"],
    ["2024T10:20:30.1234", "2024-01-01T10:20:30.1234Z"],
    ["2024-05T10:20:30.1234Z", "2024-05-01T10:20:30.1234Z"],
    ["2024-W20-3T10:20:30.000000001", "2024-05-15T10:20:30.000000001Z"],
  ])("should read the nine digits of %s", (value, expected) => {
    expect(read(base.with(isoAddon).utc(value)).toISOString()).toBe(expected);
  });
});

describe("Reasons of iso (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { iso: addon } = await import("@/addons/iso/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory("2024-01-01T00:00[No/Zone]"), "unknown-zone"],
      [factory("2024-01-01T00:00+05:00[Europe/Paris]"), "unreadable"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("A calendar without a time zone (#736)", () => {
  const both = base.with(chronology, isoAddon);

  // NOTE: Temporal has no plain "islamic" calendar, nor "islamic-rgsa".
  it.each(Intl.supportedValuesOf("calendar").filter((id) => !/^islamic(-rgsa)?$/.test(id)))(
    "should read the text of a PlainDate in %s",
    (calendar) => {
      const date = Temporal.PlainDate.from("2024-05-15").withCalendar(calendar);
      const back = read(both(date.toString()));

      expect(back.isValid()).toBe(true);
      expect(back.toTemporal().toPlainDate().toString()).toBe(date.toString());
    }
  );

  it.each([
    "2024-05-15T10:00[u-ca=hebrew]",
    "20240515T100000[u-ca=hebrew]",
    "2024-W20-3T10:00[u-ca=hebrew]",
  ])("should read %s into the calendar", (value) => {
    expect(read(both(value)).toTemporal().toPlainDateTime().toString()).toBe(
      "2024-05-15T10:00:00[u-ca=hebrew]"
    );
  });

  it.each(["2024-05-15[u-ca=hebrew]", "2024-W20-3[u-ca=hebrew]"])(
    "should say the calendar of %s is unknown without chronology",
    (value) => {
      expect(Reflect.get(base.with(isoAddon)(value), "reason")).toBe("unknown-calendar");
      expect(Reflect.get(base.with(chronology)(value), "reason")).toBe("unreadable");
    }
  );
});
