import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { format } from "@/addons/format/index.js";
import { isBetween } from "@/addons/is-between/index.js";
import { yuga as base } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import { valid, read } from "../shared/valid.js";

const yuga = valid(base.with(bounds, format, isBetween));
const inCalendar = valid(yuga.with(chronology));

// NOTE: Zones and a time close to a clock change of each: 30 minutes (Lord Howe), 45 minutes
// (Chatham), over midnight (Havana, Santiago), offsets in seconds (Abidjan, Algiers) and a skipped day
// (Apia).
const changes = [
  ["UTC", "2024-05-15T00:00:00Z"],
  ["America/New_York", "2024-03-10T07:00:00Z"],
  ["America/New_York", "2024-11-03T06:00:00Z"],
  ["Australia/Lord_Howe", "2024-04-06T15:00:00Z"],
  ["Pacific/Chatham", "2024-09-28T14:00:00Z"],
  ["America/Havana", "2024-11-03T05:00:00Z"],
  ["America/Santiago", "2024-04-07T03:00:00Z"],
  ["Africa/Abidjan", "1912-01-01T00:16:08Z"],
  ["Africa/Algiers", "1891-03-15T23:47:48Z"],
  ["Pacific/Apia", "2011-12-30T10:00:00Z"],
] as const;

// NOTE: Nanoseconds since the epoch in a time zone, anywhere or within two days of a clock change.
const moments = fc
  .tuple(
    fc.constantFrom(...changes),
    fc.oneof(
      fc.bigInt({ min: -(3n * 10n ** 18n), max: 4n * 10n ** 18n }),
      fc.bigInt({ min: -(2n * 86_400n * 10n ** 9n), max: 2n * 86_400n * 10n ** 9n })
    )
  )
  .map(([[zone, change], offset]) => {
    const far = offset > 3n * 86_400n * 10n ** 9n || offset < -(3n * 86_400n * 10n ** 9n);
    const from = far ? 0n : BigInt(Date.parse(change)) * 1_000_000n;

    return new Temporal.ZonedDateTime(from + offset, zone);
  });

/**
 * The start of the next day, week, month, quarter or year in a calendar, by Temporal.
 */
const nextStart = (
  moment: Temporal.ZonedDateTime,
  unit: "day" | "week" | "month" | "quarter" | "year"
): Temporal.ZonedDateTime => {
  const date = moment.toPlainDate();
  const next =
    unit === "day"
      ? date.add({ days: 1 })
      : unit === "week"
        ? date.add({ days: 7 - (date.dayOfWeek % 7) })
        : unit === "month"
          ? date.with({ day: 1 }).add({ months: 1 })
          : unit === "year"
            ? date.with({ month: 1, day: 1 }).add({ years: 1 })
            : // NOTE: The fourth quarter has every month from the 10th, it ends with the year.
              date.month > 9
              ? date.with({ month: 1, day: 1 }).add({ years: 1 })
              : date
                  .with({ month: date.month - ((date.month - 1) % 3), day: 1 })
                  .add({ months: 3 });

  return next.toZonedDateTime(moment.timeZoneId);
};

const methods = [
  "startOf",
  "endOf",
  "isBefore",
  "isAfter",
  "isSame",
  "isSameOrBefore",
  "isSameOrAfter",
] as const;

