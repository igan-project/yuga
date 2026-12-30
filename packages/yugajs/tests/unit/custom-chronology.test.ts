import { conversions } from "@/addons/conversions/index.js";
import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
} from "@/addons/custom-chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { periods } from "@/addons/periods/index.js";
import { yuga as root } from "@/index.js";
import { interval } from "@/addons/interval/index.js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { isNode } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "fiscal-445": true;
      "shared-445": true;
      "fiscal-nan": true;
      "fiscal-names": true;
      "fiscal-late": true;
      "fiscal-leap": true;
      "fiscal-plain": true;
      "fiscal-bare": true;
      "fiscal-count": true;
      "fiscal-neg": true;
      decimal: true;
      thirteen: true;
    }
  }
}

const { floor, min } = Math;

/**
 * The day (since 1970-01-01) of an ISO date.
 */
const dayOf = ({ year, month, day }: CustomChronologyDate): number =>
  Date.UTC(year, month - 1, day) / 864e5;

/**
 * The ISO date of a day (since 1970-01-01).
 */
const isoDate = (day: number): CustomChronologyDate => {
  const date = new Date(day * 864e5);

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
};

/**
 * The first day of fiscal year 2024, a Monday.
 */
const base = dayOf({ year: 2024, month: 1, day: 1 });

/**
 * The day a fiscal year starts on: 52 weeks, and a 53rd every fifth year (2025, 2030…).
 */
const startOf = (year: number): number =>
  base + 364 * (year - 2024) + 7 * (floor((year - 1) / 5) - 404);

/**
 * The days of a month of a fiscal year: 4, 4 and 5 weeks, the last month of a 53-week year has one
 * more.
 */
const lengthOf = (year: number, month: number): number =>
  [28, 28, 35][(month - 1) % 3]! + (month === 12 && year % 5 === 0 ? 7 : 0);

/**
 * A fiscal 4-4-5 calendar: 12 months of 4, 4 and 5 weeks, a year starts on 2024-01-01 plus 52 weeks
 * each (53 every fifth year).
 */
const fiscal: CustomChronology = {
  fieldsOf: (iso) => {
    const day = dayOf(iso);
    let year = 2024 + floor((day - base) / 364.2);

    while (startOf(year) > day) year--;
    while (startOf(year + 1) <= day) year++;

    let rest = day - startOf(year);
    let month = 1;

    while (rest >= lengthOf(year, month)) rest -= lengthOf(year, month++);

    return {
      year,
      month,
      day: rest + 1,
      era: "fy",
      eraYear: year - 2000,
      monthCode: `P${month}`,
    };
  },
  isoOf: ({ year, month, day }) => {
    const years = floor((month - 1) / 12);
    const at = year + years;
    let result = startOf(at) + day - 1;

    for (let each = 1; each < month - 12 * years; each++) result += lengthOf(at, each);

    return isoDate(result);
  },
  addMonths: ({ year, month, day }, months) => {
    const index = year * 12 + month - 1 + months;
    const at = floor(index / 12);
    const to = index - at * 12 + 1;

    return { year: at, month: to, day: min(day, lengthOf(at, to)) };
  },
  daysInMonth: lengthOf,
  monthsInYear: () => 12,
  inLeapYear: (year) => year % 5 === 0,
  names: (locale) => ({
    months: Array.from({ length: 12 }, (_, at) => `Period ${at + 1}`),
    monthsShort: Array.from({ length: 12 }, (_, at) => `P${at + 1}`),
    eras: { fy: locale === "en" ? "Fiscal Year" : "FY" },
  }),
};

/**
 * The fiscal calendar with some functions replaced, a broken calendar.
 */
const broken = (changes: {
  [K in keyof CustomChronology]?: CustomChronology[K] | undefined;
}): CustomChronology => ({
  ...fiscal,
  ...(<Partial<CustomChronology>>changes),
});

/**
 * Makes `fiscal-late` return an invalid date after the fields of an instance are read.
 */
const late = { fail: false };

/**
 * The zones the fixture is tested in: the system's and another.
 */
const zones = [undefined, "America/New_York"] as const;

const utc = (text: string) => yuga(text, { zone: "UTC" });

const make = (text: string, zone: string | undefined, id = "fiscal-445") =>
  (zone ? yuga.tz(text, zone) : yuga(text)).chronology(<"fiscal-445">id);

/**
 * The factory under test, with the calendars registered.
 */
const build = (calendars: Record<string, CustomChronology>) => {
  const factory = valid(
    root.with(
      bounds,
      dayOfYear,
      isLeapYear,
      customParseFormat,
      chronology,
      interval,
      conversions,
      preciseDiff,
      setters,
      customChronology
    )
  );

  // NOTE: The registry is global to the module, every factory with the addon reads it.
  factory.define({ calendars });

  return factory;
};

type Lib = ReturnType<typeof build>;

let yuga: Lib = <never>root;

beforeAll(() => {
  yuga = build({
    "fiscal-445": fiscal,
    "lunar-code": lunisolar(true),
    "lunar-plain": lunisolar(false),
    "fiscal-nan": broken({
      isoOf: () => ({ year: NaN, month: NaN, day: NaN }),
    }),
    "fiscal-names": broken({
      // @ts-expect-error -- names of no shape.
      names: () => ({}),
      fieldsOf: (iso: CustomChronologyDate) => ({
        ...fiscal.fieldsOf(iso),
        era: undefined,
        eraYear: undefined,
        monthCode: undefined,
      }),
    }),
    "fiscal-late": broken({
      fieldsOf: (iso: CustomChronologyDate) =>
        late.fail ? { year: NaN, month: NaN, day: NaN } : fiscal.fieldsOf(iso),
    }),
    "fiscal-leap": broken({ inLeapYear: (year: number) => year === 2024 }),
    "fiscal-plain": broken({ inLeapYear: undefined }),
    "fiscal-bare": broken({ names: undefined }),
    "fiscal-count": broken({ monthsInYear: () => 12.5, daysInMonth: () => 28.5 }),
    "fiscal-neg": broken({
      fieldsOf: (iso: CustomChronologyDate) => ({ ...fiscal.fieldsOf(iso), eraYear: -5 }),
    }),
    decimal: regular(10, 36),
    thirteen,
    // NOTE: The ISO base isn't an alternate calendar, refused (it would be ignored by the chronology
    // addon's wrappers), in any casing.
    gregory: fiscal,
    GREGORY: fiscal,
    iso8601: fiscal,
    // NOTE: Missing `monthsInYear`, not registered.
    // @ts-expect-error -- a required function is missing.
    "fiscal-incomplete": { ...fiscal, monthsInYear: undefined },
  });
});

