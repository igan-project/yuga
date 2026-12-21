import { setters } from "@/addons/setters/index.js";
import { get } from "@/addons/get/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { type yuga as Types, yuga as base } from "@/index.js";
import { shortUnits, spellings as memo } from "@/internal.js";
import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek.js";
import quarterOfYear from "dayjs/plugin/quarterOfYear.js";
import utc from "dayjs/plugin/utc.js";
import moment from "moment";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { useSystemZone } from "./helpers.js";

const yuga = base.with(bounds, customParseFormat, inputs, diff, locales, get, setters);

dayjs.extend(isoWeek);
dayjs.extend(quarterOfYear);
dayjs.extend(utc);

/**
 * Epochs within the range of dates, without its edges (±8.64e15): Day.js's `tz` and Moment.js's ISO
 * weeks are wrong there (the year 271822 for -271821, `NaN` weeks), and setting the 10th week of
 * the first year leaves the range. `temporal.test.ts` checks the edges against Temporal.
 */
const epochs = arb.epoch({ edges: false });

/**
 * The getters and setters Day.js core has, the same name in both libraries.
 */
const units = ["millisecond", "second", "minute", "hour", "day", "date", "month", "year"] as const;

/**
 * A word with its first letter in uppercase (`"Year"`).
 */
const capitalize = (value: string) => `${value[0]?.toUpperCase()}${value.slice(1)}`;

/**
 * The time zones the units are checked in: the system's (`undefined`), UTC and Berlin.
 */
const zones = [undefined, "UTC", "Europe/Berlin"] as const;

/**
 * An instance at an epoch in a time zone.
 */
const instanceAt = (epoch: number, zone: (typeof zones)[number]): Types.Yuga<"get" | "setters"> =>
  zone === undefined
    ? yuga(epoch)
    : zone === "UTC"
      ? yuga(epoch, { utc: true })
      : yuga(epoch, { zone });

/**
 * The wall clock Temporal reaches by setting a unit of a wall clock: out of range values overflow
 * into the next unit, months and years clamp the date, fractions are truncated.
 */
const setWall = (wall: Temporal.PlainDateTime, unit: (typeof units)[number], value: number) => {
  const whole = Math.trunc(value);

  return {
    millisecond: () => wall.with({ millisecond: 0 }).add({ milliseconds: whole }),
    second: () => wall.with({ second: 0 }).add({ seconds: whole }),
    minute: () => wall.with({ minute: 0 }).add({ minutes: whole }),
    hour: () => wall.with({ hour: 0 }).add({ hours: whole }),
    day: () => wall.add({ days: Math.trunc(wall.day - (wall.dayOfWeek % 7) + value) - wall.day }),
    date: () => wall.with({ day: 1 }).add({ days: whole - 1 }),
    month: () => wall.with({ month: 1, day: 1 }).add({ months: whole }).with({ day: wall.day }),
    year: () => wall.with({ year: whole }),
  }[unit]();
};

/**
 * The value of every unit of a zoned date time, in yuga's terms (0-indexed months, Sunday is 0).
 */
const temporalUnits = (zoned: Temporal.ZonedDateTime) => ({
  millisecond: zoned.millisecond,
  second: zoned.second,
  minute: zoned.minute,
  hour: zoned.hour,
  day: zoned.dayOfWeek % 7,
  date: zoned.day,
  month: zoned.month - 1,
  year: zoned.year,
  week: zoned.weekOfYear,
  quarter: Math.ceil(zoned.month / 3),
});

/**
 * Every unit of an instance, read through its getters.
 */
const unitsOf = (instance: Types.Yuga) => ({
  millisecond: instance.millisecond(),
  second: instance.second(),
  minute: instance.minute(),
  hour: instance.hour(),
  day: instance.day(),
  date: instance.date(),
  month: instance.month(),
  year: instance.year(),
  week: instance.week(),
  quarter: instance.quarter(),
});

/**
 * The cached ISO week of an instance (see `Yuga#w`).
 */
const cached = (instance: object) => (<{ $w?: number }>instance).$w;

