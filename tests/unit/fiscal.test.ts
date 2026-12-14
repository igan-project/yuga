import { fiscal } from "@/extension/fiscal/index.js";
import { Yuga, yuga } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import moment from "moment";
// @ts-expect-error -- Vite's `?raw` text import has no types here.
import momentFquarter from "moment-fquarter/moment-fquarter.js?raw";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { useSystemZone } from "./helpers.js";

// NOTE: moment-fquarter is a script that `require`s Moment.js and patches its `fn`. In a browser,
// the `moment` Vite serves is the ESM build, so the script is run here with the Moment.js the tests
// import (the same as moment-round in `round.test.ts`).
new Function("require", "module", <string>momentFquarter)(() => moment, {});

const months = Array.from({ length: 12 }, (_, month) => month);

/**
 * The locale of each start month, `fiscalStartMonth` is the month.
 */
const localeOf = (month: number): string => `fiscal${month}`;

beforeAll(() => {
  for (const month of months) {
    yuga().locale(
      localeOf(month),
      Object.assign(Object.create(yuga.en), { name: localeOf(month), fiscalStartMonth: month })
    );
  }
});

/**
 * An instance at an epoch, in a time zone (the system's when `undefined`) and the locale of a start
 * month.
 */
const at = (epoch: number, month: number, zone?: string): yuga.Yuga =>
  (zone ? yuga.tz(epoch, zone) : yuga(epoch)).locale(localeOf(month));

const format = "YYYY-MM-DD HH:mm:ss.SSS";

/**
 * An instance in the locale of the US federal fiscal year (October).
 */
const federal = (value: string): yuga.Yuga => yuga(value).locale(localeOf(9));

/**
 * Whether an instance's wall clock is midnight.
 */
const midnight = (instance: yuga.Yuga) => instance.format("HH:mm:ss.SSS") === "00:00:00.000";

describe("moment-fquarter", () => {
  beforeAll(() => {
    yuga.extend(fiscal);
  });

  test.prop([arb.epoch({ edges: false }), fc.integer({ min: -12, max: 12 }).filter(Boolean)], {
    numRuns: 4000,
  })(
    "should match fquarter for every start month, counted from the end when negative",
    (epoch, startMonth) => {
      // NOTE: moment-fquarter reads the system's time zone (`local()`) and takes the next year a
      // year after a day, which is the year after where that day was skipped: in Kiritimati
      // 1993-12-31 plus a year is 1995-01-01 (1994-12-31 was skipped), its fiscal year 1993/95.
      useSystemZone("America/New_York");

      const expected = (<{ fquarter(month: number): Record<string, unknown> }>(
        (<unknown>moment(epoch))
      )).fquarter(startMonth);
      // NOTE: yugajs's months are 0-indexed, moment-fquarter's start at 1 (the negative ones are the
      // same).
      const actual = yuga(epoch).fquarter(startMonth > 0 ? startMonth - 1 : startMonth);

      expect(actual.quarter).toBe(expected["quarter"]);
      expect(actual.year).toBe(expected["year"]);
      expect(actual.nextYear).toBe(expected["nextYear"]);
      expect(actual.start).toBe(expected["start"]);
      expect(actual.end).toBe(expected["end"]);
      expect(String(actual)).toBe(String(expected));
      // NOTE: The same as moment-fquarter's quarter, with the month as the locale's.
      expect(at(epoch, startMonth > 0 ? startMonth - 1 : 12 + startMonth).fiscalQuarter()).toBe(
        expected["quarter"]
      );
    }
  );

  it("should be the extension's start month when omitted", () => {
    expect(yuga("2024-05-15").fquarter().toString()).toBe("Q2 2024");
    expect(yuga("2024-05-15").locale(localeOf(3)).fquarter().toString()).toBe("Q1 2024/25");
    expect(yuga("2024-02-15").fquarter(3).toString()).toBe("Q4 2023/24");
    expect(yuga("2024-02-15").fquarter(3)).toMatchObject({
      quarter: 4,
      year: 2023,
      nextYear: 2024,
    });
    expect(yuga("2024-02-15").fquarter(0).nextYear).toBeNull();
    expect(yuga("2024-02-15").fquarter(null!).toString()).toBe("Q1 2024");
  });
});

