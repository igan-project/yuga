import { weeks } from "@/addons/weeks/index.js";
import { conversions } from "@/addons/conversions/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { Yuga, yuga as base } from "@/index.js";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import moment from "moment";
import { describe, expect, it, vi } from "vitest";
import { utcOffsetOf, useSystemZone } from "./helpers.js";

const yuga = base.with(bounds, lenientParse, setters, get, zoneNames, conversions, weeks);

dayjs.extend(utc);

// NOTE: Day.js's `UnitType` doesn't include every spelling its runtime accepts.
const loose = (unit: string) => unit as dayjs.UnitType;

/**
 * Node.js's `TZ` (`YUGA_TZ`, New York by default, see `vitest.config.ts`), `undefined` in a browser
 * (the context pins the time zone).
 */
const tz = (<{ process?: { env: Record<string, string | undefined> } }>globalThis).process?.env[
  "TZ"
];

// NOTE: Read where it is used, a test can pin the zone with `useSystemZone`.
const systemZone = () => Temporal.Now.timeZoneId();

/**
 * A wall clock as the system's time zone reads it, a skipped one moved forward and a repeated one
 * the earlier, as `Date` and Temporal's "compatible" do.
 */
const atWall = (wall: Temporal.PlainDateTime) =>
  wall.toZonedDateTime(systemZone(), { disambiguation: "compatible" });

/**
 * The wall clock of `date` in the system's time zone, with `unit` set to `value`, from Temporal.
 * The date, hours, minutes and milliseconds overflow into the next unit as a `Date` setter does,
 * the month and the year clamp the day to the end of the month (Jan 31 to Feb 29), as Day.js does
 * and Temporal's `with` does.
 */
const setWall = (
  date: string,
  unit: "date" | "month" | "year" | "hour" | "minute" | "millisecond",
  value: number
) => {
  const wall = atWall(Temporal.PlainDateTime.from(date.replace(" ", "T"))).toPlainDateTime();
  const set = {
    date: wall.with({ day: 1 }).add({ days: value - 1 }),
    month: wall.with({ month: value + 1 }),
    year: wall.with({ year: value }),
    hour: wall.add({ hours: value - wall.hour }),
    minute: wall.add({ minutes: value - wall.minute }),
    millisecond: wall.add({ milliseconds: value - wall.millisecond }),
  }[unit];

  return atWall(set).epochMilliseconds;
};

/**
 * Compares yuga against Day.js core directly, both in the system's time zone (`TZ`, any one).
 */
/**
 * Each field as Day.js reads it: months from 1, `day` is its `date()` and Sunday the 7th day.
 */
const theirFields = (date: dayjs.Dayjs) => ({
  millisecond: date.millisecond(),
  second: date.second(),
  minute: date.minute(),
  hour: date.hour(),
  dayOfWeek: date.day() || (date.isValid() ? 7 : NaN),
  day: date.date(),
  month: date.month() + 1,
  year: date.year(),
});

const fields = [
  "millisecond",
  "second",
  "minute",
  "hour",
  "dayOfWeek",
  "day",
  "month",
  "year",
] as const;

