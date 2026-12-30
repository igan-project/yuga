import { bounds as boundsAddon } from "@/addons/bounds/index.js";
import { isBetween } from "@/addons/is-between/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import dayjsIsBetween from "dayjs/plugin/isBetween.js";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(isBetween, boundsAddon));

// NOTE: A unit only an addon knows, the decade of the year.
const decade = (value: base.Parsable) => Math.floor(yuga(value).year / 10);

// NOTE: The comparisons are `bounds`', on the factory's own class.
const proto = <Record<string, Function>>Object.getPrototypeOf(yuga());

for (const [name, compare] of <const>[
  ["isSame", (a: number, b: number) => a === b],
  ["isBefore", (a: number, b: number) => a < b],
  ["isAfter", (a: number, b: number) => a > b],
  ["isSameOrBefore", (a: number, b: number) => a <= b],
  ["isSameOrAfter", (a: number, b: number) => a >= b],
]) {
  const original = <Function>proto[name];

  proto[name] = function (this: base.Yuga, that: base.Parsable, unit?: string) {
    return unit === "decade"
      ? compare(decade(this), decade(that))
      : original.call(this, that, unit);
  } as never;
}
dayjs.extend(dayjsIsBetween);

const inclusivities = [undefined, "()", "[]", "[)", "(]"] as const;
const units = [
  undefined,
  "year",
  "month",
  "week",
  "day",
  "hour",
  "minute",
  "second",
  "millisecond",
] as const;

const subjects = [
  "2024-05-15 10:20:30.500",
  "2024-05-10 00:00:00",
  "2024-05-20 23:59:59.999",
  "2024-05-10 08:00",
  "2024-05-20 12:00",
  "2024-06-30",
  "2023-12-31 23:59:59.999",
  "2025-01-01",
  "2024-03-10 03:30",
];

const bounds: [string, string][] = [
  ["2024-05-10", "2024-05-20"],
  ["2024-05-20", "2024-05-10"],
  ["2024-05-15 10:20:30.500", "2024-05-15 10:20:30.500"],
  ["2024-05-10 08:00", "2024-05-20 12:00"],
  ["2024-01-01", "2024-12-31"],
  ["2024-03-10", "2024-03-11"],
];

describe("isBetween", () => {
  // NOTE: Invalid dates are left out: Day.js is true for some of them (`"[]"`, `!isBefore` of an
  // invalid one), a comparison with something invalid is false (see "Bad input").
  it("should match Day.js for every inclusivity, unit and bound order", () => {
    let checked = 0;

    for (const subject of subjects)
      for (const [a, b] of bounds)
        for (const unit of units)
          for (const inclusivity of inclusivities) {
            const expected = dayjs(subject).isBetween(a, b, unit, inclusivity);

            expect(
              yuga(subject).isBetween(a, b, unit, inclusivity),
              `${subject} in ${a}..${b} ${unit} ${inclusivity}`
            ).toBe(expected);
            checked++;
          }

    expect(checked).toBeGreaterThan(2400);
  });

  it("should accept any parsable, instances included", () => {
    const date = yuga("2024-05-15");

    expect(date.isBetween(new Date(2024, 4, 1), yuga("2024-06-01"))).toBe(true);
    expect(date.isBetween(+new Date(2024, 4, 1), "2024-06-01T00:00:00")).toBe(true);
    expect(date.isBetween("2024-05-15", "2024-06-01")).toBe(false);
    expect(date.isBetween("2024-05-15", "2024-06-01", undefined, "[]")).toBe(true);
  });

  it("should treat equal bounds as exclusive unless both are inclusive", () => {
    const date = yuga("2024-05-15");

    expect(date.isBetween(date, date)).toBe(false);
    expect(date.isBetween(date, date, undefined, "[)")).toBe(false);
    expect(date.isBetween(date, date, undefined, "[]")).toBe(true);
  });

  it("should compare by quarter (Day.js core has no quarter unit)", () => {
    const date = yuga("2024-05-15");

    expect(date.isBetween("2024-01-01", "2024-03-31", "quarter", "[]")).toBe(false);
    expect(date.isBetween("2024-04-30", "2024-09-01", "quarter")).toBe(false);
    expect(date.isBetween("2024-04-30", "2024-09-01", "quarter", "[]")).toBe(true);
    expect(date.isBetween("2024-01-01", "2024-09-01", "quarter")).toBe(true);
  });
});