describe("customChronology", () => {
  describe.each(zones)("a 4-4-5 fiscal calendar in %s", (zone) => {
    const at = (text: string, id?: string) => make(text, zone, id);

    it("should read and format the calendar's dates", () => {
      expect(at("2024-08-12T10:20:30").format("YYYY-MM-DD HH:mm:ss")).toBe("2024-08-15 10:20:30");
      expect(at("2024-08-12").format("YYYY-MM-DD MMMM MMM")).toBe("2024-08-15 Period 8 P8");
      expect(at("2024-08-12").format("D MMMM")).toBe("15 Period 8");
      expect(at("2024-08-12").format("N NNNN yyyy")).toBe("Fiscal Year Fiscal Year 0024");
      expect([at("2024-08-12").year, at("2024-08-12").month, at("2024-08-12").day]).toEqual([
        2024, 8, 15,
      ]);
      // NOTE: The 53rd week of 2025 is in its last month, and the year starts before ISO's.
      expect(at("2024-12-30").format("YYYY-MM-DD")).toBe("2025-01-01");
      expect(at("2025-12-30").format("YYYY-MM-DD MMMM")).toBe("2025-12-37 Period 12");
      expect(at("2026-01-05").format("YYYY-MM-DD")).toBe("2026-01-01");
      expect(at("2024-08-12").monthCode).toBe("P8");
      expect(at("2024-08-12").calendarId).toBe("fiscal-445");
    });

    it("should diff in milliseconds without a unit", () => {
      expect(at("2024-08-12T10:20:30").diff(at("2024-08-12T10:20:29"))).toBe(1000);
    });

    it("should keep the time, the day of the week and the ISO views", () => {
      const date = at("2024-08-12T10:20:30");

      expect([date.hour, date.minute, date.dayOfWeek]).toEqual([10, 20, 1]);
      expect(date.format()).toBe(make("2024-08-12T10:20:30", zone, "iso8601").format());
      expect(date.chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-08-12");
    });

    it("should parse a date of the calendar with a format and a chronology", () => {
      const parsed = yuga("2024-08-15 10:20", {
        format: "YYYY-MM-DD HH:mm",
        chronology: "fiscal-445",
        zone,
      });

      expect(parsed.calendarId).toBe("fiscal-445");
      expect(parsed.format("YYYY-MM-DD HH:mm")).toBe("2024-08-15 10:20");
      expect(parsed.chronology("iso8601").format("YYYY-MM-DD HH:mm")).toBe("2024-08-12 10:20");
      // NOTE: A day past the month's end carries over (non-strict), month 3 has 35.
      expect(
        yuga("2024-03-35", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-445",
          zone,
        })
          .chronology("iso8601")
          .format("YYYY-MM-DD")
      ).toBe("2024-03-31");
      expect(
        yuga("2025-12-42", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-445",
          zone,
        })
          .chronology("iso8601")
          .format("YYYY-MM-DD")
      ).toBe("2026-01-04");
      expect(
        yuga("2024-13-01", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-445",
          zone,
        })
          .chronology("iso8601")
          .format("YYYY-MM-DD")
      ).toBe("2024-12-30");
    });

    it("should add months, quarters and years and clamp the day", () => {
      // NOTE: Period 3 has 35 days, period 4 has 28.
      const last = at("2024-03-31");

      expect(last.format("YYYY-MM-DD")).toBe("2024-03-35");
      expect(last.add(1, "month").format("YYYY-MM-DD")).toBe("2024-04-28");
      expect(last.add(1, "month").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-04-28");
      expect(last.add(-1, "month").format("YYYY-MM-DD")).toBe("2024-02-28");
      expect(last.subtract(2, "month").format("YYYY-MM-DD")).toBe("2024-01-28");
      expect(last.add(1, "quarter").format("YYYY-MM-DD")).toBe("2024-06-35");
      expect(last.add(1, "year").format("YYYY-MM-DD")).toBe("2025-03-35");
      expect(last.add(1, "year").chronology("iso8601").format("YYYY-MM-DD")).toBe("2025-03-30");
      expect(at("2024-12-29").add(1, "month").format("YYYY-MM-DD")).toBe("2025-01-28");
      expect(at("2024-12-29").add(1, "year").format("YYYY-MM-DD")).toBe("2025-12-35");
      expect(last.add(0, "month").format("YYYY-MM-DD")).toBe("2024-03-35");
      expect(+last.add(1.9, "month")).toBe(+last.add(1, "month") + 27 * 864e5);
      expect(read(last.add(NaN, "month")).isValid()).toBe(false);
      expect(last.add(1e12, "month").isValid()).toBe(false);
    });

    it("should add days and weeks of the ISO calendar", () => {
      expect(at("2024-08-12").add(20, "day").format("YYYY-MM-DD")).toBe("2024-09-07");
      expect(at("2024-08-12").add(1, "week").chronology("iso8601").format("YYYY-MM-DD")).toBe(
        "2024-08-19"
      );
    });

    it("should start and end months and years", () => {
      const date = at("2024-08-12T10:20:30");

      expect(date.startOf("month").format("YYYY-MM-DD HH:mm:ss.SSS")).toBe(
        "2024-08-01 00:00:00.000"
      );
      expect(date.startOf("month").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-07-29");
      expect(date.endOf("month").format("YYYY-MM-DD HH:mm:ss.SSS")).toBe("2024-08-28 23:59:59.999");
      expect(date.endOf("month").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-08-25");
      expect(date.startOf("year").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-01-01");
      expect(date.endOf("year").format("YYYY-MM-DD HH:mm:ss")).toBe("2024-12-35 23:59:59");
      expect(date.endOf("year").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-12-29");
      expect(at("2025-07-01").endOf("year").format("YYYY-MM-DD")).toBe("2025-12-42");
      expect(date.startOf("quarter").format("YYYY-MM-DD")).toBe("2024-07-01");
      expect(date.endOf("quarter").format("YYYY-MM-DD")).toBe("2024-09-35");
      expect(date.startOf("day").format("YYYY-MM-DD HH:mm")).toBe("2024-08-15 00:00");
      expect(date.endOf("week").chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-08-17");
      expect(date.startOf("month").isSame(date, "month")).toBe(true);
    });

    it("should count the months between dates", () => {
      expect(at("2024-08-12").diff(at("2024-01-10"), "month")).toBe(7);
      expect(at("2025-02-10").diff(at("2024-08-12"), "month")).toBe(6);
      expect(at("2024-08-12").diff(at("2025-02-10"), "month")).toBe(-6);
      expect(at("2025-02-10").diff(at("2024-08-12"), "year", true)).toBeCloseTo(0.5, 1);
      expect(at("2024-08-12").diff(at("2024-08-11"), "day")).toBe(1);
    });

    it("should set the year, month and date", () => {
      const date = at("2024-08-12T10:20:30");

      expect(date.set("month", 1).format("YYYY-MM-DD HH:mm")).toBe("2024-01-15 10:20");
      expect(date.set("month", 1).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-01-15");
      expect(date.set("day", 1).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-07-29");
      expect(date.set("year", 2025).chronology("iso8601").format("YYYY-MM-DD")).toBe("2025-08-11");
      // NOTE: As Temporal's `with`, a value past the end is the last and one below 1 is invalid.
      expect(date.set("day", 40).format("YYYY-MM-DD")).toBe(`2024-08-${date.daysInMonth}`);
      expect(+date.set("day", 40).startOf("day")).toBe(+date.endOf("month").startOf("day"));
      expect(date.set("day", 40, { overflow: "reject" }).isValid()).toBe(false);
      expect(date.set("month", 13).format("YYYY-MM-DD")).toBe("2024-12-15");
      expect(date.set("month", 0).isValid()).toBe(false);
      expect(date.set("month", 3).format("YYYY-MM-DD")).toBe("2024-03-15");
      expect(read(date.set("month", NaN + 1)).isValid()).toBe(false);
    });

    it("should have the days in a month, the day of the year and leap years", () => {
      expect([1, 2, 3, 4].map((month) => at(`2024-0${month}-01`).daysInMonth)).toEqual([
        28, 28, 35, 28,
      ]);
      expect(at("2025-12-30").daysInMonth).toBe(42);
      expect(at("2024-08-12").dayOfYear).toBe(225);
      expect(at("2025-01-05").dayOfYear).toBe(7);
      expect(at("2025-12-30").dayOfYear).toBe(366);
      expect(at("2024-08-12").set("dayOfYear", 1).chronology("iso8601").format("YYYY-MM-DD")).toBe(
        "2024-01-01"
      );
      expect(at("2025-01-05").isLeapYear()).toBe(true);
      expect(at("2024-08-12").isLeapYear()).toBe(false);
      expect(at("2024-12-29").isLeapYear()).toBe(false);
      expect(at("2024-08-12", "fiscal-leap").isLeapYear()).toBe(true);
      expect(at("2025-08-12", "fiscal-leap").isLeapYear()).toBe(false);
      // NOTE: A calendar without `inLeapYear` has no leap years, whatever the lengths of its years.
      expect(at("2025-01-05", "fiscal-plain").isLeapYear()).toBe(false);
      expect(at("2024-08-12", "fiscal-plain").isLeapYear()).toBe(false);
    });

    it("should be the chronology of new instances and of a locale-less config", () => {
      const factory = yuga.chronology("fiscal-445");

      expect(factory.chronology()).toBe("fiscal-445");
      expect(yuga.chronology()).toBe("iso8601");
      expect(
        zone ? factory.tz("2024-08-12", zone).calendarId : factory("2024-08-12").calendarId
      ).toBe("fiscal-445");
      expect(
        (zone ? factory.tz("2024-08-12", zone) : factory("2024-08-12")).format("YYYY-MM-DD")
      ).toBe("2024-08-15");
      expect(yuga("2024-08-12").calendarId).toBe("iso8601");
    });
  });

  describe("never throwing", () => {
    it("should make the instance invalid when isoOf returns a value that isn't a date", () => {
      const date = make("2024-08-12", undefined, "fiscal-nan");

      expect(date.isValid()).toBe(true);
      expect(date.set("month", 4).isValid()).toBe(false);
      expect(date.add(1, "year").isValid()).toBe(false);
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("month").isValid()).toBe(false);
      expect(date.dayOfYear).toBeNaN();
      expect(date.isLeapYear()).toBe(false);
      expect(date.endOf("day").isValid()).toBe(true);
      expect(
        yuga("2024-08-15", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-nan",
        }).isValid()
      ).toBe(false);
    });

    it("should have no nanoseconds when the calendar can't read the date", () => {
      late.fail = true;

      const date = yuga("2024-08-12T03:00:00.000000500Z", { chronology: "fiscal-late" });

      late.fail = false;
      expect(date.isValid()).toBe(false);
      expect(date.$n).toBe(-1);
    });

    it("should name a month by its number and no era when names are empty", () => {
      const date = make("2024-08-12", undefined, "fiscal-names");

      expect(date.format("MMMM MMM N NNNN")).toBe("8 8  ");
      expect(date.monthCode).toBe("M08");
      expect(date.format("yyyy")).toBe("2024");
    });

    it("should ignore a calendar that has no monthsInYear, or an unknown id", () => {
      for (const id of ["fiscal-incomplete", "never-registered", "", "isPrototypeOf"]) {
        const date = yuga("2024-08-12").chronology(<"fiscal-445">id);

        expect(date.calendarId).toBe("iso8601");
        expect(date.format("YYYY-MM-DD")).toBe("2024-08-12");
        expect(yuga("2024-08-12", { chronology: <"fiscal-445">id }).calendarId).toBe("iso8601");
        expect(yuga.chronology(<"fiscal-445">id)).toBe(yuga);
      }
    });
  });

  describe("the built-in calendars", () => {
    // NOTE: These are expectations of `chronology.test.ts`, the same with the addon installed.
    it("should read Persian dates the same", () => {
      const persian = yuga.utc("2024-03-20T10:20:30").chronology("persian");

      expect([persian.year, persian.month, persian.day, persian.daysInMonth]).toEqual([
        1403, 1, 1, 31,
      ]);
      expect(persian.format("D MMMM YYYY N")).toBe("1 Farvardin 1403 AP");
      expect(persian.add(1, "month").format("YYYY-MM-DD")).toBe("1403-02-01");
      expect(persian.endOf("year").format("YYYY-MM-DD HH:mm:ss")).toBe("1403-12-30 23:59:59");
      expect(persian.startOf("month").toISOString()).toBe("2024-03-20T00:00:00.000Z");
      expect(persian.set("day", 30).toISOString()).toBe("2024-04-18T10:20:30.000Z");
      expect(persian.dayOfYear).toBe(1);
      expect(persian.isLeapYear()).toBe(true);
      expect(persian.format("yyyy")).toBe("1403");
    });

    it("should read Hebrew and Islamic dates the same", () => {
      expect(yuga("2024-03-20", { chronology: "hebrew", utc: true }).format("YYYY MMMM D")).toBe(
        "5784 Adar II 10"
      );
      expect(yuga.utc("2024-02-20").chronology("hebrew").monthCode).toBe("M05L");
      expect(yuga.utc("2024-03-20").chronology("islamic-umalqura").format("YYYY-MM-DD")).toBe(
        "1445-09-10"
      );
      expect(yuga.chronology("hebrew").chronology()).toBe("hebrew");
      expect(yuga.chronology("iso8601")).toBe(yuga);
      expect(yuga.utc("2024-03-20").format("MMMM N yyyy")).toBe("March AD 2024");
    });

    it("should keep the id lowercase and ignore a non-string id", () => {
      const date = yuga.utc("2024-03-20");

      expect(date.chronology("FISCAL-445" as never).calendarId).toBe("fiscal-445");
      expect(date.chronology("hebrew").chronology(["fiscal-445"] as never).calendarId).toBe(
        "hebrew"
      );
      const start = date.chronology("FISCAL-445" as never);
      const end = date.add(2, "day").chronology("fiscal-445");
      const range = yuga.interval({ start, end });

      // NOTE: The same calendar, so the end is kept as it is, not moved into the start's.
      expect(start.$k).toBe(end.$k);
      expect(range.start.calendarId).toBe("fiscal-445");
      expect(range.end.calendarId).toBe("fiscal-445");
      expect(range.end.$e).toBe(end.$e);
    });

    it("should write the range of a custom calendar in its dates", () => {
      const range = yuga.interval({
        start: yuga.utc("2024-08-12").chronology("fiscal-445"),
        end: yuga.utc("2024-08-14").chronology("fiscal-445"),
      });

      expect(range.formatRange()).toBe(range.format("YYYY-MM-DD"));
      expect(range.formatRange({ dateStyle: "full" })).toContain("2024-08-15");
    });

    it("should keep an unknown calendar ignored and the ISO dates untouched", () => {
      expect(
        yuga
          .utc("2024-03-20")
          .chronology("hebrew")
          .chronology("nope" as never).calendarId
      ).toBe("hebrew");
      expect(yuga.utc("2024-03-20").daysInMonth).toBe(31);
      expect(yuga.utc("2024-03-20").dayOfYear).toBe(80);
      expect(yuga.utc("2024-03-20").isLeapYear()).toBe(true);
    });
  });

  it("should type the registered ids", () => {
    const id: root.Chronology = "fiscal-445";

    expect(id).toBe("fiscal-445");
  });
});

/**
 * A calendar of 13 months of 28 days, a year is 364 days from 2024-01-01.
 */
const thirteen: CustomChronology = regular(13, 28);

/**
 * A calendar of years of `months` months of `length` days, from 2024-01-01.
 */
function regular(months: number, length: number): CustomChronology {
  return {
    fieldsOf: (iso) => {
      const days = dayOf(iso) - base;
      const month = floor(days / length);

      return {
        year: 2024 + floor(month / months),
        month: month - months * floor(month / months) + 1,
        day: days - length * month + 1,
      };
    },
    isoOf: ({ year, month, day }) =>
      isoDate(base + length * ((year - 2024) * months + month - 1) + day - 1),
    addMonths: ({ year, month, day }, by) => {
      const index = year * months + month - 1 + by;
      const at = floor(index / months);

      return { year: at, month: index - at * months + 1, day };
    },
    daysInMonth: () => length,
    monthsInYear: () => months,
    names: () => ({
      months: Array.from({ length: 12 }, (_, at) => `Month ${at + 1}`),
    }),
  };
}

/**
 * The type of a factory with every addon of these tests (`fresh` installs only some, in an order).
 */
const library = () =>
  valid(
    root.with(
      bounds,
      customParseFormat,
      chronology,
      periods,
      dayOfYear,
      isLeapYear,
      interval,
      conversions,
      customChronology
    )
  );

type Fresh = ReturnType<typeof library>;

/**
 * A factory with the addons installed, in an order, and the calendars registered when `custom` is
 * one of them (the registry is global to the module: every test uses ids of its own, or
 * `isolated`).
 */
const fresh = (order: ("chronology" | "periods" | "custom")[], calendars: object): Fresh => {
  const factory = <Fresh>(
    (<never>(
      order.reduce(
        (current, name) =>
          name === "periods"
            ? current.with(periods)
            : name === "custom"
              ? current.with(customChronology)
              : current.with(chronology),
        root.with(bounds, customParseFormat, setters)
      )
    ))
  );

  if (order.includes("custom")) factory.define({ calendars: <never>calendars });

  return factory;
};

/**
 * The same as `fresh(["chronology", "custom"])` on modules of their own, so the calendars it
 * registers (a `persian` that replaces the built-in one) don't reach the other tests of the file.
 */
const isolated = async (calendars: object): Promise<Fresh> => {
  vi.resetModules();

  const { yuga: own } = await import("@/index.js");
  const { bounds: ownBounds } = await import("@/addons/bounds/index.js");
  const { chronology: ownChronology } = await import("@/addons/chronology/index.js");
  const { customChronology: ownCustom } = await import("@/addons/custom-chronology/index.js");
  const { customParseFormat: ownParse } = await import("@/addons/custom-parse-format/index.js");
  const { setters: ownSetters } = await import("@/addons/setters/index.js");
  const { conversions: ownConversions } = await import("@/addons/conversions/index.js");
  const factory = valid(
    own.with(ownBounds, ownParse, ownSetters, ownChronology, ownCustom, ownConversions)
  );

  factory.define({ calendars: <never>calendars });

  return <never>factory;
};

describe("customChronology installed with others", () => {
  it.each([
    ["chronology", "periods", "custom"],
    ["chronology", "custom", "periods"],
  ] as const)("should work with periods in the order %s, %s, %s", async (...order) => {
    const lib = fresh([...order], { "fiscal-445": fiscal });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology("fiscal-445").format("YYYY-MM-DD MMMM")).toBe("2024-08-15 Period 8");
    expect(date.chronology("fiscal-445").add(1, "month").format("MM-DD")).toBe("09-15");
    expect(date.chronology("persian").year).toBe(1403);
    expect(date.format("YYYY-MM-DD MMMM")).toBe("2024-08-12 August");

    const taxYear = lib.periods("2024-08-12T03:00", { year: "08-01" }, { zone: "UTC" });

    expect(taxYear.year).toBe(2025);
    expect(taxYear.format("MMMM")).toBe("August");
    expect(taxYear.withoutPeriods().year).toBe(2024);
  });

  it.each([
    ["chronology", "periods", "custom"],
    ["chronology", "custom", "periods"],
  ] as const)(
    "should make an instance with periods in another calendar invalid in the order %s, %s, %s",
    async (...order) => {
      const lib = fresh([...order], { "fiscal-445": fiscal });
      const taxYear = lib.periods("2024-08-12T03:00", { year: "08-01" }, { zone: "UTC" });
      const plain = lib("2024-08-12", { zone: "UTC" });

      // NOTE: The same as in a built-in calendar.
      expect(lib(taxYear, { chronology: "persian" }).isValid()).toBe(false);
      expect(lib(taxYear, { chronology: "fiscal-445" }).isValid()).toBe(false);
      expect(lib(taxYear, { chronology: "fiscal-445" }).format()).toBe("Invalid Date");
      expect(lib(taxYear, { chronology: "fiscal-445" }).year).toBeNaN();
      // NOTE: An instance in the ISO or a custom calendar is fine.
      expect(lib(plain, { chronology: "fiscal-445" }).format("YYYY-MM-DD")).toBe("2024-08-15");
      expect(lib(plain.chronology("fiscal-445"), { chronology: "fiscal-445" }).isValid()).toBe(
        true
      );
    }
  );

  it("should install chronology as a dependency, after periods", () => {
    const lib = fresh(["periods", "custom"], { "fiscal-445": fiscal });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology("fiscal-445").format("YYYY-MM-DD")).toBe("2024-08-15");
    expect(lib.periods("2024-08-12", { year: "08-01" }, { zone: "UTC" }).year).toBe(2025);
  });

  it("should register calendars for every factory that has the addon, and only for those", () => {
    const custom = fresh(["custom"], { "shared-445": fiscal });
    const other = fresh(["chronology"], {});
    const later = valid(root.with(bounds, chronology, customChronology));

    expect(
      custom("2024-08-12", { zone: "UTC" }).chronology("shared-445").format("YYYY-MM-DD")
    ).toBe("2024-08-15");
    // NOTE: Registered before it was made, and for a factory made after.
    expect(later("2024-08-12", { zone: "UTC" }).chronology("shared-445").format("YYYY-MM-DD")).toBe(
      "2024-08-15"
    );
    expect(other("2024-08-12", { zone: "UTC" }).chronology("shared-445").calendarId).toBe(
      "iso8601"
    );
    expect(custom.chronology("shared-445").chronology()).toBe("shared-445");
    expect(other.chronology("shared-445")).toBe(other);
  });

  it("should make define return null, and ignore keys that aren't calendars", () => {
    const lib = fresh(["custom"], {});

    expect(lib.define({ calendars: { "define-null": fiscal } })).toBeNull();
    expect(
      lib.define({ calendars: <never>{ "define-null": fiscal }, nothing: {} } as never)
    ).toBeNull();
    expect(
      lib("2024-08-12", { zone: "UTC" })
        .chronology(<never>"define-null")
        .format("MMMM")
    ).toBe("Period 8");
  });

  it("should refuse the ISO base and a calendar missing a function, in any casing", () => {
    const lib = fresh(["custom"], {
      Gregory: fiscal,
      ISO8601: fiscal,
      "refused-missing": { ...fiscal, monthsInYear: undefined },
      "refused-null": <never>null,
      "refused-number": <never>5,
    });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology(<never>"refused-missing").calendarId).toBe("iso8601");
    expect(date.chronology(<never>"refused-null").calendarId).toBe("iso8601");
    expect(date.chronology(<never>"refused-number").calendarId).toBe("iso8601");
    expect(date.chronology("gregory").format("MMMM")).toBe("August");
    expect(date.chronology("iso8601").format("MMMM")).toBe("August");
  });

  it("should read the ids of calendars case-insensitively, and register them in lowercase", () => {
    const lib = fresh(["custom"], { "MiXeD-Id": fiscal });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology(<never>"mixed-id").format("MMMM")).toBe("Period 8");
    expect(date.chronology(<never>"MIXED-ID").calendarId).toBe("mixed-id");
    expect(date.chronology(<never>"MiXeD-Id").format("MMMM")).toBe("Period 8");
  });

  it("should not read the properties of Object.prototype as calendars", async () => {
    const lib = fresh(["chronology", "custom"], {
      valueOf: fiscal,
      constructor: fiscal,
      toString: fiscal,
      hasOwnProperty: fiscal,
    });

    for (const id of ["valueOf", "constructor", "toString", "hasOwnProperty"] as const) {
      const date = lib("2024-08-12", { zone: "UTC" }).chronology(<never>id);

      expect(date.format("YYYY-MM-DD MMMM")).toBe("2024-08-15 Period 8");
      expect(date.add(1, "month").format("YYYY-MM-DD")).toBe("2024-09-15");
      expect(lib("2024-08-12", { zone: "UTC" }).chronology("persian").format("MMMM")).not.toBe(
        "Period 8"
      );
    }

    expect(
      lib("2024-08-15", { zone: "UTC", format: "YYYY-MM-DD", chronology: <never>"valueOf" }).format(
        "YYYY-MM-DD"
      )
    ).toBe("2024-08-15");
  });

  // NOTE: Node.js only: a registered calendar can't be taken back, and replacing a built-in id
  // (`persian`, `coptic`) would reach every other test of the run.
  it.runIf(isNode)(
    "should name the months of a registered built-in id and never write undefined",
    async () => {
      // NOTE: Replacing built-in ids is global: on modules of their own.
      const lib = await isolated({ persian: fiscal, coptic: fiscal });
      const date = lib("2024-08-12", { zone: "UTC" });

      expect(date.chronology("persian").format("MMMM MMM D MMMM")).toBe("Period 8 P8 15 Period 8");
      expect(date.chronology("persian").year).toBe(2024);
      // NOTE: Arithmetic built-ins (Coptic) too.
      expect(date.chronology("coptic").format("MMMM")).toBe("Period 8");
    }
  );

  it("should never write undefined in the months of a calendar of 13", async () => {
    const lib = await isolated({ thirteen });

    for (let day = 0; day < 364; day += 14) {
      const month = lib(base * 864e5 + day * 864e5, { zone: "UTC" }).chronology("thirteen");

      expect(month.format("MMMM MMM")).not.toContain("undefined");
    }

    expect(lib("2024-12-20", { zone: "UTC" }).chronology("thirteen").format("M MMMM")).toBe(
      "13 13"
    );
  });
});

