import { yuga } from "@/index.js";
import { interval } from "@/plugin/interval/index.js";
import { describe, expect, it } from "vitest";

yuga.plug(interval);

const value = yuga.interval("2020-01-01", "2020-03-01");
const months = yuga.interval("2020-01-01", "2020-06-01");
const invalid = yuga.interval("2020-03-01", "2020-01-01");

/**
 * Values no method may throw for.
 */
const exotic: unknown[] = [
  undefined,
  null,
  0,
  -1,
  1.5,
  Number.NaN,
  Infinity,
  -Infinity,
  1e21,
  8.64e15,
  -8.64e15,
  1n,
  -(10n ** 30n),
  Symbol("s"),
  "",
  "garbage",
  "2020-01-15/2020-03-01",
  "a".repeat(100_000),
  {},
  [],
  Object.create(null),
  () => 1,
  new Date(Number.NaN),
  Temporal.PlainDate.from("2020-01-01"),
  Temporal.Duration.from({ years: 1 }),
  yuga("2020-01-15"),
  yuga(null),
  yuga.duration(1, "day"),
  value,
  invalid,
];

/**
 * The time a call took, in milliseconds.
 */
const timed = (call: () => unknown): number => {
  const start = performance.now();

  call();

  return performance.now() - start;
};

describe("Interval never throws", () => {
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(value)).filter(
    (name) => name !== "constructor"
  ) as (keyof yuga.Interval)[];

  it.each(methods)("should answer %s for any argument without a throw", (name) => {
    for (const receiver of [value, invalid])
      for (const first of exotic)
        for (const second of [undefined, null, "day", "bogus", Symbol("u"), 1n, {}]) {
          expect(() => {
            const result = (<(...args: unknown[]) => unknown>receiver[name])(first, second);

            // NOTE: A generator runs on its first steps.
            if (result && typeof result === "object" && Symbol.iterator in result) {
              let count = 0;

              for (const _ of <Iterable<unknown>>result) if (++count > 3) break;
            }
          }).not.toThrow();
        }
  });

  it("should read null options as none", () => {
    expect(value.length("day", <never>null)).toBe(60);
  });

  it.each([
    ["overlaps", true],
    ["abuts", false],
    ["engulfs", true],
    ["isSame", false],
  ] as const)("should read other values with yuga.interval() in %s", (name, expected) => {
    expect(value[name](<never>"2020-01-15/2020-03-01")).toBe(expected);

    for (const other of [null, undefined, Number.NaN, Symbol("s"), "garbage", {}])
      expect(value[name](<never>other)).toBe(false);
  });

  it("should read other values with yuga.interval() in the set operations", () => {
    expect(value.intersection(<never>"2020-01-15/2020-03-01")?.toISOString()).toBe(
      yuga.interval("2020-01-15", "2020-03-01").toISOString()
    );
    expect(value.union(<never>"2020-02-01/2020-04-01").end.format("YYYY-MM-DD")).toBe("2020-04-01");
    expect(value.difference(<never>"2020-02-01/2020-04-01")).toHaveLength(1);

    // NOTE: `undefined` is now to now, an empty interval.
    for (const other of [null, 0n, Symbol("s"), "garbage", {}]) {
      expect(value.intersection(<never>other)).toBeNull();
      expect(value.union(<never>other).isValid()).toBe(false);
      expect(value.difference(<never>other)).toHaveLength(1);
    }
  });

  it.each([0, undefined, null, "x", {}, Symbol("s"), [0, value], [null, value], [yuga(), value]])(
    "should merge and xor %s without a throw",
    (intervals) => {
      expect(Array.isArray(yuga.interval.merge(<never>intervals))).toBe(true);
      expect(Array.isArray(yuga.interval.xor(<never>intervals))).toBe(true);
    }
  );

  it("should merge and xor no list as none", () => {
    expect(yuga.interval.merge(<never>0)).toEqual([]);
    expect(yuga.interval.merge(<never>undefined)).toEqual([]);
    expect(yuga.interval.xor(<never>null)).toEqual([]);
    expect(yuga.interval.merge(<never>["2020-01-01/2020-02-01", value])).toHaveLength(1);
  });

  it.each([
    ["iterate(0.4, 'ms')", () => [...months.iterate(0.4, "ms")]],
    ["iterate(1e-300, 'ms')", () => [...months.iterate(1e-300, "ms")]],
    ["iterate({ ms: 0.1 })", () => [...months.iterate({ ms: 0.1 })]],
    ["splitBy({ ms: 0.1 })", () => months.splitBy({ ms: 0.1 })],
    ["splitBy(1, 'ms')", () => months.splitBy(1, "ms")],
    ["splitBy(1, 'second')", () => months.splitBy(1, "second")],
    ["divideEqually(1e8)", () => months.divideEqually(1e8)],
    ["divideEqually(yuga())", () => months.divideEqually(<never>yuga())],
  ])("should answer %s with no part, fast", (_, call) => {
    let result: unknown;

    expect(timed(() => (result = call()))).toBeLessThan(1000);
    expect(result).toEqual([]);
  });

  it("should still make up to 100,000 parts", () => {
    expect(yuga.interval(0, 1e5).divideEqually(1e5)).toHaveLength(1e5);
    expect(yuga.interval(0, 1e5).splitBy(1)).toHaveLength(1e5);
    expect(yuga.interval(0, 1e5 + 1).splitBy(1)).toEqual([]);
    expect(months.divideEqually(<never>1n)).toHaveLength(1);
  });

  it("should be invalid in an unknown time zone", () => {
    for (const zone of ["Mars/Phobos", "", "+25:00", Symbol("z"), 1])
      expect(value.tz(<string>zone).isValid()).toBe(false);
  });

  it("should write Invalid Date for an invalid end, and fall back from bad Intl options", () => {
    expect(yuga.interval("2020-01-01", null).toISOString()).toBe("Invalid Date");
    expect(yuga.interval(null, null).toISOString()).toBe("Invalid Date");

    for (const options of [
      { timeZone: "Mars/Phobos" },
      { dateStyle: "bogus" },
      { dateStyle: "short", hour: "numeric" },
      { hour: Symbol("h") },
      { fractionalSecondDigits: 10 },
    ])
      expect(value.formatRange(<never>options)).toBe(value.formatRange());

    expect(value.format("YYYY", <never>Symbol("s"))).toBe("2020 – 2020");
  });
});

