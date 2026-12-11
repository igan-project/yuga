import { advancedFormat } from "@/extension/advanced-format/index.js";
import { calendarSystems } from "@/extension/calendar-systems/index.js";
import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { localizedFormat } from "@/extension/localized-format/index.js";
import { preciseDiff } from "@/extension/precise-diff/index.js";
import { relativeTime } from "@/extension/relative-time/index.js";
import { yuga } from "@/index.js";
import { afterEach, describe, expect, it } from "vitest";

yuga.extend(calendarSystems);
yuga.extend(dayOfYear);
yuga.extend(isLeapYear);
yuga.extend(localizedFormat);
yuga.extend(advancedFormat);
yuga.extend(relativeTime);
yuga.extend(preciseDiff);

/**
 * Every calendar `Intl` has, and the ones it doesn't (`islamic` and `islamic-rgsa` are unknown to
 * Temporal in some engines).
 */
const calendars = [
  ...new Set([...Intl.supportedValuesOf("calendar"), "islamic", "islamic-rgsa", "ethioaa"]),
];

/**
 * The ends of the range of epochs, and 40 days inside them.
 */
const ends = [8.64e15, 8.64e15 - 864e5 * 40, -8.64e15, -8.64e15 + 864e5 * 40];

const zones = [undefined, "Pacific/Kiritimati", "Pacific/Pago_Pago"];

/**
 * Calls a function, its time in milliseconds (it must not throw).
 */
const timed = (call: () => unknown): number => {
  const start = performance.now();

  call();

  return performance.now() - start;
};

afterEach(() => {
  yuga.locale("en");
});