describe("customChronology edge cases", () => {
  it("should cover the calendars' gaps", () => {
    const date = yuga.utc("2024-08-12");
    const count = date.chronology("fiscal-count");
    const bare = date.chronology("fiscal-bare");

    const later = date.chronology("fiscal-late");

    expect(later.year).toBe(2024);
    late.fail = true;
    expect(later.startOf("month").isValid()).toBe(false);
    expect(later.format("N yyyy")).toBe(" 0NaN");
    late.fail = false;
    expect(Number.isNaN(count.daysInMonth)).toBe(true);
    expect(count.diff(count.add(1, "year"), "month")).toBeNaN();
    expect(bare.format("MMMM MMM N")).toBe("8 8 ");
    expect(
      date.chronology("hebrew").diff(yuga.utc("2025-08-12").chronology("hebrew"), "month")
    ).toBe(-12);
    expect(
      yuga("5784-05-10", { zone: "UTC", format: "YYYY-MM-DD", chronology: "hebrew" }).isValid()
    ).toBe(true);
  });

  it("should read an invalid instance as invalid in a registered calendar", () => {
    const invalid = yuga(NaN).chronology("fiscal-445");

    expect(invalid.isValid()).toBe(false);
    expect(invalid.year).toBeNaN();
    expect(invalid.daysInMonth).toBeNaN();
    expect(invalid.dayOfYear).toBeNaN();
    expect(invalid.monthCode).toBeNull();
    expect(invalid.format("N yyyy MMMM")).toBe("Invalid Date");
    expect(invalid.startOf("month").isValid()).toBe(false);
    expect(invalid.endOf("year").isValid()).toBe(false);
    expect(invalid.add(1, "month").isValid()).toBe(false);
    expect(invalid.isLeapYear()).toBe(false);
  });

  it("should add a fraction as days after the whole months, set rejects one", () => {
    const own = yuga.utc("2024-08-12").chronology("fiscal-445");

    for (const value of [0.5, -0.5, 1.5, -2.9])
      for (const [unit, months, days] of [
        ["year", 12, 365],
        ["quarter", 3, 30],
        ["month", 1, 30],
      ] as const) {
        const amount = unit === "quarter" ? value * 3 : value;
        const whole = Math.trunc(amount);
        const moved = read(own.add(unit === "quarter" ? whole : whole * months, "month"));

        expect(+read(own.add(value, unit))).toBe(
          +moved + Math.round((amount - whole) * days * 864e5)
        );
      }

    // NOTE: As `with`, a value that isn't an integer is invalid.
    expect(read(own.set("month", own.month + 0.5)).isValid()).toBe(false);
    expect(read(own.set("year", own.year - 0.5)).isValid()).toBe(false);
  });
});