describe("The bounds addon", () => {
  it("should be absent from a factory without it", () => {
    for (const method of methods) {
      expect(method in base("2024-05-15")).toBe(false);
      expect(method in yuga("2024-05-15")).toBe(true);
    }
  });

  it("should be installed by an addon that needs it, without a second install", () => {
    const factory = valid(base.with(isBetween, format));

    expect(factory("2024-05-15").startOf("month").format()).toBe(
      yuga("2024-05-15").startOf("month").format()
    );
    expect(factory("2024-05-15").isBetween("2024-05-01", "2024-06-01", "day")).toBe(true);
    expect(factory.with(bounds)("2024-05-15").isSame("2024-05-15", "day")).toBe(true);
  });

  it("should keep the time zone and the locale of the instance", () => {
    const start = yuga.tz("2024-05-15 10:20", "Asia/Tokyo").startOf("day");

    expect(start.format("YYYY-MM-DD HH:mm Z")).toBe("2024-05-15 00:00 +09:00");
    expect(yuga.utc("2024-05-15T10:20:30").endOf("month").toISOString()).toBe(
      "2024-05-31T23:59:59.999999999Z"
    );
  });

  it("should start the week by the locale unless the unit is isoWeek", () => {
    expect(yuga.utc("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-12");
    expect(yuga.utc("2024-05-15").startOf("isoWeek").format("YYYY-MM-DD")).toBe("2024-05-13");
  });

  it("should compare by unit, and an unknown unit never matches", () => {
    const at = yuga.utc("2024-05-15T10:20:30");

    expect(at.isSame("2024-05-15T23:00:00Z", "day")).toBe(true);
    expect(at.isBefore("2024-05-16T00:00:00Z", "day")).toBe(true);
    expect(at.isAfter("2024-05-14T23:59:59Z", "day")).toBe(true);
    expect(at.isAfter("2024-05-15T00:00:00Z", "day")).toBe(false);
    expect(at.isSameOrBefore("2024-05-15T00:00:00Z", "day")).toBe(true);
    expect(at.isSameOrAfter("2024-05-16T00:00:00Z", "day")).toBe(false);
    expect(at.isSame(at, <never>"fortnight")).toBe(false);
    expect(at.startOf(<never>"fortnight").isValid()).toBe(false);
  });
});

const exact = (date: { toTemporal: () => Temporal.ZonedDateTime | null }) =>
  date.toTemporal()!.epochNanoseconds;
const dateOf = (moment: Temporal.ZonedDateTime) =>
  read(
    inCalendar
      .tz(moment.epochMilliseconds, moment.timeZoneId)
      .add(Number(((moment.epochNanoseconds % 1_000_000n) + 1_000_000n) % 1_000_000n), "ns")
  );

describe("The end of a unit", () => {
  test.prop([moments], { numRuns: 300 })(
    "should be 1 ns before the next day, week, month, quarter and year, as Temporal's",
    (moment) => {
      const date = dateOf(moment);

      for (const unit of <const>["day", "week", "month", "quarter", "year"]) {
        // NOTE: Temporal gives the first of two midnights, an instant in the date repeated after it
        // (none of these zones) would be past the end.
        expect([unit, exact(date.endOf(unit))]).toEqual([
          unit,
          nextStart(moment, unit).epochNanoseconds - 1n,
        ]);
      }
    }
  );

  test.prop(
    [
      moments,
      fc.constantFrom("hebrew", "chinese", "islamic-umalqura", "japanese", "ethiopic", "persian"),
    ],
    { numRuns: 200 }
  )("should be 1 ns before the next one in another calendar", (moment, calendar) => {
    const date = dateOf(moment).chronology(calendar);
    const own = moment.withCalendar(calendar);

    for (const unit of <const>["day", "month", "quarter", "year"]) {
      expect([unit, exact(date.endOf(unit))]).toEqual([
        unit,
        nextStart(own, unit).epochNanoseconds - 1n,
      ]);
    }
  });

  test.prop([moments], { numRuns: 300 })(
    "should be 1 ns before a start of every unit",
    (moment) => {
      const date = dateOf(moment);

      for (const unit of <const>[
        "year",
        "quarter",
        "month",
        "week",
        "isoWeek",
        "day",
        "hour",
        "minute",
        "second",
        "millisecond",
        "microsecond",
      ]) {
        const end = date.endOf(unit);
        const next = end.add(1, "ns");

        expect([unit, exact(next.startOf(unit))]).toEqual([unit, exact(next)]);
        expect([unit, exact(end) >= exact(date), end.isSame(date, unit)]).toEqual([
          unit,
          true,
          true,
        ]);
        expect([unit, next.isAfter(date, unit)]).toEqual([unit, true]);
      }

      expect(exact(date.endOf("nanosecond"))).toBe(exact(date));
    }
  );

  it("should keep a time in the last millisecond of a day in the day", () => {
    const day = yuga.utc("2024-05-15T10:20:30");
    const late = yuga.utc("2024-05-15T23:59:59.999999999Z");

    expect(late.isBetween(day.startOf("day"), day.endOf("day"), undefined, "[]")).toBe(true);
    expect(day.endOf("day").format("HH:mm:ss.SSS")).toBe("23:59:59.999");
    expect(day.endOf("day").valueOf()).toBe(Date.UTC(2024, 4, 15, 23, 59, 59, 999));
    expect(day.endOf("day").toDate().toISOString()).toBe("2024-05-15T23:59:59.999Z");
    expect(day.endOf("microsecond").toISOString()).toBe("2024-05-15T10:20:30.000000999Z");
    expect(day.endOf("millisecond").toISOString()).toBe("2024-05-15T10:20:30.000999999Z");
  });

  it("should be invalid past the last moment", () => {
    const last = yuga.utc(8.64e15);

    expect(last.endOf("day").isValid()).toBe(false);
    expect(last.endOf("millisecond").isValid()).toBe(false);
    expect(last.endOf("nanosecond").valueOf()).toBe(8.64e15);
    expect(
      yuga
        .utc(8.64e15 - 1)
        .endOf("millisecond")
        .isValid()
    ).toBe(true);
    expect(yuga.utc(NaN).endOf("day").isValid()).toBe(false);
  });
});

describe("Reasons of bounds (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { bounds: addon } = await import("@/addons/bounds/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory("nope").startOf("day"), "unreadable"],
      [factory.tz("2024-01-01", "No/Zone").endOf("day"), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
