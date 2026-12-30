// cspell:ignore Kwajalein Sitka
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { disambiguation, type Disambiguation } from "@/addons/disambiguation/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { iso } from "@/addons/iso/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { describe, expect, it } from "vitest";

const yuga = core.with(disambiguation);
const MODES = ["compatible", "earlier", "later", "reject"] as const;
const NY = "America/New_York";

/**
 * What Temporal gives for a wall clock: the epoch, or the reason `"reject"` has.
 */
const oracle = (wall: string, zone: string, mode: Disambiguation): number | string => {
  const plain = Temporal.PlainDateTime.from(wall);
  const at = (choice: Disambiguation) =>
    plain.toZonedDateTime(zone, { disambiguation: choice }).epochMilliseconds;

  if (mode !== "reject") return at(mode);

  try {
    return at(mode);
  } catch {
    const moved = plain.toZonedDateTime(zone, { disambiguation: "earlier" });

    return moved.toPlainDateTime().equals(plain) ? "repeated-time" : "skipped-time";
  }
};

/**
 * The epoch of a date, or why it's invalid.
 */
const result = (value: yugaType.Yuga.Unchecked): number | string =>
  value.isValid() ? value.valueOf() : value.reason;

/**
 * The wall clocks around each transition of a zone: around both ends of the time it skips or
 * repeats, and inside it.
 */
const wallsAround = (zone: string, from: string, to: string): string[] => {
  const walls: string[] = [];
  const end = Temporal.Instant.from(to).epochMilliseconds;
  let at = Temporal.Instant.from(from).toZonedDateTimeISO(zone);

  for (;;) {
    const next = at.getTimeZoneTransition("next");

    if (!next || next.epochMilliseconds > end) return walls;

    const before = next.subtract({ nanoseconds: 1_000_000 }).offsetNanoseconds / 1e6;
    const after = next.offsetNanoseconds / 1e6;
    const gap = Math.abs(after - before);
    const start = next.epochMilliseconds + Math.min(before, after);

    for (const shift of [-1000, 0, gap / 2, gap - 1000, gap])
      walls.push(new Date(start + shift).toISOString().slice(0, -1));

    at = next;
  }
};

let checked = 0;

const check = (zone: string, from: string, to: string) => {
  const failures: string[] = [];
  const walls = wallsAround(zone, from, to);

  checked += walls.length;

  for (const wall of walls)
    for (const mode of MODES) {
      const expected = oracle(wall, zone, mode);
      const actual = result(yuga(wall, { zone, disambiguation: mode }));

      if (actual !== expected) failures.push(`${wall} ${zone} ${mode}: ${actual} != ${expected}`);
    }

  return failures;
};