describe("Units", () => {
  // NOTE: 2024-05-15 is a Wednesday in ISO week 20, quarter 2.
  const wednesday = yuga(new Date(2024, 4, 15, 10, 20, 30, 40));

  it("should get every unit", () => {
    expect(wednesday.millisecond()).toBe(40);
    expect(wednesday.second()).toBe(30);
    expect(wednesday.minute()).toBe(20);
    expect(wednesday.hour()).toBe(10);
    expect(wednesday.day()).toBe(3);
    expect(wednesday.week()).toBe(20);
    expect(wednesday.date()).toBe(15);
    expect(wednesday.month()).toBe(4);
    expect(wednesday.quarter()).toBe(2);
    expect(wednesday.year()).toBe(2024);
  });

  it("should set the week while keeping the weekday", () => {
    const next = wednesday.week(22);

    expect(next.week()).toBe(22);
    expect(next.day()).toBe(3);
    expect(next.date()).toBe(29);
  });

  it("should cache the week of each instance only", () => {
    // NOTE: The week is cached on first read, the instances made from one compute their own.
    const sunday = yuga(new Date(2024, 4, 19));

    expect(cached(sunday)).toBeUndefined();
    expect(sunday.week()).toBe(20);
    expect(cached(sunday)).toBe(20);
    expect(sunday.week()).toBe(20);
    expect(cached(sunday.clone())).toBeUndefined();
    expect(cached(sunday.locale("en-gb"))).toBeUndefined();
    expect(sunday.clone().add(1, "day").week()).toBe(21);
    expect(sunday.set("date", 26).week()).toBe(21);
    expect(sunday.week(30).week()).toBe(30);
    expect(sunday.locale("en-gb").week()).toBe(20);
    expect(sunday.utc().startOf("year").week()).toBe(1);
    expect(sunday.week()).toBe(20);
    const invalid = yuga(null);

    expect(invalid.week()).toBeNaN();
    expect(cached(invalid)).toBeNaN();
    expect(invalid.week()).toBeNaN();
  });

  it("should use ISO weeks", () => {
    // NOTE: Sunday belongs to the week starting on the previous Monday.
    expect(yuga(new Date(2024, 4, 19)).week()).toBe(20);
    expect(yuga(new Date(2024, 4, 20)).week()).toBe(21);
    // NOTE: 2021-01-03 (Sunday) belongs to the last week of 2020.
    expect(yuga(new Date(2021, 0, 3)).week()).toBe(53);
    expect(yuga(new Date(2021, 0, 4)).week()).toBe(1);
  });

  it("should resolve long and plural units", () => {
    expect(yuga.$.unit("minutes")).toBe("m");
    expect(yuga.$.unit("quarter")).toBe("q");
    // NOTE: The lookup table itself isn't exposed (it was `yuga.$.short`).
    expect("short" in yuga.$).toBe(false);
    expect(wednesday.get("years")).toBe(2024);
  });

  it("should get every unit spelling, caching the known mixed-case ones", () => {
    const hour = wednesday.hour();

    for (const unit of ["Hour", "HOURS", "hOuR", "h", "hour"]) {
      expect(wednesday.get(<Types.Unit>unit)).toBe(hour);
    }

    expect(wednesday.get("ms")).toBe(wednesday.millisecond());
    expect(wednesday.get("w")).toBe(wednesday.week());
    expect(wednesday.get("Quarter")).toBe(wednesday.quarter());
    expect(wednesday.get(<Types.Unit>"nope")).toBeNaN();
    expect(wednesday.get("isoWeek")).toBe(wednesday.week());
    expect(yuga(null).get("year")).toBeNaN();
  });

  it("should have no unit for anything but a string", () => {
    // NOTE: Day.js reads `String` of it, `["isoWeek"]` would be a locale's week (`"week"`).
    for (const value of [["day"], ["isoWeek"], { toString: () => "day" }, 1, Symbol("day")]) {
      expect(yuga.$.unit(<never>value)).toBeNull();
      expect(
        yuga("2024-05-15")
          .startOf(<never>value)
          .isValid()
      ).toBe(false);
      expect(
        yuga("2024-05-15")
          .add(1, <never>value)
          .isValid()
      ).toBe(false);
    }
  });

  it("should bound the memo and never memoise unknown units", () => {
    expect(memo["Nope"]).toBeUndefined();
    expect(yuga.$.unit(<Types.Unit>"Nope")).toBeNull();
    expect(memo["Nope"]).toBeUndefined();

    // NOTE: Every case of `milliseconds` is a known spelling, only the first ones are memoised.
    const name = "milliseconds";
    const before = Object.keys(memo).length;
    const known = Object.keys(shortUnits).length;

    for (let mask = 1; mask < 1024; mask++) {
      const spelling = [...name].map((c, i) => (mask & (1 << i) ? c.toUpperCase() : c)).join("");

      expect(yuga.$.unit(<Types.Unit>spelling)).toBe("ms");
    }

    expect(Object.keys(memo).length - before).toBeLessThanOrEqual(64);
    expect(Object.keys(shortUnits)).toHaveLength(known);
  });

  it("should be valid", () => {
    expect(yuga().isValid()).toBe(true);
    expect(yuga(null).isValid()).toBe(false);
  });
});