describe("Interval units", () => {
  it.each(["bogus", "", "constructor"])("should be NaN, false or none for the unit %j", (unit) => {
    const bogus = <yuga.Unit>unit;

    expect(value.count(bogus)).toBeNaN();
    expect(value.length(bogus)).toBeNaN();
    expect(value.contains("2020-01-15", bogus)).toBe(false);
    expect(value.overlaps(value, bogus)).toBe(false);
    expect(value.isSame(value, bogus)).toBe(false);
    expect(value.splitBy(1, bogus)).toEqual([]);
    expect([...value.iterate(1, bogus)]).toEqual([]);
  });

  it("should count ISO weeks from Monday", () => {
    // NOTE: 2020-01-01 is a Wednesday, `en` weeks start on Sunday.
    const weeks = yuga.interval("2020-01-04", "2020-01-06");

    expect(weeks.count("isoWeek")).toBe(1);
    expect(weeks.count("week")).toBe(2);
    expect(value.length("isoWeek")).toBe(value.length("week"));
    expect(value.splitBy(1, "isoWeek")).toHaveLength(value.splitBy(1, "week").length);
  });

  it("should count with a missing unit in milliseconds", () => {
    expect(value.count()).toBe(value.length());
    expect(value.count(<never>null)).toBe(value.length());
  });
});