describe("customChronology registrations and years", () => {
  it("should refuse gregory and iso8601, in any casing", () => {
    const date = utc("2024-08-12");

    for (const id of ["gregory", "iso8601", "GREGORY"] as const) {
      const copy = date.chronology(<never>id);

      expect(copy.format("YYYY-MM-DD MMMM")).toBe("2024-08-12 August");
      expect(copy.toPlainDate()?.toString().replace("[u-ca=gregory]", "")).toBe("2024-08-12");
      // NOTE: The Gregorian calendar is named in the text, as Temporal does.
      expect(copy.toString().replace("[u-ca=gregory]", "")).toBe(date.toString());
      expect(copy.add(1, "month").format("YYYY-MM-DD")).toBe("2024-09-12");
    }

    // NOTE: Month 13 of a 12-month calendar is the ISO one's, it must not throw.
    expect(utc("2024-12-31").chronology("gregory").add(1, "month").format("YYYY-MM-DD")).toBe(
      "2025-01-31"
    );
    // NOTE: Other built-in ids stay registrable (see "should name the months of a registered…").
  });

  it("should write the sign of a negative era year apart from its digits", () => {
    const date = utc("2024-08-12").chronology("fiscal-neg");

    expect(date.format("yyyy")).toBe("-0005");
    expect(date.format("YYYY N")).toBe("2024 Fiscal Year");
  });

  it("should count years of 10 months", () => {
    const date = utc("2024-08-12").chronology("decimal");

    expect(date.add(1, "year").diff(date, "year")).toBe(1);
    expect(date.add(10, "month").diff(date, "years")).toBe(1);
    expect(date.add(9, "month").diff(date, "year")).toBe(0);
    expect(date.add(25, "month").diff(date, "year")).toBe(2);
    expect(date.diff(date.add(1, "year"), "year")).toBe(-1);
    expect(date.diff(date.add(1, "year").add(-1, "day"), "year")).toBe(0);
    expect(date.add(1, "year").add(-1, "day").diff(date, "year")).toBe(0);
    expect(date.add(5, "month").diff(date, "year", true)).toBeCloseTo(0.5, 5);
    expect(date.diff(date.add(5, "month"), "year", { float: true })).toBeCloseTo(-0.5, 5);
    expect(date.add(1, "year").diff(date, "quarter")).toBe(3);
    expect(date.add(1, "year").diff(date, "month")).toBe(10);
  });

  it("should end the fourth quarter at the year's end, whatever its months", () => {
    for (const [id, months] of [
      ["decimal", 10],
      ["thirteen", 13],
    ] as const) {
      const date = utc("2024-01-01").chronology(id).set("month", months);
      const end = date.endOf("quarter");

      expect(date.format("YYYY-MM-DD Q")).toBe(`2024-${months}-01 4`);
      expect(date.quarter).toBe(4);
      expect(date.startOf("quarter").format("YYYY-MM-DD")).toBe("2024-10-01");
      expect(end.year).toBe(2024);
      expect(end.month - 1).toBe(months - 1);
      expect(end.toISOString()).toBe(date.endOf("year").toISOString());
      expect(end.startOf("quarter").toISOString()).toBe(date.startOf("quarter").toISOString());
      expect(end.add(1).startOf("quarter").format("YYYY-MM-DD Q")).toBe("2025-01-01 1");
    }
  });

  it("should count years of 13 months", () => {
    const date = utc("2024-01-01").chronology("thirteen");

    expect(date.add(12, "month").diff(date, "year")).toBe(0);
    expect(date.add(12, "month").year).toBe(2024);
    expect(date.add(13, "month").diff(date, "year")).toBe(1);
    expect(date.add(1, "year").diff(date, "year")).toBe(1);
  });

  it("should keep the other counts of the year difference", () => {
    const date = utc("2024-08-12").chronology("decimal");

    // NOTE: The exact one counts ISO years, a plain or invalid other is read, an invalid
    // instance is `NaN`.
    expect(date.add(1, "year").diff(date, "year", { exact: true })).toBeLessThan(1);
    expect(date.diff("2023-08-12", "year")).toBeGreaterThanOrEqual(0);
    expect(date.diff(NaN, "year")).toBeNaN();
    expect(yuga(NaN).chronology("decimal").diff(date, "year")).toBeNaN();
    expect(utc("2025-08-12").diff(utc("2024-08-12"), "year")).toBe(1);
  });
});