describe("disambiguation", () => {
  it("should be Temporal's at every transition of every zone", { timeout: 120_000 }, () => {
    const failures = Intl.supportedValuesOf("timeZone").flatMap((zone) =>
      check(zone, "1970-01-01T00:00:00Z", "2030-01-01T00:00:00Z")
    );

    expect(failures.slice(0, 10)).toEqual([]);
    // NOTE: Five wall clocks a transition, thousands of them.
    expect(checked).toBeGreaterThan(50_000);
  });

  it("should be Temporal's for skipped days, seconds in offsets and double changes", () => {
    const failures = [
      "Pacific/Apia",
      "Pacific/Kwajalein",
      "Africa/Monrovia",
      "America/Sitka",
      "Europe/Dublin",
      "America/Caracas",
      "Europe/Riga",
    ].flatMap((zone) => check(zone, "1800-01-01T00:00:00Z", "2040-01-01T00:00:00Z"));

    expect(failures.slice(0, 10)).toEqual([]);
  });

  it("should offer both times that happen twice", () => {
    const zone = NY;
    const text = "2026-11-01 01:30";

    expect(result(yuga(text, { zone, disambiguation: "reject" }))).toBe("repeated-time");
    expect(result(yuga(text, { zone, disambiguation: "earlier" }))).toBe(
      Date.parse("2026-11-01T05:30:00Z")
    );
    expect(result(yuga(text, { zone, disambiguation: "later" }))).toBe(
      Date.parse("2026-11-01T06:30:00Z")
    );
    expect(yuga(text, { zone }).valueOf()).toBe(Date.parse("2026-11-01T05:30:00Z"));
  });

  it("should keep the reason of a rejected time", () => {
    const skipped = yuga("2026-03-08 02:30", { zone: NY, disambiguation: "reject" });

    expect(result(skipped)).toBe("skipped-time");
    expect(skipped.isValid()).toBe(false);
    // NOTE: A method of an invalid date keeps its reason.
    expect(result((<yugaType.Yuga>(<object>skipped)).add(1, "day"))).toBe("skipped-time");
  });

  it.each([
    ["2026-11-01T01:30:00.123456789", NY],
    ["2026-11-01 01:30[America/New_York]", undefined],
    ["2026-03-08T02:30:00[America/New_York]", "Asia/Tokyo"],
    ["2026-05-01 01:30", NY],
    ["2026-11-01T01:30:00-05:00", NY],
    ["2026-11-01T06:30:00Z", NY],
    ["2026-11-01T01:30:00-05:00[America/New_York]", undefined],
    ["+275760-09-13T00:00:00", "UTC"],
    ["2026-11-01 01:30", "+05:30"],
  ])("should read %s as Temporal or as before", (text, zone) => {
    const plain = yuga(text, { zone }).or(null)!;

    for (const mode of MODES) {
      const read = yuga(text, { zone, disambiguation: mode });
      let expected: number | string = plain.valueOf();

      // NOTE: Temporal reads text with an annotation, `disambiguation` included.
      if (text.endsWith("]")) {
        try {
          expected = Temporal.ZonedDateTime.from(text, {
            disambiguation: mode,
          }).epochMilliseconds;
        } catch {
          expected = result(read);
          expect(["skipped-time", "repeated-time"]).toContain(expected);
        }
      } else if (/Z|[+-]\d\d:\d\d$/.test(text) || zone !== NY) {
        expected = plain.valueOf();
      } else expected = oracle(text.replace(" ", "T"), NY, mode);

      expect(result(read), mode).toBe(expected);

      if (read.isValid()) expect(read.toISOString()).toContain("T");
    }
  });

  it("should leave what has no wall clock as it is", () => {
    const moment = Date.parse("2026-11-01T06:30:00Z");

    for (const parsable of [moment, new Date(moment), yuga(moment), undefined, null, "nope"]) {
      const plain = yuga(parsable, { zone: NY });
      const read = yuga(parsable, { zone: NY, disambiguation: "reject" });

      // NOTE: `undefined` is now, at another millisecond.
      if (parsable === undefined) expect(read.isValid()).toBe(true);
      else expect(result(read)).toBe(result(plain));
    }
  });

  it("should keep the reasons core has", () => {
    expect(result(yuga("nope", { disambiguation: "reject" }))).toBe("unreadable");
    expect(result(yuga("2026-03-08", { zone: "No/Zone", disambiguation: "later" }))).toBe(
      "unknown-zone"
    );
  });

  it("should use the system's time zone, and UTC has no skipped times", () => {
    const system = yuga.tz.guess();

    for (const mode of MODES) {
      expect(result(yuga("2026-03-08 02:30", { disambiguation: mode }))).toBe(
        oracle("2026-03-08T02:30", system, mode)
      );
      expect(result(yuga("2026-03-08 02:30", { utc: true, disambiguation: mode }))).toBe(
        Date.parse("2026-03-08T02:30Z")
      );
    }
  });

  it("should work with formats, arrays, objects and ISO week dates", () => {
    const all = core.with(disambiguation, customParseFormat, inputs, iso, locales);
    const options = { zone: NY, disambiguation: "later" } as const;
    const later = Date.parse("2026-11-01T06:30:00Z");

    for (const read of [
      all("01/11/2026 01:30", { ...options, format: "DD/MM/YYYY HH:mm" }),
      all("01/11/2026 01:30", { ...options, format: "DD/MM/YYYY HH:mm", strict: true }),
      all(<never>[2026, 11, 1, 1, 30], options),
      all(<never>{ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, options),
      all(<never>Temporal.PlainDateTime.from("2026-11-01T01:30"), options),
      all("2026-W44-7T01:30", options),
    ])
      expect(result(read)).toBe(later);

    expect(all(<never>[], { disambiguation: "reject" }).isValid()).toBe(true);
    expect(
      all("2026-03-08 02:30", {
        ...options,
        format: "YYYY-MM-DD HH:mm",
        strict: true,
        disambiguation: "reject",
      }).isValid()
    ).toBe(false);
  });

  it("should ignore a choice that isn't one", () => {
    expect(yuga("2026-11-01 01:30", { zone: NY, disambiguation: <never>"last" }).valueOf()).toBe(
      Date.parse("2026-11-01T05:30:00Z")
    );
  });

  it("should leave factories without it as they were", () => {
    expect(core("2026-11-01 01:30", <never>{ zone: NY, disambiguation: "later" }).valueOf()).toBe(
      Date.parse("2026-11-01T05:30:00Z")
    );
  });
});
