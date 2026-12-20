import { chronology } from "@/extension/chronology/index.js";
import {
  customChronology,
  type Calendar,
  type CalendarDate,
} from "@/extension/custom-chronology/index.js";
import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { yuga } from "@/index.js";
import { interval } from "@/plugin/interval/index.js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "fiscal-445": true;
      "fiscal-boom": true;
      "fiscal-nan": true;
      "fiscal-add": true;
      "fiscal-names": true;
      "fiscal-leap": true;
      "fiscal-plain": true;
      "fiscal-leap-boom": true;
      "fiscal-bare": true;
      "fiscal-late": true;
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
const dayOf = ({ year, month, day }: CalendarDate): number =>
  Date.UTC(year, month - 1, day) / 864e5;

/**
 * The ISO date of a day (since 1970-01-01).
 */
const isoDate = (day: number): CalendarDate => {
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
const fiscal: Calendar = {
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
const broken = (changes: Partial<Record<keyof Calendar, unknown>>): Calendar => ({
  ...fiscal,
  ...(<Partial<Calendar>>changes),
});

/**
 * Makes `fiscal-late` fail after the fields of an instance are read.
 */
const late = { fail: false };

const boom = (): never => {
  throw new Error("boom");
};

/**
 * The zones the fixture is tested in: the system's and another.
 */
const zones = [undefined, "America/New_York"] as const;

const utc = (text: string) => yuga(text, { zone: "UTC" });

const make = (text: string, zone: string | undefined, id = "fiscal-445") =>
  (zone ? yuga.tz(text, zone) : yuga(text)).chronology(<"fiscal-445">id);

beforeAll(() => {
  yuga.extend(dayOfYear);
  yuga.extend(isLeapYear);
  yuga.extend(customParseFormat);
  yuga.extend(chronology);
  yuga.plug(interval);
  yuga.extend(customChronology, {
    calendars: {
      "fiscal-445": fiscal,
      "lunar-code": lunisolar(true),
      "lunar-plain": lunisolar(false),
      "fiscal-boom": broken({ fieldsOf: boom }),
      "fiscal-nan": broken({
        isoOf: () => ({ year: NaN, month: NaN, day: NaN }),
      }),
      "fiscal-add": broken({ addMonths: boom, daysInMonth: boom }),
      "fiscal-names": broken({
        names: boom,
        fieldsOf: (iso: CalendarDate) => ({
          ...fiscal.fieldsOf(iso),
          era: undefined,
          eraYear: undefined,
          monthCode: undefined,
        }),
      }),
      "fiscal-leap": broken({ inLeapYear: (year: number) => year === 2024 }),
      "fiscal-plain": broken({ inLeapYear: undefined }),
      "fiscal-leap-boom": broken({ inLeapYear: boom }),
      "fiscal-bare": broken({ names: undefined }),
      "fiscal-late": broken({
        fieldsOf: (iso: CalendarDate) => (late.fail ? boom() : fiscal.fieldsOf(iso)),
      }),
      "fiscal-count": broken({ monthsInYear: () => 12.5, daysInMonth: () => 28.5 }),
      "fiscal-neg": broken({
        fieldsOf: (iso: CalendarDate) => ({ ...fiscal.fieldsOf(iso), eraYear: -5 }),
      }),
      decimal: regular(10, 36),
      thirteen,
      // NOTE: The ISO base isn't an alternate calendar, refused (it would be ignored by the chronology
      // extension's wrappers), in any casing.
      gregory: fiscal,
      GREGORY: fiscal,
      iso8601: fiscal,
      // NOTE: Missing `monthsInYear`, not registered.
      "fiscal-incomplete": <Calendar>(<unknown>{ ...fiscal, monthsInYear: undefined }),
    },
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
      expect([at("2024-08-12").year(), at("2024-08-12").month(), at("2024-08-12").date()]).toEqual([
        2024, 7, 15,
      ]);
      // NOTE: The 53rd week of 2025 is in its last month, and the year starts before ISO's.
      expect(at("2024-12-30").format("YYYY-MM-DD")).toBe("2025-01-01");
      expect(at("2025-12-30").format("YYYY-MM-DD MMMM")).toBe("2025-12-37 Period 12");
      expect(at("2026-01-05").format("YYYY-MM-DD")).toBe("2026-01-01");
      expect(at("2024-08-12").monthCode()).toBe("P8");
      expect(at("2024-08-12").chronology()).toBe("fiscal-445");
    });

    it("should keep the time, the day of the week and the ISO views", () => {
      const date = at("2024-08-12T10:20:30");

      expect([date.hour(), date.minute(), date.day()]).toEqual([10, 20, 1]);
      expect(date.format()).toBe(make("2024-08-12T10:20:30", zone, "iso8601").format());
      expect(date.chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-08-12");
    });

    it("should parse a date of the calendar with a format and a chronology", () => {
      const parsed = yuga("2024-08-15 10:20", {
        format: "YYYY-MM-DD HH:mm",
        chronology: "fiscal-445",
        zone,
      });

      expect(parsed.chronology()).toBe("fiscal-445");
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
      expect(last.add(1.9, "month").format("YYYY-MM-DD")).toBe("2024-04-28");
      expect(last.add(NaN, "month").isValid()).toBe(false);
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

      expect(date.month(0).format("YYYY-MM-DD HH:mm")).toBe("2024-01-15 10:20");
      expect(date.month(0).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-01-15");
      expect(date.date(1).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-07-29");
      expect(date.year(2025).chronology("iso8601").format("YYYY-MM-DD")).toBe("2025-08-11");
      expect(date.date(40).format("YYYY-MM-DD")).toBe("2024-09-12");
      expect(date.date(40).chronology("iso8601").format("YYYY-MM-DD")).toBe("2024-09-06");
      expect(date.month(12).format("YYYY-MM-DD")).toBe("2025-01-15");
      expect(date.month(-1).format("YYYY-MM-DD")).toBe("2023-12-15");
      expect(date.set("month", 2).format("YYYY-MM-DD")).toBe("2024-03-15");
      expect(date.month(NaN).isValid()).toBe(false);
    });

    it("should have the days in a month, the day of the year and leap years", () => {
      expect([1, 2, 3, 4].map((month) => at(`2024-0${month}-01`).daysInMonth())).toEqual([
        28, 28, 35, 28,
      ]);
      expect(at("2025-12-30").daysInMonth()).toBe(42);
      expect(at("2024-08-12").dayOfYear()).toBe(225);
      expect(at("2025-01-05").dayOfYear()).toBe(7);
      expect(at("2025-12-30").dayOfYear()).toBe(366);
      expect(at("2024-08-12").dayOfYear(1).chronology("iso8601").format("YYYY-MM-DD")).toBe(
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
      expect(yuga.chronology("fiscal-445")).toBe("fiscal-445");

      try {
        expect(
          zone ? yuga.tz("2024-08-12", zone).chronology() : yuga("2024-08-12").chronology()
        ).toBe("fiscal-445");
        expect((zone ? yuga.tz("2024-08-12", zone) : yuga("2024-08-12")).format("YYYY-MM-DD")).toBe(
          "2024-08-15"
        );
      } finally {
        yuga.chronology("iso8601");
      }
    });
  });

  describe("never throwing", () => {
    it("should make the instance invalid when fieldsOf throws", () => {
      const date = make("2024-08-12", undefined, "fiscal-boom");

      expect(date.isValid()).toBe(false);
      expect(date.format("YYYY-MM-DD")).toBe("Invalid Date");
      expect(date.year()).toBeNaN();
      expect(date.daysInMonth()).toBeNaN();
      expect(date.dayOfYear()).toBeNaN();
      expect(date.isLeapYear()).toBe(false);
      expect(date.monthCode()).toBe("");
      expect(date.add(1, "month").isValid()).toBe(false);
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("year").isValid()).toBe(false);
      expect(date.month(2).isValid()).toBe(false);
      expect(
        yuga("2024-08-12", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-boom",
        }).isValid()
      ).toBe(false);
    });

    it("should make the instance invalid when isoOf returns a value that isn't a date", () => {
      const date = make("2024-08-12", undefined, "fiscal-nan");

      expect(date.isValid()).toBe(true);
      expect(date.month(3).isValid()).toBe(false);
      expect(date.add(1, "year").isValid()).toBe(false);
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("month").isValid()).toBe(false);
      expect(date.dayOfYear()).toBeNaN();
      expect(date.isLeapYear()).toBe(false);
      expect(date.endOf("day").isValid()).toBe(true);
      expect(
        yuga("2024-08-15", {
          format: "YYYY-MM-DD",
          chronology: "fiscal-nan",
        }).isValid()
      ).toBe(false);
    });

    it("should make the instance invalid when addMonths or daysInMonth throws", () => {
      const date = make("2024-08-12", undefined, "fiscal-add");

      expect(date.add(1, "month").isValid()).toBe(false);
      expect(date.add(1, "year").isValid()).toBe(false);
      expect(date.add(1, "day").isValid()).toBe(true);
      expect(date.daysInMonth()).toBeNaN();
      expect(date.diff(make("2024-01-12", undefined, "fiscal-add"), "month")).toBeNaN();
    });

    it("should name a month by its number and no era when names throw or are missing", () => {
      const date = make("2024-08-12", undefined, "fiscal-names");

      expect(date.format("MMMM MMM N NNNN")).toBe("8 8  ");
      expect(date.monthCode()).toBe("M08");
      expect(date.format("yyyy")).toBe("2024");
    });

    it("should ignore a calendar that has no monthsInYear, or an unknown id", () => {
      for (const id of ["fiscal-incomplete", "never-registered", "", "constructor"]) {
        const date = yuga("2024-08-12").chronology(<"fiscal-445">id);

        expect(date.chronology()).toBe("iso8601");
        expect(date.format("YYYY-MM-DD")).toBe("2024-08-12");
        expect(yuga("2024-08-12", { chronology: <"fiscal-445">id }).chronology()).toBe("iso8601");
        expect(yuga.chronology(<"fiscal-445">id)).toBe("iso8601");
      }
    });

    it("should do nothing without the chronology extension, or without calendars", () => {
      const hooks: Record<string, unknown> = { id: "iso8601" };
      const stub = <never>{ prototype: {} };
      const factory = <never>{
        $: { calendar: hooks, formatToken: () => undefined },
      };

      expect(() => customChronology({ calendars: { fiscal } }, stub, factory)).not.toThrow();
      expect(Object.keys(hooks)).toEqual(["id"]);

      for (const options of [undefined, null, 1, {}, { calendars: null }, { calendars: [1, null] }])
        expect(() =>
          customChronology(<never>options, <never>{ prototype: {} }, <never>{
            $: {
              calendar: { id: "iso8601", fields: () => undefined },
              formatToken: () => undefined,
            },
          })
        ).not.toThrow();
    });
  });

  describe("the built-in calendars", () => {
    // NOTE: These are expectations of `chronology.test.ts`, the same with the extension installed.
    it("should read Persian dates the same", () => {
      const persian = yuga.utc("2024-03-20T10:20:30").chronology("persian");

      expect([persian.year(), persian.month(), persian.date(), persian.daysInMonth()]).toEqual([
        1403, 0, 1, 31,
      ]);
      expect(persian.format("D MMMM YYYY N")).toBe("1 Farvardin 1403 AP");
      expect(persian.add(1, "month").format("YYYY-MM-DD")).toBe("1403-02-01");
      expect(persian.endOf("year").format("YYYY-MM-DD HH:mm:ss")).toBe("1403-12-30 23:59:59");
      expect(persian.startOf("month").toISOString()).toBe("2024-03-20T00:00:00.000Z");
      expect(persian.date(30).toISOString()).toBe("2024-04-18T10:20:30.000Z");
      expect(persian.dayOfYear()).toBe(1);
      expect(persian.isLeapYear()).toBe(true);
      expect(persian.format("yyyy")).toBe("1403");
    });

    it("should read Hebrew and Islamic dates the same", () => {
      expect(yuga("2024-03-20", { chronology: "hebrew", utc: true }).format("YYYY MMMM D")).toBe(
        "5784 Adar II 10"
      );
      expect(yuga.utc("2024-02-20").chronology("hebrew").monthCode()).toBe("M05L");
      expect(yuga.utc("2024-03-20").chronology("islamic-umalqura").format("YYYY-MM-DD")).toBe(
        "1445-09-10"
      );
      expect(yuga.chronology("hebrew")).toBe("hebrew");
      expect(yuga.chronology("iso8601")).toBe("iso8601");
      expect(yuga.utc("2024-03-20").format("MMMM N yyyy")).toBe("March AD 2024");
    });

    it("should keep the id lowercase and ignore a non-string id", () => {
      const date = yuga.utc("2024-03-20");

      expect(date.chronology("FISCAL-445" as never).chronology()).toBe("fiscal-445");
      expect(
        date
          .chronology("hebrew")
          .chronology(["fiscal-445"] as never)
          .chronology()
      ).toBe("hebrew");
      const start = date.chronology("FISCAL-445" as never);
      const end = date.add(2, "day").chronology("fiscal-445");
      const range = yuga.interval({ start, end });

      // NOTE: The same calendar, so the end is kept as it is, not moved into the start's.
      expect(start.$k).toBe(end.$k);
      expect(range.start.chronology()).toBe("fiscal-445");
      expect(range.end.chronology()).toBe("fiscal-445");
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
          .chronology("nope" as never)
          .chronology()
      ).toBe("hebrew");
      expect(yuga.utc("2024-03-20").daysInMonth()).toBe(31);
      expect(yuga.utc("2024-03-20").dayOfYear()).toBe(80);
      expect(yuga.utc("2024-03-20").isLeapYear()).toBe(true);
    });
  });

  it("should type the registered ids", () => {
    const id: yuga.Chronology = "fiscal-445";

    expect(id).toBe("fiscal-445");
  });
});