describe("isBetween (default time zone)", () => {
  const kiritimati = yuga.tz.default("Pacific/Kiritimati");

  it("should read string bounds in the default time zone, the same as isAfter and isBefore", () => {
    const date = kiritimati("2024-05-15 12:00");

    expect(read(date).isAfter("2024-05-15 11:00")).toBe(true);
    expect(read(date).isBefore("2024-05-15 13:00")).toBe(true);
    expect(read(date).isBetween("2024-05-15 11:00", "2024-05-15 13:00")).toBe(true);
    expect(read(date).isBetween("2024-05-15 13:00", "2024-05-15 11:00")).toBe(true);
    expect(read(date).isBetween("2024-05-15 12:00", "2024-05-15 13:00")).toBe(false);
    expect(read(date).isBetween("2024-05-15 12:00", "2024-05-15 13:00", undefined, "[)")).toBe(
      true
    );
    expect(read(date).isBetween("2024-05-15 13:00", "2024-05-15 14:00")).toBe(false);
  });

  it("should compare by unit with string bounds in the default time zone", () => {
    const date = kiritimati("2024-05-15 12:00");

    expect(read(date).isBetween("2024-05-14 23:00", "2024-05-16 01:00", "day")).toBe(true);
    expect(read(date).isBetween("2024-05-16 01:00", "2024-05-14 23:00", "day")).toBe(true);
    expect(read(date).isBetween("2024-05-15 01:00", "2024-05-16 01:00", "day")).toBe(false);
    expect(read(date).isBetween("2024-05-15 01:00", "2024-05-16 01:00", "day", "[)")).toBe(true);
  });

  it("should keep the moment of instances, dates and numbers", () => {
    const date = kiritimati("2024-05-15 12:00");
    const from = read(date).subtract(1, "hour");
    const to = read(date).add(1, "hour");

    expect(read(date).isBetween(from, to)).toBe(true);
    expect(read(date).isBetween(to.tz("America/New_York"), from.utc())).toBe(true);
    expect(read(date).isBetween(from.toDate(), to.toDate())).toBe(true);
    expect(read(date).isBetween(from.valueOf(), to.valueOf())).toBe(true);
    expect(read(date).isBetween(to.valueOf(), to.toDate())).toBe(false);
  });

  it("should read string bounds in the system time zone without a default", () => {
    const date = yuga("2024-05-15 12:00");

    expect(date.isBetween("2024-05-15 11:00", "2024-05-15 13:00")).toBe(true);
  });
});

describe("Bad input", () => {
  const date = yuga("2024-05-15");

  it("should be false for an unknown unit, with any inclusivity", () => {
    expect(date.isBetween("2024-01-01", "2024-12-31", <never>"foo")).toBe(false);
    expect(date.isBetween("2024-01-01", "2024-12-31", <never>"foo", "[]")).toBe(false);
  });

  it.each([
    ["an invalid instance", "garbage", "2024-01-01", "2024-12-31"],
    ["an invalid instance between equal bounds", "garbage", "2024-05-15", "2024-05-15"],
    ["an invalid start", "2024-05-15", "garbage", "2024-12-31"],
    ["an invalid end", "2024-05-15", "2024-01-01", "garbage"],
    ["invalid bounds", "2024-05-15", "garbage", "garbage"],
    ["all of them invalid", "garbage", "garbage", "garbage"],
  ])("should be false for %s, with any unit, inclusivity and bound order", (_, value, a, b) => {
    const results = units.flatMap((unit) =>
      inclusivities.flatMap((inclusivity) => [
        yuga(value).isBetween(a, b, unit, inclusivity),
        yuga(value).isBetween(b, a, unit, inclusivity),
      ])
    );

    expect(results).toEqual(results.map(() => false));
  });

  it("should take the units an addon compares by", () => {
    expect(date.isBetween("2010-01-01", "2029-12-31", <never>"decade", "[]")).toBe(true);
    expect(date.isBetween("2020-01-01", "2029-12-31", <never>"decade", "()")).toBe(false);
    expect(date.isBetween("2010-01-01", "2019-12-31", <never>"decade", "[]")).toBe(false);
    expect(date.isBetween("2010-01-01", "2020-12-31", <never>"decade", "()")).toBe(false);
    expect(date.isBetween("2010-01-01", "2020-12-31", <never>"decade", "[]")).toBe(true);
  });
});

describe("isBetween with instances of another factory", () => {
  const first = valid(base.with(isBetween));
  const second = valid(base.with([isBetween, <never>undefined]));

  it("compares with the instances of another factory", () => {
    const day = first("2024-05-15T10:00Z");

    expect(day.isBetween(second("2024-05-14T10:00Z"), second("2024-05-16T10:00Z"))).toBe(true);
    expect(day.isBetween(second("2024-05-15T10:00Z"), second("2024-05-16T10:00Z"))).toBe(false);
  });
});

const tenths = (digit: number) => `2024-05-15T10:00:00.000000${digit}00Z`;

describe("isBetween within a millisecond", () => {
  it("should compare the nanoseconds of the date and of both ends", () => {
    expect(yuga(tenths(5)).isBetween(tenths(4), tenths(6))).toBe(true);
    expect(yuga(tenths(5)).isBetween(yuga(tenths(6)), yuga(tenths(4)))).toBe(true);
    expect(yuga(tenths(5)).isBetween(tenths(7), tenths(9))).toBe(false);
    expect(yuga(tenths(5)).isBetween(tenths(5), tenths(9))).toBe(false);
    expect(yuga(tenths(5)).isBetween(tenths(5), tenths(9), "ns", "[)")).toBe(true);
    expect(yuga(tenths(5)).isBetween(tenths(7), tenths(9), "millisecond", "[]")).toBe(true);
  });
});