describe("Comparison", () => {
  const earlier = yuga(new Date(2024, 0, 1));
  const later = yuga(new Date(2024, 0, 2));

  it("should compare by value", () => {
    expect(earlier.isBefore(later)).toBe(true);
    expect(earlier.isAfter(later)).toBe(false);
    expect(later.isAfter(earlier)).toBe(true);
    expect(earlier.isSameOrBefore(earlier)).toBe(true);
    expect(later.isSameOrAfter(earlier)).toBe(true);
    expect(earlier.isSame(later)).toBe(false);
  });

  it("should compare with non-yuga values", () => {
    expect(earlier.isBefore(new Date(2024, 0, 2))).toBe(true);
    expect(earlier.isSame(+new Date(2024, 0, 1))).toBe(true);
    expect(later.isAfter("2023-12-31T00:00:00Z")).toBe(true);
    expect(earlier.isSame(null)).toBe(false);
  });

  it("should compare by unit", () => {
    expect(earlier.isSame(later, "month")).toBe(true);
    expect(earlier.isBefore(later, "date")).toBe(true);
  });

  it("should compare the whole period of the unit", () => {
    const may2023 = yuga(new Date(2023, 4, 15));
    const may2024 = yuga(new Date(2024, 4, 1));

    expect(may2023.isSame(may2024, "month")).toBe(false);
    expect(may2023.isBefore(may2024, "month")).toBe(true);
    expect(may2024.isSame(new Date(2024, 4, 31, 23, 59), "month")).toBe(true);
    expect(may2024.isSame(new Date(2024, 5, 30), "quarter")).toBe(true);
    expect(may2024.isSame(new Date(2024, 6, 1), "quarter")).toBe(false);
    expect(may2024.isSameOrAfter(new Date(2024, 4, 1, 12), "day")).toBe(true);
  });

  it("should compare weeks of the locale (Sunday to Saturday in en) the same as Day.js", () => {
    // NOTE: 2024-05-13 is a Monday, its en week is Sunday 2024-05-12 to Saturday 2024-05-18.
    const monday = yuga(new Date(2024, 4, 13));
    const expected = dayjs(new Date(2024, 4, 13));

    for (const other of [
      new Date(2024, 4, 12),
      new Date(2024, 4, 11, 23, 59),
      new Date(2024, 4, 18, 23, 59),
      new Date(2024, 4, 19),
    ]) {
      expect(monday.isSame(other, "week")).toBe(expected.isSame(other, "week"));
      expect(monday.isBefore(other, "week")).toBe(expected.isBefore(other, "week"));
      expect(monday.isAfter(other, "week")).toBe(expected.isAfter(other, "week"));
    }
    expect(monday.isSame(new Date(2024, 4, 19), "week")).toBe(false);
  });

  it("should compare ISO weeks (Monday to Sunday) the same as Moment.js", () => {
    const monday = yuga(new Date(2024, 4, 13));

    for (const other of [new Date(2024, 4, 12), new Date(2024, 4, 19, 23), new Date(2024, 4, 20)]) {
      expect(monday.isSame(other, "isoWeek")).toBe(
        moment(new Date(2024, 4, 13)).isSame(other, "isoWeek")
      );
    }
    expect(monday.isSame(new Date(2024, 4, 19, 23), "isoWeek")).toBe(true);
  });

  it("should compare weeks in the instance's locale", () => {
    // NOTE: en-gb weeks start on Monday, the Sunday before is the previous week.
    const monday = yuga(new Date(2024, 4, 13)).locale("en-gb");

    expect(monday.isSame(new Date(2024, 4, 19), "week")).toBe(true);
    expect(monday.isSame(new Date(2024, 4, 12), "week")).toBe(false);
  });
});

describe("Format parsing", () => {
  it("should parse quarters into the first month of the quarter", () => {
    expect(yuga("2024 3", "YYYY Q").month()).toBe(6);
  });

  it("should parse date-only strings as local midnight", () => {
    // NOTE: Same as Day.js, unlike `Date` which reads date-only ISO 8601 strings as UTC.
    expect(+yuga("2024-05-15")).toBe(+new Date(2024, 4, 15));
    expect(+yuga("2024-05")).toBe(+new Date(2024, 4, 1));
    expect(+yuga("2024")).toBe(+new Date(2024, 0, 1));
  });

  it("should parse ISO 8601 strings natively, with or without the default format", () => {
    const iso = "2024-05-15T10:20:30.040Z";

    expect(+yuga(iso)).toBe(Date.parse(iso));
    expect(+yuga("2024-05-15T10:20:30Z", "YYYY-MM-DDTHH:mm:ssZ")).toBe(
      Date.UTC(2024, 4, 15, 10, 20, 30)
    );
  });

  it("should reuse a format across calls", () => {
    expect(yuga("2024-05-15", "YYYY-MM-DD").date()).toBe(15);
    expect(yuga("2023-01-02", "YYYY-MM-DD").year()).toBe(2023);
  });

  it("should handle formats named after object properties", () => {
    expect(yuga("constructor", "constructor").isValid()).toBe(false);
  });

  it("should parse meridiem", () => {
    expect(yuga("2024-01-01 03:15 PM", "YYYY-MM-DD hh:mm A").hour()).toBe(15);
    expect(yuga("2024-01-01 12:15 am", "YYYY-MM-DD hh:mm a").hour()).toBe(0);
    expect(yuga("2024-01-01 12:15 PM", "YYYY-MM-DD hh:mm A").hour()).toBe(12);
    expect(yuga("2024-01-01 09:15 AM", "YYYY-MM-DD hh:mm A").minute()).toBe(15);
  });
});