describe("Day.js parity", () => {
  it("should run in the pinned time zone, the same one for Date, Intl and Temporal", () => {
    const zone = Temporal.Now.timeZoneId();
    // NOTE: A zone can have other ids (`Asia/Calcutta` for `Asia/Kolkata`), Temporal's `equals`
    // compares the zones.
    const same = (id: string) =>
      new Temporal.ZonedDateTime(0n, id).equals(new Temporal.ZonedDateTime(0n, zone));

    // NOTE: A browser has no `TZ` (the context pins the time zone).
    expect(tz === undefined || same(tz), `${zone} is ${tz}`).toBe(true);
    expect(same(Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(true);
    // NOTE: Day.js reads offsets with `Date`, yuga with Temporal. `Date` truncates an offset in
    // seconds to minutes (Monrovia's -00:44:30 until 1972 is -00:44).
    for (const iso of ["2024-01-15T12:00:00Z", "2024-07-15T12:00:00Z", "1969-12-31T23:59:59.5Z"]) {
      const instant = Temporal.Instant.from(iso);

      expect(-new Date(instant.epochMilliseconds).getTimezoneOffset() + 0).toBe(
        Math.trunc(instant.toZonedDateTimeISO(zone).offsetNanoseconds / 6e10) + 0
      );
    }
  });

  describe("Parsing", () => {
    const parsables: (string | number | Date | null)[] = [
      "2024-05-15",
      "2024-05",
      "2024",
      "20240515",
      "2024/05/15",
      "2024-5-15 10:20",
      "2024-05-15 10:20:30",
      // NOTE: Three digits, Day.js reads "5" without an offset as 5ms (see `parse.test.ts`).
      "2024-05-15T10:20:30.500",
      "2024-05-15T10:20:30.123456",
      "2024-05-15t10:20:30",
      "2024-05-15T10:20:30Z",
      // NOTE: Lowercase `t` and `z` are the same in every engine, see `iso.test.ts`.
      "2024-05-15T10:20:30.040Z",
      "2024-05-15T10:20:30+02:00",
      "May 15 2024",
      "garbage",
      "",
      // NOTE: DST, 02:30 doesn't exist (moves forward) and 01:30 happens twice (the earlier offset).
      "2024-03-10 02:30",
      "2024-11-03 01:30",
      0,
      -1,
      1715767230040,
      1.9,
      Number.NaN,
      8.64e15 + 1,
      new Date(2024, 4, 15, 10, 20, 30, 40),
      new Date(Number.NaN),
      null,
    ];

    // NOTE: `%j` prints `NaN`, an invalid date and `null` the same.
    const named = parsables.map((parsable) => [
      typeof parsable === "number"
        ? String(parsable)
        : parsable instanceof Date
          ? Number.isNaN(+parsable)
            ? "Invalid Date"
            : parsable.toISOString()
          : JSON.stringify(parsable),
      parsable,
    ]);

    it.each(named)("should parse %s", (_name, parsable) => {
      const instance = yuga(parsable);
      const expected = dayjs(parsable);

      expect(instance.valueOf()).toBe(expected.valueOf());
      expect(instance.isValid()).toBe(expected.isValid());
    });

    it("should parse now", () => {
      expect(Math.abs(+yuga() - +dayjs())).toBeLessThan(50);
    });

    it("should parse instances", () => {
      const instance = yuga("2024-05-15");

      expect(+yuga(instance)).toBe(+dayjs(dayjs("2024-05-15")));
    });

    it("should parse unix timestamps", () => {
      expect(+yuga.unix(1715767230.5)).toBe(+dayjs.unix(1715767230.5));
    });
  });

  describe("Get & set", () => {
    const instance = yuga("2024-01-31 10:20:30.040");
    const expected = dayjs("2024-01-31 10:20:30.040");

    it.each(fields)("should get the %s", (field) => {
      expect(instance[field]).toBe(theirFields(expected)[field]);
      expect(instance.get(field)).toBe(theirFields(expected)[field]);
    });

    it.each([
      ["millisecond", 500, "millisecond", 500],
      ["second", 59, "second", 59],
      ["minute", 0, "minute", 0],
      ["hour", 23, "hour", 23],
      ["day", 15, "date", 15],
      ["dayOfWeek", 1, "day", 1],
      ["dayOfWeek", 6, "day", 6],
      ["month", 2, "month", 1],
      ["month", 4, "month", 3],
      ["year", 2023, "year", 2023],
      ["year", 2025, "year", 2025],
    ] as const)("should set the %s to %i", (field, value, unit, theirs) => {
      expect(+instance.set(field, value)).toBe(+expected.set(unit, theirs));
    });

    it("should clamp the date when setting the month or year", () => {
      // NOTE: Jan 31 -> Feb 29 (leap year) -> Feb 28.
      expect(instance.set("month", 2).day).toBe(29);
      expect(+yuga("2024-02-29").set("year", 2023)).toBe(+dayjs("2024-02-29").year(2023));
    });

    it("should set across DST transitions", () => {
      // NOTE: The pin is for the data (the gap of 2024-03-10 and the repeat of 2024-11-03 exist in
      // New York), not for Day.js, Temporal is the reference in any zone.
      useSystemZone("America/New_York");

      // NOTE: 02:30 doesn't exist on 2024-03-10 in New York, where the hour is 3 after setting it.
      const before = yuga("2024-03-10 01:30");

      expect(+before.set("hour", 2)).toBe(setWall("2024-03-10 01:30", "hour", 2));
      expect(before.set("hour", 2).hour).toBe(3);
      expect(before.set("hour", 2).hour).toBe(
        Temporal.Instant.fromEpochMilliseconds(
          setWall("2024-03-10 01:30", "hour", 2)
        ).toZonedDateTimeISO(systemZone()).hour
      );
      expect(+yuga("2024-11-03 00:30").set("hour", 1)).toBe(setWall("2024-11-03 00:30", "hour", 1));
      expect(+yuga("2024-03-09 02:30").set("day", 10)).toBe(
        setWall("2024-03-09 02:30", "date", 10)
      );
    });

    it("should keep invalid instances invalid", () => {
      expect(yuga(null).set("year", 2024).isValid()).toBe(dayjs(null).set("year", 2024).isValid());
      expect(yuga(null).year).toBeNaN();
      expect(yuga(null).year).toBe(dayjs(null).year());
    });
  });

  describe("Case-insensitive units", () => {
    const instance = yuga("2024-01-31 10:20:30.040");
    const expected = dayjs("2024-01-31 10:20:30.040");

    it.each([
      "Year",
      "YEARS",
      "Hour",
      "MINUTES",
    ])("should get and set %s", (unit) => {
      expect(instance.get(unit as base.Unit)).toBe(expected.get(loose(unit)));
      expect(+instance.set(unit as base.Unit, 2)).toBe(+expected.set(loose(unit), 2));
    });

    it("should keep the short m and M case-sensitive", () => {
      expect(instance.get("day")).toBe(expected.get("D"));
      expect(instance.get("M") - 1).toBe(expected.get("M"));
      expect(instance.get("dayOfWeek") % 7).toBe(expected.get("d"));
      expect(instance.get("m")).toBe(expected.get("m"));
      expect(+instance.set("day", 5)).toBe(+expected.set("D", 5));
      expect(+instance.set("M", 6)).toBe(+expected.set("M", 5));
    });
  });

  describe("Display", () => {
    const values = [
      "2024-05-15T10:20:30.040Z",
      "2024-01-15 10:20",
      "2024-03-10 03:30",
      "2024-11-03 01:30",
      "1969-12-31 23:59:59.500",
    ];

    it.each(values)("should display %s", (value) => {
      const instance = yuga(value);
      const expected = dayjs(value);

      expect(instance.valueOf()).toBe(expected.valueOf());
      expect(instance.unix()).toBe(expected.unix());
      expect(instance.toJSON()).toBe(expected.toJSON());
      expect(instance.toISOString()).toBe(expected.toISOString());
      expect(instance.toUTCString()).toBe(expected.toString());
      expect(instance.daysInMonth).toBe(expected.daysInMonth());
      // NOTE: The offset in the system's time zone at the moment, Temporal's, rounded to 15 minutes
      // as Day.js does (-10:40 is -10:45) with no `-0` for 0 (Day.js's is `-getTimezoneOffset()`).
      expect(utcOffsetOf(instance)).toBe(
        Math.round(
          Temporal.Instant.fromEpochMilliseconds(instance.valueOf()).toZonedDateTimeISO(
            systemZone()
          ).offsetNanoseconds / 9e11
        ) *
          15 +
          0
      );
      expect(+instance.toDate()).toBe(+expected.toDate());
      expect(JSON.stringify({ instance })).toBe(JSON.stringify({ instance: expected }));
    });

    it("should display invalid instances", () => {
      const instance = yuga(null);
      const expected = dayjs(null);

      expect(instance.valueOf()).toBe(expected.valueOf());
      expect(instance.unix()).toBe(expected.unix());
      expect(instance.toJSON()).toBe(expected.toJSON());
      expect(instance.toUTCString()).toBe(expected.toString());
      expect(instance.daysInMonth).toBe(expected.daysInMonth());
      expect(utcOffsetOf(instance)).toBe(expected.utcOffset());
      // NOTE: Day.js throws a `RangeError`.
      expect(instance.toISOString()).toBe("Invalid Date");
      expect(() => expected.toISOString()).toThrow(RangeError);
    });

    it("should format toUTCString the same as Date over many epochs", () => {
      const edges = [
        -8.64e15, -62198755200000, -62167219200001, -62167219200000, -1, 0, 253402300799999,
        253402300800000, 8.64e15,
      ];
      // NOTE: A fixed generator, every run checks the same epochs (a spread of ±275,000 years, the
      // DST days of New York among them).
      let seed = 1;
      const epochs = [...edges];

      for (let index = 0; index < 5000; index += 1) {
        seed = (seed * 16807) % 2147483647;
        epochs.push(
          Math.round(((seed / 2147483647) * 2 - 1) * 8.64e15),
          Math.round(((seed / 2147483647) * 2 - 1) * 4e12)
        );
      }

      epochs.push(Date.UTC(2024, 2, 10, 7), Date.UTC(2024, 10, 3, 6), Date.UTC(2026, 11, 15, 10));

      for (const epoch of epochs) {
        expect(yuga(epoch).toUTCString()).toBe(new Date(epoch).toUTCString());
      }

      expect(yuga(NaN).toUTCString()).toBe("Invalid Date");
    });

    it("should get the days in every month", () => {
      for (let month = 0; month < 12; month += 1) {
        expect(
          yuga("2024-01-01")
            .set("month", month + 1).daysInMonth
        ).toBe(dayjs("2024-01-01").month(month).daysInMonth());
      }
    });
  });
});

/**
 * The optimized paths (lazy unit fields, `set`, strings in UTC or with an offset, now) against
 * Day.js, and moment for what Day.js core lacks (ISO weeks, quarters, `isSameOrBefore/After`).
 */
describe("Optimized paths parity", () => {
  const units = [
    "millisecond",
    "second",
    "minute",
    "hour",
    "day",
    "date",
    "month",
    "year",
  ] as const;
  const epochs = [
    0,
    -1,
    1715767230040,
    Date.UTC(2024, 1, 29, 23, 59, 59, 999),
    // NOTE: Both sides of the 2024 New York DST transitions.
    Date.UTC(2024, 2, 10, 6, 59, 59, 999),
    Date.UTC(2024, 2, 10, 7),
    Date.UTC(2024, 10, 3, 5, 59, 59, 999),
    Date.UTC(2024, 10, 3, 6),
    -62198755200000,
    8.64e15,
    -8.64e15,
    Number.NaN,
  ];

  describe("Lazy unit fields", () => {
    it.each(epochs)("should get every unit of %d", (epoch) => {
      // NOTE: Temporal's fields in the system's time zone, Day.js's for an invalid epoch (NaN).
      const zoned = Number.isNaN(epoch)
        ? null
        : Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(systemZone());
      const expected = zoned
        ? {
            millisecond: zoned.millisecond,
            second: zoned.second,
            minute: zoned.minute,
            hour: zoned.hour,
            dayOfWeek: zoned.dayOfWeek,
            day: zoned.day,
            month: zoned.month,
            year: zoned.year,
          }
        : theirFields(dayjs(epoch));

      // NOTE: Reads in different orders and through clones fill the same values.
      for (const instance of [yuga(epoch), yuga(epoch).clone(), yuga(yuga(epoch))]) {
        for (const field of fields.toReversed()) expect(instance[field]).toBe(expected[field]);
      }
    });

    it.each(epochs)("should get every field of %d in UTC", (epoch) => {
      const instance = yuga.utc(epoch);
      const expected = theirFields(dayjs.utc(epoch));

      for (const field of fields) expect(instance.get(field)).toBe(expected[field]);
    });

    it("should read the fields of every created instance", () => {
      const instance = yuga("2024-01-31 10:20:30.040");
      const expected = dayjs("2024-01-31 10:20:30.040");

      expect(instance.set("month", 2).day).toBe(expected.month(1).date());
      expect(instance.set("day", 1).month).toBe(expected.date(1).month() + 1);
      expect(instance.set("hour", 0).day).toBe(expected.hour(0).date());
      expect(instance.clone().set("millisecond", 1).second).toBe(
        expected.clone().millisecond(1).second()
      );
    });
  });

  describe("Set", () => {
    it.each([2023, 2025, 2028, 50, 99, 100, 1900])("should clamp the year %d", (value) => {
      // NOTE: Day.js reads the days of years 0-99 as 1900-1999 (year 0 is a leap year, 1900 isn't).
      const dates = value < 100 ? ["2024-01-31 10:20"] : ["2024-02-29 10:20"];

      for (const date of [...dates, "2024-05-15 10:20"]) {
        expect(+yuga(date).set("year", value)).toBe(+dayjs(date).year(value));
        expect(+yuga.utc(date).set("year", value)).toBe(+dayjs.utc(date).year(value));
      }
    });

    it("should keep February 29th of the year 0 (a leap year)", () => {
      const expected = new Date(0);
      expected.setFullYear(0, 1, 29);
      expected.setHours(10, 20, 0, 0);

      expect(+yuga("2024-02-29 10:20").set("year", 0)).toBe(+expected);
      expect(yuga("2024-02-29 10:20").set("year", 1).day).toBe(28);
    });

    it("should invalidate non-finite values", () => {
      const local = yuga("2024-01-31 10:20:30.040");

      for (const value of [Number.NaN, Infinity, -Infinity, 1.5]) {
        for (const field of ["year", "month", "day", "hour"] as const) {
          expect(local.set(field, value).isValid()).toBe(false);
        }
      }
    });

    it("should set across DST transitions in the system time zone", () => {
      // NOTE: The pin is for the data (New York's transitions), Temporal is the reference.
      useSystemZone("America/New_York");

      for (const [date, field, unit, value] of [
        ["2024-03-09 02:30", "day", "date", 10],
        ["2024-02-10 02:30", "month", "month", 3],
        ["2023-03-10 02:30", "year", "year", 2024],
        ["2024-11-02 01:30", "day", "date", 3],
      ] as const) {
        expect(+yuga(date).set(field, value)).toBe(
          setWall(date, unit, unit === "month" ? value - 1 : value)
        );
      }
      // NOTE: A day the month doesn't have is clamped to its end.
      expect(yuga("2024-01-31 12:00").set("month", 2).format("YYYY-MM-DD HH:mm")).toBe(
        "2024-02-29 12:00"
      );
      expect(yuga("2024-02-29 12:00").set("year", 2023).format("YYYY-MM-DD HH:mm")).toBe(
        "2023-02-28 12:00"
      );
    });
  });

  describe("Strings in UTC or with an offset", () => {
    it.each([
      "2024-05-15T10:20:30Z",
      "2024-05-15T10:20:30.123Z",
      "2024-05-15T10:20:30+02:00",
      "2024-05-15T10:20:30-02:00",
      "2024-05-15T10:20:30.5+0530",
      "2024-05-15 10:20:30-0530",
      "2024-05-15T10:20-12:00",
      "2024-05-15T10:20:30+14:00",
      "20240515T102030+0200",
      // NOTE: A `-` in the date (not after a time separator) is still read by the regex as local time.
      "2024-1230",
      "2024-05-12:30",
      "2024-05-15-02:00",
      "2024-05-15T10:20:30+2:00",
      "2024-05-15T10:20:30 +02:00",
      "Wed May 15 2024 10:20:30 GMT+0200",
    ])("should parse %j", (value) => {
      expect(yuga(value).valueOf()).toBe(dayjs(value).valueOf());
      expect(yuga(value).hour).toBe(dayjs(value).hour());
    });
  });

  describe("Now", () => {
    it("should be Date.now", () => {
      vi.useFakeTimers({ now: new Date(2024, 4, 15, 10, 20, 30, 40) });

      try {
        expect(+yuga()).toBe(+dayjs());
        expect(yuga().hour).toBe(dayjs().hour());
        expect(+new Yuga({ utc: true })).toBe(+dayjs.utc());
        expect(new Yuga({ utc: true }).hour).toBe(dayjs.utc().hour());
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("ISO weeks, quarters and comparisons (moment)", () => {
    const dates = [
      "2021-01-03",
      "2021-01-04",
      "2020-12-31",
      "2024-05-15 10:20",
      "2024-12-30",
      "2026-12-31",
      "2027-01-01",
    ];

    it.each(dates)("should get the week and quarter of %s", (date) => {
      expect(yuga(date).weekOfYear).toBe(moment(date).isoWeek());
      expect(yuga(date).quarter).toBe(moment(date).quarter());
    });

    it.each(dates)("should compare %s by unit", (date) => {
      const later = "2024-05-16 00:00";

      for (const unit of ["year", "quarter", "month", "week", "isoWeek", "day", "hour"] as const) {
        for (const other of [later, "2024-05-12", "2024-05-18 23:59", "2024-05-19", date]) {
          expect(yuga(date).isSameOrBefore(other, unit)).toBe(
            moment(date).isSameOrBefore(other, unit)
          );
          expect(yuga(date).isSameOrAfter(other, unit)).toBe(
            moment(date).isSameOrAfter(other, unit)
          );
        }
      }
    });
  });
});