const leap = (year: number) => year % 2 === 0;

const lunarCode = (year: number, month: number) =>
  !leap(year) || month <= 5
    ? `M${String(month).padStart(2, "0")}`
    : month === 6
      ? "M05L"
      : `M${String(month - 1).padStart(2, "0")}`;

const lunarStart = (year: number) => base + 360 * (year - 2024) + 30 * Math.ceil((year - 2024) / 2);

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * A lunisolar calendar of 30-day months, with a leap month "M05L" after the fifth in the even years
 * (13 months), from 2024-01-01.
 */
function lunisolar(codes: boolean): CustomChronology {
  return {
    fieldsOf: (iso) => {
      let year = 2024 + floor((dayOf(iso) - base) / 375);

      while (lunarStart(year + 1) <= dayOf(iso)) year++;
      while (lunarStart(year) > dayOf(iso)) year--;

      const days = dayOf(iso) - lunarStart(year);
      const month = floor(days / 30) + 1;

      return {
        year,
        month,
        day: days - 30 * (month - 1) + 1,
        monthCode: codes ? lunarCode(year, month) : undefined,
      };
    },
    isoOf: ({ year, month, day }) => isoDate(lunarStart(year) + 30 * (month - 1) + day - 1),
    addMonths: ({ year, month, day }, by) => {
      let at = month + by;
      let current = year;

      while (at > (leap(current) ? 13 : 12)) {
        at -= leap(current) ? 13 : 12;
        current++;
      }

      while (at < 1) {
        current--;
        at += leap(current) ? 13 : 12;
      }

      return { year: current, month: at, day };
    },
    daysInMonth: () => 30,
    monthsInYear: (year) => (leap(year) ? 13 : 12),
  };
}

