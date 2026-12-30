import { isToday } from "@/addons/is-today/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(isToday, locales));

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Nows in the system's time zone: around midnight and New York's DST days (2024-03-10 is 23 hours,
 * 2024-11-03 is 25).
 */
const nows = [
  "2024-05-15T00:00:00",
  "2024-05-15T00:00:00.001",
  "2024-05-15T12:00:00",
  "2024-05-15T23:59:59.999",
  "2024-05-16T00:00:00",
  "2024-12-31T23:59:59.999",
  "2024-03-10T00:30:00",
  "2024-03-10T03:30:00",
  "2024-03-10T23:59:59.999",
  "2024-03-09T23:59:59.999",
  "2024-03-11T00:00:00",
  "2024-11-03T00:30:00",
  "2024-11-03T01:30:00",
  "2024-11-03T23:59:59.999",
  "2024-11-02T23:59:59.999",
  "2024-11-04T00:00:00",
];

/**
 * A wall clock in the system's time zone, one a DST gap skips is read later (Temporal's
 * `"compatible"`, the same as `Date`).
 */
const zoned = (wall: string) =>
  Temporal.PlainDateTime.from(wall).toZonedDateTime(Temporal.Now.timeZoneId());

/**
 * Candidates around each day of the nows.
 */
const candidates = (now: string) => {
  const first = zoned(now).toPlainDate();

  return [-2, -1, 0, 1, 2].flatMap((days) =>
    ["00:00:00", "00:00:00.001", "01:30:00", "12:00:00", "23:59:59.999"].map((time) => {
      const day = first.add({ days }).toString();

      return `${day}T${time}`;
    })
  );
};

describe("isToday, isTomorrow, isYesterday", () => {
  it("should match the plain dates of Temporal in the system's time zone", () => {
    for (const now of nows) {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));

      for (const candidate of candidates(now)) {
        const ours = yuga(candidate);
        const today = zoned(now).toPlainDate();
        const date = zoned(candidate).toPlainDate();

        expect([now, candidate, ours.isToday()]).toEqual([now, candidate, date.equals(today)]);
        expect([now, candidate, ours.isTomorrow()]).toEqual([
          now,
          candidate,
          date.equals(today.add({ days: 1 })),
        ]);
        expect([now, candidate, ours.isYesterday()]).toEqual([
          now,
          candidate,
          date.equals(today.subtract({ days: 1 })),
        ]);
      }
    }
  });

  it("should compare in the instance's time zone", () => {
    // 2024-05-15 23:30 in New York is already 05-16 12:30 in Tokyo.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-05-15T23:30:00-04:00"));

    const now = yuga();

    expect(now.tz("America/New_York").isToday()).toBe(true);
    expect(now.tz("Asia/Tokyo").isToday()).toBe(true);
    expect(yuga.tz("2024-05-16 00:30", "Asia/Tokyo").isToday()).toBe(true);
    expect(yuga.tz("2024-05-15 23:59", "Asia/Tokyo").isToday()).toBe(false);
    expect(yuga.tz("2024-05-15 23:59", "Asia/Tokyo").isYesterday()).toBe(true);
    expect(yuga.tz("2024-05-17 00:00", "Asia/Tokyo").isTomorrow()).toBe(true);

    // NOTE: The same instant is tomorrow in New York (05-16 10:00) and today in Tokyo (05-16 23:00).
    const later = yuga("2024-05-16T10:00:00-04:00").tz("America/New_York");

    expect(later.isTomorrow()).toBe(true);
    expect(later.isToday()).toBe(false);
    expect(later.tz("Asia/Tokyo").isToday()).toBe(true);
    expect(later.tz("Asia/Tokyo").isTomorrow()).toBe(false);
  });

  it("should match the plain date of the time zone", () => {
    const zones = ["UTC", "Asia/Tokyo", "Pacific/Apia", "Pacific/Kiritimati", "Asia/Kolkata"];
    const instants = [
      "2024-05-15T00:00:00Z",
      "2024-05-15T10:59:59.999Z",
      "2024-05-15T11:00:00Z",
      "2024-05-15T14:30:00Z",
      "2024-05-15T23:59:59.999Z",
      "2024-12-30T10:00:00Z",
    ];

    for (const instant of instants) {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(instant));

      for (const zone of zones) {
        const today = Temporal.Now.plainDateISO(zone);

        for (const days of [-2, -1, 0, 1, 2]) {
          const date = today.add({ days });

          for (const time of ["00:00", "12:00", "23:59:59.999"]) {
            const value = yuga.tz(`${date.toString()} ${time}`, zone);

            expect([instant, zone, date.toString(), time, value.isToday()]).toEqual([
              instant,
              zone,
              date.toString(),
              time,
              days === 0,
            ]);
            expect(value.isTomorrow()).toBe(days === 1);
            expect(value.isYesterday()).toBe(days === -1);
          }
        }
      }
    }
  });

  it("should handle DST days in the instance's time zone", () => {
    // Europe/Berlin springs forward on 2024-03-31 (23 hours) and falls back on 2024-10-27 (25).
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-03-31T00:00:00+01:00"));

    expect(yuga.tz("2024-03-31 00:00", "Europe/Berlin").isToday()).toBe(true);
    expect(yuga.tz("2024-03-31 23:59:59.999", "Europe/Berlin").isToday()).toBe(true);
    expect(yuga.tz("2024-04-01 00:00", "Europe/Berlin").isTomorrow()).toBe(true);
    expect(yuga.tz("2024-04-01 00:00", "Europe/Berlin").isToday()).toBe(false);
    expect(yuga.tz("2024-03-30 23:59:59.999", "Europe/Berlin").isYesterday()).toBe(true);

    vi.setSystemTime(new Date("2024-10-26T23:59:59.999+02:00"));

    expect(yuga.tz("2024-10-27 00:00", "Europe/Berlin").isTomorrow()).toBe(true);
    expect(yuga.tz("2024-10-27 23:59:59.999", "Europe/Berlin").isTomorrow()).toBe(true);
    expect(yuga.tz("2024-10-28 00:00", "Europe/Berlin").isTomorrow()).toBe(false);

    vi.setSystemTime(new Date("2024-10-27T02:30:00+01:00"));

    expect(yuga.tz("2024-10-27 00:00", "Europe/Berlin").isToday()).toBe(true);
    expect(yuga.tz("2024-10-27 23:59:59.999", "Europe/Berlin").isToday()).toBe(true);
    expect(yuga.tz("2024-10-26 23:59:59.999", "Europe/Berlin").isYesterday()).toBe(true);
    expect(yuga.tz("2024-10-28 00:00", "Europe/Berlin").isTomorrow()).toBe(true);
  });

  it("should keep the time zone and locale, and be false when invalid", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-05-15T12:00:00Z"));

    const instance = yuga.tz("2024-05-15 10:00", "Asia/Tokyo").locale("fr");

    expect(instance.isToday()).toBe(true);
    expect(instance.timeZoneId).toBe("Asia/Tokyo");
    expect(instance.localeName).toBe("fr");

    const invalid = yuga("invalid");

    expect(invalid.isToday()).toBe(false);
    expect(invalid.isTomorrow()).toBe(false);
    expect(invalid.isYesterday()).toBe(false);
  });
});