/**
 * Every spelling of a unit: short, long, plural, capitalized and uppercase.
 */
const spellings = (short: string, long: string) => [
  short,
  long,
  `${long}s`,
  capitalize(long),
  capitalize(`${long}s`),
  long.toUpperCase(),
  `${long}s`.toUpperCase(),
];

describe("Unit spellings", () => {
  const instance = yuga("2024-05-15 10:20:30.040");
  const expected = dayjs("2024-05-15 10:20:30.040");

  it.each([
    ["ms", "millisecond"],
    ["s", "second"],
    ["m", "minute"],
    ["h", "hour"],
    ["d", "day"],
    ["D", "date"],
    ["M", "month"],
    ["y", "year"],
  ] as const)("should get and set %s (%s) by every spelling the same as Day.js", (short, long) => {
    for (const spelling of spellings(short, long)) {
      const unit = spelling as Types.Unit;

      expect(instance.get(unit)).toBe(instance[long]());
      expect(instance.get(unit)).toBe(expected.get(spelling as dayjs.UnitType));
      expect(+instance.set(unit, 3)).toBe(+instance[long](3));
      expect(+instance.set(unit, 3)).toBe(+expected.set(spelling as dayjs.UnitType, 3));
    }
  });

  it.each([
    ["w", "week"],
    ["q", "quarter"],
  ] as const)("should get and set %s (%s) by every spelling", (short, long) => {
    for (const spelling of [...spellings(short, long), short.toUpperCase()]) {
      const unit = spelling as Types.Unit;

      expect(instance.get(unit)).toBe(instance[long]());
      expect(+instance.set(unit, 3)).toBe(+instance[long](3));
    }
    expect(instance.get("Q")).toBe(2);
    expect(instance.get("W" as Types.Unit)).toBe(20);
  });

  it("should keep the short D and M case-sensitive the same as Day.js", () => {
    expect([instance.get("D"), instance.get("d")]).toEqual([15, 3]);
    expect([instance.get("M"), instance.get("m")]).toEqual([4, 20]);
    expect([instance.get("D"), instance.get("d")]).toEqual([expected.get("D"), expected.get("d")]);
    expect([instance.get("M"), instance.get("m")]).toEqual([expected.get("M"), expected.get("m")]);
    expect(instance.set("D", 1).date()).toBe(1);
    expect(instance.set("d", 1).date()).toBe(13);
    expect(instance.set("M", 0).month()).toBe(0);
    expect(instance.set("m", 0).month()).toBe(4);
  });

  it("should read the other short units case-insensitively (Day.js only reads lowercase)", () => {
    for (const [spelling, value] of [
      ["MS", 40],
      ["S", 30],
      ["H", 10],
      ["Y", 2024],
    ] as const) {
      expect(instance.get(spelling as Types.Unit)).toBe(value);
    }
  });

  it("should be NaN or invalid for unknown units (Day.js ignores them)", () => {
    for (const spelling of ["foo", "", "constructor", "toString", "__proto__"]) {
      const unit = spelling as Types.Unit;

      expect(instance.get(unit)).toBeNaN();
      expect(instance.set(unit, 1).isValid()).toBe(false);
      expect(+expected.set(spelling as dayjs.UnitType, 1)).toBe(+instance);
    }
  });

  it("should read isoWeek as the ISO week", () => {
    expect(instance.get("isoWeek")).toBe(instance.week());
    expect(+instance.set("isoWeeks", 3)).toBe(+instance.week(3));
    expect(+instance.add(1, "isoWeek")).toBe(+instance.add(1, "week"));
    expect(instance.diff(instance.add(2, "w"), "isoWeek")).toBe(-2);
  });
});