describe("customChronology years of a lunisolar calendar", () => {
  const lunar = { "lunar-code": lunisolar(true), "lunar-plain": lunisolar(false) };
  const at = (id: "lunar-code" | "lunar-plain", year: number, month: number, day: number) => {
    const iso = lunar[id].isoOf({ year, month, day });

    return utc(`${iso.year}-${pad(iso.month)}-${pad(iso.day)}`).chronology(<never>id);
  };
  const fields = (date: ReturnType<typeof at>) => [date.year, date.month, date.day];

  it("should keep the month by its code when adding years", () => {
    // NOTE: Month 7 (M06) of the leap year 2024, the same month is 6 in 2025.
    const date = at("lunar-code", 2024, 7, 15);

    expect(date.monthCode).toBe("M06");
    expect(fields(date.add(1, "year"))).toEqual([2025, 6, 15]);
    expect(fields(date.add(2, "year"))).toEqual([2026, 7, 15]);
    expect(fields(date.add(-1, "year"))).toEqual([2023, 6, 15]);
  });

  it("should constrain a leap month the year lacks to its base month", () => {
    const date = at("lunar-code", 2024, 6, 15);

    expect(date.monthCode).toBe("M05L");
    expect(fields(date.add(1, "year"))).toEqual([2025, 5, 15]);
    expect(fields(date.add(2, "year"))).toEqual([2026, 6, 15]);
  });

  it("should keep the position without month codes", () => {
    const date = at("lunar-plain", 2024, 7, 15);

    expect(fields(date.add(1, "year"))).toEqual([2025, 7, 15]);
    expect(fields(at("lunar-plain", 2024, 13, 15).add(1, "year"))).toEqual([2025, 12, 15]);
  });

  it("should keep the last month of a year by its code when adding years", () => {
    // NOTE: M12 is month 12 of 2023, and month 13 (after the leap month) of the leap year 2024.
    const date = at("lunar-code", 2023, 12, 15);

    expect(date.monthCode).toBe("M12");
    expect(fields(date.add(1, "year"))).toEqual([2024, 13, 15]);
    expect(fields(at("lunar-code", 2024, 13, 15).add(-1, "year"))).toEqual([2023, 12, 15]);
  });

  it("should count whole years between dates of the same month code", () => {
    const date = at("lunar-code", 2024, 7, 15);
    const later = date.add(1, "year");

    expect(later.diff(date, "year")).toBe(1);
    expect(date.diff(later, "year")).toBe(-1);
    expect(later.add(-1, "day").diff(date, "year")).toBe(0);
    expect(date.add(2, "year").diff(date, "year")).toBe(2);
  });
});

