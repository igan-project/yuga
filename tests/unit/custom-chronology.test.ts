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
import { beforeAll, describe, expect, it } from "vitest";

declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "fiscal-445": true;
      "fiscal-boom": true;
      "fiscal-nan": true;
      "fiscal-add": true;
      "fiscal-names": true;
      "fiscal-leap": true;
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

  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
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

    return { year, month, day: rest + 1, era: "fy", eraYear: year - 2000, monthCode: `P${month}` };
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

const boom = () => {
  throw new Error("boom");
};

/**
 * The zones the fixture is tested in: the system's and another.
 */
const zones = [undefined, "America/New_York"] as const;

const make = (text: string, zone: string | undefined, id = "fiscal-445") =>
  (zone ? yuga.tz(text, zone) : yuga(text)).chronology(<"fiscal-445">id);

beforeAll(() => {
  yuga.extend(dayOfYear);
  yuga.extend(isLeapYear);
  yuga.extend(customParseFormat);
  yuga.extend(chronology);
  yuga.extend(customChronology, {
    calendars: {
      "fiscal-445": fiscal,
      "fiscal-boom": broken({ fieldsOf: boom }),
      "fiscal-nan": broken({ isoOf: () => ({ year: NaN, month: NaN, day: NaN }) }),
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
        yuga("2024-03-35", { format: "YYYY-MM-DD", chronology: "fiscal-445", zone })
          .chronology("iso8601")
          .format("YYYY-MM-DD")
      ).toBe("2024-03-31");
      expect(
        yuga("2025-12-42", { format: "YYYY-MM-DD", chronology: "fiscal-445", zone })
          .chronology("iso8601")
          .format("YYYY-MM-DD")
      ).toBe("2026-01-04");
      expect(
        yuga("2024-13-01", { format: "YYYY-MM-DD", chronology: "fiscal-445", zone })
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
        yuga("2024-08-12", { format: "YYYY-MM-DD", chronology: "fiscal-boom" }).isValid()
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
      expect(yuga("2024-08-15", { format: "YYYY-MM-DD", chronology: "fiscal-nan" }).isValid()).toBe(
        false
      );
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
      const factory = <never>{ $: { calendar: hooks, formatToken: () => undefined } };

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
