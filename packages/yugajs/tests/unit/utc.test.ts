import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { afterEach, describe, expect, it, vi } from "vitest";

const yuga = base.with(customParseFormat, diff, locales, bounds, setters);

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
        const instance = yuga("2024-05-15T10:20:30Z").tz(zone);

        expect(instance.isUTC()).toBe(true);
        expect(instance.tz()).toBe("UTC");
        expect(instance.format()).toBe("2024-05-15T10:20:30Z");
      }

      expect(yuga("2024-05-15", { zone: "Etc/UTC" }).isUTC()).toBe(true);
      expect(
        yuga(Temporal.Instant.from("2024-05-15T10:20:30Z").toZonedDateTimeISO("Etc/UTC")).isUTC()
      ).toBe(true);
      expect(yuga("2024-05-15").utcOffset(0).isUTC()).toBe(true);
      expect(yuga("2024-05-15", { zone: "Etc/GMT+0" }).format()).toBe("2024-05-15T00:00:00Z");
      expect(
        yuga(Temporal.Instant.from("2024-05-15T10:20:30Z").toZonedDateTimeISO("GMT0")).tz()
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
    afterEach(() => yuga.tz.setDefault());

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
      expect(local.tz()).toBe(system());
    });

    it("should ignore the default time zone", () => {
      yuga.tz.setDefault("Asia/Tokyo");

      expect(yuga("2024-05-15T10:00:00Z").utc().local().format()).toBe(
        systemFormat("2024-05-15T10:00:00Z")
      );
    });
  });

  describe("tz.guess() and tz.setDefault()", () => {
    afterEach(() => yuga.tz.setDefault());

    it("should guess the system's time zone", () => {
      expect(yuga.tz.guess()).toBe(dayjs.tz.guess());
      expect(yuga.tz.guess()).toBe(system());
    });

    it("should set the time zone of new instances", () => {
      yuga.tz.setDefault("Asia/Tokyo");

      expect(yuga("2024-05-15 10:00").format()).toBe("2024-05-15T10:00:00+09:00");
      expect(yuga(0).tz()).toBe("Asia/Tokyo");
      expect(yuga.tz("2024-05-15 10:00").tz()).toBe("Asia/Tokyo");
      expect(yuga("2024-05-15 10:00", { utc: true }).tz()).toBe("UTC");
      expect(yuga("2024-05-15 10:00", { zone: "Europe/Paris" }).tz()).toBe("Europe/Paris");
    });

    it("should compare parsables in the default time zone", () => {
      yuga.tz.setDefault("Asia/Tokyo");

      const instance = yuga("2024-05-15 10:00");

      expect(instance.isSame("2024-05-15 10:00")).toBe(true);
      expect(instance.isSameOrBefore("2024-05-15 10:00")).toBe(true);
      expect(instance.isSameOrAfter("2024-05-15 10:00")).toBe(true);
      expect(instance.isBefore("2024-05-15 10:01")).toBe(true);
      expect(instance.isAfter("2024-05-15 09:59")).toBe(true);
    });

    it("should keep the time zone when set to the system's", () => {
      yuga.tz.setDefault(system());

      expect(yuga(0).$z).toBe(system());
      // NOTE: `format()` would end in `Z` when the system's time zone is UTC (`yuga.utc`'s).
      expect(yuga("2024-05-15 10:00").valueOf()).toBe(
        Temporal.PlainDateTime.from("2024-05-15T10:00").toZonedDateTime(system()).epochMilliseconds
      );

      yuga.tz.setDefault(undefined);

      expect(yuga(0).$z).toBeUndefined();
    });

    it("should reset to the system's with no argument", () => {
      yuga.tz.setDefault("Asia/Tokyo");
      yuga.tz.setDefault();

      expect(yuga("2024-05-15 10:00").format()).toBe(systemFormat("2024-05-15T10:00"));
      expect(yuga(0).$z).toBeUndefined();
    });

    it("should ignore unknown time zones, keeping the default", () => {
      yuga.tz.setDefault("Nope/Nowhere");
      expect(yuga(0).$z).toBeUndefined();
      yuga.tz.setDefault("Asia/Tokyo");
      yuga.tz.setDefault(<never>1);
      expect(yuga(0).$z).toBe("Asia/Tokyo");
      yuga.tz.setDefault();
    });
  });
});
