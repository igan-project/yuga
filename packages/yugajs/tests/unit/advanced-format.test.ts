import { advancedFormat } from "@/addons/advanced-format/index.js";
import { locales } from "@/addons/locales/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import advancedFormatPlugin from "dayjs/plugin/advancedFormat.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import weekOfYear from "dayjs/plugin/weekOfYear.js";
import weekYear from "dayjs/plugin/weekYear.js";
import "dayjs/locale/en-gb.js";
import { describe, expect, it } from "vitest";
import { valid } from "../shared/valid.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeek);
dayjs.extend(weekOfYear);
dayjs.extend(weekYear);
dayjs.extend(advancedFormatPlugin);
// NOTE: `w` and `W` (Day.js's `weekOfYear` and `isoWeek` plugins).
const yuga = valid(base.with(advancedFormat, weeks, locales));

let names = 0;

/**
 * A locale of its own, defined by a name of its own: `define` is global, a test sets up its own.
 */
const custom = (ordinal: base.Locale["ordinal"]): string => {
  const name = `wo-custom-${names++}`;

  yuga.define({ locales: { [name]: { name, months: [], weekdays: [], ordinal } } });

  return name;
};

const DAY = 864e5;
const zones = [
  "America/New_York",
  "Europe/London",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Australia/Sydney",
  "America/Sao_Paulo",
  "Pacific/Auckland",
  "Asia/Dubai",
  "UTC",
];

/**
 * Adding tokens changes every template, so these tests have a file of their own.
 */
describe("advanced-format addon", () => {
  it("should format X and x", () => {
    for (const parsable of ["2024-05-15T10:20:30.987", "1969-12-31T23:59:59.500", 0, -1, 1.7e12]) {
      expect(yuga(parsable).format("X x")).toBe(dayjs(parsable).format("X x"));
    }
  });

  it("should format k and kk, the hour from 1 to 24", () => {
    for (let hour = 0; hour < 24; hour++) {
      const date = `2024-05-15T${String(hour).padStart(2, "0")}:05`;

      expect(yuga(date).format("k kk [k] HH")).toBe(dayjs(date).format("k kk [k] HH"));
    }
    expect(yuga("2024-05-15T00:00").format("k")).toBe("24");
  });

  it("should format wo, the ordinal week, every week", () => {
    for (const locale of ["en", "en-gb"]) {
      for (let time = Date.UTC(2023, 11, 1); time < Date.UTC(2026, 0, 15); time += 7 * DAY) {
        expect(yuga(time).locale(locale).format("wo [week] w")).toBe(
          dayjs(time).locale(locale).format("wo [week] w")
        );
      }
    }
  });

  it("should format gggg and GGGG around New Year", () => {
    for (const locale of ["en", "en-gb"]) {
      for (let year = 2014; year <= 2030; year++) {
        for (const [from, to] of [
          [Date.UTC(year - 1, 11, 20), Date.UTC(year - 1, 11, 31)],
          [Date.UTC(year, 0, 1), Date.UTC(year, 0, 12)],
        ] as const) {
          for (let time = from; time <= to; time += DAY) {
            expect(yuga(time).locale(locale).format("gggg GGGG YYYY")).toBe(
              dayjs(time).locale(locale).format("gggg GGGG YYYY")
            );
          }
        }
      }
    }
    expect(yuga("2024-12-30").format("gggg GGGG YYYY")).toBe("2025 2025 2024");
    expect(yuga("2021-01-03").format("gggg GGGG YYYY")).toBe("2021 2020 2021");
  });

  it("should format z and zzz in several time zones", () => {
    // NOTE: Both sides of daylight saving time changes, and the offsets without a short name.
    for (const zone of zones) {
      for (const date of ["2024-01-15T12:00", "2024-07-15T12:00", "2024-03-10T12:00"]) {
        expect(yuga.tz(date, zone).format("z | zzz")).toBe(dayjs.tz(date, zone).format("z | zzz"));
      }
    }
    expect(yuga.tz("2024-05-15 12:00", "America/New_York").format("z")).toBe("EDT");
    expect(yuga.tz("2024-05-15 12:00", "America/New_York").format("zzz")).toBe(
      "Eastern Daylight Time"
    );
  });

  it("should format the system's time zone", () => {
    expect(yuga("2024-05-15T12:00").format("z zzz")).toBe(
      dayjs("2024-05-15T12:00").format("z zzz")
    );
    expect(yuga("2024-12-15T12:00").format("z zzz")).toBe(
      dayjs("2024-12-15T12:00").format("z zzz")
    );

    // NOTE: The offset beside the name is Temporal's, in the system's time zone.
    for (const date of ["2024-05-15T12:00", "2024-12-15T12:00"]) {
      const offset = Temporal.PlainDateTime.from(date).toZonedDateTime(
        Temporal.Now.timeZoneId()
      ).offset;

      expect(yuga(date).format("Z")).toBe(offset);
      expect(yuga(date).format("[z] Z")).toBe(`z ${offset}`);
    }
  });

  it("should keep bracketed text and other tokens", () => {
    const date = "2024-05-15T00:30:45";

    expect(yuga(date).format("[X k wo z] Q Do w W kk:mm")).toBe(
      dayjs(date).format("[X k wo z] Q Do w W kk:mm")
    );
  });

  it("should strip the brackets of ordinals, as Day.js's locales wrap them", () => {
    yuga.define({
      locales: { "wo-brackets": { ...yuga.en, name: "wo-brackets", ordinal: (n) => `[${n}th]` } },
    });
    expect(yuga("2024-05-15").locale("wo-brackets").format("wo")).toBe("20th");
  });

  it("should format invalid instances as Invalid Date", () => {
    expect(yuga(null).format("X k z")).toBe("Invalid Date");
  });

  it("should pass W to the ordinal of wo, and strip only the outer brackets", () => {
    const tokenized = custom((n, token) => (token === "W" ? `${n}w` : `${n}`));
    expect(yuga("2024-05-15").locale(tokenized).format("wo")).toBe("20w");
    const bracketed = custom((n) => `[${n}][w]`);
    expect(yuga("2024-05-15").locale(bracketed).format("wo")).toBe("20][w");
  });
});
