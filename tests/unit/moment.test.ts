import { yuga } from "@/index.js";
import moment from "moment";
import { describe, expect, it } from "vitest";
import { useSystemZone } from "./helpers.js";

/**
 * Compares yuga against Moment where yuga follows Moment or goes beyond Day.js core (quarters, ISO
 * weeks, cross-zone diffs, years 0-99, invalid diffs), both in the system's time zone (`TZ`, any
 * one, see `vitest.config.ts`). moment-timezone isn't installed, so other zones are fixed offsets
 * (`moment.parseZone` against a Temporal `"+09:00"` time zone).
 */

// NOTE: Moment's `UnitOfTime` types don't include every spelling its runtime accepts.
const loose = (unit: string) => unit as moment.unitOfTime.All & moment.unitOfTime.Diff;

const values = [
  "2024-01-31 10:20:30.040",
  "2024-02-29 23:59:59.999",
  "2024-03-31 00:00",
  "2024-05-15 00:00",
  "2024-08-31 12:00",
  "2024-11-30 18:45",
  "2023-12-31 12:00",
  // NOTE: DST in New York (the default time zone, see `vitest.config.ts`), 02:00-03:00 is skipped on
  // 2024-03-10 and 01:00-02:00 repeats on 2024-11-03.
  "2024-03-09 02:30",
  "2024-03-10 01:30",
  "2024-03-10 12:00",
  "2024-11-03 01:30",
  "2024-11-03 12:00",
  "1969-12-31 23:59:59.500",
];

/**
 * An instance and a Moment in the fixed offset of an ISO string (e.g. "+09:00").
 */
const fixed = (iso: string) =>
  [yuga(Temporal.ZonedDateTime.from(`${iso}[${iso.slice(-6)}]`)), moment.parseZone(iso)] as const;

