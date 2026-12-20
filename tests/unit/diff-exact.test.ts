// NOTE: `diff(…, { exact: true })` in days, weeks, months, quarters and years against Temporal's
// `until(…).total({ unit, relativeTo })`, the oracle: random pairs of epochs anywhere in the range,
// pairs a few days or months apart, DST days, month ends, and the ends of the range.
import { chronology } from "@/extension/chronology/index.js";
import { yuga } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";

beforeAll(() => {
  yuga.extend(chronology);
});

const units = ["day", "week", "month", "quarter", "year"] as const;

/**
 * Temporal's total, `NaN` where it throws a `RangeError` (a bound past the range), and `null` where
 * the engine fails with a plain internal error instead (V8's temporal_rs on a `total` from a
 * zoned relative start to an end on a repeated wall time, such as 1971-01-28 to 2017-10-29T02:00
 * in Africa/Casablanca): no oracle there.
 */
const oracle = (a: number, b: number, zone: string, unit: (typeof units)[number]) => {
  const start = Temporal.Instant.fromEpochMilliseconds(b).toZonedDateTimeISO(zone);
  const end = Temporal.Instant.fromEpochMilliseconds(a).toZonedDateTimeISO(zone);

  try {
    return (
      start.until(end).total({ unit: unit === "quarter" ? "month" : unit, relativeTo: start }) /
      (unit === "quarter" ? 3 : 1)
    );
  } catch (error) {
    return error instanceof RangeError ? NaN : null;
  }
};

/**
 * The zones of the properties: the system's (`undefined`, `Temporal.Now.timeZoneId()`), UTC, and
 * DST zones with odd transitions: Lord Howe's 30 minutes, the day Apia skipped, Dublin's negative
 * DST.
 */
const zones = [
  undefined,
  "UTC",
  "America/New_York",
  "Australia/Lord_Howe",
  "Pacific/Apia",
  "Europe/Dublin",
  "America/Sao_Paulo",
  "Pacific/Chatham",
  "Africa/Casablanca",
];
const zone = fc.oneof(fc.constantFrom(...zones), arb.zone);

/**
 * A pair of epochs: anywhere, close (hours to months apart, on DST days and month ends), and at the
 * ends of the range.
 */
const pair = fc.oneof(
  fc.tuple(
    fc.integer({ min: -8.64e15, max: 8.64e15 }),
    fc.integer({ min: -8.64e15, max: 8.64e15 })
  ),
  fc.tuple(arb.epoch(), arb.epoch()),
  fc
    .tuple(
      arb.epoch({ edges: false }),
      fc.oneof(
        fc.integer({ min: -864e5 * 3, max: 864e5 * 3 }),
        fc.integer({ min: -864e5 * 400, max: 864e5 * 400 }),
        fc.constantFrom(0, 1, -1, 36e5, -36e5, 864e5, -864e5, 6048e5, -6048e5)
      )
    )
    .map(([a, delta]) => [a, a + delta] as [number, number]),
  fc
    .tuple(arb.edge, fc.integer({ min: -864e5 * 800, max: 864e5 * 800 }))
    .map(
      ([edge, delta]) =>
        [edge, Math.max(-8.64e15, Math.min(8.64e15, edge - delta))] as [number, number]
    )
);