describe("Getters", () => {
  const examples = [
    0,
    -1,
    Date.UTC(2024, 1, 29, 12),
    Date.UTC(2000, 1, 29, 23, 59, 59, 999),
    Date.UTC(1999, 11, 31, 23, 59, 59, 999),
    // NOTE: The New York and Berlin DST transitions of 2024, and a millisecond before them.
    Date.UTC(2024, 2, 10, 7),
    Date.UTC(2024, 2, 10, 7) - 1,
    Date.UTC(2024, 10, 3, 6),
    Date.UTC(2024, 10, 3, 6) - 1,
    Date.UTC(2024, 2, 31, 1),
    Date.UTC(2024, 2, 31, 1) - 1,
    Date.UTC(2024, 9, 27, 1),
    Date.UTC(2024, 9, 27, 1) - 1,
    // NOTE: 1985-04-28 02:00 in Berlin, which Day.js reads as 03:00 with "now" after New York's DST.
    483_494_400_000,
  ];

  test.prop([epochs, fc.constantFrom(...zones)], {
    numRuns: 300,
    examples: examples.flatMap((epoch) =>
      zones.map((zone): [number, (typeof zones)[number]] => [epoch, zone])
    ),
  })("should get every unit in any time zone the same as Temporal", (epoch, zone) => {
    const instance = instanceAt(epoch, zone);
    const zoned = new Temporal.ZonedDateTime(
      BigInt(epoch) * 1_000_000n,
      zone ?? Temporal.Now.timeZoneId()
    );
    const expected = temporalUnits(zoned);

    for (const unit of units) {
      expect(instance[unit]()).toBe(expected[unit]);
      expect(instance.get(unit)).toBe(expected[unit]);
    }
    expect(unitsOf(instance)).toEqual(temporalUnits(zoned));
  });

  test.prop([epochs], { numRuns: 150, examples: examples.map((epoch) => [epoch]) })(
    "should get the ISO week and the quarter the same as Moment.js",
    (epoch) => {
      const instance = yuga(epoch);
      const expected = moment(epoch);

      expect(instance.week()).toBe(expected.isoWeek());
      expect(instance.quarter()).toBe(expected.quarter());
      expect(yuga(epoch, { utc: true }).week()).toBe(moment.utc(epoch).isoWeek());
      expect(yuga(epoch, { utc: true }).quarter()).toBe(moment.utc(epoch).quarter());
    }
  );

  it("should get the ISO week around every new year the same as Moment.js", () => {
    for (let year = 1990; year <= 2040; year += 1) {
      for (let day = -7; day <= 7; day += 1) {
        const date = new Date(year, 0, day, 12);

        expect(yuga(date).week()).toBe(moment(date).isoWeek());
        expect(yuga(date).quarter()).toBe(moment(date).quarter());
      }
    }
  });

  it("should get the first and last ISO weeks", () => {
    // NOTE: 2020 has 53 ISO weeks, January 1st 2021 (a Friday) is still in its 53rd.
    expect(yuga("2020-12-31").week()).toBe(53);
    expect(yuga("2021-01-01").week()).toBe(53);
    expect(yuga("2021-01-04").week()).toBe(1);
    // NOTE: December 30th 2024 (a Monday) is already in the first week of 2025.
    expect(yuga("2024-12-29").week()).toBe(52);
    expect(yuga("2024-12-30").week()).toBe(1);
    expect(yuga("2026-01-01").week()).toBe(1);
  });

  it("should get the quarter of every month", () => {
    for (let month = 0; month < 12; month += 1) {
      expect(yuga(new Date(2024, month, 15)).quarter()).toBe(Math.floor(month / 3) + 1);
      expect(yuga(new Date(2024, month, 15)).quarter()).toBe(
        moment(new Date(2024, month, 15)).quarter()
      );
    }
  });
});

describe("Setters", () => {
  const values = [
    -1000, -366, -61, -25, -13, -8, -7, -1.5, -1, -0.5, -0, 0, 0.5, 1, 1.9, 6, 7, 11, 12, 13, 23,
    24, 28, 29, 30, 31, 32, 59, 60, 61, 365, 366, 999, 1000, 1e4,
  ];
  const dates = [
    "2024-05-15 10:20:30.040",
    "2024-01-31 23:59:59.999",
    "2024-02-29 00:00",
    "2023-12-31 12:00",
    // NOTE: The New York DST days.
    "2024-03-10 01:30",
    "2024-11-03 01:30",
  ];

  it.each(units.filter((unit) => unit !== "year"))(
    "should overflow and underflow the %s the same as Temporal, and as Day.js in UTC",
    (unit) => {
      const zone = Temporal.Now.timeZoneId();

      for (const date of dates) {
        const wall = Temporal.PlainDateTime.from(date.replace(" ", "T"));

        for (const value of values) {
          const moved = setWall(wall, unit, value);
          // NOTE: Temporal's `with` keeps the offset of the instance where the wall clock allows
          // it, in a repeated hour, the same as yuga (Day.js takes the earlier one).
          const expected = wall.toZonedDateTime(zone).with(
            {
              year: moved.year,
              month: moved.month,
              day: moved.day,
              hour: moved.hour,
              minute: moved.minute,
              second: moved.second,
              millisecond: moved.millisecond,
            },
            { disambiguation: "compatible", offset: "prefer" }
          ).epochMilliseconds;

          expect(+yuga(date)[unit](value)).toBe(expected);
          expect(+yuga(date).set(unit, value)).toBe(expected);
          expect(+yuga(date, { utc: true })[unit](value)).toBe(+dayjs.utc(date)[unit](value));
          expect(+yuga(date, { utc: true }).set(unit, value)).toBe(
            +dayjs.utc(date).set(unit, value)
          );
        }
      }
    }
  );

  it("should set the year, truncated and clamped, the same as Day.js", () => {
    for (const zone of [undefined, "UTC"] as const) {
      for (const date of dates) {
        const instance = zone ? yuga(date, { utc: true }) : yuga(date);
        const expected = zone ? dayjs.utc(date) : dayjs(date);

        // NOTE: Not the years 0-99, Day.js reads those as 1900-1999.
        for (const value of [
          -1000, -100.5, 100, 1899, 1970, 2000, 2023, 2023.9, 2024, 2100, 9999,
        ]) {
          expect(+instance.year(value)).toBe(+expected.year(value));
        }
      }
    }
  });

  it.each(units)("should set the %s in Berlin the same as Temporal", (unit) => {
    for (const date of [
      "2024-05-15T10:20:30.040",
      "2024-01-31T23:59:59.999",
      "2024-03-31T01:30",
      "2024-10-27T02:30",
    ]) {
      const wall = Temporal.PlainDateTime.from(date);
      const instance = yuga.tz(wall, "Europe/Berlin");

      for (const value of values) {
        const moved = setWall(wall, unit, value);
        const expected = moved.toZonedDateTime("Europe/Berlin");

        expect(instance[unit](value).$e).toBe(expected.epochMilliseconds);
        expect(instance[unit](value).$z).toBe("Europe/Berlin");
      }
    }
  });
});