describe("calendar-systems never throws", () => {
  it.each([
    "",
    "year",
    "bogus",
    "DTSTART:garbage\nRRULE:FREQ=DAILY",
    "x".repeat(1e6),
    0,
    1n,
    NaN,
    null,
    {},
    Object.create(null),
    Symbol("s"),
    () => 1,
  ])("should be invalid for the unknown calendar %s", (id) => {
    const calendar = <string>(<unknown>id);
    const instance = yuga("2024-05-15T10:00:00").tz("Asia/Tokyo").locale("fr");

    expect(instance.withCalendar(calendar).isValid()).toBe(false);
    expect(instance.withCalendar(calendar).tz()).toBe("Asia/Tokyo");
    expect(instance.withCalendar(calendar).locale()).toBe("fr");
    expect(yuga.calendar(calendar)).toBe("iso8601");
    expect(yuga.calendar("persian")).toBe("persian");
    expect(yuga.calendar(calendar)).toBe("persian");
    expect(yuga("2024-01-01", { calendar }).calendarId()).toBe("persian");
    yuga.calendar("iso8601");
    expect(yuga("2024-01-01", { calendar }).calendarId()).toBe("iso8601");
    expect(yuga("2024-01-01", { calendar }).isValid()).toBe(true);
  });

  it("should ignore the argument of toPlainDate and toString", () => {
    for (const id of ["chinese", "islamic-umalqura", "hebrew"]) {
      for (const epoch of [Date.UTC(2024, 4, 15), -8.64e15, 8.64e15]) {
        const instance = yuga(epoch).withCalendar(id);

        expect(instance.toPlainDate(...(<[]>(<unknown[]>[1])))?.toString()).toBe(
          yuga(epoch).toPlainDate()?.toString()
        );
        expect(instance.toString(...(<[]>(<unknown[]>[1])))).toBe(yuga(epoch).toString());
        expect(instance.format(<string>(<unknown>1))).toBe(yuga(epoch).format());
      }
    }
  });

  it("should be null or Invalid Date for invalid instances", () => {
    const invalid = yuga(NaN).withCalendar("hebrew");

    expect(invalid.toPlainDate()).toBeNull();
    expect(invalid.toTemporal()).toBeNull();
    expect(invalid.toString()).toBe("Invalid Date");
    expect(invalid.format("MMMM N yyyy")).toBe("Invalid Date");
    expect(invalid.monthCode()).toBe("");
    expect(invalid.daysInMonth()).toBeNaN();
  });

  it("should read a bigint, and be invalid for a symbol, in the setters", () => {
    const instance = yuga("2024-01-15").withCalendar("hebrew");

    expect(+instance.date(<number>(<unknown>1n))).toBe(+instance.date(1));
    expect(+instance.month(<number>(<unknown>2n))).toBe(+instance.month(2));
    expect(+instance.year(<number>(<unknown>5785n))).toBe(+instance.year(5785));
    expect(+instance.date(<number>(<unknown>0n))).toBe(+instance.date(0));
    expect(instance.date(<number>(<unknown>Symbol())).isValid()).toBe(false);
    expect(instance.add(<number>(<unknown>Symbol()), "month").isValid()).toBe(false);
    expect(instance.add(1e21, "month").isValid()).toBe(false);
    expect(instance.add(Infinity, "year").isValid()).toBe(false);
  });

  it("should name a month of a custom locale in English", () => {
    yuga.locale("de_custom", { ...yuga.en, name: "de_custom" });

    expect(yuga("2024-05-15").locale("de_custom").withCalendar("hebrew").format("MMMM")).toBe(
      "Iyar"
    );
  });

  it("should write the month as a number where Intl can't name it", () => {
    const instance = yuga(8.64e15).withCalendar("chinese");

    for (const template of ["MMM", "MMMM", "LLLL", "N", "NNNN", "millisecond", "D MMMM"])
      expect(instance.format(template)).toBeTypeOf("string");
  });

  it("should follow the rule of unknown units", () => {
    const instance = yuga("2024-05-15T10:00:00").withCalendar("hebrew");

    expect(instance.add(1, <never>"bogus").isValid()).toBe(false);
    expect(instance.startOf(<never>"bogus").isValid()).toBe(false);
    expect(instance.endOf(<never>"bogus").isValid()).toBe(false);
    expect(instance.get(<never>"bogus")).toBeNaN();
    expect(instance.diff(yuga(), <never>"bogus")).toBeNaN();
    expect(instance.isSame(instance, <never>"bogus")).toBe(false);
    expect(+instance.startOf("isoWeek")).toBe(+yuga("2024-05-13T00:00:00"));
    expect(+instance.add(1, "isoWeek")).toBe(+instance.add(1, "week"));
  });

  it("should measure long spans in every calendar in time, Chinese months by the moon", () => {
    for (const id of calendars) {
      const top = yuga(8.64e15).withCalendar(id);
      const bottom = yuga(-8.64e15).withCalendar(id);

      for (const [a, b] of [
        [top, bottom],
        [bottom, top],
        [top, yuga().withCalendar(id)],
      ] as const) {
        expect(
          timed(() => {
            a.diff(b, "month");
            a.diff(b, "year", true);
            a.diff(b, "quarter", { exact: true });
            a.from(b);
            a.fromNow();
            a.toNow();
            a.preciseDiff(b);
          })
        ).toBeLessThan(1000);
      }
    }

    // NOTE: Temporal's count of months.
    const chinese = (iso: string) => yuga(iso).withCalendar("chinese");
    const until = (a: string, b: string) =>
      Temporal.PlainYearMonth.from(Temporal.PlainDate.from(a).withCalendar("chinese")).until(
        Temporal.PlainYearMonth.from(Temporal.PlainDate.from(b).withCalendar("chinese")),
        { largestUnit: "month" }
      ).months;

    for (const [a, b] of [
      ["2024-01-01", "2124-06-30"],
      ["1900-02-10", "2024-05-15"],
      ["2033-12-01", "1700-04-04"],
    ] as const) {
      expect(chinese(b).diff(chinese(a), "month")).toBe(until(a, b));
    }
  });

  it("should never throw at the ends of the range, in every calendar and time zone", () => {
    const units = ["year", "quarter", "month", "week", "isoWeek", "day", "date", "hour"] as const;
    const methods = <(keyof yuga.Yuga)[]>(
      Object.getOwnPropertyNames(Object.getPrototypeOf(yuga())).filter(
        (name) =>
          name !== "constructor" &&
          typeof Object.getOwnPropertyDescriptor(Object.getPrototypeOf(yuga()), name)!.value ===
            "function"
      )
    );
    const argsets: unknown[][] = [
      [],
      [1],
      [-1],
      [0],
      [13],
      [400],
      [1n],
      ...units.map((unit) => [unit]),
      ...units.flatMap((unit) => [
        [1, unit],
        [-100, unit],
        [yuga(), unit],
        [yuga(), unit, true],
      ]),
      ["MMMM MMM Do dddd YYYY YY Q LLLL l N NN NNNN yyyy w W gggg GGGG"],
    ];

    for (const id of calendars)
      for (const epoch of ends)
        for (const zone of zones) {
          let instance = yuga(epoch);

          if (zone) instance = instance.tz(zone);
          instance = instance.withCalendar(id);

          for (const method of methods)
            for (const args of argsets) {
              const call = () => (<(...args: unknown[]) => unknown>instance[method])(...args);

              expect(call, `${id} ${epoch} ${zone} ${method}(${args.join()})`).not.toThrow();
            }
        }
  }, 120_000);
});