describe.each(<const>["end", "start"])("named by the %s", (yearNamedBy) => {
  beforeAll(() => {
    fiscal({ yearNamedBy }, Yuga, yuga);
  });

  /**
   * The fiscal year of a month and calendar year, by hand.
   */
  const yearOf = (year: number, month: number, first: number): number =>
    first === 0 ? year : (month >= first ? year : year - 1) + (yearNamedBy === "end" ? 1 : 0);

  describe("around the year ends", () => {
    // NOTE: Every start month, the last and first days of every calendar year end and the days
    // around the start of the fiscal year.
    it.each(months)("should name the year and quarter with the start month %i", (first) => {
      for (const [year, month, date] of [
        [2024, 11, 31],
        [2025, 0, 1],
        [2024, first, 1],
        [2024, (first + 11) % 12, 28],
      ] as const) {
        const day = yuga.utc(Date.UTC(year, month, date, 12)).locale(localeOf(first));
        const quarter = Math.floor(((month - first + 12) % 12) / 3) + 1;

        expect(day.fiscalYear()).toBe(yearOf(year, month, first));
        expect(day.fiscalQuarter()).toBe(quarter);
      }
    });

    it("should name the US federal fiscal year", () => {
      expect(federal("2024-09-30").fiscalYear()).toBe(yearNamedBy === "end" ? 2024 : 2023);
      expect(federal("2024-10-01").fiscalYear()).toBe(yearNamedBy === "end" ? 2025 : 2024);
      expect(federal("2024-10-01").fiscalQuarter()).toBe(1);
      expect(federal("2025-09-30").fiscalQuarter()).toBe(4);
      expect(federal("2024-12-31").format("[FY] FY [FQ] FQ FQ")).toBe(
        `FY ${yearNamedBy === "end" ? 2025 : 2024} FQ 1 1`
      );
    });
  });

  describe("in time zones", () => {
    test.prop(
      [
        arb.epoch({ edges: false }),
        fc.constantFrom(...months),
        fc.option(arb.zone, { nil: undefined }),
      ],
      { numRuns: 2000 }
    )(
      "should start and end the fiscal year and quarter around the instance",
      (epoch, first, zone) => {
        const day = at(epoch, first, zone);

        for (const [unit, size] of <const>[
          ["fiscalYear", 12],
          ["fiscalQuarter", 3],
        ]) {
          const start = day.startOf(unit);
          const end = day.endOf(unit);
          const next = end.add(1);

          expect(start.valueOf()).toBeLessThanOrEqual(epoch);
          expect(end.valueOf()).toBeGreaterThanOrEqual(epoch);
          // NOTE: The start of a month, in a month the fiscal year (or quarter) starts in. A
          // midnight the time zone skips moves forward, to the same date.
          expect(start.date()).toBe(1);
          expect((start.month() - first + 12) % size).toBe(0);
          expect(start.startOf("month").valueOf()).toBe(start.valueOf());
          expect(start.fiscalYear()).toBe(day.fiscalYear());
          expect(start.fiscalQuarter()).toBe(unit === "fiscalYear" ? 1 : day.fiscalQuarter());
          expect(end.fiscalYear()).toBe(day.fiscalYear());
          expect(end.fiscalQuarter()).toBe(unit === "fiscalYear" ? 4 : day.fiscalQuarter());
          // NOTE: The end is a millisecond before the start of the next one.
          expect(next.startOf(unit).valueOf()).toBe(next.valueOf());
          expect(next.startOf("month").valueOf()).toBe(next.valueOf());
          expect(next.fiscalQuarter()).toBe(
            unit === "fiscalYear" ? 1 : (day.fiscalQuarter() % 4) + 1
          );
          expect(start.add(size, "month").startOf("month").valueOf()).toBe(next.valueOf());
          expect(start.tz()).toBe(day.tz());
          expect(start.locale()).toBe(day.locale());
          // NOTE: The same as the core's year and quarter.
          expect(day.add(2, unit).valueOf()).toBe(
            day.add(2, unit === "fiscalYear" ? "y" : "q").valueOf()
          );
          expect(day.subtract(3, unit).valueOf()).toBe(
            day.subtract(3, unit === "fiscalYear" ? "year" : "quarter").valueOf()
          );
        }
      }
    );

    it("should be the same start and end in several time zones", () => {
      for (const zone of [
        "Asia/Kolkata",
        "Australia/Sydney",
        "America/Sao_Paulo",
        "Pacific/Apia",
      ]) {
        const day = yuga.tz("2024-12-31T23:30:00", zone).locale(localeOf(6));

        expect(day.fiscalYear()).toBe(yearNamedBy === "end" ? 2025 : 2024);
        expect(day.startOf("fiscalYear").format(format)).toBe("2024-07-01 00:00:00.000");
        expect(day.endOf("fiscalYear").format(format)).toBe("2025-06-30 23:59:59.999");
        expect(day.startOf("fiscalQuarter").format(format)).toBe("2024-10-01 00:00:00.000");
        expect(day.endOf("fiscalQuarter").format(format)).toBe("2024-12-31 23:59:59.999");
        expect(day.format("FY FQ")).toBe(`${yearNamedBy === "end" ? 2025 : 2024} 2`);
      }
    });

    it("should start the fiscal year on the first day after a skipped midnight", () => {
      // NOTE: Sao Paulo skipped the midnight of 2018-11-04 (its DST started at 00:00).
      const day = yuga.tz("2018-11-20T12:00", "America/Sao_Paulo").locale(localeOf(10));

      expect(day.startOf("fiscalYear").format("YYYY-MM-DD HH:mm Z")).toBe(
        "2018-11-01 00:00 -03:00"
      );
      expect(
        yuga.tz("2018-11-10T12:00", "America/Sao_Paulo").startOf("month").format("HH:mm")
      ).toBe("00:00");
    });
  });

  describe("round trips", () => {
    test.prop(
      [
        arb.epoch({ edges: false }),
        fc.constantFrom(...months),
        fc.integer({ min: -20, max: 20 }),
        fc.constantFrom("fiscalYear", "fiscalQuarter", "fiscalYears", "FiscalQuarters"),
      ],
      { numRuns: 1500 }
    )("should add and diff the same amount of the unit", (epoch, first, count, unit) => {
      // NOTE: Where both starts are at midnight, in the system's time zone, otherwise in New York's
      // (its months all start at midnight). A start a DST gap moved (Kiritimati's 1979-10-01 starts
      // at 00:40) moves the start it's added to by as much, which isn't a start, and one moved into
      // a gap (Lord Howe's 1981-03-01 starts at 00:30) is less than the count from the other: the
      // same as the core's months, quarters and years.
      const system = at(epoch, first);
      const systemStart = system.startOf(<"fiscalYear">unit);
      const day =
        midnight(systemStart) && midnight(systemStart.add(count, <"fiscalYear">unit))
          ? system
          : at(epoch, first, "America/New_York");
      const start = day.startOf(<"fiscalYear">unit);
      const moved = start.add(count, <"fiscalYear">unit);

      expect(moved.diff(start, <"fiscalYear">unit)).toBe(count + 0);
      expect(moved.startOf(<"fiscalYear">unit).valueOf()).toBe(moved.valueOf());
      expect(moved.subtract(count, <"fiscalYear">unit).valueOf()).toBe(start.valueOf());
      expect(day.diff(start, <"fiscalYear">unit)).toBe(0);
      expect(day.diff(start, <"fiscalYear">unit, true)).toBeGreaterThanOrEqual(0);
      expect(day.diff(start, <"fiscalYear">unit, true)).toBeLessThan(1);
    });

    test.prop(
      [
        arb.epoch({ edges: false }),
        fc.constantFrom(...months),
        fc.integer({ min: 1900, max: 2100 }),
      ],
      {
        numRuns: 1500,
      }
    )("should set the fiscal year and keep the rest", (epoch, first, year) => {
      const day = at(epoch, first);
      const set = day.fiscalYear(year);

      expect(set.fiscalYear()).toBe(year);
      expect(set.fiscalQuarter()).toBe(day.fiscalQuarter());
      expect(set.month()).toBe(day.month());
      expect(set.valueOf()).toBe(day.year(day.year() + year - day.fiscalYear()).valueOf());
      expect(set.locale()).toBe(day.locale());
    });

    test.prop(
      [arb.epoch({ edges: false }), fc.constantFrom(...months), fc.integer({ min: 1, max: 4 })],
      {
        numRuns: 1500,
      }
    )("should set the fiscal quarter and keep the rest", (epoch, first, quarter) => {
      const day = at(epoch, first);
      const set = day.fiscalQuarter(quarter);

      expect(set.fiscalQuarter()).toBe(quarter);
      expect(set.fiscalYear()).toBe(day.fiscalYear());
      expect((set.month() - day.month() + 12) % 3).toBe(0);
      expect(set.valueOf()).toBe(
        day.quarter(day.quarter() + quarter - day.fiscalQuarter()).valueOf()
      );
    });

    it("should move whole years and quarters", () => {
      const day = yuga.utc("2024-08-31T10:00:00").locale(localeOf(3));

      expect(day.fiscalQuarter(1).format("YYYY-MM-DD")).toBe("2024-05-31");
      expect(day.fiscalQuarter(4).format("YYYY-MM-DD")).toBe("2025-02-28");
      expect(day.fiscalQuarter(3).format("YYYY-MM-DD")).toBe("2024-11-30");
      expect(day.fiscalYear(2030).format("YYYY-MM-DD")).toBe(
        yearNamedBy === "end" ? "2029-08-31" : "2030-08-31"
      );
      expect(day.add(1, "fiscalYear").format("YYYY-MM-DD")).toBe("2025-08-31");
      expect(day.add(-2, "fiscalQuarter").format("YYYY-MM-DD")).toBe("2024-02-29");
      expect(day.diff(yuga.utc("2022-08-31"), "fiscalYear")).toBe(2);
      expect(day.diff(yuga.utc("2024-02-29"), "fiscalQuarters")).toBe(2);
    });
  });

  describe("format", () => {
    test.prop([arb.epoch({ edges: false }), fc.constantFrom(...months)], { numRuns: 500 })(
      "should format FY and FQ the same as the getters, and not inside brackets",
      (epoch, first) => {
        const day = at(epoch, first);

        expect(day.format("FY")).toBe(String(day.fiscalYear()));
        expect(day.format("FQ")).toBe(String(day.fiscalQuarter()));
        expect(day.format("[FY] [FQ] [FY FQ] FY/FQ")).toBe(
          `FY FQ FY FQ ${day.fiscalYear()}/${day.fiscalQuarter()}`
        );
        expect(day.format("YYYY FQ Q")).toBe(
          `${day.year()} ${day.fiscalQuarter()} ${day.quarter()}`
        );
      }
    );
  });
});