// NOTE: A library of its own (`isolated`), with ids no other test registers (replacing a built-in id
// is in the Node.js-only tests above).
describe("customChronology hardening", () => {
  let lib: Fresh;

  const inUtc = (text: string) => lib(text, { zone: "UTC" });

  beforeAll(async () => {
    lib = await isolated({
      "Case-Id": fiscal,
      "huge-year": broken({ monthsInYear: () => 1e12 }),
      // @ts-expect-error -- the fields of a year alone.
      "far-year": broken({ fieldsOf: (iso: { year: number }) => ({ ...iso, year: 2e9 }) }),
      "wide-year": {
        ...fiscal,
        fieldsOf: (iso) => ({ ...iso, year: iso.year * 4 }),
        isoOf: (date) => ({ ...date, year: Math.trunc(date.year / 4) }),
      },
    } satisfies Record<string, CustomChronology>);
  });

  it("should treat a year past the limit as invalid", () => {
    expect(
      inUtc("2024-08-12")
        .chronology(<never>"far-year")
        .isValid()
    ).toBe(false);
  });

  it("should count no months across more years than the limit", () => {
    const start = inUtc("-240000-06-01").chronology(<never>"wide-year");
    const end = inUtc("+240000-06-01").chronology(<never>"wide-year");

    expect(start.isValid()).toBe(true);
    expect(start.diff(end, "month")).toBeNaN();
    expect(end.diff(start, "month")).toBeNaN();
  });

  it("should return invalid for a calendar of unbounded months", () => {
    const date = inUtc("2024-08-12").chronology(<never>"huge-year");

    expect(date.add(1, "year").isValid()).toBe(false);
    expect(date.diff(inUtc("4000-08-12"), "month")).toBeNaN();
    expect(date.diff(inUtc("-271821-04-20"), "month")).toBeNaN();
  });

  it("should read registered ids case-insensitively", () => {
    expect(
      inUtc("2024-08-12")
        .chronology(<never>"CASE-id")
        .format("YYYY-MM-DD")
    ).toBe("2024-08-15");
  });

  // NOTE: Node.js only: a registered calendar can't be taken back, and replacing a built-in id
  // (`persian`, `coptic`) would reach every other test of the run.
  it.runIf(isNode)("should read a registered built-in id over the built-in calendar", async () => {
    const own = await isolated({ persian: fiscal });

    expect(
      own("2024-08-12", { zone: "UTC" })
        .chronology(<never>"Persian")
        .format("YYYY-MM-DD")
    ).toBe("2024-08-15");
    expect(own("2024-08-12", { zone: "UTC" }).chronology("persian").year).toBe(2024);
  });

  it.runIf(isNode)("should write a registered built-in id as ISO in Temporal", async () => {
    const own = await isolated({ persian: fiscal });
    const date = own("2024-05-15T10:00:00Z", { zone: "UTC" }).chronology("persian");
    const text = "2024-05-15T10:00:00+00:00[UTC]";

    expect([date.toTemporal().calendarId, date.toTemporal().year]).toEqual(["iso8601", 2024]);
    expect([date.toString(), date.toJSON()]).toEqual([text, text]);
    expect(date.toPlainDate()?.toString()).toBe("2024-05-15");
    expect(date.toLocaleString("en", { dateStyle: "long" })).toBe("May 15, 2024");
  });

  it("should count years near the end of the range", () => {
    for (const float of [false, true]) {
      const end = lib(8.64e15).chronology(<never>"Case-Id");
      const result = end.diff(inUtc("2000-12-31").chronology(<never>"Case-Id"), "year", float);

      expect(Number.isFinite(result)).toBe(true);
    }
  });
});

/**
 * The days of a month of the ISO calendar (the month from 1).
 */
const days = (year: number, month: number): number => {
  const date = new Date(0);

  date.setUTCFullYear(year, month, 0);

  return date.getUTCDate();
};

/**
 * The ISO calendar's own dates, a calendar that changes nothing (apart from what is replaced).
 */
const same = (changes: Partial<CustomChronology> = {}): CustomChronology => ({
  fieldsOf: (iso) => ({ ...iso, monthCode: `C${iso.month}` }),
  isoOf: (date) => ({ year: date.year, month: date.month, day: date.day }),
  addMonths: ({ year, month, day }, by) => {
    const index = year * 12 + month - 1 + by;
    const at = floor(index / 12);
    const to = index - at * 12 + 1;

    return { year: at, month: to, day: min(day, days(at, to)) };
  },
  daysInMonth: days,
  monthsInYear: () => 12,
  ...changes,
});