describe("Clamping", () => {
  it.each([
    ["2024-01-31", "month", 1],
    ["2023-01-31", "month", 1],
    ["2024-03-31", "month", 3],
    ["2024-08-31", "month", -1],
    ["2024-08-31", "month", -2],
    ["2024-01-31", "month", 13],
    ["2024-01-31", "month", 1.9],
    ["2024-10-31", "month", 10],
    ["2024-02-29", "year", 2023],
    ["2024-02-29", "year", 2025],
    ["2024-02-29", "year", 2028],
    ["2024-02-29", "year", 2100],
    ["2024-02-29", "year", 2000],
    ["2024-02-29", "year", 1900],
    ["2024-12-31", "year", 2023],
  ] as const)("should clamp %s set to %s %d the same as Day.js", (date, unit, value) => {
    for (const time of ["", " 10:20:30.040"]) {
      expect(+yuga(date + time).set(unit, value)).toBe(+dayjs(date + time).set(unit, value));
      expect(+yuga(date + time, { utc: true }).set(unit, value)).toBe(
        +dayjs.utc(date + time).set(unit, value)
      );
    }
  });

  it("should clamp to the last day of the month", () => {
    expect(yuga("2024-01-31").month(1).format("YYYY-MM-DD")).toBe("2024-02-29");
    expect(yuga("2023-01-31").month(1).format("YYYY-MM-DD")).toBe("2023-02-28");
    expect(yuga("2024-02-29").year(2100).format("YYYY-MM-DD")).toBe("2100-02-28");
    expect(yuga("2024-02-29").year(2000).format("YYYY-MM-DD")).toBe("2000-02-29");
    expect(yuga.tz("2024-03-31 10:00", "Europe/Berlin").month(1).format("YYYY-MM-DD HH:mm")).toBe(
      "2024-02-29 10:00"
    );
  });

  it("should not clamp the date and the day, those overflow", () => {
    expect(yuga("2024-01-31").date(32).format("YYYY-MM-DD")).toBe("2024-02-01");
    expect(yuga("2024-02-29").date(30).format("YYYY-MM-DD")).toBe("2024-03-01");
    expect(yuga("2024-03-01").date(0).format("YYYY-MM-DD")).toBe("2024-02-29");
    expect(yuga("2023-03-01").date(0).format("YYYY-MM-DD")).toBe("2023-02-28");
  });
});

describe("Weekdays", () => {
  it("should move across week boundaries the same as Day.js", () => {
    // NOTE: A Sunday, a Wednesday and a Saturday, at the end of a month and of a year.
    for (const date of [
      "2024-05-12",
      "2024-05-15",
      "2024-05-18",
      "2024-12-31 10:20",
      "2024-03-10 02:30",
    ]) {
      for (let value = -15; value <= 15; value += 1) {
        expect(+yuga(date).day(value)).toBe(+dayjs(date).day(value));
        expect(+yuga(date, { utc: true }).day(value)).toBe(+dayjs.utc(date).day(value));
      }
    }
  });

  it("should keep Sunday as 0 and move within the Sunday to Saturday week", () => {
    const wednesday = yuga("2024-05-15");

    expect(wednesday.day(0).format("ddd YYYY-MM-DD")).toBe("Sun 2024-05-12");
    expect(wednesday.day(6).format("ddd YYYY-MM-DD")).toBe("Sat 2024-05-18");
    expect(wednesday.day(7).format("ddd YYYY-MM-DD")).toBe("Sun 2024-05-19");
    expect(wednesday.day(-1).format("ddd YYYY-MM-DD")).toBe("Sat 2024-05-11");
    expect(wednesday.day(-7).format("ddd YYYY-MM-DD")).toBe("Sun 2024-05-05");
  });
});

