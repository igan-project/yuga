import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { periods } from "@/addons/periods/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { yuga as core } from "@/index.js";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it, vi } from "vitest";
import { read, valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(base.with(customParseFormat, diff, locales, bounds, setters));

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * The system's time zone (`TZ`, `YUGA_TZ` in the nightly run), as `Intl` reads it.
 */
const system = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * `format()` of a wall clock or an instant (`Z`) in the system's time zone, from Temporal.
 */
const systemFormat = (value: string): string =>
  (value.endsWith("Z")
    ? Temporal.Instant.from(value).toZonedDateTimeISO(system())
    : Temporal.PlainDateTime.from(value).toZonedDateTime(system())
  ).toString({ timeZoneName: "never" });

/**
 * The UTC and time zone API against Day.js's `utc` and `timezone` plugins, in the system's time
 * zone ("America/New_York", see `vitest.config.ts`, the nightly run sets others).
 */
describe("UTC and time zones", () => {
  const moments = [
    "2024-05-15T10:20:30.123Z",
    "2024-01-15T10:20:30Z",
    "2024-03-10T06:59:59Z",
    "2024-03-10T07:00:00Z",
    "2024-11-03T05:59:59Z",
    "2024-11-03T06:00:00Z",
  ];

  describe("utc()", () => {
    it.each([
      ["2024-05-15"],
      ["2024-05-15 10:20:30"],
      ["2024-05-15T10:20:30+02:00"],
      [1715768430123],
      [new Date(1715768430123)],
    ])("should match Day.js for %j", (value) => {
      const mine = yuga.utc(value);

      expect(mine.isUTC()).toBe(true);
      expect(mine.format()).toBe(dayjs.utc(value).format());
      expect(mine.valueOf()).toBe(dayjs.utc(value).valueOf());
    });

    it("should be now with no arguments", () => {
      const now = Date.UTC(2024, 4, 15, 10, 20, 30, 40);

      vi.useFakeTimers({ toFake: ["Date"], now });

      try {
        expect(yuga.utc().valueOf()).toBe(now);
        expect(yuga.utc().isUTC()).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it("should parse formats and locales", () => {
      // NOTE: Day.js ignores the format without `customParseFormat`, yugajs parses it in core.
      expect(yuga.utc("15/05/2024 10:20", "DD/MM/YYYY HH:mm").format()).toBe(
        "2024-05-15T10:20:00Z"
      );
      expect(yuga.utc("15 mai 2024", "D MMMM YYYY", "fr").format("dddd")).toBe("mercredi");
    });

    it.each([
      ["a local", yuga("2024-03-09T17:30:00Z")],
      ["a Tokyo", yuga("2024-03-09T17:30:00Z").tz("Asia/Tokyo")],
      ["another factory's", base.tz("2024-03-09T17:30:00Z", "Asia/Tokyo")],
    ])("should give %s instance in UTC", (_name, instance) => {
      const mine = yuga.utc(instance);

      expect([mine.timeZoneId, mine.hour, mine.format()]).toEqual([
        "UTC",
        17,
        "2024-03-09T17:30:00Z",
      ]);
      expect(mine.constructor.f).toBe(yuga);
      expect(yuga.utc(instance, "YYYY", "de", true).format()).toBe(mine.format());
    });

    it("should give a local instance in UTC, the same as Day.js", () => {
      const value = "2024-03-09T17:30:00Z";

      expect(yuga.utc(yuga(value)).format()).toBe(dayjs.utc(dayjs(value)).format());
    });

    it("should keep the locale, chronology and periods of an instance, as utc() does", () => {
      const factory = valid(yuga.with(chronology, periods));
      const instance = factory("2024-03-09T17:30:00Z")
        .tz("Asia/Tokyo")
        .locale("fr")
        .chronology("persian");
      const fiscal = factory.periods("2024-03-09T17:30:00Z", { year: "04-06" }).tz("Asia/Tokyo");

      for (const value of [instance, fiscal]) {
        const mine = factory.utc(value);

        expect([mine.timeZoneId, mine.localeName, mine.calendarId, mine.year, mine.hour]).toEqual([
          "UTC",
          value.localeName,
          value.calendarId,
          value.utc().year,
          17,
        ]);
        expect(mine.format("LLLL")).toBe(value.utc().format("LLLL"));
      }
    });

    it("should give a zoned date time in UTC", () => {
      const zoned = Temporal.Instant.from("2024-03-09T17:30:00Z").toZonedDateTimeISO("Asia/Tokyo");
      const mine = yuga.utc(zoned);

      expect([mine.timeZoneId, mine.hour, mine.valueOf()]).toEqual([
        "UTC",
        17,
        zoned.epochMilliseconds,
      ]);
    });

    it("should be invalid, with no time zone, for an invalid instance", () => {
      const mine = yuga.utc(yuga.tz(null, "Asia/Tokyo"));

      expect([mine.isValid(), mine.timeZoneId]).toEqual([false, null]);
    });

    it("should forward strict", () => {
      expect(yuga.utc("2024-02-30", "YYYY-MM-DD", true).isValid()).toBe(false);
      expect(yuga.utc("2024-02-30", "YYYY-MM-DD", "en", true).isValid()).toBe(false);
      expect(yuga.utc("2024-02-29", "YYYY-MM-DD", true).format()).toBe("2024-02-29T00:00:00Z");
      expect(yuga.utc("2024-02-30", "YYYY-MM-DD").isValid()).toBe(true);
    });

    it("should be invalid for garbage", () => {
      expect(yuga.utc("garbage").isValid()).toBe(false);
    });

    it.each(moments)(
      "should keep the local time with utc(true) at %s, the same as Temporal",
      (value) => {
        const zoned = Temporal.Instant.from(value).toZonedDateTimeISO(system());

        // NOTE: The wall clock of the system's time zone, written as UTC, and the instant itself.
        expect(yuga(value).utc(true).format()).toBe(
          `${zoned.toPlainDateTime().toString({ smallestUnit: "second" })}Z`
        );
        expect(yuga(value).utc().format()).toBe(
          Temporal.Instant.from(value).toString({ smallestUnit: "second" })
        );
        expect(yuga(value).utc().format()).toBe(dayjs(value).utc().format());
      }
    );
  });

  describe("isUTC()", () => {
    it("should be true for UTC and its names", () => {
      for (const zone of [
        "UTC",
        "utc",
        "Etc/UTC",
        "Etc/GMT",
        "GMT",
        "+00:00",
        "Etc/Zulu",
        "Etc/GMT+0",
        "Etc/GMT-0",
        "Etc/GMT0",
        "GMT0",
        "GMT+0",
        "GMT-0",
        "Etc/UCT",
        "Etc/Universal",
        "Etc/Greenwich",
        "Greenwich",
      ]) {
        const instance = read(yuga("2024-05-15T10:20:30Z").tz(zone));

        expect(instance.isUTC()).toBe(true);
        expect(instance.timeZoneId).toBe("UTC");
        expect(instance.format()).toBe("2024-05-15T10:20:30Z");
      }

      expect(yuga("2024-05-15", { zone: "Etc/UTC" }).isUTC()).toBe(true);
      expect(
        yuga(Temporal.Instant.from("2024-05-15T10:20:30Z").toZonedDateTimeISO("Etc/UTC")).isUTC()
      ).toBe(true);
      expect(yuga("2024-05-15").utcOffset(0).isUTC()).toBe(true);
      expect(yuga("2024-05-15", { zone: "Etc/GMT+0" }).format()).toBe("2024-05-15T00:00:00Z");
      expect(
        yuga(Temporal.Instant.from("2024-05-15T10:20:30Z").toZonedDateTimeISO("GMT0")).timeZoneId
      ).toBe("UTC");
    });

    it("should be false for other time zones", () => {
      expect(yuga().isUTC()).toBe(false);
      expect(yuga().tz("Europe/London").isUTC()).toBe(false);
      expect(yuga().tz("+05:30").isUTC()).toBe(false);
      expect(yuga().utc().local().isUTC()).toBe(false);
    });
  });

  describe("local(keepLocalTime?)", () => {
    it.each(moments)("should give the system's time zone back at %s", (value) => {
      expect(yuga(value).utc().local().format()).toBe(
        Temporal.Instant.from(value)
          .toZonedDateTimeISO(system())
          .toString({ timeZoneName: "never", smallestUnit: "second" })
      );
    });

    it("should keep the wall clock with keepLocalTime", () => {
      const local = yuga("2024-05-15T10:00:00Z").utc().local(true);

      expect(local.format()).toBe(systemFormat("2024-05-15T10:00:00"));
      expect(local.timeZoneId).toBe(system());
    });

    it("should ignore the default time zone", () => {
      const tokyo = yuga.tz.default("Asia/Tokyo");

      expect(read(tokyo("2024-05-15T10:00:00Z")).utc().local().format()).toBe(
        systemFormat("2024-05-15T10:00:00Z")
      );
    });
  });

  describe("tz.guess() and tz.default()", () => {
    it("should guess the system's time zone", () => {
      expect(yuga.tz.guess()).toBe(dayjs.tz.guess());
      expect(yuga.tz.guess()).toBe(system());
    });

    it("should give a factory with the time zone of new instances", () => {
      const tokyo = yuga.tz.default("Asia/Tokyo");

      expect(read(tokyo("2024-05-15 10:00")).format()).toBe("2024-05-15T10:00:00+09:00");
      expect(read(tokyo(0)).timeZoneId).toBe("Asia/Tokyo");
      expect(read(tokyo.tz("2024-05-15 10:00")).timeZoneId).toBe("Asia/Tokyo");
      expect(read(tokyo("2024-05-15 10:00", { utc: true })).timeZoneId).toBe("UTC");
      expect(read(tokyo("2024-05-15 10:00", { zone: "Europe/Paris" })).timeZoneId).toBe(
        "Europe/Paris"
      );
    });

    it("should compare parsables in the default time zone", () => {
      const instance = read(yuga.tz.default("Asia/Tokyo")("2024-05-15 10:00"));

      expect(instance.isSame("2024-05-15 10:00")).toBe(true);
      expect(instance.isSameOrBefore("2024-05-15 10:00")).toBe(true);
      expect(instance.isSameOrAfter("2024-05-15 10:00")).toBe(true);
      expect(instance.isBefore("2024-05-15 10:01")).toBe(true);
      expect(instance.isAfter("2024-05-15 09:59")).toBe(true);
    });

    it("should keep the time zone when set to the system's", () => {
      const same = yuga.tz.default(system());

      expect(read(same(0)).$z).toBe(system());
      // NOTE: `format()` would end in `Z` when the system's time zone is UTC (`yuga.utc`'s).
      expect(same("2024-05-15 10:00").valueOf()).toBe(
        Temporal.PlainDateTime.from("2024-05-15T10:00").toZonedDateTime(system()).epochMilliseconds
      );
    });

    it("should read the default time zone, null for the system's", () => {
      expect(yuga.tz.default()).toBeNull();
      expect(yuga.tz.default("Asia/Tokyo").tz.default()).toBe("Asia/Tokyo");
    });

    it("should reset to the system's with null", () => {
      const reset = yuga.tz.default("Asia/Tokyo").tz.default(null);

      expect(reset).toBe(yuga);
      expect(reset.tz.default()).toBeNull();
      expect(read(reset("2024-05-15 10:00")).format()).toBe(systemFormat("2024-05-15T10:00"));
      expect(read(reset(0)).$z).toBeUndefined();
    });

    it("should reset to the system's a factory made with addons from one that has a zone", () => {
      const tokyo = valid(yuga.tz.default("Asia/Tokyo").with(diff));
      const reset = tokyo.tz.default(null);

      expect(reset).not.toBe(tokyo);
      expect(tokyo.tz.default()).toBe("Asia/Tokyo");
      expect(reset.tz.default()).toBeNull();
      expect(read(reset(0)).$z).toBeUndefined();
    });

    it("should return the same factory for an unknown time zone", () => {
      const tokyo = yuga.tz.default("Asia/Tokyo");

      expect(yuga.tz.default("Nope/Nowhere")).toBe(yuga);
      expect(tokyo.tz.default("Nope/Nowhere")).toBe(tokyo);
      expect(tokyo.tz.default(<never>1)).toBe(tokyo);
      expect(read(tokyo(0)).$z).toBe("Asia/Tokyo");
    });

    it("should not change the factory it came from, nor the instances made before", () => {
      const before = yuga("2024-05-15 10:00");
      const tokyo = yuga.tz.default("Asia/Tokyo");

      expect(yuga.tz.default()).toBeNull();
      expect(yuga(0).$z).toBeUndefined();
      expect(read(tokyo(0)).$z).toBe("Asia/Tokyo");
      expect(before.$z).toBeUndefined();
      expect(before.format()).toBe(systemFormat("2024-05-15T10:00"));
    });
  });
});

describe("utc() passed to map", () => {
  it("should ignore the index and the array", () => {
    const values = ["2024-01-01", "2024-02-02", "2024-03-03"];

    expect(values.map(yuga.utc).map((instance) => read(instance).toISOString())).toEqual(
      values.map((value) => `${value}T00:00:00.000Z`)
    );
    expect(values.map(yuga.utc).map((instance) => read(instance).localeName)).toEqual([
      "en",
      "en",
      "en",
    ]);
  });
});
