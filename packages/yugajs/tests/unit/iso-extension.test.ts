import { bounds } from "@/addons/bounds/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { iso } from "@/addons/iso/index.js";
import { yuga as base } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as arb from "./arbitraries.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkRatio } from "./helpers.js";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(customParseFormat, iso, bounds));

/**
 * Dates from the year 2 to 9998, so the week-numbering year has 4 digits too.
 */
const dates = fc
  .integer({ min: -715_000, max: 2_930_000 })
  .map((days) => Temporal.PlainDate.from("1970-01-01").add({ days }));

/**
 * Epoch milliseconds from 1000 to 9999 (4-digit years), DST transitions included.
 */
const epochs = fc.integer({
  min: Date.UTC(1000, 0, 2),
  max: Date.UTC(9999, 11, 30),
});

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/**
 * The ISO 8601 date and time of a zoned date time, extended or basic, with a `.` or `,` fraction of
 * 1 to 9 digits (or none).
 */
const wallOf = (zoned: Temporal.ZonedDateTime, basic: boolean, comma: boolean, digits: number) => {
  const date = basic ? "" : "-";
  const time = basic ? "" : ":";
  const fraction = pad(
    zoned.millisecond * 1e6 + zoned.microsecond * 1e3 + zoned.nanosecond,
    9
  ).slice(0, digits);

  return `${pad(zoned.year, 4)}${date}${pad(zoned.month)}${date}${pad(zoned.day)}T${pad(zoned.hour)}${time}${pad(zoned.minute)}${time}${pad(zoned.second)}${digits ? (comma ? "," : ".") + fraction : ""}`;
};

/**
 * An offset (`"-04:56:02"`) as `±hh`, `±hhmm`, `±hh:mm`, or with its seconds, the forms that still
 * say the same offset.
 */
const offsetOf = (offset: string, form: number) => {
  const [hours, minutes = "00", seconds] = offset.split(":");

  if (seconds || form === 3) return `${hours}:${minutes}${seconds ? `:${seconds}` : ""}`;
  if (form === 0 && minutes === "00") return hours!;

  return form === 1 ? `${hours}${minutes}` : `${hours}:${minutes}`;
};

/**
 * The epoch of a string by Temporal, the oracle.
 */
const temporal = (input: string) =>
  input.includes("[")
    ? Temporal.ZonedDateTime.from(input).epochMilliseconds
    : Temporal.Instant.from(input).epochMilliseconds;

/**
 * The system's time zone, the one of an instance read without a time zone or an offset.
 */
const system = Temporal.Now.timeZoneId();

/**
 * The ISO string (`toISOString`) of a wall clock in the system's time zone, by Temporal.
 */
const localISO = (wall: string) =>
  new Date(
    Temporal.PlainDateTime.from(wall).toZonedDateTime(system).epochMilliseconds
  ).toISOString();