describe("ISO weeks and quarters (Moment.js)", () => {
  test.prop([epochs, fc.constantFrom(-1, 0, 1, 2, 26, 52, 53, 54)], { numRuns: 500 })(
    "should set the ISO week the same as Moment.js",
    (epoch, value) => {
      expect(+yuga(epoch).week(value)).toBe(+moment(epoch).isoWeek(value));
      expect(+yuga(epoch, { utc: true }).week(value)).toBe(+moment.utc(epoch).isoWeek(value));
    }
  );

  it("should round the days of a fractional week the same as Day.js and Moment.js", () => {
    // NOTE: Week 1.5 of a date in week 1 is 3.5 days later, rounded to 4. Moment.js rounds negative
    // halves away from zero (week 0.5 is 3.5 days earlier, rounded to 4), Day.js to 3.
    const friday = yuga("2019-01-04 10:20");

    for (const value of [1.2, 1.5, 1.8, 2.5, 0.4, 0.6]) {
      const expected = moment("2019-01-04 10:20").isoWeek(value);

      expect(+friday.week(value)).toBe(+expected);
      expect(+friday.week(value)).toBe(+dayjs("2019-01-04 10:20").isoWeek(value));
    }
    expect(+friday.week(0.5)).toBe(+dayjs("2019-01-04 10:20").isoWeek(0.5));
  });

  it("should set the ISO week around every new year the same as Moment.js", () => {
    for (let year = 2015; year <= 2030; year += 1) {
      for (let day = -3; day <= 3; day += 1) {
        const date = new Date(year, 0, day, 10, 20);

        for (const value of [1, 52, 53]) {
          expect(+yuga(date).week(value)).toBe(+moment(date).isoWeek(value));
        }
      }
    }
  });

  test.prop([epochs, fc.constantFrom(-1, 0, 1, 2, 3, 4, 5, 8)], { numRuns: 500 })(
    "should set the quarter the same as Moment.js when the date exists",
    (epoch, value) => {
      // NOTE: The 1st to the 28th exist in every month, see the clamping below.
      const instance = yuga(epoch).date(15);
      // NOTE: Moment.js is mutable, every setter starts from a new object.
      const expected = moment(epoch).date(15).quarter(value);

      // NOTE: A wall clock repeated by a DST fall back has two instants: Moment.js picks the earlier,
      // `quarter` keeps the instance's offset (Temporal's `with`, `offset: "prefer"`), both are right.
      const wall = expected.format("YYYY-MM-DD HH:mm:ss.SSS");

      if (
        [-36e5, -18e5, 18e5, 36e5].some(
          (shift) => moment(+expected + shift).format("YYYY-MM-DD HH:mm:ss.SSS") === wall
        )
      )
        return;

      expect(+instance.quarter(value)).toBe(+expected);
      expect(instance.quarter(value).quarter()).toBe(expected.quarter());
    }
  );

  it("should clamp the date when setting the quarter the same as Day.js and Moment.js", () => {
    // NOTE: May 31st in the first quarter is February 31st, which is clamped to February 29th.
    expect(yuga("2024-05-31").quarter(1).format("YYYY-MM-DD")).toBe("2024-02-29");
    expect(yuga("2024-01-31").quarter(2).format("YYYY-MM-DD")).toBe("2024-04-30");

    for (const date of ["2024-01-31", "2024-05-31", "2023-08-31", "2024-12-31", "2024-03-30"]) {
      for (const value of [-1, 0, 1, 2, 3, 4, 5]) {
        const instance = yuga(date).quarter(value);

        expect(+instance).toBe(+moment(date).quarter(value));
        expect(+instance).toBe(+dayjs(date).quarter(value));
      }
    }
  });

  test.prop([epochs], { numRuns: 120 })(
    "should get the week and quarter in Berlin the same as Temporal",
    (epoch) => {
      const zoned = new Temporal.ZonedDateTime(BigInt(epoch) * 1_000_000n, "Europe/Berlin");
      const instance = yuga(epoch, { zone: "Europe/Berlin" });

      expect(instance.week()).toBe(zoned.weekOfYear);
      expect(instance.quarter()).toBe(Math.ceil(zoned.month / 3));
      expect(instance.week(10).toTemporal()!.weekOfYear).toBe(10);
      expect(instance.week(10).day()).toBe(instance.day());
    }
  );
});