describe("diff(…, { exact: true })", () => {
  test.prop([pair, zone, fc.constantFrom(...units)], { numRuns: 3000 })(
    "should be Temporal's total, to the last bit",
    ([a, b], id, unit) => {
      const of = (epoch: number) => (id ? yuga.tz(epoch, id) : yuga(epoch));
      const total = oracle(a, b, id ?? Temporal.Now.timeZoneId(), unit);

      if (total === null) return;

      expect(of(a).diff(of(b), unit, { exact: true, float: true })).toBe(total + 0);
      expect(of(a).diff(of(b), unit, { exact: true })).toBe(Math.trunc(total) + 0);
    }
  );

  it("should count DST days and month ends the same as Temporal", () => {
    const cases: [string, string, string][] = [
      ["2024-03-10T12:00", "2024-03-09T12:00", "America/New_York"],
      ["2024-03-11T01:30", "2024-03-10T01:30", "America/New_York"],
      ["2024-11-03T01:30", "2024-11-02T01:30", "America/New_York"],
      ["2024-11-04T00:30", "2024-11-03T01:30", "America/New_York"],
      ["2024-03-31T23:00", "2024-01-31T23:00", "Europe/Dublin"],
      ["2011-12-31T12:00", "2011-12-29T12:00", "Pacific/Apia"],
      ["2024-04-07T01:45", "2024-04-06T01:45", "Australia/Lord_Howe"],
      ["2024-02-29T00:00", "2023-02-28T00:00", "UTC"],
      ["2023-02-28T00:00", "2024-02-29T00:00", "UTC"],
    ];

    for (const [a, b, timeZone] of cases)
      for (const unit of units) {
        const epoch = (text: string) =>
          Temporal.PlainDateTime.from(text).toZonedDateTime(timeZone).epochMilliseconds;

        expect([
          a,
          b,
          unit,
          yuga
            .tz(epoch(a), timeZone)
            .diff(yuga.tz(epoch(b), timeZone), unit, { exact: true, float: true }),
        ]).toEqual([a, b, unit, oracle(epoch(a), epoch(b), timeZone, unit)]);
      }
  });

  test.prop(
    [pair, zone, fc.constantFrom(...units), fc.constantFrom("persian", "hebrew", "chinese")],
    {
      numRuns: 300,
    }
  )("should count ISO units for an instance in another calendar", ([a, b], id, unit, calendar) => {
    const of = (epoch: number) => (id ? yuga.tz(epoch, id) : yuga(epoch)).chronology(calendar);

    const total = oracle(a, b, id ?? Temporal.Now.timeZoneId(), unit);

    if (total === null) return;

    expect(of(a).diff(of(b), unit, { exact: true, float: true })).toBe(total + 0);
  });

  it("should measure a day over the day after when a day back is in a day the zone skips (#282)", () => {
    const apia = "Pacific/Apia";
    const a = yuga(1325239200000).tz(apia); // 2011-12-31T00:00:00+14:00, after the skipped 12-30
    const at = (ms: number) => yuga(1325239200000 + ms).tz(apia);

    expect(a.diff(at(1), "d", { exact: true })).toBe(0);
    expect(a.diff(at(1), "d", { exact: true, float: true })).toBe(-1.1574074074074074e-8);
    expect(a.diff(at(36e5), "d", { exact: true })).toBe(0);
    expect(a.diff(at(36e5), "d", { exact: true, float: true })).toBe(-0.041666666666666664);
  });

  it("should not jump by a day around the day Apia skipped (#282)", () => {
    const apia = "Pacific/Apia";
    const a = yuga(1325239200000).tz(apia);
    let last = 0;

    for (const k of [1, 2, 1000, 36e5, 432e5, 864e5 - 1, 864e5, 864e5 + 1, 9e7]) {
      const value = a.diff(yuga(1325239200000 + k).tz(apia), "d", { exact: true, float: true });

      expect(Math.abs(value)).toBeGreaterThanOrEqual(last);
      expect(Math.abs(value) - last).toBeLessThan(1);
      last = Math.abs(value);
    }
  });

  it("should divide by a 24-hour day across a skipped wall time (#283)", () => {
    const a = yuga(1710054000000).tz("America/New_York"); // 2024-03-10T03:00 EDT
    const b = a.add(94608000007);

    expect(a.diff(b, "d", { exact: true, float: true })).toBe(-1095.0000000810185);
    expect(a.diff(b, "d", { exact: true })).toBe(-1095);
  });

  it("should answer without Temporal (#297)", () => {
    const spy = vi.spyOn(Temporal.ZonedDateTime.prototype, "until");

    try {
      const a = yuga("2024-01-15T10:00:00").tz("America/New_York");
      const b = yuga("2024-03-20T08:00:00").tz("America/New_York");

      for (const unit of ["d", "w", "M", "y"] as const) {
        a.diff(b, unit, { exact: true });
        b.diff(a, unit, { exact: true });
      }

      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