describe("ISO 8601 and RFC 9557 with yugajs/addons/iso", () => {
  it("should reject many annotations in linear time (code scanning alert 8)", () => {
    // NOTE: Each `[!a=b]` matched two ways (the `!` as the critical flag or the name), a mismatch at
    // the end backtracked through all 2^n of them: 8 times the annotations took 2^21 times as long.
    checkRatio(
      () => yuga(`2024-05-15T10:20Z${"[!a=b]".repeat(24)}x`),
      () => yuga(`2024-05-15T10:20Z${"[!a=b]".repeat(3)}x`),
      24
    );
    expect(yuga(`2024-05-15T10:20Z${"[!a=b]".repeat(40)}x`).isValid()).toBe(false);
    expect(+yuga("2024-05-15T10:20:30+02:00[!Europe/Paris][!u-ca=iso8601]")).toBe(
      Date.UTC(2024, 4, 15, 8, 20, 30)
    );
  });

  // NOTE: The table of #118, `system` is the system's time zone (an instance without one of its own).
  it.each([
    ["2024-05-15T10:20:30+02:00[Europe/Paris]", "2024-05-15T08:20:30.000Z", "Europe/Paris"],
    ["2024-05-15T10:20:30[Europe/Paris]", "2024-05-15T08:20:30.000Z", "Europe/Paris"],
    ["2024-05-15T10:20:30Z[u-ca=iso8601]", "2024-05-15T10:20:30.000Z", system],
    ["2024-05-15T10:20:30Z[!u-ca=iso8601]", "2024-05-15T10:20:30.000Z", system],
    [
      "2024-05-15T10:20:30+02:00[!Europe/Paris][u-ca=iso8601]",
      "2024-05-15T08:20:30.000Z",
      "Europe/Paris",
    ],
    ["2024-05-15T10:20:30+02:00[+02:00]", "2024-05-15T08:20:30.000Z", "+02:00"],
    ["2024-05-15T08:20:30Z[Europe/Paris]", "2024-05-15T08:20:30.000Z", "Europe/Paris"],
    ["2024-05-15T10:20:30[Etc/UTC]", "2024-05-15T10:20:30.000Z", "UTC"],
    ["2024-05-15[Europe/Paris]", "2024-05-14T22:00:00.000Z", "Europe/Paris"],
    ["20240515T102030Z", "2024-05-15T10:20:30.000Z", system],
    ["20240515T102030+0200", "2024-05-15T08:20:30.000Z", system],
    ["2024-05-15T10:20:30+02", "2024-05-15T08:20:30.000Z", system],
    ["2024-05-15T10:20:30,5Z", "2024-05-15T10:20:30.500Z", system],
    ["2024-05-15T10:20:30,5", localISO("2024-05-15T10:20:30.5"), system],
    ["2024-05-15T10:20:30+05:30:15", "2024-05-15T04:50:15.000Z", system],
    ["20240515T102030,5+0200", "2024-05-15T08:20:30.500Z", system],
    ["2024-06-30T23:59:60,5Z", "2024-06-30T23:59:59.500Z", system],
    ["2024-11-03T01:30:00-04:00[America/New_York]", "2024-11-03T05:30:00.000Z", "America/New_York"],
    ["2024-11-03T01:30:00-05:00[America/New_York]", "2024-11-03T06:30:00.000Z", "America/New_York"],
    // NOTE: Temporal writes LMT's -04:56:02 as -04:56.
    ["1800-01-01T00:00:00-04:56[America/New_York]", "1800-01-01T04:56:02.000Z", "America/New_York"],
  ])("should read %s", (input, output, zone) => {
    const instance = yuga(input);

    expect(instance.toISOString()).toBe(output);
    expect(instance.timeZoneId).toBe(zone);
  });

  it.each([
    // NOTE: An offset the time zone doesn't have there (Temporal's "reject").
    "2024-05-15T10:20:30+03:00[Europe/Paris]",
    "2024-11-03T01:30:00-06:00[America/New_York]",
    "2024-05-15T10:20:30[Nowhere/Zone]",
    "2024-05-15T10:20:30Z[u-ca=hebrew]",
    "2024-05-15T10:20:30Z[Europe/Paris][u-ca=gregory]",
    "2024-05-15T10:20:30+02:00[Europe/Paris",
    "2024-05-15T25:00Z",
    "2024-05-15T10:60Z",
    "2024-05-15T10:20:61Z",
    "2024-13-15T10:20Z",
    "2024-05-32T10:20Z",
    "2024-05-15T10:20:30+24:00",
    "2024-05-15T10:20:30+2:00",
    // NOTE: A week or ordinal date that doesn't exist, with a time zone.
    "2023-W53-1T10:00[Europe/Paris]",
    "2023-366T10:00[Europe/Paris]",
  ])("should be invalid for %s", (input) => {
    expect(yuga(input).isValid()).toBe(false);
  });

  it("should let utc and zone override the annotation", () => {
    const input = "2024-05-15T10:20:30+02:00[Europe/Paris]";

    expect(yuga.utc(input).timeZoneId).toBe("UTC");
    expect(yuga.utc(input).toISOString()).toBe("2024-05-15T08:20:30.000Z");
    expect(yuga(input, { zone: "Asia/Tokyo" }).format()).toBe("2024-05-15T17:20:30+09:00");
    expect(yuga.tz("2024-05-15T10:20:30[Europe/Paris]", "Asia/Tokyo").toISOString()).toBe(
      "2024-05-15T08:20:30.000Z"
    );
    // NOTE: A format reads the string, the annotation is text after it.
    expect(yuga(`${input}`, "YYYY-MM-DDTHH:mm:ss").timeZoneId).toBe(system);
  });

  it("should compare with annotated strings", () => {
    expect(yuga("2024-05-15T08:20:30Z").isSame("2024-05-15T10:20:30[Europe/Paris]")).toBe(true);
  });

  test.prop([
    fc.string(),
    fc.array(
      fc.constantFrom(
        "2024",
        "-",
        "W",
        "T",
        "10",
        ":",
        "60",
        ",5",
        ".5",
        "Z",
        "+02",
        "-0530",
        "[",
        "]",
        "!",
        "=",
        "u-ca",
        "Europe/Paris",
        "x",
        " "
      )
    ),
  ])("should never throw on invalid strings", (text, parts) => {
    for (const input of [text, parts.join(""), `2024-05-15T10:20${parts.join("")}`]) {
      expect(() => yuga(input).valueOf()).not.toThrow();
    }
  });

  test.prop([
    epochs,
    fc.integer({ min: 0, max: 999_999 }),
    arb.zone,
    fc.boolean(),
    fc.boolean(),
    fc.integer({ min: 0, max: 9 }),
    fc.integer({ min: 0, max: 3 }),
    fc.constantFrom("", "zone", "Z", "keys"),
  ])(
    "should read offsets and annotations the same as Temporal",
    (epoch, nanoseconds, zone, basic, comma, digits, form, annotation) => {
      const zoned = Temporal.Instant.fromEpochNanoseconds(
        BigInt(epoch) * 1_000_000n + BigInt(nanoseconds)
      ).toZonedDateTimeISO(zone);
      // NOTE: Core reads `.` fractions with `Date` (WebKit rounds past milliseconds).
      const wall = wallOf(zoned, basic, comma, comma ? digits : Math.min(digits, 3));
      const input =
        annotation === "Z"
          ? `${wallOf(zoned.withTimeZone("UTC"), basic, true, digits)}Z[${zone}]`
          : `${wall}${offsetOf(zoned.offset, form)}${annotation === "zone" ? `[${zone}]` : annotation === "keys" ? `[${zone}][u-ca=iso8601]` : ""}`;
      const instance = yuga(input);

      expect(instance.valueOf()).toBe(temporal(input));
      expect(instance.timeZoneId).toBe(annotation ? yuga.tz(0, zone).timeZoneId : system);
    }
  );

  test.prop([epochs, arb.zone, fc.boolean()])(
    "should read wall clocks in the annotated time zone the same as Temporal",
    (epoch, zone, basic) => {
      // NOTE: Wall clocks the time zone skips or repeats too, Temporal's "compatible".
      const input = `${wallOf(Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO("UTC"), basic, true, 3)}[${zone}]`;

      expect(yuga(input).valueOf()).toBe(Temporal.ZonedDateTime.from(input).epochMilliseconds);
      expect(yuga.tz(input.replace(/\[.*/, ""), zone).valueOf()).toBe(yuga(input).valueOf());
    }
  );

  test.prop([epochs, arb.zone])(
    "should read toTemporal().toString() back to the same instance",
    (epoch, zone) => {
      const instance = yuga.tz(epoch, zone);
      const parsed = yuga(instance.toTemporal()!.toString());

      expect(parsed.valueOf()).toBe(instance.valueOf());
      expect(parsed.timeZoneId).toBe(instance.timeZoneId);
      expect(yuga(yuga(epoch).toTemporal()!.toString()).timeZoneId).toBe(system);
    }
  );
});

// NOTE: The dates of Temporal's fields, `undefined` when they don't exist (week 53 of a year
// with 52, day 366 of a common year).
const weekDate = (year: number, week: number, weekday: number) => {
  const start = new Temporal.PlainDate(year, 1, 4);
  const date = start.add({ days: (week - 1) * 7 + weekday - start.dayOfWeek });

  return date.yearOfWeek === year && date.weekOfYear === week ? String(date) : undefined;
};
const ordinalDate = (year: number, ordinal: number) => {
  const date = new Temporal.PlainDate(year, 1, 1).add({ days: ordinal - 1 });

  return date.year === year && ordinal > 0 ? String(date) : undefined;
};
const read = (input: string) => {
  const date = yuga.utc(input);

  return date.isValid() ? date.toISOString().split("T")[0] : undefined;
};

describe("yugajs/addons/iso", () => {
  it.each([
    ["2024-W20-3", "2024-05-15"],
    ["2024W203", "2024-05-15"],
    ["2024-w20-3", "2024-05-15"],
    ["2024-W20", "2024-05-13"],
    ["2024W20", "2024-05-13"],
    ["2024-136", "2024-05-15"],
    ["2024136", "2024-05-15"],
    // NOTE: Year ends, week 53 and leap years.
    ["2024-W01-1", "2024-01-01"],
    ["2025-W01-1", "2024-12-30"],
    ["2026-W01-1", "2025-12-29"],
    ["2020-W53-7", "2021-01-03"],
    ["2015-W53-5", "2016-01-01"],
    ["2027-W52-7", "2028-01-02"],
    ["2021-W01-1", "2021-01-04"],
    ["2024-001", "2024-01-01"],
    ["2024-060", "2024-02-29"],
    ["2023-060", "2023-03-01"],
    ["2024-366", "2024-12-31"],
    ["2023-365", "2023-12-31"],
    ["0050-W01-1", "0050-01-03"],
    ["0050-032", "0050-02-01"],
  ])("should read %s as %s", (input, date) => {
    expect(yuga(input).valueOf()).toBe(yuga(date).valueOf());
    expect(yuga.utc(input).format("YYYY-MM-DD")).toBe(date);
  });

  it.each([
    ["2024-136T10:20", localISO("2024-05-15T10:20")],
    ["2024-W20-3 10:20:30", localISO("2024-05-15T10:20:30")],
    ["2024W203T102030Z", "2024-05-15T10:20:30.000Z"],
    ["2024-W20-3T10:20:30+02:00", "2024-05-15T08:20:30.000Z"],
    ["2024-136T10:20:30,5+02", "2024-05-15T08:20:30.500Z"],
    ["2024-W20-3T10:20:30+02:00[Europe/Paris]", "2024-05-15T08:20:30.000Z"],
    ["2024-136[Europe/Paris]", "2024-05-14T22:00:00.000Z"],
  ])("should read %s with a time", (input, output) => {
    expect(yuga(input).toISOString()).toBe(output);
  });

  it("should keep the annotated time zone", () => {
    expect(yuga("2024-W20-3T10:20[Europe/Paris]").timeZoneId).toBe("Europe/Paris");
    expect(yuga.utc("2024-W20-3T10:20[Europe/Paris]").timeZoneId).toBe("UTC");
    expect(yuga.tz("2024-W20-3T10:20", "Asia/Tokyo").format()).toBe("2024-05-15T10:20:00+09:00");
  });

  it.each([
    "2021-W53-1",
    "2024-W00-1",
    "2024-W54-1",
    "2024-W20-8",
    "2024-W20-0",
    "2024-W203",
    "2023-366",
    "2024-367",
    "2024-000",
    "2024-136T25:00X",
  ])("should be invalid for %s", (input) => {
    expect(yuga(input).isValid()).toBe(false);
  });

  it("should read every week and ordinal date the same as Temporal, and the dates that don't exist", () => {
    const years = [
      0, 1, 2, 3, 4, 99, 100, 1582, 1600, 1899, 1900, 1970, 2000, 2020, 2024, 9998, 9999,
    ];

    for (let year = 2000; year < 2030; year++) years.push(year);

    for (const year of years) {
      const y = String(year).padStart(4, "0");

      for (let week = 0; week < 56; week++)
        for (let weekday = 1; weekday < 8; weekday++)
          expect([
            y,
            week,
            weekday,
            read(`${y}-W${String(week).padStart(2, "0")}-${weekday}`),
          ]).toEqual([y, week, weekday, weekDate(year, week, weekday)]);

      for (let ordinal = 0; ordinal < 368; ordinal++)
        expect([y, ordinal, read(`${y}-${String(ordinal).padStart(3, "0")}`)]).toEqual([
          y,
          ordinal,
          ordinalDate(year, ordinal),
        ]);
    }
  });

  it("should leave other strings to core, and formats to custom-parse-format", () => {
    expect(yuga("2024-05-15").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(yuga("2024-136", "YYYY").format("YYYY-MM-DD")).toBe("2024-01-01");
    expect(yuga.with(lenientParse)("2024-1365").isValid()).toBe(true);
  });

  test.prop([dates, arb.zone, fc.boolean(), fc.boolean()])(
    "should read week and ordinal dates the same as Temporal's fields",
    (date, zone, basic, short) => {
      const separator = basic ? "" : "-";
      const week = `${pad(date.yearOfWeek!, 4)}${separator}W${pad(date.weekOfYear!)}`;
      const inputs = [
        `${week}${separator}${date.dayOfWeek}`,
        `${pad(date.year, 4)}${separator}${pad(date.dayOfYear, 3)}`,
      ];
      const expected = yuga.tz(date.toString(), zone).valueOf();

      for (const input of inputs) expect(yuga.tz(input, zone).valueOf()).toBe(expected);
      // NOTE: A week without a day is its Monday.
      if (short) {
        expect(yuga.tz(week, zone).valueOf()).toBe(
          yuga.tz(date.subtract({ days: date.dayOfWeek - 1 }).toString(), zone).valueOf()
        );
      }
    }
  );
});

describe("ISO strings, edge cases", () => {
  it("should hand text that isn't ISO to Date with lenientParse only", () => {
    // NOTE: Whatever Date makes of it, WebKit's Date reads no year-first text.
    expect(+yuga.with(lenientParse)("2024 May 15")).toBe(Date.parse("2024 May 15"));
    expect(yuga("2024 May 15").isValid()).toBe(false);
  });

  it("should read an hour without minutes", () => {
    expect(yuga("2024-05-15T10Z").toISOString()).toBe("2024-05-15T10:00:00.000Z");
  });

  it("should read an offset hour of 20 to 23", () => {
    expect(yuga("20240515T1020+2300").toISOString()).toBe("2024-05-14T11:20:00.000Z");
  });

  it("should read an offset with seconds and no colon", () => {
    expect(yuga("20240515T102030+053015").toISOString()).toBe("2024-05-15T04:50:15.000Z");
  });

  it("should not take the zone of an annotation when a format is given", () => {
    expect(yuga("2024-05-15[Europe/Paris]", "YYYY-MM-DD").format("Z")).toBe(
      yuga("2024-05-15").format("Z")
    );
  });
});

describe("Postgres's timestamptz text", () => {
  it.each([
    "2024-01-05 10:00:00+00",
    "2024-01-05T10:00:00+00",
    "2024-01-05 15:30:00.000000+05:30",
    "2024-01-05 05:00:00-05",
  ])("should read %s", (input) => {
    expect(yuga(input).toISOString()).toBe("2024-01-05T10:00:00.000Z");
  });
});

describe("ISO strings of expanded years with annotations", () => {
  it.each([
    ["+010000-01-01T00:00:00+00:00[UTC]", "+010000-01-01T00:00:00.000Z", "UTC"],
    ["-000001-01-01T00:00:00+00:00[UTC]", "-000001-01-01T00:00:00.000Z", "UTC"],
    [
      "+010000-07-01T12:00:00-04:00[America/New_York]",
      "+010000-07-01T16:00:00.000Z",
      "America/New_York",
    ],
    ["+010000-07-01T12:00:00[Asia/Kolkata]", "+010000-07-01T06:30:00.000Z", "Asia/Kolkata"],
    ["+010000-01-01T00:00:00+00:00[UTC][u-ca=iso8601]", "+010000-01-01T00:00:00.000Z", "UTC"],
    ["+0100000101T000000+0000[UTC]", "+010000-01-01T00:00:00.000Z", "UTC"],
    ["+275760-09-13T00:00:00+00:00[UTC]", "+275760-09-13T00:00:00.000Z", "UTC"],
    ["-271821-04-20T00:00:00+00:00[UTC]", "-271821-04-20T00:00:00.000Z", "UTC"],
  ])("should read the expanded year of %s", (input, expected, zone) => {
    const instance = yuga(input);

    expect(instance.toISOString()).toBe(expected);
    expect(instance.timeZoneId).toBe(zone);
  });

  it.each([
    "-000000-01-01T00:00:00+00:00[UTC]",
    "-000000-01-01T00:00:00[u-ca=iso8601]",
    "+010000-01-01T00:00:00+00:00[UTC][u-ca=hebrew]",
    "+010000-07-01T12:00:00+09:00[America/New_York]",
    "+275760-09-13T00:00:00.001+00:00[UTC]",
    "-271821-04-19T23:59:59.999+00:00[UTC]",
  ])("should keep the expanded year of %s invalid", (input) => {
    expect(yuga(input).isValid()).toBe(false);
  });

  it.each(
    [-1, 0, 9999, 10_000].flatMap((year) =>
      ["UTC", "America/New_York"].map((zone) => [year, zone] as const)
    )
  )("should read toTemporal().toString() of the year %i in %s back", (year, zone) => {
    const epoch = Temporal.ZonedDateTime.from({
      year,
      month: 7,
      day: 15,
      hour: 12,
      timeZone: zone,
    }).epochMilliseconds;
    const parsed = yuga(yuga.tz(epoch, zone).toTemporal()!.toString());

    expect(+parsed).toBe(epoch);
    expect(parsed.timeZoneId).toBe(zone);
  });
});

describe("The year -000000", () => {
  it.each([
    "-000000-01-01T10:20:30,5",
    "-0000000101T1020",
    "-000000-01-01T10:20+01",
    "-000000-01-01T10:20:30+01:00[Europe/Paris]",
    "-000000-01-01[Europe/Paris]",
    "-000000-W01-1",
    "-000000-001",
  ])("is invalid in %s", (form) => {
    expect(yuga(form).isValid()).toBe(false);
    expect(yuga.utc(form).isValid()).toBe(false);
  });

  it("is not +000000", () => {
    expect(yuga.utc("+000000-01-01T10:20+00").toISOString()).toBe("0000-01-01T10:20:00.000Z");
  });
});