describe("DST transition days", () => {
  it.each([
    ["America/New_York", "2024-03-10"],
    ["America/New_York", "2024-11-03"],
    ["Europe/Berlin", "2024-03-31"],
    ["Europe/Berlin", "2024-10-27"],
  ])("should get and set every hour in %s on %s the same as Temporal", (zone, date) => {
    const midnight = Temporal.PlainDate.from(date).toZonedDateTime(zone);
    const instance = yuga(midnight);

    for (let minutes = 0; minutes < 25 * 60; minutes += 15) {
      const zoned = midnight.add({ minutes });

      expect(unitsOf(yuga(zoned))).toEqual(temporalUnits(zoned));
      expect(unitsOf(yuga(zoned.epochMilliseconds, { zone }))).toEqual(temporalUnits(zoned));
    }
    for (let hour = 0; hour < 24; hour += 1) {
      for (const minute of [0, 30]) {
        const expected = midnight
          .toPlainDate()
          .toPlainDateTime({ hour, minute })
          .toZonedDateTime(zone);

        expect(instance.hour(hour).minute(minute).$e).toBe(expected.epochMilliseconds);
        expect(instance.set("hour", hour).set("minute", minute).hour()).toBe(expected.hour);
      }
    }
  });

  it("should set across the New York transitions the same as Temporal", () => {
    useSystemZone("America/New_York");

    for (const date of [
      "2024-03-10 00:00",
      "2024-11-03 00:00",
      "2024-03-09 02:30",
      "2024-11-02 01:30",
    ]) {
      for (const [unit, value] of [
        ["hour", 1],
        ["hour", 2],
        ["hour", 3],
        ["minute", 150],
        ["second", 9000],
        ["millisecond", 9e6],
        ["date", 10],
        ["date", 3],
      ] as const) {
        const wall = Temporal.PlainDateTime.from(date.replace(" ", "T"));

        expect(+yuga(date).set(unit, value)).toBe(
          setWall(wall, unit, value).toZonedDateTime("America/New_York").epochMilliseconds
        );
      }
    }
  });
});

describe("Invalid instances", () => {
  const invalids = [
    yuga(null),
    yuga(Number.NaN, { utc: true }),
    yuga("garbage", { zone: "Europe/Berlin" }),
  ];

  it("should get NaN for every unit the same as Day.js", () => {
    for (const invalid of invalids) {
      for (const unit of units) {
        expect(invalid[unit]()).toBeNaN();
        expect(invalid.get(unit)).toBeNaN();
        expect(dayjs(null)[unit]()).toBeNaN();
      }
      expect(invalid.week()).toBeNaN();
      expect(invalid.quarter()).toBeNaN();
    }
  });

  it("should stay invalid after every setter the same as Day.js", () => {
    for (const invalid of invalids) {
      for (const unit of [...units, "week", "quarter"] as const) {
        for (const value of [0, 1, 15, -1]) {
          expect(invalid[unit](value).isValid()).toBe(false);
          expect(invalid.set(unit, value).isValid()).toBe(false);
          expect(invalid.set(unit, value).$z).toBe(invalid.$z);
        }
      }
    }
    for (const unit of units) expect(dayjs(null)[unit](1).isValid()).toBe(false);
  });

  it("should become invalid when a value is out of range or not finite", () => {
    for (const zone of zones) {
      const instance = instanceAt(Date.UTC(2024, 4, 15), zone);
      const expected =
        zone === undefined ? dayjs(Date.UTC(2024, 4, 15)) : dayjs.utc(Date.UTC(2024, 4, 15));

      for (const unit of units) {
        for (const value of [Number.NaN, Infinity, -Infinity, 1e20]) {
          expect(instance[unit](value).isValid()).toBe(false);
          // NOTE: Day.js's `tz` objects don't become invalid, only the system's and UTC are compared.
          expect(instance[unit](value).isValid()).toBe(
            zone === "Europe/Berlin" ? false : expected[unit](value).isValid()
          );
        }
      }
      expect(instance.week(Number.NaN).isValid()).toBe(false);
      expect(instance.quarter(Number.NaN).isValid()).toBe(false);
    }
  });
});

describe("Ends of the range", () => {
  it.each([
    [8.64e15, "Asia/Tokyo"],
    [8.64e15, "UTC"],
    [-8.64e15, "America/New_York"],
    [-8.64e15, "UTC"],
  ])("should read the fields of %d in %s the same as Temporal", (epoch, zone) => {
    const instance = yuga(epoch).tz(zone);
    const temporal = instance.toTemporal();

    expect(instance.isValid()).toBe(true);
    expect([
      instance.year(),
      instance.month() + 1,
      instance.date(),
      instance.day(),
      instance.hour(),
      instance.minute(),
    ]).toEqual([
      temporal!.year,
      temporal!.month,
      temporal!.day,
      temporal!.dayOfWeek % 7,
      temporal!.hour,
      temporal!.minute,
    ]);
  });
});
