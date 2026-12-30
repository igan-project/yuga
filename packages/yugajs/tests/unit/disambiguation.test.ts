// cspell:ignore Kwajalein Sitka Kiritimati Pago
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { periods } from "@/addons/periods/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { disambiguation, type Disambiguation } from "@/addons/disambiguation/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { iso } from "@/addons/iso/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";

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

  it.each(["2026-11-01T01:30:00.123456789", "2026-05-01 01:30", "2026-03-08T02:30"])(
    "should read the wall clock %s as Temporal does",
    (text) => {
      for (const mode of MODES)
        expect(result(yuga(text, { zone: NY, disambiguation: mode }))).toBe(
          oracle(text.replace(" ", "T"), NY, mode)
        );
    }
  );

  it.each([
    ["2026-11-01T01:30:00-05:00", NY],
    ["2026-11-01T06:30:00Z", NY],
    ["2026-11-01T01:30:00-05:00[America/New_York]", undefined],
    ["+275760-09-13T00:00:00", "UTC"],
    ["2026-11-01 01:30", "+05:30"],
  ])("should read %s, which has one moment, as without a choice", (text, zone) => {
    const plain = result(yuga(text, { zone }));

    for (const mode of MODES)
      expect(result(yuga(text, { zone, disambiguation: mode }))).toBe(plain);
  });

  it.each([
    ["2026-11-01T01:30[America/New_York]", undefined, "repeated-time"],
    ["2026-03-08T02:30:00[America/New_York]", "Asia/Tokyo", "skipped-time"],
  ])("should read %s in the zone of its annotation", (text, zone, reason) => {
    for (const choice of ["compatible", "earlier", "later"] as const)
      expect(result(yuga(text, { zone, disambiguation: choice }))).toBe(
        Temporal.ZonedDateTime.from(text, { disambiguation: choice }).epochMilliseconds
      );

    expect(result(yuga(text, { zone, disambiguation: "reject" }))).toBe(reason);
  });

  it("should leave what has no wall clock as it is", () => {
    const moment = Date.parse("2026-11-01T06:30:00Z");

    for (const parsable of [moment, new Date(moment), yuga(moment), null, "nope"])
      expect(result(yuga(parsable, { zone: NY, disambiguation: "reject" }))).toBe(
        result(yuga(parsable, { zone: NY }))
      );

    // NOTE: `undefined` is now, at another millisecond each time.
    expect(yuga(undefined, { zone: NY, disambiguation: "reject" }).isValid()).toBe(true);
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

  describe("with a time without its date", () => {
    afterEach(() => vi.useRealTimers());

    const all = core.with(disambiguation, customParseFormat, inputs);

    it.each([
      ["2026-10-04T15:00:00Z", "Australia/Sydney", 2, "2026-10-05"],
      ["2026-10-03T13:59:59Z", "Australia/Sydney", 2, "2026-10-03"],
      ["2026-10-03T14:00:00Z", "Australia/Sydney", 2, "2026-10-04"],
      ["2026-04-04T13:30:00Z", "Australia/Sydney", 2, "2026-04-05"],
      ["2026-11-02T01:00:00Z", NY, 1, "2026-11-01"],
      ["2026-03-09T01:00:00Z", NY, 2, "2026-03-08"],
      ["2026-09-26T13:30:00Z", "Pacific/Chatham", 3, "2026-09-27"],
      ["2026-09-26T09:00:00Z", "Pacific/Kiritimati", 2, "2026-09-26"],
      ["2026-05-01T23:30:00Z", "Pacific/Pago_Pago", 2, "2026-05-01"],
    ])("at %s in %s should be today's there", (now, zone, hour, date) => {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });

      const wall = `${date}T0${hour}:30`;
      const time = `0${hour}:30`;

      for (const mode of MODES) {
        const options = { zone, disambiguation: mode };

        for (const read of [
          all(<never>{ hour, minute: 30 }, options),
          all(time, { ...options, format: "HH:mm" }),
          all(time, { ...options, format: "HH:mm", strict: true }),
        ]) {
          const expected = oracle(wall, zone, mode);
          const skipped = oracle(wall, zone, "reject") === "skipped-time";

          // NOTE: Without a choice a strict format refuses a skipped time.
          expect([mode, result(read)]).toEqual([mode, expected]);
          expect(
            skipped ||
              result(read) === all(time, { zone, format: "HH:mm" }).valueOf() ||
              mode !== "compatible"
          ).toBe(true);
        }
      }
    });
  });

  it("should apply to annotated week dates and rewritten text", () => {
    const all = core.with(disambiguation, iso, preParsePostFormat, locales);
    const later = Date.parse("2026-11-01T06:30:00Z");

    for (const text of ["2026-W44-7T01:30[America/New_York]", "2026-305T01:30[America/New_York]"]) {
      expect(result(all(text, { disambiguation: "later" }))).toBe(later);
      expect(result(all(text, { zone: "Asia/Tokyo", disambiguation: "reject" }))).toBe(
        "repeated-time"
      );
    }

    all.define({
      locales: { "x-digits": <never>{ preparse: (text: string) => text.replaceAll("!", "1") } },
    });

    expect(
      result(
        all("2026-!!-0! 0!:30[America/New_York]", { locale: "x-digits", disambiguation: "reject" })
      )
    ).toBe("repeated-time");
    expect(
      result(all("2026-!!-0! 0!:30", { locale: "x-digits", zone: NY, disambiguation: "later" }))
    ).toBe(later);
  });

  it.each([
    "Nov 1, 2026 01:30",
    "Sun, 01 Nov 2026 01:30:00",
    "Mar 8, 2026 02:30",
    "Mar 8, 2026 03:30",
    "May 1, 2026 01:30",
    "Nov 1, 2026 01:30 EST",
    "Nov 1, 2026 01:30 -0400",
    "Nov 1, 2026 01:30 GMT-4",
    "Nov 1, 2026 01:30 Z",
  ])("should apply to %s, which only `Date` reads, in the system's zone", (text) => {
    const zone = yuga.tz.guess();
    const all = core.with(disambiguation, rfc2822, lenientParse);
    const own = /EST|-0400|GMT|Z$/.test(text);
    // NOTE: Not for text with its own offset: WebKit's `Date` refuses a second one.
    const wall = own ? "" : new Date(`${text} UTC`).toISOString().slice(0, -1);

    for (const read of [all])
      for (const mode of MODES)
        expect([mode, result(read(text, { zone: NY, disambiguation: mode }))]).toEqual([
          mode,
          own || mode === "compatible"
            ? result(read(text, { zone: NY }))
            : oracle(wall, zone, mode),
        ]);
  });

  it("should apply a choice to a strict format on a skipped time", () => {
    const all = core.with(disambiguation, customParseFormat);
    const options = { zone: NY, format: "YYYY-MM-DD HH:mm", strict: true } as const;

    for (const mode of MODES)
      expect(result(all("2026-03-08 02:30", { ...options, disambiguation: mode }))).toBe(
        oracle("2026-03-08T02:30", NY, mode)
      );

    expect(result(all("2026-03-08 02:30", options))).toBe("unreadable");
    expect(result(all("2026-02-30 02:30", { ...options, disambiguation: "later" }))).toBe(
      "unreadable"
    );
  });

  it("should keep the reason in a factory without it", () => {
    const rejected = yuga("2026-11-01 01:30", { zone: NY, disambiguation: "reject" });

    expect(result(core(<never>rejected))).toBe("repeated-time");
    expect(result(core.with(iso)(<never>rejected))).toBe("repeated-time");
  });

  it("should refuse a time of periods too", () => {
    const all = core.with(disambiguation, periods);
    const plain = Temporal.PlainDateTime.from("2026-11-01T01:30");

    expect(
      result(all.with(inputs).periods(plain, {}, { zone: NY, disambiguation: "reject" }))
    ).toBe("repeated-time");
  });

  it("should keep a plain date time at the end of the range valid", () => {
    const all = core.with(disambiguation, inputs);
    const plain = Temporal.PlainDateTime.from("+275760-09-13T01:00");

    expect(all(plain, { zone: "Europe/Paris", disambiguation: "later" }).isValid()).toBe(true);
  });

  it("should not throw for an unknown zone in an annotation", () => {
    expect(result(yuga("2026-11-01T01:30[No/Zone]", { zone: NY, disambiguation: "reject" }))).toBe(
      result(yuga("2026-11-01T01:30[No/Zone]", { zone: NY }))
    );
  });
});