/**
 * A calendar of 13 months of 28 days, a year is 364 days from 2024-01-01.
 */
const thirteen: Calendar = regular(13, 28);

/**
 * A calendar of years of `months` months of `length` days, from 2024-01-01.
 */
function regular(months: number, length: number): Calendar {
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
 * A new copy of the library with the extensions installed, in an order.
 */
const fresh = async (order: ("chronology" | "shift" | "custom")[], calendars: object) => {
  vi.resetModules();

  const core = await import("@/index.js");
  const modules = {
    chronology: (await import("@/extension/chronology/index.js")).chronology,
    shift: (await import("@/plugin/shift/index.js")).shift,
    custom: (await import("@/extension/custom-chronology/index.js")).customChronology,
  };

  core.yuga.extend((await import("@/extension/custom-parse-format/index.js")).customParseFormat);

  for (const name of order)
    if (name === "shift") core.yuga.plug(modules.shift);
    else if (name === "custom") core.yuga.extend(modules.custom, <never>{ calendars });
    else core.yuga.extend(modules.chronology);

  return core.yuga;
};

// NOTE: Node.js only: `vi.resetModules` doesn't run modules again in the browser project.
const node = Boolean(
  (<{ process?: { versions?: { node?: string } } }>globalThis).process?.versions?.node
);

describe.runIf(node)("customChronology installed with others", () => {
  afterEach(() => {
    vi.resetModules();
  });

  it.each([
    ["chronology", "shift", "custom"],
    ["chronology", "custom", "shift"],
  ] as const)("should work with the shift plugin in the order %s, %s, %s", async (...order) => {
    const lib = await fresh([...order], { "fiscal-445": fiscal });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology("fiscal-445").format("YYYY-MM-DD MMMM")).toBe("2024-08-15 Period 8");
    expect(date.chronology("fiscal-445").add(1, "month").format("MM-DD")).toBe("09-15");
    expect(date.chronology("persian").year()).toBe(1403);
    expect(date.format("YYYY-MM-DD MMMM")).toBe("2024-08-12 August");

    const shifted = lib.shifted("2024-08-12T03:00", { year: "08-01" }, { zone: "UTC" });

    expect(shifted.year()).toBe(2025);
    expect(shifted.format("MMMM")).toBe("August");
    expect(shifted.unshift().year()).toBe(2024);
  });

  it.each([
    ["chronology", "shift", "custom"],
    ["chronology", "custom", "shift"],
  ] as const)(
    "should make a shifted instance in another calendar invalid in the order %s, %s, %s",
    async (...order) => {
      const lib = await fresh([...order], { "fiscal-445": fiscal });
      const shifted = lib.shifted("2024-08-12T03:00", { year: "08-01" }, { zone: "UTC" });
      const plain = lib("2024-08-12", { zone: "UTC" });

      // NOTE: The same as in a built-in calendar.
      expect(lib(shifted, { chronology: "persian" }).isValid()).toBe(false);
      expect(lib(shifted, { chronology: <never>"fiscal-445" }).isValid()).toBe(false);
      expect(lib(shifted, { chronology: <never>"fiscal-445" }).format()).toBe("Invalid Date");
      expect(lib(shifted, { chronology: <never>"fiscal-445" }).year()).toBeNaN();
      // NOTE: An instance in the ISO or a custom calendar is fine.
      expect(lib(plain, { chronology: <never>"fiscal-445" }).format("YYYY-MM-DD")).toBe(
        "2024-08-15"
      );
      expect(
        lib(plain.chronology(<never>"fiscal-445"), { chronology: <never>"fiscal-445" }).isValid()
      ).toBe(true);
    }
  );

  it("should stay inert with the shift plugin and without chronology", async () => {
    const lib = await fresh(["shift", "custom"], { "fiscal-445": fiscal });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.format("YYYY-MM-DD")).toBe("2024-08-12");
    // NOTE: No chronology extension, no `chronology()`.
    expect((<{ chronology?: unknown }>(<unknown>date)).chronology).toBeUndefined();
    expect(lib.shifted("2024-08-12", { year: "08-01" }, { zone: "UTC" }).year()).toBe(2025);
  });

  it("should not read the properties of Object.prototype as calendars", async () => {
    const lib = await fresh(["chronology", "custom"], {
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

  it("should name the months of a registered built-in id and never write undefined", async () => {
    const lib = await fresh(["chronology", "custom"], {
      persian: fiscal,
      coptic: fiscal,
      thirteen,
    });
    const date = lib("2024-08-12", { zone: "UTC" });

    expect(date.chronology("persian").format("MMMM MMM D MMMM")).toBe("Period 8 P8 15 Period 8");
    expect(date.chronology("persian").year()).toBe(2024);
    // NOTE: Arithmetic built-ins (Coptic) too.
    expect(date.chronology("coptic").format("MMMM")).toBe("Period 8");

    for (let day = 0; day < 364; day += 14) {
      const month = lib(base * 864e5 + day * 864e5, { zone: "UTC" }).chronology(<never>"thirteen");

      expect(month.format("MMMM MMM")).not.toContain("undefined");
    }

    expect(
      lib("2024-12-20", { zone: "UTC" })
        .chronology(<never>"thirteen")
        .format("M MMMM")
    ).toBe("13 13");
  });
});

describe("customChronology edge cases", () => {
  it("should cover the calendars' failures and gaps", () => {
    const date = yuga.utc("2024-08-12");
    const broke = date.chronology("fiscal-boom");
    const count = date.chronology("fiscal-count");
    const bare = date.chronology("fiscal-bare");

    expect(broke.startOf("month").isValid()).toBe(false);
    expect(broke.endOf("year").isValid()).toBe(false);
    expect(broke.add(1, "month").isValid()).toBe(false);
    expect(broke.dayOfYear()).toBeNaN();
    expect(broke.isLeapYear()).toBe(false);
    expect(broke.diff(date.chronology("fiscal-445"), "month")).toBeNaN();
    expect(date.chronology("fiscal-445").diff(broke, "month")).toBeNaN();
    expect(broke.format("N")).toBe("Invalid Date");
    const later = date.chronology("fiscal-late");

    expect(later.year()).toBe(2024);
    late.fail = true;
    expect(later.startOf("month").isValid()).toBe(false);
    expect(later.format("N yyyy")).toBe(" 0NaN");
    late.fail = false;
    expect(date.chronology("fiscal-leap-boom").isLeapYear()).toBe(false);
    expect(Number.isNaN(count.daysInMonth())).toBe(true);
    expect(count.diff(count.add(1, "year"), "month")).toBeNaN();
    expect(bare.format("MMMM MMM N")).toBe("8 8 ");
    expect(
      date.chronology("hebrew").diff(yuga.utc("2025-08-12").chronology("hebrew"), "month")
    ).toBe(-12);
    expect(
      yuga("5784-05-10", { zone: "UTC", format: "YYYY-MM-DD", chronology: "hebrew" }).isValid()
    ).toBe(true);
  });

  it("should make an instance invalid for good, its Temporal view too", () => {
    const date = yuga.utc("2024-08-12");

    expect(date.toTemporal()).not.toBeNull();

    const broke = date.chronology(<"fiscal-445">"fiscal-boom");

    expect(broke.isValid()).toBe(false);
    expect(broke.toTemporal()).toBeNull();
  });

  it("should truncate the landing year and month of a fractional add as core does", () => {
    const own = yuga.utc("2024-08-12").chronology("fiscal-445");
    const core = yuga.utc("2024-08-12");
    // NOTE: The months from the year 0 (both calendars have 12 a year), as core moves them.
    const index = (value: typeof own) => value.year() * 12 + value.month();

    for (const value of [0.5, -0.5, 1.5, -1.5, 2.9, -2.9])
      for (const unit of ["year", "quarter", "month"] as const)
        expect(index(own.add(value, unit)) - index(own)).toBe(
          index(core.add(value, unit)) - index(core)
        );

    expect(own.add(0.5, "quarter").month() - own.month()).toBe(1);
    expect(own.add(-0.5, "month").month() - own.month()).toBe(-1);
    expect(own.add(-0.5, "year").year() - own.year()).toBe(-1);
  });
});

describe("customChronology registrations and years", () => {
  it("should refuse gregory and iso8601, in any casing", () => {
    const date = utc("2024-08-12");

    for (const id of ["gregory", "iso8601", "GREGORY"] as const) {
      const copy = date.chronology(<never>id);

      expect(copy.format("YYYY-MM-DD MMMM")).toBe("2024-08-12 August");
      expect(copy.toPlainDate()?.toString()).toBe("2024-08-12");
      expect(copy.toString()).toBe(date.toString());
      expect(copy.add(1, "month").format("YYYY-MM-DD")).toBe("2024-09-12");
    }

    // NOTE: Month 13 of a 12-month calendar is the ISO one's, it must not throw.
    expect(utc("2024-12-31").chronology("gregory").add(1, "month").format("YYYY-MM-DD")).toBe(
      "2025-01-31"
    );
    // NOTE: Other built-in ids stay registrable (see "should name the months of a registered…").
  });

  it("should write the sign of a negative era year apart from its digits", () => {
    const date = utc("2024-08-12").chronology(<never>"fiscal-neg");

    expect(date.format("yyyy")).toBe("-0005");
    expect(date.format("YYYY N")).toBe("2024 Fiscal Year");
  });

  it("should count years of 10 months", () => {
    const date = utc("2024-08-12").chronology(<never>"decimal");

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

  it("should end the last, partial quarter of a year at the year's end", () => {
    for (const [id, months, start] of [
      ["decimal", 10, "2024-10-01"],
      ["thirteen", 13, "2024-13-01"],
    ] as const) {
      const date = utc("2024-01-01")
        .chronology(<never>id)
        .month(months - 1);
      const end = date.endOf("quarter");

      expect(date.format("YYYY-MM-DD")).toBe(`2024-${months}-01`);
      expect(date.startOf("quarter").format("YYYY-MM-DD")).toBe(start);
      expect(end.year()).toBe(2024);
      expect(end.month()).toBe(months - 1);
      expect(end.toISOString()).toBe(date.endOf("year").toISOString());
      expect(end.startOf("quarter").toISOString()).toBe(date.startOf("quarter").toISOString());
    }
  });

  it("should count years of 13 months", () => {
    const date = utc("2024-01-01").chronology(<never>"thirteen");

    expect(date.add(12, "month").diff(date, "year")).toBe(0);
    expect(date.add(12, "month").year()).toBe(2024);
    expect(date.add(13, "month").diff(date, "year")).toBe(1);
    expect(date.add(1, "year").diff(date, "year")).toBe(1);
  });

  it("should keep the other counts of the year difference", () => {
    const date = utc("2024-08-12").chronology(<never>"decimal");
    const broke = utc("2025-08-12").chronology(<never>"fiscal-add");

    // NOTE: The exact one counts ISO years, a plain or invalid other is read, a broken calendar
    // and an invalid instance are `NaN`.
    expect(date.add(1, "year").diff(date, "year", { exact: true })).toBeLessThan(1);
    expect(date.diff("2023-08-12", "year")).toBeGreaterThanOrEqual(0);
    expect(date.diff(NaN, "year")).toBeNaN();
    expect(
      yuga(NaN)
        .chronology(<never>"decimal")
        .diff(date, "year")
    ).toBeNaN();
    expect(broke.diff(utc("2024-08-12").chronology(<never>"fiscal-add"), "year")).toBeNaN();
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
function lunisolar(codes: boolean): Calendar {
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
  const fields = (date: ReturnType<typeof at>) => [date.year(), date.month() + 1, date.date()];

  it("should keep the month by its code when adding years", () => {
    // NOTE: Month 7 (M06) of the leap year 2024, the same month is 6 in 2025.
    const date = at("lunar-code", 2024, 7, 15);

    expect(date.monthCode()).toBe("M06");
    expect(fields(date.add(1, "year"))).toEqual([2025, 6, 15]);
    expect(fields(date.add(2, "year"))).toEqual([2026, 7, 15]);
    expect(fields(date.add(-1, "year"))).toEqual([2023, 6, 15]);
  });

  it("should constrain a leap month the year lacks to its base month", () => {
    const date = at("lunar-code", 2024, 6, 15);

    expect(date.monthCode()).toBe("M05L");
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

    expect(date.monthCode()).toBe("M12");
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

// NOTE: Node.js only, a library of its own (`fresh`): the calendars it registers (a `persian` one)
// would otherwise leak into the other suites of the file, or only register after another test has
// cleared the extension's mark (an extension installs once, the first config wins).
describe.runIf(node)("customChronology hardening", () => {
  let lib: typeof yuga;

  const inUtc = (text: string) => lib(text, { zone: "UTC" });
  const lunar = lunisolar(true);
  const code = (value: unknown): Calendar => ({
    ...lunar,
    fieldsOf: (iso) => ({ ...lunar.fieldsOf(iso), monthCode: <never>value }),
  });

  afterAll(() => {
    vi.resetModules();
  });

  beforeAll(async () => {
    lib = await fresh(["chronology", "custom"], <Record<string, Calendar>>{
      "Case-Id": fiscal,
      "code-number": code(13),
      "huge-year": broken({ monthsInYear: () => 1e12 }),
      "trap-proxy": broken({
        fieldsOf: () =>
          new Proxy(
            {},
            {
              get() {
                throw new Error("trap");
              },
            }
          ),
      }),
      "trap-code": {
        ...lunar,
        fieldsOf: (iso) => ({
          ...lunar.fieldsOf(iso),
          get monthCode(): string {
            throw new Error("trap");
          },
        }),
      },
      "far-year": broken({ fieldsOf: (iso: { year: number }) => ({ ...iso, year: 2e9 }) }),
      "wide-year": {
        ...fiscal,
        fieldsOf: (iso) => ({ ...iso, year: iso.year * 4 }),
        isoOf: (date) => ({ ...date, year: Math.trunc(date.year / 4) }),
      },
      persian: fiscal,
    });
  });

  it("should treat a month code that isn't a string as none", () => {
    const date = inUtc("2024-08-12").chronology(<never>"code-number");

    expect(() => date.add(1, "year")).not.toThrow();
    expect(date.add(1, "year").isValid()).toBe(true);
    expect(date.add(1, "year").month()).toBe(date.month());
  });

  it("should not read a calendar's object more than once, nor throw from it", () => {
    for (const id of ["trap-proxy", "trap-code"]) {
      const date = inUtc("2024-08-12").chronology(<never>id);

      expect(() => date.add(1, "year")).not.toThrow();
      expect(() => date.monthCode()).not.toThrow();
      expect(() => date.format("yyyy N")).not.toThrow();
    }

    expect(
      inUtc("2024-08-12")
        .chronology(<never>"trap-proxy")
        .isValid()
    ).toBe(false);
    expect(
      inUtc("2024-08-12")
        .chronology(<never>"trap-code")
        .isValid()
    ).toBe(false);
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
    const end = inUtc("240000-06-01").chronology(<never>"wide-year");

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
    expect(
      inUtc("2024-08-12")
        .chronology(<never>"Persian")
        .format("YYYY-MM-DD")
    ).toBe("2024-08-15");
    expect(
      inUtc("2024-08-12")
        .chronology(<never>"persian")
        .year()
    ).toBe(2024);
  });

  it("should count years near the end of the range", () => {
    for (const float of [false, true]) {
      const end = lib(8.64e15).chronology(<never>"Case-Id");
      const result = end.diff(inUtc("2000-12-31").chronology(<never>"Case-Id"), "year", float);

      expect(Number.isFinite(result)).toBe(true);
    }
  });

  it.runIf(node)("should install in any order with chronology", async () => {
    vi.resetModules();

    const core = await import("@/index.js");
    const custom = (await import("@/extension/custom-chronology/index.js")).customChronology;
    const options = <never>{ calendars: { "fiscal-445": fiscal } };

    core.yuga.extend(custom, options);
    core.yuga.extend((await import("@/extension/chronology/index.js")).chronology);
    expect(
      core.yuga("2024-08-12", { zone: "UTC" }).chronology("fiscal-445").format("YYYY-MM-DD")
    ).toBe("2024-08-12");

    core.yuga.extend(custom, options);
    expect(
      core.yuga("2024-08-12", { zone: "UTC" }).chronology("fiscal-445").format("YYYY-MM-DD")
    ).toBe("2024-08-15");
    vi.resetModules();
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
const same = (changes: Partial<Calendar> = {}): Calendar => ({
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
describe.runIf(node)("customChronology guards of what a calendar returns", () => {
  let lib: typeof yuga;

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
  const calendars: Record<string, Calendar> = {
    "iso-edge": same({ isoOf: () => ({ year: 2024, month: 12, day: 31 }) }),
    "own-edge": same({ fieldsOf: () => ({ year: 2024, month: 13, day: 40 }) }),
    "own-first": same({ fieldsOf: () => ({ year: 2024, month: 1, day: 1 }) }),
    "year-limit": same({
      fieldsOf: (iso) => ({ year: iso.year === 2024 ? 1e6 : 1e6 + 1, month: 1, day: 1 }),
    }),
    "year-limit-neg": same({
      fieldsOf: (iso) => ({ year: iso.year === 2024 ? -1e6 : -1e6 - 1, month: 1, day: 1 }),
    }),
    "era-number": same({
      fieldsOf: (iso) => ({ ...iso, era: <never>5 }),
      names: () => ({ eras: { 5: "Five" } }),
    }),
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
    // NOTE: The probe of the month of 2025 that holds the code of August (C8) is not an ISO date,
    // and its fields (if they were read) have that code.
    "probe-iso": same({
      fieldsOf: (iso) => ({
        ...iso,
        month: iso.month === 13 ? 2 : iso.month,
        monthCode: iso.month === 13 ? "C8" : `C${iso.month}`,
      }),
      isoOf: (date) =>
        date.year === 2025 && date.month === 2 && date.day === 1
          ? { year: 2025, month: 13, day: 1 }
          : { ...date },
    }),
    // NOTE: The fields of that probe aren't a date, they must not make the year's addition fail.
    "probe-fields": same({
      fieldsOf: (iso) =>
        iso.year === 2025 && iso.month === 2 && iso.day === 1
          ? { year: 2025, month: 0, day: 1 }
          : { ...iso, monthCode: `C${iso.month}` },
    }),
    // NOTE: A leap month code ends with an "L", and is the base code of a month of another year.
    "code-inner-l": same({
      fieldsOf: (iso) => ({
        ...iso,
        monthCode:
          iso.year === 2024 && iso.month === 8
            ? "L5L"
            : iso.year === 2025 && iso.month === 3
              ? "L5"
              : `C${iso.month}`,
      }),
    }),
    "add-zero": same({
      addMonths: (date, by) => (by === 0 ? boom() : same().addMonths(date, by)),
    }),
    plain: same(),
    "count-nan": same({ monthsInYear: () => 12.5 }),
    "leap-always": same({ inLeapYear: () => true }),
    "months-1000": regular(1000, 1),
    "months-1001": regular(1001, 1),
    "wide-year": {
      ...same({
        daysInMonth: () => 28,
        addMonths: ({ year, month, day }, by) => {
          const index = year * 12 + month - 1 + by;
          const at = floor(index / 12);

          return { year: at, month: index - at * 12 + 1, day };
        },
      }),
      fieldsOf: (iso) => ({ ...iso, year: iso.year * 4 }),
      isoOf: (date) => ({ ...date, year: Math.trunc(date.year / 4) }),
    },
    fiscal,
  };

  notIso.forEach(([month, day]) => {
    calendars[`iso-${month}-${day}`] = same({ isoOf: () => ({ year: 2024, month, day }) });
  });
  notOwn.forEach(([month, day]) => {
    calendars[`own-${month}-${day}`] = same({ fieldsOf: () => ({ year: 2024, month, day }) });
  });

  afterAll(() => {
    vi.resetModules();
  });

  beforeAll(async () => {
    lib = await fresh(["chronology", "custom"], calendars);
    lib.extend((await import("@/extension/day-of-year/index.js")).dayOfYear);
    lib.extend((await import("@/extension/is-leap-year/index.js")).isLeapYear);
  });

  const of = (text: string, id: string) => inUtc(text).chronology(<never>id);

  it("should take no month or day out of the ISO calendar's range from isoOf", () => {
    for (const [month, day] of notIso) {
      const date = of("2024-08-12", `iso-${month}-${day}`);

      expect(date.isValid()).toBe(true);
      expect(date.month(3).isValid()).toBe(false);
      // NOTE: A fractional date is set by its wall clock, not by moving the epoch.
      expect(date.date(15.5).isValid()).toBe(false);
      expect(date.add(1, "month").isValid()).toBe(false);
      expect(date.add(1, "year").isValid()).toBe(false);
      expect(date.startOf("month").isValid()).toBe(false);
      expect(date.endOf("year").isValid()).toBe(false);
      expect(date.dayOfYear()).toBeNaN();
    }

    const edge = of("2024-08-12", "iso-edge");

    expect(edge.month(3).format("YYYY-MM-DD", { chronology: "iso8601" })).toBe("2024-12-31");
    expect(edge.startOf("month").isValid()).toBe(true);
    expect(edge.dayOfYear()).toBe(-140);
  });

  it("should take no month or day below 1 from fieldsOf, and no limit on the others", () => {
    for (const [month, day] of notOwn) {
      const date = of("2024-08-12", `own-${month}-${day}`);

      expect(date.isValid()).toBe(false);
      expect(date.year()).toBeNaN();
      expect(date.format("YYYY-MM-DD")).toBe("Invalid Date");
    }

    for (const id of ["own-edge", "own-first"]) expect(of("2024-08-12", id).isValid()).toBe(true);

    expect(of("2024-08-12", "own-edge").month()).toBe(12);
    expect(of("2024-08-12", "own-edge").date()).toBe(40);
  });

  it("should take a year up to the limit, in both directions", () => {
    expect(of("2024-08-12", "year-limit").year()).toBe(1e6);
    expect(of("2025-08-12", "year-limit").isValid()).toBe(false);
    expect(of("2024-08-12", "year-limit-neg").year()).toBe(-1e6);
    expect(of("2025-08-12", "year-limit-neg").isValid()).toBe(false);
  });

  it("should keep an invalid instance invalid in a calendar that ignores its input", () => {
    for (const id of ["own-first", "own-edge"]) {
      const date = lib(NaN).chronology(<never>id);

      expect(date.isValid()).toBe(false);
      expect(date.year()).toBeNaN();
      expect(date.month()).toBeNaN();
      expect(date.date()).toBeNaN();
      expect(date.format("YYYY-MM-DD")).toBe("Invalid Date");
    }
  });

  it("should name an era by a string only", () => {
    expect(of("2024-08-12", "era-number").format("N")).toBe("");
  });

  it("should end a month on the day before the next one, the last but one too", () => {
    const date = of("2024-11-12", "fiscal");
    const month = date.month();

    expect(month).toBe(10);
    expect(date.endOf("month").valueOf()).toBe(date.add(1, "month").startOf("month").valueOf() - 1);
    expect(date.endOf("month").month()).toBe(month);
    expect(date.endOf("month").year()).toBe(date.year());
  });

  it("should skip a probe that isn't a date of the ISO calendar when keeping the month's code", () => {
    // NOTE: August (C8) in 2025 is August, not the probe of February that isn't an ISO date.
    const date = of("2024-08-15", "probe-iso");

    expect(date.monthCode()).toBe("C8");
    expect(date.add(1, "year").format("YYYY-MM-DD")).toBe("2025-08-15");
  });

  it("should skip a probe whose fields aren't a date when keeping the month's code", () => {
    const date = of("2024-08-15", "probe-fields");

    expect(() => date.add(1, "year")).not.toThrow();
    expect(date.add(1, "year").format("YYYY-MM-DD")).toBe("2025-08-15");
  });

  it("should look for the base code of a leap month by its last letter only", () => {
    const date = of("2024-08-15", "code-inner-l");

    expect(date.monthCode()).toBe("L5L");
    expect(date.add(1, "year").format("YYYY-MM-DD")).toBe("2025-03-15");
  });

  it("should not move the months of a year's addition", () => {
    const date = of("2024-08-15", "add-zero");

    expect(date.add(1, "year").format("YYYY-MM-DD")).toBe("2025-08-15");
    expect(date.add(-1, "year").format("YYYY-MM-DD")).toBe("2023-08-15");
  });

  it("should add nothing when the unit lands where it was, whatever isoOf says of the date", () => {
    const date = of("2024-08-12", "bad-aug");

    for (const [value, unit] of [
      [0, "month"],
      [0, "year"],
      [0.4, "month"],
      [0.3, "quarter"],
      [0.5, "year"],
    ] as const) {
      expect(date.add(value, unit).isValid()).toBe(true);
      expect(date.add(value, unit).valueOf()).toBe(date.valueOf());
    }
  });

  it("should end a landing date that isoOf can't place as invalid", () => {
    const date = of("2024-08-12", "bad-year");

    expect(date.add(1, "month").isValid()).toBe(false);
    expect(date.month(3).isValid()).toBe(false);
    expect(date.year(2025).isValid()).toBe(true);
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
    expect(of("2024-08-12", "bad-jan-first").dayOfYear()).toBeNaN();
    expect(of("2024-08-12", "bad-aug").dayOfYear()).toBe(225);
  });

  it("should have no leap year in an invalid instance", () => {
    expect(of("2024-08-12", "leap-always").isLeapYear()).toBe(true);
    expect(
      lib(NaN)
        .chronology(<never>"leap-always")
        .isLeapYear()
    ).toBe(false);
  });

  it("should count the months of a year of 1000, and no more", () => {
    const date = of("2024-01-05", "months-1000");

    expect(date.add(1, "year").valueOf() - date.valueOf()).toBe(1000 * 864e5);
    expect(date.diff(date.add(1, "year"), "month")).toBe(-1000);
    expect(date.add(1, "year").diff(date, "month")).toBe(1000);

    const more = of("2024-01-05", "months-1001");

    expect(more.add(1, "year").isValid()).toBe(false);
    expect(more.diff(of("2027-01-05", "months-1001"), "month")).toBeNaN();
  });

  it("should count the months between dates as far apart as the limit, and no further", () => {
    const start = inUtc("-125000-06-01").chronology(<never>"wide-year");
    const end = inUtc("125000-06-01").chronology(<never>"wide-year");

    expect(end.year() - start.year()).toBe(1e6);
    expect(end.diff(start, "month")).toBe(12e6);
    expect(start.diff(end, "month")).toBe(-12e6);
  });

  it("should end a day, the date of a month and a week, as the ISO calendar does", () => {
    const date = of("2024-08-12", "fiscal");

    expect(date.startOf("date").valueOf()).toBe(date.startOf("day").valueOf());
    expect(date.endOf("date").valueOf()).toBe(date.endOf("day").valueOf());
    expect(date.endOf("date").format("YYYY-MM-DD HH:mm")).toBe(date.format("YYYY-MM-DD 23:59"));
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

  it("should add months and quarters in a calendar whose years have no whole count of months", () => {
    const date = of("2024-08-12", "count-nan");

    expect(date.add(1, "month").format("YYYY-MM-DD")).toBe("2024-09-12");
    expect(date.add(1, "quarter").format("YYYY-MM-DD")).toBe("2024-11-12");
    expect(date.add(1, "year").isValid()).toBe(false);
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

    expect(date.year()).toBe(2000);
    expect(date.format("yyyy")).toBe("0000");
    expect(of("1999-06-15", "fiscal").format("yyyy")).toBe("-0001");
    expect(of("2001-06-15", "fiscal").format("yyyy")).toBe("0001");
  });
});