describe("Moment parity", () => {
  describe("add & subtract quarters", () => {
    const amounts = [1, -1, 0, 2, -3, 4, 7, -9];

    it.each(values)("should add quarters to %s", (value) => {
      for (const unit of ["Q", "quarter", "quarters"]) {
        for (const amount of amounts) {
          expect(+yuga(value).add(amount, unit as yuga.Unit)).toBe(
            +moment(value).add(amount, loose(unit))
          );
          expect(+yuga(value).subtract(amount, unit as yuga.Unit)).toBe(
            +moment(value).subtract(amount, loose(unit))
          );
        }
      }
    });

    it("should read lowercase q as a quarter (Moment ignores it)", () => {
      // NOTE: Intentional deviation. Moment has no lowercase "q" alias, so `1.add("q")` adds
      // nothing, and Day.js core adds 1 ms. yuga reads it as a quarter.
      expect(+moment("2024-05-15").add(1, loose("q"))).toBe(+moment("2024-05-15"));
      expect(+yuga("2024-05-15").add(1, "q")).toBe(+moment("2024-05-15").add(1, "Q"));
      expect(yuga("2024-05-15").add(1, "q").valueOf()).toBe(
        Temporal.PlainDate.from("2024-08-15").toZonedDateTime(Temporal.Now.timeZoneId())
          .epochMilliseconds
      );
    });

    it("should truncate fractional quarters (Moment rounds them)", () => {
      // NOTE: Deviation, 1.5 quarters is 4.5 months, yuga truncates it to 4 the same as Day.js
      // truncates fractional months, Moment rounds it to 5.
      expect(yuga("2024-05-15").add(1.5, "Q").month()).toBe(8);
      expect(moment("2024-05-15").add(1.5, "Q").month()).toBe(9);
    });
  });

  describe("startOf & endOf", () => {
    const units = ["Q", "quarter", "quarters", "isoWeek"];

    it.each(values)("should get the start and end of quarters and ISO weeks of %s", (value) => {
      for (const unit of units) {
        expect(+yuga(value).startOf(unit as yuga.Unit)).toBe(+moment(value).startOf(loose(unit)));
        expect(+yuga(value).endOf(unit as yuga.Unit)).toBe(+moment(value).endOf(loose(unit)));
      }
    });

    it("should get the start and end of lowercase q (Moment ignores it)", () => {
      // NOTE: Intentional deviation, Moment's `("q").startOf()` returns the instance as is.
      const value = "2024-05-15 10:20";

      expect(+moment(value).startOf(loose("q"))).toBe(+moment(value));
      expect(+yuga(value).startOf("q")).toBe(+moment(value).startOf("Q"));
      expect(+yuga(value).endOf("q")).toBe(+moment(value).endOf("Q"));
    });

    it("should keep the offset of the repeated hour, the same as Moment", () => {
      useSystemZone("America/New_York");
      // NOTE: Moment (since 2.25) truncates the epoch by the unit's size in the current offset, so
      // the second 01:30 of a fall back (EST) starts its hour at the second 01:00, the same as
      // yuga. Day.js rebuilds the wall clock and moves to the first one (EDT).
      for (const iso of ["2024-11-03T05:30:20.500Z", "2024-11-03T06:30:20.500Z"]) {
        const instance = yuga(iso);
        const expected = moment(iso);

        expect(instance.hour()).toBe(expected.hour());
        for (const unit of ["h", "m", "s", "d"] as const) {
          expect(+instance.startOf(unit)).toBe(+expected.clone().startOf(unit));
          expect(+instance.endOf(unit)).toBe(+expected.clone().endOf(unit));
        }
      }
      expect(moment("2024-11-03T06:30:20.500Z").startOf("h").toISOString()).toBe(
        "2024-11-03T06:00:00.000Z"
      );
    });
  });

  describe("diff", () => {
    const pairs: [string, string][] = [
      ["2024-05-15", "2024-01-31"],
      ["2024-03-31", "2024-02-29"],
      ["2024-02-29", "2024-01-31"],
      ["2025-02-28", "2024-02-29"],
      ["2024-03-01", "2023-01-31"],
      ["2024-12-31 23:59:59.999", "2024-01-01"],
      ["2023-03-31 12:00", "2023-02-28 13:00"],
      ["2024-04-10 12:00", "2024-03-10 00:00"],
      ["2024-11-03 01:30", "2024-10-03 01:30"],
      ["2000-01-01", "1900-01-01"],
      ["1969-12-31 23:59:59.500", "1970-01-01"],
    ];

    it.each(pairs)("should diff %s and %s in months, quarters and years", (a, b) => {
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        for (const unit of ["M", "months", "Q", "quarters", "y", "years"]) {
          expect(yuga(x).diff(y, unit as yuga.Unit, true)).toBe(
            moment(x).diff(y, loose(unit), true)
          );
          expect(yuga(x).diff(y, unit as yuga.Unit)).toBe(moment(x).diff(y, loose(unit)));
        }
      }
    });

    it("should diff lowercase q as quarters (Moment and Day.js diff milliseconds)", () => {
      // NOTE: Intentional deviation, neither library has a lowercase "q" alias.
      const [a, b] = ["2024-05-15", "2024-01-31"];

      expect(moment(a).diff(b, loose("q"))).toBe(+moment(a) - +moment(b));
      expect(yuga(a).diff(b, "q", true)).toBe(moment(a).diff(b, "Q", true));
      expect(yuga(a).diff(b, "q")).toBe(1);
    });

    // NOTE: Jan 31 22:00 in New York is Feb 1 12:00 in a +09:00 zone.
    it.each([
      ["2024-03-01T12:00:00+09:00", "2024-01-31 22:00"],
      ["2024-02-29T10:00:00+09:00", "2024-01-31 12:00"],
      ["2024-03-10T12:00:00+09:00", "2024-03-09 12:00"],
      ["2024-11-03T12:00:00-03:00", "2024-11-02 12:00"],
      ["2024-01-01T00:00:00+14:00", "2024-12-31 23:00"],
    ])("should diff %s and %s in the instance's time zone", (iso, local) => {
      const [instance, expected] = fixed(iso);

      expect(instance.utcOffset()).toBe(expected.utcOffset());
      for (const unit of ["ms", "s", "m", "h", "d", "w", "M", "Q", "y"] as const) {
        expect(instance.diff(local, unit, true)).toBe(expected.diff(moment(local), unit, true));
        expect(instance.diff(local, unit)).toBe(expected.diff(moment(local), unit));
        expect(yuga(local).diff(instance, unit, true)).toBe(
          moment(local).diff(expected, unit, true)
        );
      }
    });

    it("should be NaN for every unit when invalid, the same as Moment", () => {
      // NOTE: Day.js gives `0` for months, quarters and years of invalid dates.
      for (const unit of ["ms", "s", "m", "h", "d", "w", "M", "Q", "y"] as const) {
        expect(yuga(null).diff("2024-01-01", unit)).toBeNaN();
        expect(moment.invalid().diff(moment("2024-01-01"), unit)).toBeNaN();
        expect(yuga("2024-01-01").diff("nope", unit, true)).toBeNaN();
        expect(moment("2024-01-01").diff(moment.invalid(), unit, true)).toBeNaN();
      }
    });
  });

  describe("Years 0-99", () => {
    // NOTE: Intentional deviation from Day.js (which reads them as 1900-1999), the same as Moment.
    const early = ["0050-01-31", "0000-03-01 12:00", "0099-12-31 23:59:59.999", "0004-02-29"];

    it.each(early)("should keep %s as written", (value) => {
      const instance = yuga(value);
      const expected = moment(value);

      expect(instance.year()).toBe(expected.year());
      expect(+instance).toBe(+expected);
      for (const unit of ["M", "Q", "y", "d", "h"] as const) {
        expect(+instance.add(1, unit)).toBe(+expected.clone().add(1, unit));
        expect(+instance.subtract(13, unit)).toBe(+expected.clone().subtract(13, unit));
      }
      for (const unit of ["M", "Q", "y", "w", "isoWeek", "d"] as const) {
        expect(+instance.startOf(unit)).toBe(+expected.clone().startOf(unit));
        expect(+instance.endOf(unit)).toBe(+expected.clone().endOf(unit));
      }
      // NOTE: Most time zones' offset in these years is their local mean time (New York's is
      // -04:56:02). Moment truncates hours with the offset rounded to minutes (seconds off the wall
      // clock when the offset has some), yuga starts the hour on the wall clock's 00:00.
      const offset = Temporal.Instant.fromEpochMilliseconds(+instance).toZonedDateTimeISO(
        Temporal.Now.timeZoneId()
      ).offsetNanoseconds;

      expect(instance.startOf("h").minute()).toBe(0);
      expect(instance.startOf("h").second()).toBe(0);
      expect(expected.clone().startOf("h").second() !== 0).toBe(offset % 60e9 !== 0);
      for (const unit of ["d", "w", "M", "Q", "y"] as const) {
        expect(instance.diff("0100-06-15", unit, true)).toBe(
          expected.diff(moment("0100-06-15"), unit, true)
        );
      }
    });
  });
});