// NOTE: Node.js only, a library of its own (see "customChronology hardening"): calendars that fail
// in one place each, to see that every guard of what a calendar returns holds.
describe("customChronology guards of what a calendar returns", () => {
  let lib: Fresh;

  const inUtc = (text: string) => lib(text, { zone: "UTC" });
  /**
   * What is not a date of the ISO calendar, in a month or a day.
   */
  const notIso: [number, number][] = [
    [0, 5],
    [13, 5],
    [5, 0],
    [5, 32],
    [0, 0],
    [13, 32],
    [-1, 5],
    [5, -1],
  ];
  /**
   * What is not a date of a calendar, in a month or a day (a month past 12 is one).
   */
  const notOwn: [number, number][] = [
    [0, 5],
    [5, 0],
    [-1, 5],
    [5, -1],
    [0, 0],
  ];
  const calendars: Record<string, CustomChronology> = {
    "iso-edge": same({ isoOf: () => ({ year: 2024, month: 12, day: 31 }) }),
    "own-edge": same({ fieldsOf: () => ({ year: 2024, month: 13, day: 40 }) }),
    "own-first": same({ fieldsOf: () => ({ year: 2024, month: 1, day: 1 }) }),
    "bad-aug": same({
      isoOf: (date) => (date.month === 8 ? { year: 2024, month: 13, day: 1 } : { ...date }),
    }),
    "bad-sep": same({
      isoOf: (date) => (date.month === 9 ? { year: 2024, month: 13, day: 1 } : { ...date }),
    }),
    "bad-jan-first": same({
      isoOf: (date) =>
        date.month === 1 && date.day === 1 ? { year: 2024, month: 13, day: 1 } : { ...date },
    }),
    "bad-year": same({
      isoOf: (date) => (date.year === 2024 ? { year: 2024, month: 13, day: 1 } : { ...date }),
    }),
    plain: same(),
    "leap-always": same({ inLeapYear: () => true }),
    fiscal,
  };

  notIso.forEach(([month, day]) => {
    calendars[`iso-${month}-${day}`] = same({ isoOf: () => ({ year: 2024, month, day }) });
  });
  notOwn.forEach(([month, day]) => {
    calendars[`own-${month}-${day}`] = same({ fieldsOf: () => ({ year: 2024, month, day }) });
  });

  beforeAll(() => {
    lib = fresh(["chronology", "custom"], calendars).with(dayOfYear, isLeapYear);
  });

  const of = (text: string, id: string) => inUtc(text).chronology(<never>id);

  it("should take no month or day out of the ISO calendar's range from isoOf", () => {
    for (const [month, day] of notIso) {
      const date = of("2024-08-12", `iso-${month}-${day}`);

      expect(date.set("month", 4).isValid()).toBe(false);
      // NOTE: A fractional date is set by its wall clock, not by moving the epoch.
      expect(date.set("day", 15.5).isValid()).toBe(false);
      expect(date.add(1, "month").isValid()).toBe(false);
      expect(date.add(1, "year").isValid()).toBe(false);
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("year").isValid()).toBe(false);
      expect(date.dayOfYear).toBeNaN();
    }

    const edge = of("2024-08-12", "iso-edge");

    expect(edge.set("month", 4).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-12-31");
    expect(edge.startOf("month").isValid()).toBe(true);
  });

  it("should take no month or day below 1 from fieldsOf, and no limit on the others", () => {
    for (const [month, day] of notOwn) {
      const date = of("2024-08-12", `own-${month}-${day}`);

      expect(date.isValid()).toBe(false);
      expect(date.year).toBeNaN();
      expect(date.format("YYYY-MM-DD")).toBe("Invalid Date");
    }

    for (const id of ["own-edge", "own-first"]) expect(of("2024-08-12", id).isValid()).toBe(true);

    expect(of("2024-08-12", "own-edge").month).toBe(13);
    expect(of("2024-08-12", "own-edge").day).toBe(40);
  });

  it("should keep an invalid instance invalid in a calendar that ignores its input", () => {
    for (const id of ["own-first", "own-edge"]) {
      const date = lib(NaN).chronology(<never>id);

      expect(date.isValid()).toBe(false);
      expect(date.year).toBeNaN();
      expect(date.month - 1).toBeNaN();
      expect(date.day).toBeNaN();
      expect(date.format("YYYY-MM-DD")).toBe("Invalid Date");
    }
  });

  it("should end a month on the day before the next one, the last but one too", () => {
    const date = of("2024-11-12", "fiscal");
    const month = date.month - 1;

    expect(month).toBe(10);
    expect(date.endOf("month").valueOf()).toBe(date.add(1, "month").startOf("month").valueOf() - 1);
    expect(date.endOf("month").month - 1).toBe(month);
    expect(date.endOf("month").year).toBe(date.year);
  });

  it("should add nothing when the unit lands where it was, whatever isoOf says of the date", () => {
    const date = of("2024-08-12", "bad-aug");

    for (const [value, unit] of [
      [0, "month"],
      [0, "year"],
    ] as const) {
      expect(date.add(value, unit).isValid()).toBe(true);
      expect(date.add(value, unit).valueOf()).toBe(date.valueOf());
    }
  });

  it("should end a landing date that isoOf can't place as invalid", () => {
    const date = of("2024-08-12", "bad-year");

    expect(date.add(1, "month").isValid()).toBe(false);
    expect(date.set("month", 4).isValid()).toBe(false);
    expect(date.set("year", 2025).isValid()).toBe(true);
  });

  it("should have no bounds when the start or the end of a month isn't placed", () => {
    for (const id of ["bad-aug", "bad-sep"]) {
      const date = of("2024-08-12", id);

      expect(() => date.startOf("month")).not.toThrow();
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("month").isValid()).toBe(false);
      expect(date.isSame(date, "month")).toBe(false);
    }
  });

  it("should have no day of the year when the first day of the year isn't placed", () => {
    expect(of("2024-08-12", "bad-jan-first").dayOfYear).toBeNaN();
    expect(of("2024-08-12", "bad-aug").dayOfYear).toBe(225);
  });

  it("should have no leap year in an invalid instance", () => {
    expect(of("2024-08-12", "leap-always").isLeapYear()).toBe(true);
    expect(
      lib(NaN)
        .chronology(<never>"leap-always")
        .isLeapYear()
    ).toBe(false);
  });

  it("should end a day, the date of a month and a week, as the ISO calendar does", () => {
    const date = of("2024-08-12", "fiscal");

    expect(date.startOf("day").valueOf()).toBe(date.startOf("day").valueOf());
    expect(date.endOf("day").valueOf()).toBe(date.endOf("day").valueOf());
    expect(date.endOf("day").format("YYYY-MM-DD HH:mm")).toBe(date.format("YYYY-MM-DD 23:59"));
  });

  it("should start a week on the day of the locale", () => {
    // NOTE: 2024-08-14 is a Wednesday.
    for (const [locale, start] of [
      ["en", "2024-08-11"],
      ["de", "2024-08-12"],
    ] as const) {
      const date = lib("2024-08-14", { zone: "UTC", locale }).chronology(<never>"fiscal");

      expect(date.startOf("week").chronology("iso8601").format("YYYY-MM-DD")).toBe(start);
    }
  });

  it("should count years at an end of the range as the ISO calendar does", () => {
    // NOTE: The calendar is the ISO one, so the count is core's (the part of a year is the same
    // within a thousandth, the calendar's months are read, not core's).
    for (const float of [false, true]) {
      const [own, core] = [
        (value: number | string) => lib(value, { zone: "UTC" }).chronology(<never>"plain"),
        (value: number | string) => lib(value, { zone: "UTC" }),
      ];
      const [end, start] = [8.64e15, -8.64e15];

      for (const [a, b] of [
        [end, "2000-01-01"],
        ["2000-01-01", end],
        ["2000-01-01", start],
        [start, "2000-01-01"],
        [end, start],
      ] as const) {
        const result = own(a).diff(own(b), "year", float);

        expect(Number.isFinite(result)).toBe(true);
        expect(result).toBeCloseTo(core(a).diff(core(b), "year", float), 2);
      }
    }
  });

  it("should write an era year of 0 without a sign", () => {
    // NOTE: The era year of the fiscal calendar is its year less 2000.
    const date = of("2000-06-15", "fiscal");

    expect(date.year).toBe(2000);
    expect(date.format("yyyy")).toBe("0000");
    expect(of("1999-06-15", "fiscal").format("yyyy")).toBe("-0001");
    expect(of("2001-06-15", "fiscal").format("yyyy")).toBe("0001");
  });
});

describe("a custom calendar with microseconds and nanoseconds", () => {
  it("should count its years to the nanosecond", () => {
    const from = make("2024-08-12T10:00:00.000000500Z", "UTC");
    const next = from.add(1, "year");

    expect(next.diff(from, "year")).toBe(1);
    expect(next.subtract(1, "ns").diff(from, "year")).toBe(0);
    expect(next.add(1, "ns").diff(from, "year")).toBe(1);
    expect(from.diff(next, "year")).toBe(-1);
    expect(from.diff(next.subtract(1, "ns"), "year")).toBe(0);
  });
});

describe("an instance without nanoseconds, of an older copy of the library", () => {
  it("should count in the years of a custom calendar", () => {
    const start = make("2024-08-12", "UTC");
    const old = start.add(1, "year");

    Reflect.deleteProperty(old, "$n");
    expect(start.diff(old, "year", true)).toBe(-1);
  });
});

describe("set in calendars of other lengths", () => {
  const lib = valid(library().with(dayOfYear));

  lib.define({ calendars: { "ten-months": regular(10, 30), "long-years": regular(10, 50) } });

  it("should have no month past the calendar's last", () => {
    const date = lib.utc("2024-03-01").chronology(<never>"ten-months");

    for (const month of [11, 12, 20]) {
      expect(read(date.set("month", month)).month).toBe(10);
      expect(read(date.set("month", month, { overflow: "reject" })).isValid()).toBe(false);
      expect(read(date.set({ month }, { overflow: "reject" })).isValid()).toBe(false);
    }
  });

  it("should set any day of a year of 500 days", () => {
    const date = lib.utc("2024-03-01").chronology(<never>"long-years");

    for (const value of [1, 400, 401, 450, 500]) {
      const set = read(date.set("dayOfYear", value, { overflow: "reject" }));

      expect([read(set).year, read(set).dayOfYear]).toEqual([date.year, value]);
    }

    expect(date.set("dayOfYear", 1000).dayOfYear).toBe(500);
    expect(date.set("dayOfYear", 501, { overflow: "reject" }).isValid()).toBe(false);
  });
});
