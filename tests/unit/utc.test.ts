import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { yuga } from "@/index.js";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { afterEach, describe, expect, it, vi } from "vitest";

yuga.extend(customParseFormat);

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
 * `format()` of an instant at a fixed offset in minutes, from Temporal (`Z` for 0).
 */
const offsetFormat = (zoned: Temporal.ZonedDateTime): string =>
  zoned.toString({ timeZoneName: "never", smallestUnit: "second" }).replace(/\+00:00$/, "Z");

/**
 * An offset in minutes as `±HH:mm`, a time zone of Temporal.
 */
const offsetZone = (minutes: number): string => {
  const absolute = Math.abs(minutes);

  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
};

/**
 * The name of the system's time zone at an instant, in `Intl`'s en-US.
 */
const systemName = (value: string, timeZoneName: "short" | "long"): string | undefined =>
  new Intl.DateTimeFormat("en-US", { timeZoneName })
    .formatToParts(new Date(value))
    .find(({ type }) => type === "timeZoneName")?.value;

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

  describe("utcOffset(offset, keepLocalTime?)", () => {
    // NOTE: Day.js is the reference for how an offset is read (hours below 16, minutes above, strings),
    // Temporal for the moment and the wall clock it gives in the system's time zone, DST changes
    // in between included.
    it.each([
      [-240, -240],
      [-4, -240],
      [330, 330],
      [5.5, 330],
      [16, 960],
      [-16, -960],
      [60, 60],
      [0, 0],
      ["-04:00", -240],
      ["+0530", 330],
      ["-0930", -570],
      ["+00:00", 0],
      ["UTC+02:00", 120],
    ])("should read %j as %d minutes the same as Day.js", (offset, minutes) => {
      for (const value of moments) {
        for (const keep of [undefined, true]) {
          const mine = yuga(value).utcOffset(offset, keep);
          const theirs = dayjs(value).utcOffset(offset as number, keep);
          const zone = offsetZone(minutes);
          const instant = Temporal.Instant.from(value);
          const zoned = keep
            ? instant.toZonedDateTimeISO(system()).toPlainDateTime().toZonedDateTime(zone)
            : instant.toZonedDateTimeISO(zone);

          expect([value, keep, mine.format()]).toEqual([value, keep, offsetFormat(zoned)]);
          expect(mine.valueOf()).toBe(zoned.epochMilliseconds);
          expect(mine.utcOffset()).toBe(minutes);
          expect(mine.isUTC()).toBe(theirs.isUTC());
          expect(mine.utcOffset()).toBe(theirs.utcOffset());
        }
      }
    });

    it("should be exact across the DST transitions", () => {
      expect(yuga("2024-03-10T06:59:59Z").utcOffset(330).format()).toBe(
        "2024-03-10T12:29:59+05:30"
      );
      expect(yuga("2024-11-03T06:00:00Z").utcOffset("-0930").format()).toBe(
        "2024-11-02T20:30:00-09:30"
      );
    });

    it("should read hours without minutes, Day.js gives an invalid date for them", () => {
      expect(yuga("2024-05-15T10:20:30Z").utcOffset("+05").format()).toBe(
        "2024-05-15T15:20:30+05:00"
      );
    });

    it("should read 17 as minutes, not hours", () => {
      const mine = yuga("2024-05-15T10:00:00Z").utcOffset(17);
      const theirs = dayjs("2024-05-15T10:00:00Z").utcOffset(17);

      expect(mine.valueOf()).toBe(theirs.valueOf());
      expect(mine.format("HH:mm")).toBe("10:17");
      expect(yuga("2024-05-15T10:00:00Z").utcOffset(-17).format("HH:mm")).toBe("09:43");
    });

    it("should return the same instance for unparsable strings", () => {
      for (const offset of ["", "abc", "5", "+5", "04:00"]) {
        const instance = yuga("2024-05-15T10:20:30Z");

        expect(instance.utcOffset(offset)).toBe(instance);
        expect(dayjs("2024-05-15T10:20:30Z").utcOffset(offset).valueOf()).toBe(instance.valueOf());
      }
    });

    it("should use a fixed offset that DST doesn't change", () => {
      const winter = yuga("2024-01-15T10:00:00Z").utcOffset(-240);

      expect(winter.format()).toBe("2024-01-15T06:00:00-04:00");
      expect(winter.add(6, "month").format()).toBe("2024-07-15T06:00:00-04:00");
      expect(winter.tz()).toBe("-04:00");
    });

    it("should keep the wall clock with keepLocalTime", () => {
      expect(yuga("2024-05-15T10:00:00Z").utc().utcOffset(-240, true).format()).toBe(
        "2024-05-15T10:00:00-04:00"
      );
      expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").utcOffset(0, true).format()).toBe(
        "2024-05-15T06:00:00Z"
      );
    });

    it("should keep the getter", () => {
      expect(yuga("2024-05-15T10:00:00Z").utcOffset()).toBe(
        Temporal.Instant.from("2024-05-15T10:00:00Z").toZonedDateTimeISO(system())
          .offsetNanoseconds / 6e10
      );
      expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").utcOffset()).toBe(-240);
      expect(yuga("2024-05-15T10:00:00Z").utc().utcOffset()).toBe(0);
      expect(yuga("2024-05-15T10:00:00Z").utcOffset(330).utcOffset()).toBe(330);
    });

    it("should be invalid when invalid", () => {
      expect(yuga(NaN).utcOffset(-240).isValid()).toBe(false);
      expect(yuga(NaN).utc().utcOffset()).toBeNaN();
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

  describe("offsetName(type?)", () => {
    it.each([
      ["2024-05-15T10:00:00Z", "America/New_York"],
      ["2024-01-15T10:00:00Z", "America/New_York"],
      ["2024-05-15T10:00:00Z", "Europe/Paris"],
      ["2024-01-15T10:00:00Z", "Asia/Tokyo"],
      ["2024-05-15T10:00:00Z", "Australia/Sydney"],
      ["2024-05-15T10:00:00Z", "Asia/Kolkata"],
    ])("should match Day.js for %s in %s", (value, zone) => {
      const mine = yuga(value).tz(zone);
      const theirs = dayjs(value).tz(zone);

      expect(mine.offsetName()).toBe(theirs.offsetName());
      expect(mine.offsetName("short")).toBe(theirs.offsetName("short"));
      expect(mine.offsetName("long")).toBe(theirs.offsetName("long"));
    });

    it("should always match Intl, names can change without a transition", () => {
      for (const zone of [
        "Africa/Casablanca",
        "America/Chihuahua",
        "America/Adak",
        "Europe/Dublin",
      ]) {
        for (let epoch = -1; epoch < 4e12; epoch += 1e11) {
          for (const timeZoneName of ["short", "long"] as const) {
            expect(yuga(epoch, { zone }).offsetName(timeZoneName)).toBe(
              new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName })
                .formatToParts(epoch)
                .find(({ type }) => type === "timeZoneName")?.value
            );
          }
        }
      }
    });

    it("should name the system's time zone", () => {
      expect(yuga("2024-05-15T10:00:00Z").offsetName()).toBe(
        systemName("2024-05-15T10:00:00Z", "short")
      );
      expect(yuga("2024-01-15T10:00:00Z").offsetName("long")).toBe(
        systemName("2024-01-15T10:00:00Z", "long")
      );
    });

    it("should be in en-US whatever the locale", () => {
      expect(yuga("2024-05-15T10:00:00Z", { locale: "fr" }).offsetName("long")).toBe(
        systemName("2024-05-15T10:00:00Z", "long")
      );
      expect(
        yuga.tz("2024-05-15T10:00:00Z", "America/New_York").locale("fr").offsetName("long")
      ).toBe("Eastern Daylight Time");
    });

    it("should name UTC", () => {
      expect(yuga("2024-05-15T10:00:00Z").utc().offsetName()).toBe("UTC");
      expect(yuga("2024-05-15T10:00:00Z").utc().offsetName("long")).toBe(
        "Coordinated Universal Time"
      );
    });

    it("should be Invalid Date when invalid (Day.js throws)", () => {
      expect(yuga(NaN).offsetName()).toBe("Invalid Date");
      expect(yuga(NaN).offsetName("long")).toBe("Invalid Date");
    });
  });
});
// nightly-preview scratch