describe("config", () => {
  it("should use the start month of the extension unless a locale has its own", () => {
    fiscal({ startMonth: 9, yearNamedBy: "end" }, Yuga, yuga);

    const day = yuga("2024-10-01T10:00");

    expect(day.fiscalYear()).toBe(2025);
    expect(day.fiscalQuarter()).toBe(1);
    expect(day.startOf("fiscalYear").format(format)).toBe("2024-10-01 00:00:00.000");
    expect(day.endOf("fiscalYear").format(format)).toBe("2025-09-30 23:59:59.999");
    expect(day.fquarter().toString()).toBe("Q1 2024/25");
    // NOTE: The locale of January comes first.
    expect(day.locale(localeOf(0)).fiscalYear()).toBe(2024);
    expect(day.locale(localeOf(0)).startOf("fiscalQuarter").format("MM-DD")).toBe("10-01");
  });

  it("should keep the other units, invalid instances and the instance's locale", () => {
    fiscal(undefined, Yuga, yuga);

    const day = yuga.utc("2024-05-15T10:07:30.500").locale("fr");

    expect(day.startOf("month").toISOString()).toBe("2024-05-01T00:00:00.000Z");
    expect(day.startOf(<"fiscalYear">"fiscalyear").toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(day.endOf(<"fiscalQuarters">"FISCALQUARTERS").toISOString()).toBe(
      "2024-06-30T23:59:59.999Z"
    );
    expect(day.add(2, "month").toISOString()).toBe("2024-07-15T10:07:30.500Z");
    expect(day.add(1, "fiscalYear").locale()).toBe("fr");
    expect(day.diff(yuga.utc("2023-05-15"), "year")).toBe(1);

    const invalid = yuga(null);

    expect(invalid.fiscalYear()).toBeNaN();
    expect(invalid.fiscalQuarter()).toBeNaN();
    expect(invalid.startOf("fiscalYear").isValid()).toBe(false);
    expect(invalid.endOf("fiscalQuarter").isValid()).toBe(false);
    expect(invalid.add(1, "fiscalYear").isValid()).toBe(false);
    expect(invalid.diff(day, "fiscalYear")).toBeNaN();
    expect(invalid.format("FY FQ")).toBe("Invalid Date");
    expect(invalid.fiscalYear(2024).isValid()).toBe(false);
  });
});

describe("edge cases", () => {
  // NOTE: Before each test, some install the extension again with configs that aren't allowed.
  beforeEach(() => {
    fiscal(undefined, Yuga, yuga);
  });

  it("should find the bounds around a day the time zone skipped", () => {
    // NOTE: Asia/Manila skipped 1844-12-31, the first day of its calendar moved across the date line.
    const end = yuga.tz("1843-12-31T12:00", "Asia/Manila").locale(localeOf(0));

    expect(end.endOf("fiscalYear").format(format)).toBe("1843-12-31 23:59:59.999");
    expect(end.startOf("fiscalYear").format(format)).toBe("1843-01-01 00:00:00.000");

    const start = yuga.tz("1845-01-31T12:00", "Asia/Manila").locale(localeOf(11));

    expect(start.startOf("fiscalQuarter").format("YYYY-MM-DD")).toBe("1844-12-01");
    expect(start.endOf("fiscalQuarter").format("YYYY-MM-DD")).toBe("1845-02-28");
    expect(start.startOf("fiscalYear").format("YYYY-MM-DD")).toBe("1844-12-01");
    expect(start.endOf("fiscalYear").format("YYYY-MM-DD")).toBe("1845-11-30");
  });

  it("should not throw for a locale that was deleted", () => {
    const day = yuga("2024-05-15").locale("fr");

    delete yuga.locales["fr"];

    expect(day.fiscalYear()).toBe(2024);
    expect(day.startOf("fiscalYear").format("YYYY-MM-DD")).toBe("2024-01-01");
  });

  it("should be NaN for a start month that isn't an integer from 0 to 11", () => {
    for (const startMonth of [12, 13, -1, 1.5, NaN, Infinity, <never>1n, <never>Symbol()])
      expect(() => fiscal({ startMonth }, Yuga, yuga)).not.toThrow();

    const day = yuga("2024-05-15");

    for (const month of [12, 13, -1, 2.5, <never>Symbol(), <never>Object.create(null)]) {
      const locale = Object.assign(Object.create(yuga.en), {
        name: "fiscal-bad",
        fiscalStartMonth: month,
      });
      const bad = day.locale("fiscal-bad", locale);

      expect(bad.fiscalYear()).toBeNaN();
      expect(bad.fiscalQuarter()).toBeNaN();
      expect(bad.fiscalQuarter(1).isValid()).toBe(false);
      expect(bad.startOf("fiscalQuarter").isValid()).toBe(false);
      expect(bad.isSame(day, "fiscalYear")).toBe(false);
      expect(bad.format("FQ")).toBe("NaN");
    }
  });

  it("should set the same as year() and quarter() in a repeated DST hour", () => {
    // NOTE: 01:30 happened twice on 2023-11-05 in New York.
    useSystemZone("America/New_York");

    const second = yuga("2023-11-05T01:30:00-05:00").locale(localeOf(0));

    expect(second.format("Z")).toBe("-05:00");
    expect(second.fiscalYear(2024).valueOf()).toBe(second.year(2024).valueOf());
    expect(second.fiscalQuarter(1).valueOf()).toBe(second.quarter(1).valueOf());
    expect(second.fiscalQuarter(2).valueOf()).toBe(second.quarter(2).valueOf());
  });

  it("should be NaN for an argument that isn't allowed, another naming is the end", () => {
    for (const month of [12, 13, -13, 2.5, NaN, Infinity, <never>Symbol(), <never>"x"]) {
      const quarter = yuga("2024-05-15").fquarter(month);

      expect([quarter.quarter, quarter.year, quarter.start, quarter.end]).toEqual([
        NaN,
        NaN,
        "Invalid Date",
        "Invalid Date",
      ]);
    }

    expect(yuga("2024-05-15").fquarter(<never>0n).quarter).toBe(2);
    expect(yuga("2024-05-15").fquarter(0).quarter).toBe(2);
    expect(yuga("2024-05-15").fquarter(-12).quarter).toBe(2);
    expect(() => fiscal({ yearNamedBy: <"end">"End" }, Yuga, yuga)).not.toThrow();
  });

  it("should take any value in the setters and any unit", () => {
    const day = yuga("2024-05-15");

    expect(day.fiscalQuarter(<never>0n).isValid()).toBe(true);
    expect(day.fiscalYear(<never>2025n).fiscalYear()).toBe(2025);
    expect(day.fiscalQuarter(<never>Symbol()).isValid()).toBe(false);
    expect(day.fiscalYear(<never>Temporal.Now.instant()).isValid()).toBe(false);
    expect(day.startOf(<never>"fiscalWeek").isValid()).toBe(false);
    expect(day.add(1, <never>"fiscalWeek").isValid()).toBe(false);
    expect(day.diff(day, <never>"fiscalWeek")).toBeNaN();
    expect(day.isSame(day, <never>"fiscalWeek")).toBe(false);
    expect(day.startOf(<never>Symbol()).isValid()).toBe(false);
  });

  it("should pad the two digits of the next year", () => {
    const date = new Date(0);

    date.setUTCFullYear(5, 5, 15);

    expect(yuga.utc(+date).fquarter(3).toString()).toBe("Q1 5/06");
    expect(yuga("2099-06-15").fquarter(3).toString()).toBe("Q1 2099/00");
  });

  it("should give moment-fquarter's start and end", () => {
    expect(yuga("2024-05-15").fquarter(3)).toMatchObject({
      start: "2024-04-01",
      end: "2024-06-30",
    });
    expect(yuga("2024-02-15").fquarter(-3)).toMatchObject({
      quarter: 2,
      year: 2024,
      nextYear: 2025,
    });
  });

  it("should compare by fiscal units the same as the core's units", () => {
    const day = yuga.utc("2024-11-15T10:00:00").locale(localeOf(9));

    for (const unit of <const>["fiscalYear", "fiscalQuarter"]) {
      const start = day.startOf(unit);
      const end = day.endOf(unit);

      for (const that of [start, end, start.add(-1), end.add(1), day]) {
        expect(day.isSame(that, unit)).toBe(start <= that && that <= end);
        expect(day.isBefore(that, unit)).toBe(end < that);
        expect(day.isAfter(that, unit)).toBe(that < start);
        expect(day.isSameOrBefore(that, unit)).toBe(start <= that);
        expect(day.isSameOrAfter(that, unit)).toBe(that <= end);
      }
    }

    // NOTE: In a locale starting in January they are the calendar's.
    const calendar = day.locale(localeOf(0));

    expect(calendar.isSame("2024-12-31T23:59:59.999Z", "fiscalYear")).toBe(true);
    expect(calendar.isSame(yuga.utc("2025-01-01"), "fiscalYear")).toBe(false);
    expect(day.isSame(yuga.utc("2024-11-20"), "day")).toBe(false);
    expect(day.isBefore(yuga.utc("2024-11-20"), "month")).toBe(false);
    expect(yuga(null).isSame(day, "fiscalYear")).toBe(false);
  });
});
