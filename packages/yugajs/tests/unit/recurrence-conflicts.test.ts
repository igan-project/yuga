// cspell:ignore BYEASTER VEVENT VTODO VALARM valarm nrrule lundi Dezember Dienstag Monate dimanche jeudi vendredi février juillet août avril décembre novembre octobre septembre mois semaine semaines chaque tous toutes fois partir jusqu totext مارس شهران ديسمبر الثلاثاء März مايو juin dans WEEKNO SETPOS
import { chronology } from "@/addons/chronology/index.js";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
} from "@/addons/custom-chronology/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { duration as durations } from "@/addons/duration/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { recurrenceConflicts } from "@/addons/recurrence-conflicts/index.js";
import { fc, test } from "@fast-check/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRatio } from "./helpers.js";
import { read as asValid, valid as typedFactory } from "../shared/valid.js";

const daysOf = ({ year, month, day }: CustomChronologyDate) =>
  Date.UTC(year, month - 1, day) / 864e5;
const isoDateOf = (day: number): CustomChronologyDate => {
  const date = new Date(day * 864e5);

  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

/**
 * A calendar of equal months, the year 1 starts on 1970-01-01: `months` of `length` days.
 */
const flat = (
  months: number,
  length: number,
  lengthOf = (_year: number, _month: number) => length
): CustomChronology => {
  const at = (index: number, date: number) => ({
    year: Math.floor(index / months) + 1,
    month: index - Math.floor(index / months) * months + 1,
    day: date,
  });

  return {
    fieldsOf: (date) => {
      const day = daysOf(date);
      const index = Math.floor(day / length);

      return at(index, day - index * length + 1);
    },
    isoOf: ({ year, month, day }) =>
      isoDateOf(((year - 1) * months + month - 1) * length + day - 1),
    addMonths: ({ year, month, day }, by) => at((year - 1) * months + month - 1 + by, day),
    daysInMonth: lengthOf,
    monthsInYear: () => months,
  };
};

/**
 * 13 months of 30 days a year, the last is the leap month `M12L`.
 */
const leapMonths: CustomChronology = {
  ...flat(13, 30),
  fieldsOf: (date) => {
    const fields = flat(13, 30).fieldsOf(date);

    return { ...fields, monthCode: fields.month === 13 ? "M12L" : `M${fields.month}` };
  },
};

/**
 * Months of 30 days with a 13th, the leap month `M12L`, in the years before a multiple of `period`
 * (the year 1 starts on 1970-01-01).
 */
const rare = (period: number): CustomChronology => {
  const first = (year: number) => (year - 1) * 360 + 30 * Math.max(0, Math.floor(year / period));
  const months = (year: number) => 12 + +(year % period === period - 1);

  return {
    fieldsOf: (date) => {
      const day = daysOf(date);
      let year = Math.floor(day / 360) + 1;

      while (first(year) > day) year--;
      while (first(year + 1) <= day) year++;

      const month = Math.floor((day - first(year)) / 30) + 1;

      return {
        year,
        month,
        day: day - first(year) - (month - 1) * 30 + 1,
        monthCode: month === 13 ? "M12L" : `M${month}`,
      };
    },
    isoOf: ({ year, month, day }) => isoDateOf(first(year) + (month - 1) * 30 + day - 1),
    addMonths: ({ year, month, day }, by) => {
      let at = year;
      let to = month + by;

      while (to > months(at)) to -= months(at++);
      while (to < 1) to += months(--at);

      return { year: at, month: to, day };
    },
    daysInMonth: () => 30,
    monthsInYear: months,
  };
};

const yuga = typedFactory(
  core.with(recurrence, recurrenceConflicts, durations, chronology, inputs).with(customChronology)
);

yuga.define({
  calendars: {
    "flat-360": flat(12, 30),
    "flat-zero": flat(12, 30, () => 0),
    "flat-negative": flat(12, 30, () => -5),
    "flat-nan": flat(12, 30, () => NaN),
    "flat-huge": flat(12, 30, () => 1e9),
    "flat-13": flat(13, 28),
    "flat-leap": leapMonths,
    "flat-rare-a": rare(300),
    "flat-rare-b": rare(300),
    "flat-sparse": rare(600),
    // NOTE: Can't read the years after 70 (to 2040), in a calendar with `M12L` every other year.
    "flat-rare-late": { ...rare(2), daysInMonth: (year) => (year > 70 ? NaN : 30) },
    // NOTE: Reads the years to 2040 (the year 71 on), then a month length that is not a number.
    // NOTE: Can't read the year 55 (2023-2024, the year before the start of the rules below).
    "flat-early": flat(12, 30, (year) => (year === 55 ? NaN : 30)),
    "flat-late": flat(12, 30, (year) => (year > 70 ? NaN : 30)),
  },
});

// NOTE: The types of this factory's rules, the plain ones are another factory's.
type Rule = Extract<
  Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  { readonly kind: "zoned" }
>;
type AnyRule = Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>;
type Pair = yugaType.RecurrencePair<
  "recurrence" | "recurrenceConflicts" | "duration" | "chronology" | "customChronology" | "inputs",
  "zoned"
>;
type Conflict = Omit<Pair, "a" | "b">;

const wall = (time: string) =>
  yuga.recurrence({ frequency: "daily" }, yuga.tz(`2024-03-29 ${time}`, "Europe/Paris"));

const makeRule = (options: core.RecurrenceOptions, start: core.Parsable) =>
  yuga.recurrence(options, start);

const hooks = (<typeof yuga.recurrence & { $x: { force: boolean; work: number; cap: number } }>(
  yuga.recurrence
)).$x;

// NOTE: A failed expect before a test's own reset must not leak the hooks into the next tests.
afterEach(() => {
  hooks.force = false;
  hooks.cap = 1.5e6;
});

const allDayMonday = () =>
  makeRule({ frequency: "weekly", byDay: ["monday"], allDay: true }, "2024-01-01");
const allDayUntil = (day: "monday" | "tuesday") =>
  makeRule({ frequency: "weekly", byDay: [day], allDay: true, until: "2024-06-01" }, "2024-01-01");
const timedMonday = (duration: core.RecurrenceIsoDuration = "PT1H") =>
  makeRule({ frequency: "weekly", byDay: ["monday"], duration }, "2024-01-01 10:00");
// NOTE: Typed as zoned rules, so `at` is an instance: a test of two rules without a zone reads its
// text.
const bothPaths = (x: AnyRule, y: AnyRule) => {
  const [a, b] = [<Rule>x, <Rule>y];
  const result = [a.conflicts(b)];

  hooks.force = true;
  result.push(a.conflicts(b));
  hooks.force = false;

  return result;
};

describe("conflicts", () => {
  it("should find the first Monday of a daily and a weekly rule at 09:00", () => {
    const daily = makeRule({ frequency: "daily" }, "2024-01-03 09:00");
    const weekly = makeRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 09:00");
    const result = daily.conflicts(weekly);

    expect(result.conflict).toBe(true);
    expect(result.decided).toBe(true);
    expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-08 09:00");
    expect(weekly.conflicts(daily).at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-08 09:00");
  });

  it("should decide that different hours never conflict once both rules end", () => {
    const a = makeRule({ frequency: "daily", count: 10 }, "2024-01-01 09:00");
    const b = makeRule({ frequency: "daily", until: "2024-02-01" }, "2024-01-01 10:00");

    expect(a.conflicts(b)).toMatchObject({ conflict: false, decided: true, at: null });
  });

  it("should not decide when rules without an end never meet", () => {
    const a = makeRule({ frequency: "daily" }, "2024-01-01 09:00");
    const b = makeRule({ frequency: "daily" }, "2024-01-01 10:00");

    hooks.force = true;

    expect(a.conflicts(b)).toMatchObject({
      conflict: false,
      decided: false,
      at: null,
      method: "generated",
    });

    hooks.force = false;

    // NOTE: A calculation proves it (the hours of a day never meet), whatever the caps.
    expect(a.conflicts(b)).toMatchObject({
      conflict: false,
      decided: true,
      at: null,
      method: "calculated",
    });
  });

  it("should decide when one rule ends and the other never does", () => {
    const a = makeRule({ frequency: "daily", count: 3 }, "2024-01-01 09:00");
    const b = makeRule({ frequency: "daily" }, "2024-01-01 10:00");

    expect(a.conflicts(b).decided).toBe(true);
    expect(b.conflicts(a).decided).toBe(true);
  });

  it("should stop at maximumOccurrences", () => {
    hooks.force = true;

    const a = makeRule(
      { frequency: "daily", count: 50, maximumOccurrences: 10 },
      "2024-01-01 09:00"
    );
    const b = makeRule({ frequency: "daily", count: 50 }, "2024-01-01 10:00");
    const c = makeRule(
      { frequency: "daily", until: "2030-01-01", maximumOccurrences: 10 },
      "2024-01-01 09:00"
    );

    expect(a.conflicts(b)).toMatchObject({ conflict: false, decided: false, at: null });
    expect(c.conflicts(b)).toMatchObject({ conflict: false, decided: false, at: null });

    hooks.force = false;
  });

  it("should respect until, count and different starts", () => {
    const week = makeRule(
      { frequency: "weekly", byDay: ["monday"], until: "2024-01-07" },
      "2024-01-01 09:00"
    );
    const later = makeRule({ frequency: "daily", count: 5 }, "2024-01-02 09:00");
    const early = makeRule({ frequency: "daily", count: 5 }, "2023-12-30 09:00");

    expect(week.conflicts(later)).toMatchObject({ conflict: false, decided: true, at: null });
    expect(week.conflicts(early).at!.format("YYYY-MM-DD")).toBe("2024-01-01");
    expect(
      makeRule({ frequency: "daily", count: 2 }, "2024-01-01 09:00").conflicts(
        makeRule({ frequency: "daily", count: 3 }, "2024-01-02 09:00")
      ).conflict
    ).toBe(true);
    expect(
      makeRule({ frequency: "daily", count: 2 }, "2024-01-01 09:00").conflicts(
        makeRule({ frequency: "daily", count: 3 }, "2024-01-03 09:00")
      ).conflict
    ).toBe(false);
  });

  it("should use windows when both rules have a duration", () => {
    const a = makeRule({ frequency: "daily", duration: "PT2H" }, "2024-01-01 09:00");
    const overlap = makeRule(
      { frequency: "daily", duration: "PT2H", count: 3 },
      "2024-01-02 10:59"
    );
    const touch = makeRule({ frequency: "daily", duration: "PT2H", count: 3 }, "2024-01-02 11:00");
    const before = makeRule({ frequency: "daily", duration: "PT2H", count: 3 }, "2024-01-02 07:00");

    expect(a.conflicts(overlap).at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-02 10:59");
    expect(overlap.conflicts(a).at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-02 10:59");
    expect(a.conflicts(touch).conflict).toBe(false);
    // NOTE: Ends where the other starts, from either side.
    expect(a.conflicts(before).conflict).toBe(false);
    expect(
      a.conflicts(makeRule({ frequency: "daily", duration: "PT2H", count: 3 }, "2024-01-02 07:01"))
        .conflict
    ).toBe(true);
  });

  it("should find a long window that holds a short one", () => {
    const long = makeRule({ frequency: "weekly", duration: "P2D" }, "2024-01-01 09:00");
    const short = makeRule({ frequency: "daily", duration: "PT1H" }, "2024-01-02 12:00");

    expect(long.conflicts(short).at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-02 12:00");
  });

  it("should read a rule without a duration as instants in a window", () => {
    const window = makeRule({ frequency: "daily", duration: "PT2H" }, "2024-01-01 09:00");
    const instants = (time: string) =>
      makeRule({ frequency: "daily", count: 3 }, `2024-01-01 ${time}`);

    expect(window.conflicts(instants("10:00")).at!.format("YYYY-MM-DD HH:mm")).toBe(
      "2024-01-01 10:00"
    );
    expect(instants("10:00").conflicts(window).conflict).toBe(true);
    expect(window.conflicts(instants("09:00")).at!.format("HH:mm")).toBe("09:00");
    expect(window.conflicts(instants("11:00")).conflict).toBe(false);
    expect(window.conflicts(instants("08:59")).conflict).toBe(false);
  });

  it("should read a zero duration as instants", () => {
    const zero = (time: string) =>
      makeRule({ frequency: "daily", count: 3, duration: "PT0S" }, `2024-01-01 ${time}`);
    const window = makeRule({ frequency: "daily", duration: "PT2H" }, "2024-01-01 09:00");

    expect(zero("10:00").conflicts(zero("10:00")).conflict).toBe(true);
    expect(zero("10:00").conflicts(zero("10:01")).conflict).toBe(false);
    expect(zero("10:00").conflicts(window).conflict).toBe(true);
    expect(zero("11:00").conflicts(window).conflict).toBe(false);
    expect(zero("09:00").conflicts(window).conflict).toBe(true);
  });

  it("should walk rules with byPosition", () => {
    const lastFriday = makeRule(
      { frequency: "monthly", byDay: ["friday"], byPosition: -1 },
      "2024-01-01 09:00"
    );
    const twentyNinth = makeRule({ frequency: "monthly", byMonthDay: 29 }, "2024-01-01 09:00");

    // NOTE: Friday 2024-03-29 is the last Friday of March and the 29th.
    expect(lastFriday.conflicts(twentyNinth).at!.format("YYYY-MM-DD")).toBe("2024-03-29");
  });

  it("should conflict across time zones and DST", () => {
    const inParis = yuga.recurrence(
      { frequency: "daily" },
      yuga.tz("2024-03-01 09:00", "Europe/Paris")
    );
    const newYork = yuga.recurrence(
      { frequency: "daily" },
      yuga.tz("2024-03-01 03:00", "America/New_York")
    );
    const result = inParis.conflicts(newYork);

    // NOTE: 09:00 Paris is 03:00 New York until the US changes, a week and a half before Europe.
    expect(result.at!.format("YYYY-MM-DD")).toBe("2024-03-01");
    // NOTE: Both are in daylight time from the end of March, 09:00 Paris is 03:00 New York again.
    expect(
      inParis
        .conflicts(
          yuga.recurrence({ frequency: "daily" }, yuga.tz("2024-03-12 03:00", "America/New_York"))
        )
        .at!.format("YYYY-MM-DD")
    ).toBe("2024-03-31");
  });

  it("should skip excluded occurrences and meet at the extra dates", () => {
    const daily = makeRule({ frequency: "daily", count: 3 }, "2024-01-01 09:00");
    const excluded = makeRule(
      { frequency: "daily", count: 3, exclude: ["2024-01-01 09:00", "2024-01-02 09:00"] },
      "2024-01-01 09:00"
    );
    const extra = makeRule(
      { frequency: "daily", count: 1, dates: ["2024-01-03 09:00"] },
      "2024-02-01"
    );

    expect(daily.conflicts(excluded).at!.format("YYYY-MM-DD")).toBe("2024-01-03");
    expect(
      makeRule(
        { frequency: "daily", count: 2, exclude: ["2024-01-01 09:00", "2024-01-02 09:00"] },
        "2024-01-01 09:00"
      ).conflicts(daily)
    ).toMatchObject({ conflict: false, decided: true, at: null });
    expect(daily.conflicts(extra).at!.format("YYYY-MM-DD")).toBe("2024-01-03");
  });

  it("should follow the wall clock through a DST gap and a repeated hour", () => {
    const gap = wall("02:30").conflicts(wall("03:30"));

    // NOTE: 02:30 doesn't exist on 2024-03-31, it moves to 03:30.
    expect(gap.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-03-31 03:30");
    expect(gap.decided).toBe(true);

    const utc = yuga.recurrence({ frequency: "daily" }, yuga.tz("2024-10-20 01:30", "UTC"));
    const france = yuga.recurrence(
      { frequency: "daily" },
      yuga.tz("2024-10-20 02:30", "Europe/Paris")
    );

    // NOTE: 02:30 is 00:30 UTC until the clocks go back (the first of the two 02:30 on
    // 2024-10-27), then 01:30 UTC.
    expect(utc.conflicts(france).at!.toISOString()).toBe("2024-10-28T01:30:00.000Z");
  });

  it("should not decide when extra dates follow a search that stopped at maximumIterations", () => {
    // NOTE: The safety caps are the generator's, a calculation doesn't stop at them.
    hooks.force = true;

    // NOTE: A calendar rule, a Gregorian one ends at its cycle and not at the caps.
    const options = {
      frequency: "yearly",
      calendar: "flat-rare-a",
      byMonth: { month: 12, leap: true },
    } as const;
    const late = makeRule({ frequency: "daily", count: 20000 }, "2031-01-01 09:00");

    for (const end of [{ until: "9000-01-01" }, { count: 3 }]) {
      const capped = makeRule(
        { ...options, ...end, maximumIterations: 5, dates: ["2030-01-01 09:00"] },
        "2024-01-01 09:00"
      );

      expect(capped.conflicts(late)).toMatchObject({ conflict: false, decided: false, at: null });
      expect(late.conflicts(capped)).toMatchObject({ conflict: false, decided: false, at: null });
    }

    hooks.force = false;
  });

  it("should not decide when a search with an until or a count stops at maximumIterations", () => {
    hooks.force = true;

    // NOTE: A calendar rule, a Gregorian one ends at its cycle and not at the caps.
    const options = {
      frequency: "yearly",
      calendar: "flat-rare-a",
      byMonth: { month: 12, leap: true },
    } as const;
    const long = makeRule({ frequency: "daily", count: 20000 }, "2024-01-01 09:00");

    for (const end of [{ until: "9000-01-01" }, { count: 3 }]) {
      const capped = makeRule({ ...options, ...end, maximumIterations: 5 }, "2024-01-01 09:00");
      const open = makeRule({ ...options, ...end }, "2024-01-01 09:00");

      expect(capped.conflicts(long)).toMatchObject({ conflict: false, decided: false, at: null });
      expect(long.conflicts(capped).decided).toBe(false);
      // NOTE: The same rule at the default caps reaches its occurrence.
      expect(open.conflicts(long).decided).toBe(true);
    }

    hooks.force = false;
  });

  it("should never throw on an invalid rule or argument", () => {
    const good = makeRule({ frequency: "daily" }, "2024-01-01 09:00");
    const bad = yuga.recurrence("not a rule");
    const empty = { conflict: false, decided: false, at: null };

    expect(good.conflicts(bad)).toMatchObject(empty);
    expect(bad.conflicts(good)).toMatchObject(empty);
    expect(good.conflicts(<never>null)).toMatchObject(empty);
    expect(good.conflicts(<never>undefined)).toMatchObject(empty);
    expect(good.conflicts(<never>yuga("2024-01-01"))).toMatchObject(empty);
    expect(good.conflicts(<never>{})).toMatchObject(empty);
  });

  it("should decide for a rule no day matches", () => {
    const never = makeRule({ frequency: "yearly", byMonth: [2], byMonthDay: [30] }, "2024-01-01");

    expect(makeRule({ frequency: "daily" }, "2024-01-01").conflicts(never)).toMatchObject({
      conflict: false,
      decided: true,
      at: null,
    });
  });

  describe("all-day rules", () => {
    it("should conflict an all-day rule with a timed rule on the day, at the timed start", () => {
      for (const result of bothPaths(allDayMonday(), timedMonday())) {
        expect(result).toMatchObject({ conflict: true, decided: true });
        expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 10:00");
      }

      for (const result of bothPaths(timedMonday(), allDayMonday())) {
        expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 10:00");
      }
    });

    it("should find the day of an all-day rule for an instant timed rule", () => {
      const instant = makeRule({ frequency: "weekly", byDay: ["tuesday"] }, "2024-01-02 23:59");
      const other = makeRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 23:59");

      for (const result of bothPaths(allDayMonday(), other)) {
        expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 23:59");
      }

      for (const result of bothPaths(allDayMonday(), instant)) expect(result.conflict).toBe(false);
    });

    it("should not conflict all-day rules on different weekdays", () => {
      const tuesday = makeRule(
        { frequency: "weekly", byDay: ["tuesday"], allDay: true },
        "2024-01-01"
      );

      // NOTE: Endless rules are decided by calculation, generated they never reach an end.
      expect(allDayMonday().conflicts(tuesday)).toMatchObject({ conflict: false, decided: true });

      for (const result of bothPaths(allDayUntil("monday"), allDayUntil("tuesday"))) {
        expect(result).toMatchObject({ conflict: false, decided: true, at: null });
      }
    });

    it("should conflict all-day rules on the same weekday at the start of the first day", () => {
      const other = makeRule(
        { frequency: "weekly", byDay: ["monday", "wednesday"], allDay: true },
        "2024-01-03"
      );

      for (const result of bothPaths(allDayMonday(), other)) {
        expect(result).toMatchObject({ conflict: true, decided: true });
        expect(String(result.at)).toBe("2024-01-08");
      }
    });

    it("should end an all-day window at the next midnight in a zone across daylight saving", () => {
      const zone = "America/New_York";
      const at = (text: string) => yuga.tz(text, zone);
      const day = yuga.recurrence(
        { frequency: "yearly", byMonth: [3], byMonthDay: [10], allDay: true },
        at("2024-03-10 00:00")
      );
      // NOTE: The day is 23 hours long, a window at 23:30 is in it, one at 00:00 the next day isn't.
      const late = yuga.recurrence(
        { frequency: "yearly", byMonth: [3], byMonthDay: [10] },
        at("2024-03-10 23:30")
      );
      const next = yuga.recurrence(
        { frequency: "yearly", byMonth: [3], byMonthDay: [11] },
        at("2024-03-11 00:00")
      );

      for (const result of [...bothPaths(day, late), ...bothPaths(late, day)]) {
        expect(result.conflict).toBe(true);
        expect(result.at!.valueOf()).toBe(at("2024-03-10 23:30").valueOf());
      }

      for (const result of bothPaths(day, next)) expect(result.conflict).toBe(false);
    });

    it.each(<[string, string, Partial<core.RecurrenceOptions>][]>[
      ["America/New_York", "2024-11-03 00:00", { allDay: true }],
      ["America/New_York", "2024-11-03 00:00", { duration: "P1D" }],
      ["Pacific/Chatham", "2024-04-07 00:00", { allDay: true }],
      ["Pacific/Chatham", "2024-04-07 00:00", { duration: "P1D" }],
    ])(
      "should reach the whole 25-hour day of %s from %s with %j, past its last occurrence",
      (zone, text, extra) => {
        const start = yuga.tz(text, zone);
        const day = yuga.recurrence({ frequency: "daily", count: 1, ...extra }, start);

        // NOTE: A window is half-open: an instant at its end (25 hours) is out.
        for (const [hours, hit] of <[number, boolean][]>[
          [24.5, true],
          [24.99, true],
          [25, false],
        ]) {
          const instant = yuga.recurrence(
            { frequency: "daily" },
            yuga.tz(start.valueOf() + hours * 36e5, zone)
          );

          for (const [x, y] of [
            [day, instant],
            [instant, day],
          ]) {
            for (const result of bothPaths(x!, y!)) {
              expect(result.conflict).toBe(hit);
              expect(result.decided).toBe(true);
              expect(result.at?.valueOf() ?? null).toBe(
                hit ? start.valueOf() + hours * 36e5 : null
              );
            }
          }
        }
      }
    );

    it.each([
      ["America/Inuvik", "1952-12-01 00:00", "1953-01-01T04:00:00Z"],
      ["America/Cambridge_Bay", "1919-11-28 00:00", "1920-01-01T04:30:00Z"],
    ])(
      "should reach the day of %s from %s where the clock went back many hours",
      (zone, text, instant) => {
        const day = yuga.recurrence(
          { frequency: "daily", allDay: true, count: 34 },
          yuga.tz(text, zone)
        );
        // NOTE: The date rule is read in the other one's zone.
        const other = yuga.recurrence(
          { frequency: "daily", count: 38 },
          yuga.tz(new Date(instant), zone)
        );

        for (const [x, y] of [
          [day, other],
          [other, day],
        ]) {
          for (const result of bothPaths(x!, y!)) {
            expect(result).toMatchObject({ conflict: true, decided: true });
            expect(result.at!.toISOString()).toBe(new Date(instant).toISOString());
          }
        }
      }
    );

    it.each(<core.RecurrenceIsoDuration[]>["P340D", "P365D", "P366D"])(
      "should decide a rule of a %s duration that meets a later one, in a zone and in UTC",
      (duration) => {
        for (const zone of ["America/New_York", "UTC"]) {
          const long = yuga.recurrence(
            { frequency: "yearly", duration, count: 40 },
            yuga.tz("2024-01-01 10:00", zone)
          );
          const hour = yuga.recurrence(
            { frequency: "yearly", duration: "PT1H", count: 40 },
            yuga.tz("2025-08-01 10:00", zone)
          );

          for (const result of [...bothPaths(long, hour), ...bothPaths(hour, long)]) {
            expect(result).toMatchObject({ conflict: true, decided: true });
            expect(result.at!.valueOf()).toBe(yuga.tz("2025-08-01 10:00", zone).valueOf());
          }
        }
      }
    );

    it("should let an explicit duration win over the day of an all-day rule", () => {
      const short = makeRule(
        { frequency: "weekly", byDay: ["monday"], allDay: true, duration: "PT2H" },
        "2024-01-01"
      );
      const early = makeRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 01:00");

      for (const result of bothPaths(short, timedMonday("PT30M")))
        expect(result.conflict).toBe(false);

      for (const result of bothPaths(short, early)) {
        expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 01:00");
      }
    });

    it("should give the same answer calculated and generated, in lists and pairs too", () => {
      const rules = [
        allDayMonday(),
        timedMonday(),
        makeRule({ frequency: "daily" }, "2024-01-03 09:00"),
      ];

      for (const rule of rules) {
        const results = rule.conflicts(rules).map(plain);

        hooks.force = true;

        const forced = rule.conflicts(rules).map(plain);

        hooks.force = false;

        expect(results.map(({ conflict, at }) => [conflict, at])).toEqual(
          forced.map(({ conflict, at }) => [conflict, at])
        );
      }

      const pairs = yuga.recurrence.conflicts(rules);

      expect(pairs.map(({ a, b }) => [rules.indexOf(a), rules.indexOf(b)])).toEqual([
        [0, 1],
        [0, 2],
      ]);
      expect(pairs[0]!.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 10:00");
    });

    test.prop([
      fc.subarray(
        ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const,
        { minLength: 1 }
      ),
      fc.subarray(
        ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const,
        { minLength: 1 }
      ),
      fc.integer({ min: 0, max: 23 }),
      fc.integer({ min: 1, max: 30 }),
      fc.boolean(),
    ])(
      "should agree with a brute-force overlap of the windows",
      (daysA, daysB, hour, minutes, flip) => {
        const end = "2024-03-01";
        const wholeDay = makeRule(
          { frequency: "weekly", byDay: daysA, allDay: true, until: end },
          "2024-01-01"
        );
        const timed = makeRule(
          { frequency: "weekly", byDay: daysB, duration: `PT${minutes}M`, until: end },
          `2024-01-01 ${String(hour).padStart(2, "0")}:00`
        );
        // NOTE: A date rule is read in the zone of the other.
        const dayWindows = wholeDay
          .all()
          .map((d) => [yuga(String(d)).valueOf(), yuga(String(d.add(1, "d"))).valueOf()] as const);
        const timedWindows = timed
          .all()
          .map((d) => [d.valueOf(), d.valueOf() + minutes * 6e4] as const);
        const first = timedWindows.find(([x, ex]) =>
          dayWindows.some(([y, ey]) => x < ey && y < ex)
        );
        const [left, right] = flip ? [timed, wholeDay] : [wholeDay, timed];
        const result = left.conflicts(right);

        expect(result.decided).toBe(true);
        expect(result.conflict).toBe(!!first);

        if (first) {
          const day = dayWindows.find(([y, ey]) => first[0] < ey && y < first[1])!;

          expect(result.at!.valueOf()).toBe(Math.max(first[0], day[0]));
        }
      }
    );
  });
});

// NOTE: The result of a pair as plain values, and a list of rules of many shapes.
const plain = (result: Conflict) => ({
  conflict: result.conflict,
  decided: result.decided,
  at: result.at && [result.at.valueOf(), result.at.timeZoneId],
  method: result.method,
});
const listOfRules = () => [
  makeRule({ frequency: "daily" }, "2024-01-01 09:00"),
  makeRule({ frequency: "weekly", byDay: ["monday", "wednesday"] }, "2024-01-01 09:00"),
  makeRule({ frequency: "daily" }, "2024-01-01 10:00"),
  utcRule({ frequency: "hourly", byMinute: [30], count: 100 }, "2024-01-01 00:00"),
  yuga.recurrence(
    "DTSTART;TZID=Europe/Paris:20240102T090000\nRRULE:FREQ=MONTHLY;BYDAY=2TU\nDURATION:PT1H"
  ),
  yuga.recurrence("DTSTART;TZID=America/New_York:20240229T040000\nRRULE:FREQ=YEARLY"),
  makeRule({ frequency: "daily", count: 5 }, "2024-01-03 09:00"),
  makeRule({ frequency: "daily", count: 3 }, "2024-01-04 11:00"),
  utcRule({ frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1] }, "2024-03-08 00:00"),
  utcRule(
    { frequency: "monthly", byDay: ["monday", "tuesday", "wednesday"], byPosition: [-1] },
    "2024-01-01 12:00"
  ),
  makeRule({ frequency: "weekly", dates: ["2024-01-02 15:00"], count: 4 }, "2024-01-01 15:00"),
  yuga.recurrence("DTSTART;VALUE=DATE:20240105\nRRULE:FREQ=WEEKLY;BYDAY=FR"),
  yuga.recurrence("not a rule"),
];

// NOTE: The pairs a list should have: every pair of the single form, less the ones decided not
// to conflict.
// NOTE: Rules are compared by a number, not deeply (a rule holds its caches).
const ids = new Map<Rule, number>();
const idOf = (value: Rule): number => {
  if (!ids.has(value)) ids.set(value, ids.size);

  return ids.get(value)!;
};
const expected = (list: Rule[]) => {
  const pairs: ({ a: number; b: number } & ReturnType<typeof plain>)[] = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const result =
        a instanceof Object && "conflicts" in a
          ? a.conflicts(<never>list[j])
          : { conflict: false, decided: false, at: null, method: "generated" as const };

      if (result.conflict || !result.decided)
        pairs.push({ a: idOf(a), b: idOf(list[j]!), ...plain(result) });
    }
  }

  return pairs;
};
const plainPair = (given: object) => {
  const pair = <Pair>given;

  return { a: idOf(<Rule>pair.a), b: idOf(<Rule>pair.b), ...plain(pair) };
};

const inNewYork = (input: string) => yuga.tz(input, "America/New_York");
const weeklyHour = (options: Partial<yugaType.RecurrenceOptions> = {}) =>
  yuga.recurrence(
    { frequency: "weekly", duration: "PT1H", ...options },
    inNewYork("2024-03-04 09:00")
  );
describe("conflicts of rules with cancelled and moved occurrences", () => {
  const ends: Partial<yugaType.RecurrenceOptions>[] = [
    {},
    { count: 6 },
    { until: inNewYork("2024-04-08 09:00") },
  ];

  it.each(ends)("should see the moved occurrence and not the old one (%o)", (end) => {
    const rule = weeklyHour(end);
    const moved = rule.move(inNewYork("2024-03-11 09:00"), inNewYork("2024-05-22 14:00"));
    const probe = (start: string) =>
      yuga.recurrence({ frequency: "daily", count: 1, duration: "PT1H" }, inNewYork(start));

    for (const [start, shared] of [
      ["2024-03-11 09:00", false],
      ["2024-05-22 14:30", true],
    ] as const) {
      expect(bothWays(asValid(moved), probe(start)).map((result) => result.conflict)).toEqual([
        shared,
        shared,
      ]);
    }

    const cancelled = rule.cancel(inNewYork("2024-03-11 09:00"));

    for (const other of [moved, cancelled, rule]) {
      const [calculated, generated] = bothWays(asValid(cancelled), asValid(other));

      expect(calculated.conflict).toBe(true);
      expect(generated.conflict).toBe(true);
    }
  });

  it("should not conflict once every shared occurrence is cancelled", () => {
    const rule = weeklyHour({ count: 2 }).cancel(inNewYork("2024-03-04 09:00"));
    const other = weeklyHour({ count: 2 }).cancel(inNewYork("2024-03-11 09:00"));

    expect(bothWays(asValid(rule), asValid(other)).map((result) => result.conflict)).toEqual([
      false,
      false,
    ]);
  });
});

describe("conflicts of lists", () => {
  it("should give a result for each rule of a list, the same as the single form", () => {
    const list = listOfRules();

    // NOTE: A few rules against all (the pairs are slow under coverage).
    for (const rule of list.slice(0, 5)) {
      const results = rule.conflicts(list);

      expect(results).toHaveLength(list.length);
      expect(results.map(plain)).toEqual(list.map((other) => plain(rule.conflicts(other))));
    }

    // NOTE: Conflicts and non-conflicts both, calculated and generated.
    const results = list[0]!.conflicts(list);

    expect(results.some(({ conflict }) => conflict)).toBe(true);
    expect(results.some(({ conflict, decided }) => !conflict && decided)).toBe(true);
    expect(new Set(results.map(({ method }) => method))).toEqual(
      new Set(["calculated", "generated"])
    );
  }, 30000);

  it("should give the single form's answer for an entry that isn't a rule", () => {
    const rule = makeRule({ frequency: "daily" }, "2024-01-01 09:00");
    const entries = [null, undefined, "x", 3, {}, yuga("2024-01-01"), yuga.recurrence("bad"), rule];
    const results = rule.conflicts(<never[]>entries);

    expect(results.map(plain)).toEqual(entries.map((entry) => plain(rule.conflicts(<never>entry))));
    expect(results.slice(0, 7).every((result) => !result.conflict && !result.decided)).toBe(true);
    expect(results[7]).toMatchObject({ conflict: true, decided: true });
    // NOTE: A hole of a sparse list is an entry that isn't a rule.
    const holes: Rule[] = [];

    holes[1] = rule;

    expect(rule.conflicts(<never[]>holes).map(plain)).toEqual([
      plain(rule.conflicts(<never>undefined)),
      plain(rule.conflicts(rule)),
    ]);
    expect(yuga.recurrence("bad").conflicts([rule]).map(plain)).toEqual([
      plain(yuga.recurrence("bad").conflicts(rule)),
    ]);
  });

  it(
    "should not hang on a huge sparse list, and read the holes of a small one as invalid entries",
    { timeout: 2000 },
    () => {
      const rule = makeRule({ frequency: "daily" }, "2024-01-01 09:00");
      const huge: Rule[] = [];

      huge.length = 2 ** 32 - 1;

      expect(rule.conflicts(huge)).toEqual([]);
      expect(yuga.recurrence.conflicts(huge)).toEqual([]);

      const sparse: Rule[] = [];

      sparse.length = 5;
      sparse[1] = rule;
      sparse[3] = rule;

      expect(rule.conflicts(sparse).map(plain)).toEqual(
        [undefined, rule, undefined, rule, undefined].map((other) =>
          plain(rule.conflicts(<Rule>other))
        )
      );
      expect(
        yuga.recurrence.conflicts(sparse).map(({ conflict, decided }) => [conflict, decided])
      ).toEqual(
        yuga.recurrence.conflicts([...sparse]).map(({ conflict, decided }) => [conflict, decided])
      );
    }
  );

  it("should give an empty list for an empty list and one result for one rule", () => {
    const rule = makeRule({ frequency: "daily" }, "2024-01-01 09:00");

    expect(rule.conflicts([])).toEqual([]);
    expect(rule.conflicts([rule]).map(plain)).toEqual([plain(rule.conflicts(rule))]);
    expect(yuga.recurrence.conflicts([])).toEqual([]);
    expect(yuga.recurrence.conflicts([rule])).toEqual([]);
  });

  it("should give every pair that conflicts or isn't decided, in the order of the list", () => {
    const list = listOfRules();
    const pairs = yuga.recurrence.conflicts(list);

    expect(pairs.map(plainPair)).toEqual(expected(list));
    expect(pairs.length).toBeGreaterThan(3);
    expect(pairs.some(({ conflict }) => conflict)).toBe(true);
    expect(pairs.some(({ decided }) => !decided)).toBe(true);
    expect(pairs.some(({ conflict, decided }) => !conflict && decided)).toBe(false);

    // NOTE: The rules, not copies or positions, ordered by the first rule and then the second.
    const at = new Map(list.map((rule, index) => [rule, index]));
    const keys = pairs.map(({ a, b }) => [at.get(a)!, at.get(b)!]);

    expect(keys.every(([i, j]) => i! < j!)).toBe(true);
    expect(keys).toEqual(keys.toSorted(([i, j], [k, l]) => i! - k! || j! - l!));
    expect(pairs.every(({ a, b }) => list.includes(a) && list.includes(b))).toBe(true);
  }, 30000);

  it("should give the pairs of generated rules the same as the single form", () => {
    // NOTE: The rules with an end only, generating rules without one runs to the safety caps.
    const list = listOfRules().filter((rule) => rule.options.count);

    hooks.force = true;

    expect(list.length).toBeGreaterThan(2);
    expect(yuga.recurrence.conflicts(list).map(plainPair)).toEqual(expected(list));
  });

  it("should leave out the pairs that are decided not to conflict, and keep the ones that aren't", () => {
    const [nine, ten, count] = [
      makeRule({ frequency: "daily" }, "2024-01-01 09:00"),
      makeRule({ frequency: "daily" }, "2024-01-01 10:00"),
      makeRule({ frequency: "daily", count: 3 }, "2024-01-01 09:00"),
    ] as const;
    const none = yuga.recurrence.conflicts([nine, ten]);
    const pairs = yuga.recurrence.conflicts([nine, ten, count]);

    // NOTE: Different hours of the day: decided, so not in the list.
    expect(none).toEqual([]);
    expect(pairs.map(({ a, b }) => [idOf(a), idOf(b)])).toEqual([[idOf(nine), idOf(count)]]);
    expect(pairs[0]).toMatchObject({ conflict: true, decided: true, method: "calculated" });
    expect(pairs[0]!.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-01 09:00");

    // NOTE: A pair that stops at the work cap is undecided, so it is in the list.
    hooks.cap = 0;

    const undecided = yuga.recurrence.conflicts([
      utcRule({ frequency: "daily", interval: 2800 }, "2024-03-08 00:00"),
      utcRule(
        { frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1] },
        "2024-03-08 00:00"
      ),
    ]);

    expect(undecided).toHaveLength(1);
    expect(undecided[0]).toMatchObject({ conflict: false, decided: false, method: "calculated" });
  });

  it("should pair an invalid rule with every other, undecided", () => {
    const [x, y] = [
      makeRule({ frequency: "daily" }, "2024-01-01 09:00"),
      makeRule({ frequency: "daily" }, "2024-01-01 10:00"),
    ] as const;
    const list = [x, y, yuga.recurrence("bad")];
    const pairs = yuga.recurrence.conflicts(list);

    expect(pairs.map(plainPair)).toEqual(expected(list));
    expect(pairs.map(({ a, b }) => [list.indexOf(<never>a), list.indexOf(<never>b)])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(pairs.every(({ conflict, decided }) => !conflict && !decided)).toBe(true);
  });

  it("should give the same pairs for a list of copies of a rule at different places", () => {
    const rule = makeRule({ frequency: "daily" }, "2024-01-01 09:00");
    const pairs = yuga.recurrence.conflicts([rule, rule, rule]);

    expect(pairs).toHaveLength(3);
    expect(pairs.every(({ a, b }) => a === rule && b === rule)).toBe(true);
    expect(pairs.every(({ conflict, at }) => conflict && at!.format("HH:mm") === "09:00")).toBe(
      true
    );
  });

  it("should agree with the single form for random lists", async () => {
    const hours = [9, 10, 11];
    const makers = [
      (hour: number, zone: string) =>
        yuga.recurrence({ frequency: "daily" }, yuga.tz(`2024-01-01 ${hour}:00`, zone)),
      (hour: number, zone: string) =>
        yuga.recurrence(
          { frequency: "weekly", byDay: ["monday", "friday"], duration: "PT90M" },
          yuga.tz(`2024-01-01 ${hour}:30`, zone)
        ),
      (hour: number, zone: string) =>
        yuga.recurrence(
          { frequency: "monthly", byDay: [{ weekday: "friday", nth: -1 }], count: 40 },
          yuga.tz(`2024-01-01 ${hour}:00`, zone)
        ),
      (hour: number, zone: string) =>
        yuga.recurrence(
          { frequency: "daily", interval: 3, count: 6 },
          yuga.tz(`2024-01-01 ${hour}:00`, zone)
        ),
    ];

    await fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.nat(makers.length - 1),
            fc.nat(hours.length - 1),
            fc.constantFrom("UTC", "Asia/Kolkata", "Europe/Paris")
          ),
          { maxLength: 6 }
        ),
        (specs) => {
          const list = specs.map(([maker, hour, zone]) => makers[maker]!(hours[hour]!, zone));

          expect(yuga.recurrence.conflicts(list).map(plainPair)).toEqual(expected(list));

          for (const rule of list) {
            expect(rule.conflicts(list).map(plain)).toEqual(
              list.map((other) => plain(rule.conflicts(other)))
            );
          }
        }
      ),
      { numRuns: 20 }
    );
  }, 60000);
});

// NOTE: `conflicts` calculates what it can and generates the rest (`method`): the property tests
// compare it with forced generation, the work counter shows a calculation generates (almost)
// nothing.
const utcRule = (options: core.RecurrenceOptions, start: string) =>
  yuga.recurrence(options, yuga.tz(start, "UTC"));

// NOTE: The date parts of the calendar shapes: a month or a year by its days, nth weekdays,
// negative days, weeks and days of the year, and positions (generated).
const calendarParts = (input: {
  frequency: string;
  shape: number;
  byMonth?: number[];
  byMonthDay?: number[];
  ordinals?: readonly core.RecurrenceDay[];
  byYearDay?: number[];
  byWeekNumber?: number[];
  setPos?: number;
}): Partial<core.RecurrenceOptions> => {
  const { frequency, shape, byMonth, byMonthDay, ordinals, byYearDay, byWeekNumber, setPos } =
    input;
  const options: Partial<core.RecurrenceOptions> =
    frequency === "monthly"
      ? shape < 2
        ? { byMonthDay: byMonthDay ?? [1] }
        : { byDay: ordinals ?? [{ weekday: "monday", nth: 2 }], byMonth }
      : frequency === "yearly"
        ? (<Partial<core.RecurrenceOptions>[]>[
            { byMonth: byMonth ?? [3], byMonthDay: byMonthDay ?? [1] },
            { byMonth: byMonth ?? [2], byDay: ordinals ?? [{ weekday: "sunday", nth: 1 }] },
            { byYearDay: byYearDay ?? [100] },
            { byWeekNumber: byWeekNumber ?? [10], byDay: ["monday", "thursday"] },
          ])[shape]!
        : frequency === "daily" || frequency === "weekly"
          ? { byMonth, ...(frequency === "daily" ? { byMonthDay } : {}) }
          : {};

  if ((frequency === "monthly" || frequency === "yearly") && setPos) {
    options["byPosition"] = [setPos];
  }

  return options;
};

const bothWays = (a: Rule, b: Rule) => {
  hooks.force = true;

  const generated = a.conflicts(b);

  hooks.force = false;

  return [a.conflicts(b), generated] as const;
};

const newYorkMonthly = (interval: number) =>
  yuga.recurrence(
    { frequency: "monthly", interval, byDay: [{ weekday: "sunday", nth: 2 }] },
    yuga.tz("2024-01-14 02:30", "America/New_York")
  );

// NOTE: Daily windows of 2 days with the first excluded, and daily instants at noon.
const excludedWindows = (end?: string) =>
  utcRule(
    {
      frequency: "daily",
      duration: "P2D",
      exclude: [yuga.tz("2024-01-02 09:00", "UTC")],
      ...(end ? { until: end } : {}),
    },
    "2024-01-02 09:00"
  );
const noonInstants = (end?: string) =>
  utcRule({ frequency: "daily", ...(end ? { until: end } : {}) }, "2024-01-02 12:00");

const zoneRule = (zone: string, options: core.RecurrenceOptions, start: string) =>
  yuga.recurrence(options, yuga.tz(start, zone));

const instant = (epoch: number) =>
  yuga.recurrence({ frequency: "daily", count: 1 }, yuga.tz(epoch, "UTC"));

const dayAt = (day: string, time = "09:00") => `${day} ${time}`;

const longRule = (zone: string) =>
  yuga.recurrence(
    { frequency: "daily", until: "9000-01-01", maximumOccurrences: 500 },
    yuga.tz("2024-01-01 09:00", zone)
  );

const zonedDaily = (zone: string, hour: string) =>
  yuga.recurrence({ frequency: "daily", until: "2034-01-01" }, yuga.tz(`2024-01-01 ${hour}`, zone));

// NOTE: A counted rule of `frequency` every `interval`, `shift` minutes after the start of 2030.
const countedBy = (
  zone: string,
  input: {
    frequency: core.RecurrenceOptions["frequency"];
    interval: number;
    count: number;
    shift: number;
  }
) =>
  yuga.recurrence(
    {
      frequency: input.frequency,
      interval: input.interval,
      count: input.count,
      maximumOccurrences: 1000,
    },
    asValid(asValid(yuga.tz("2030-01-01T09:00:00", zone).add(input.shift, "minute")))
  );

describe("conflicts by calculation", () => {
  const zones = ["UTC", "Asia/Kolkata", "Europe/Paris", "America/New_York", "Australia/Lord_Howe"];
  const days = [
    "2024-03-08",
    "2024-03-09",
    "2024-03-29",
    "2024-03-30",
    "2024-04-05",
    "2024-06-15",
    "2024-10-04",
    "2024-10-05",
    "2024-10-25",
    "2024-10-26",
    "2024-11-02",
  ];
  const weekdays = <const>[
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  const arbitrary = fc
    .record({
      zone: fc.constantFrom(...zones),
      day: fc.constantFrom(...days),
      hour: fc.constantFrom(0, 1, 2, 3, 9, 12, 23),
      minute: fc.constantFrom(0, 15, 30),
      frequency: fc.constantFrom(
        "daily",
        "weekly",
        "hourly",
        "minutely",
        "daily",
        "weekly",
        "monthly",
        "yearly"
      ),
      byMonth: fc.option(fc.subarray([1, 2, 3, 10, 11, 12], { minLength: 1, maxLength: 3 }), {
        nil: undefined,
      }),
      byMonthDay: fc.option(fc.subarray([1, 15, 29, 31, -1, -2], { minLength: 1, maxLength: 3 }), {
        nil: undefined,
      }),
      ordinals: fc.option(
        fc.subarray(
          [
            { weekday: "monday", nth: 2 },
            { weekday: "friday", nth: -1 },
            { weekday: "sunday", nth: 1 },
            "monday",
            "tuesday",
            { weekday: "wednesday", nth: -2 },
          ] as const,
          { minLength: 1, maxLength: 3 }
        ),
        { nil: undefined }
      ),
      byYearDay: fc.option(fc.subarray([1, 60, 100, -1, 366], { minLength: 1, maxLength: 3 }), {
        nil: undefined,
      }),
      byWeekNumber: fc.option(fc.subarray([1, 10, 53, -1], { minLength: 1, maxLength: 2 }), {
        nil: undefined,
      }),
      setPos: fc.option(fc.constantFrom(1, -1), { nil: undefined }),
      shape: fc.integer({ min: 0, max: 3 }),
      allDay: fc.boolean(),
      includeStart: fc.boolean(),
      interval: fc.integer({ min: 1, max: 4 }),
      byDay: fc.option(fc.subarray([...weekdays], { minLength: 1, maxLength: 3 }), {
        nil: undefined,
      }),
      byHour: fc.option(fc.subarray([0, 1, 2, 3, 9, 12, 23], { minLength: 1, maxLength: 3 }), {
        nil: undefined,
      }),
      byMinute: fc.option(fc.subarray([0, 15, 30, 45], { minLength: 1, maxLength: 2 }), {
        nil: undefined,
      }),
      end: fc.constantFrom("none", "count", "until"),
      size: fc.integer({ min: 1, max: 60 }),
      duration: fc.constantFrom(
        undefined,
        undefined,
        "PT0S",
        "PT30M",
        "PT2H",
        "PT25H",
        "P1D",
        "P2DT1H"
      ),
      extra: fc.array(
        fc.tuple(fc.boolean(), fc.integer({ min: 0, max: 20 }), fc.constantFrom(0, 2, 9)),
        {
          maxLength: 3,
        }
      ),
    })
    .map((input) => {
      const start = yuga.tz(
        `${input.day} ${String(input.hour).padStart(2, "0")}:${String(input.minute).padStart(2, "0")}:00`,
        input.zone
      );
      const options: core.RecurrenceOptions = {
        frequency: input.frequency,
        interval: input.interval,
        maximumOccurrences: 3000,
        ...(input.frequency === "daily" || input.frequency === "weekly"
          ? {
              byDay: input.byDay,
              byHour: input.byHour,
              // NOTE: Positions of the weekdays of a week, or of the hours of a day.
              ...(input.setPos && (input.frequency === "weekly" ? input.byDay : input.byHour)
                ? { byPosition: [input.setPos] }
                : {}),
            }
          : input.frequency === "monthly" || input.frequency === "yearly"
            ? { byHour: input.byHour }
            : {
                // NOTE: Hourly and minutely rules with day and time parts (filters).
                byDay: input.shape === 1 ? input.byDay : undefined,
                byMonth: input.shape === 2 ? input.byMonth : undefined,
                byMonthDay: input.shape === 3 ? input.byMonthDay : undefined,
                byHour: input.shape === 0 ? undefined : input.byHour,
                ...(input.frequency === "minutely" && input.shape === 2
                  ? { byMinute: input.byMinute }
                  : {}),
              }),
        ...(input.frequency === "minutely" ? {} : { byMinute: input.byMinute }),
        ...(input.end === "count" ? { count: input.size } : {}),
        ...(input.includeStart ? { includeStart: true } : {}),
        ...(input.allDay && !["hourly", "minutely"].includes(input.frequency)
          ? { allDay: true, byHour: undefined, byMinute: undefined }
          : {}),
        ...(input.end === "until"
          ? {
              until:
                input.frequency === "monthly" || input.frequency === "yearly"
                  ? asValid(
                      asValid(start.add(input.size * (input.frequency === "yearly" ? 12 : 1), "M"))
                    )
                  : asValid(asValid(start.add(input.size, "d"))),
            }
          : {}),
        ...calendarParts(input),
        ...(input.duration ? { duration: input.duration } : {}),
        dates: input.extra
          .filter(([date]) => date)
          .map(([, at, hour]) => asValid(asValid(start.add(at, "d"))).set("hour", hour)),
        exclude: input.extra
          .filter(([date]) => !date)
          .map(([, at, hour]) => asValid(asValid(start.add(at, "d"))).set("hour", hour)),
      };

      return yuga.recurrence(options, start);
    });
  const tally = { calculated: 0, generated: 0, compared: 0, bounded: 0, gaveUp: 0 };

  // NOTE: One test, so the summary can't run before the pairs it counts (a shuffled run, the nightly's,
  // does that), and a retry counts afresh. `fc.assert` is `test.prop` by hand: the `expect`s of the
  // property are conditional on what it generates.
  /* oxlint-disable vitest/no-conditional-expect */
  it("should give the conflict of forced generation wherever it is decided, and calculate and compare most of the random pairs", async () => {
    for (const key of Object.keys(tally)) tally[<keyof typeof tally>key] = 0;

    await fc.assert(
      fc.property(arbitrary, arbitrary, (a, b) => {
        const [calculated, generated] = bothWays(a, b);

        tally[calculated.method]++;

        const gaveUp = calculated.method === "calculated" && !calculated.decided;

        if (gaveUp) {
          // NOTE: A give-up (the work cap) claims no conflict and has no date; it is calculated
          // and never generated. It is rare (see below).
          tally.gaveUp++;
          expect(calculated).toMatchObject({ conflict: false, at: null });
        } else if (generated.decided) {
          tally.compared++;
          expect(calculated.conflict).toBe(generated.conflict);
          expect(calculated.at?.$e ?? null).toBe(generated.at?.$e ?? null);
        } else {
          // NOTE: The oracle for rules without an end: both cut at the calculated conflict (or two
          // years after the later start when there is none) are finite, so generation decides,
          // and must find that conflict first (or none).
          const lastStart = Math.max(a.options.start.$e, b.options.start.$e);
          const till = calculated.at?.$e ?? lastStart + 730 * 864e5;
          const cut = (rule: Rule) =>
            rule.options.count === null && !rule.options.until
              ? rule.with({ until: yuga(till) })
              : rule;

          if (calculated.method === "calculated" && till - lastStart <= 730 * 864e5) {
            hooks.force = true;

            const bounded = asValid(cut(a)).conflicts(asValid(cut(b)));

            hooks.force = false;
            tally.bounded += +bounded.decided;

            if (bounded.decided) {
              expect(bounded.conflict).toBe(calculated.conflict);
              expect(bounded.at?.$e ?? null).toBe(calculated.at?.$e ?? null);
            }
          }
        }
      }),
      { numRuns: Number(import.meta.env["CONFLICT_RUNS"] ?? 800) }
    );

    expect(tally.calculated).toBeGreaterThan(tally.generated);
    expect(tally.compared).toBeGreaterThan(tally.calculated / 2);
    // NOTE: Give-ups are rare (a pair over the work cap).
    expect(tally.gaveUp).toBeLessThan(tally.calculated / 10);
    // NOTE: Pairs without an end checked against generation cut at the calculated conflict.
    expect(tally.bounded).toBeGreaterThan(0);
  }, 180000);
  /* oxlint-enable vitest/no-conditional-expect */

  it.each([
    ["Europe/Paris", "20241025T000000", "20241026T020000"],
    ["Europe/Paris", "20240329T000000", "20240330T020000"],
    ["America/New_York", "20241101T000000", "20241102T020000"],
    ["America/New_York", "20240308T000000", "20240309T020000"],
    ["Australia/Lord_Howe", "20240405T000000", "20240406T020000"],
    ["Pacific/Chatham", "20240405T000000", "20240406T020000"],
  ])(
    "should find the first conflict of windows of days that cross a clock change (%s from %s)",
    (zone, first, second) => {
      const a = yuga.recurrence(
        `DTSTART;TZID=${zone}:${first}\nRRULE:FREQ=MINUTELY;BYDAY=SA\nDURATION:P2DT1H`
      );
      const b = yuga.recurrence(
        `DTSTART;TZID=${zone}:${second}\nRRULE:FREQ=HOURLY;INTERVAL=2;BYDAY=TU,SA;BYHOUR=0,23`
      );

      for (const [x, y] of [
        [a, b],
        [b, a],
      ] as const) {
        const [calculated, generated] = bothWays(x, y);

        expect(generated).toMatchObject({ conflict: true, decided: true });
        expect(calculated).toMatchObject({ conflict: true, decided: true });
        expect(calculated.at!.$e).toBe(generated.at!.$e);
      }
    }
  );

  it("should find a conflict at the start of a rule whose window began before a clock change", () => {
    const weekly = yuga.recurrence(
      "DTSTART;TZID=Europe/Paris:20240330T120000\nRRULE:FREQ=WEEKLY;INTERVAL=5;UNTIL=20240414T100000Z;BYDAY=SA\nDURATION:P6DT23H"
    );
    const hourly = yuga.recurrence(
      "DTSTART;TZID=Pacific/Apia:20240405T000000\nRRULE:FREQ=HOURLY;INTERVAL=24;UNTIL=20240514T110000Z"
    );
    const [calculated, generated] = bothWays(weekly, hourly);

    expect(generated).toMatchObject({ conflict: true, decided: true });
    expect(calculated).toMatchObject({ conflict: true, decided: true });
    expect(calculated.at!.$e).toBe(generated.at!.$e);
  });

  it.each([
    [
      "Pacific/Apia (2011-12-30 skipped)",
      "DTSTART;TZID=Pacific/Apia:20111226T150000\nRRULE:FREQ=MINUTELY;INTERVAL=8;UNTIL=20120109T010000Z;BYDAY=SA,TH;BYHOUR=9,10",
      "DTSTART;TZID=Pacific/Apia:20111231T180000\nRRULE:FREQ=WEEKLY;INTERVAL=5;UNTIL=20120206T040000Z;BYDAY=FR\nDURATION:P6DT23H",
    ],
    [
      "Pacific/Kiritimati (1994-12-31 skipped)",
      "DTSTART;TZID=Pacific/Kiritimati:19950101T020000\nRRULE:FREQ=WEEKLY;INTERVAL=5;UNTIL=19950115T120000Z;BYDAY=MO,SA",
      "DTSTART;TZID=Pacific/Kiritimati:19941230T120000\nRRULE:FREQ=WEEKLY;UNTIL=19950207T220000Z;BYDAY=TH,FR\nDURATION:P10D",
    ],
    [
      "Pacific/Kwajalein (1993-08-21 skipped)",
      "DTSTART;TZID=Pacific/Kwajalein:19930810T000000\nRRULE:FREQ=HOURLY;INTERVAL=8;UNTIL=19930824T120000Z;BYDAY=MO,FR;BYHOUR=11,16",
      "DTSTART;TZID=Pacific/Kwajalein:19930822T220000\nRRULE:FREQ=WEEKLY;INTERVAL=7;UNTIL=19931001T100000Z;BYDAY=TH,SA\nDURATION:P2DT1H",
    ],
  ])(
    "should find the first conflict of a weekly rule whose day of the start's week was skipped (%s)",
    (_, first, second) => {
      const a = yuga.recurrence(first);
      const b = yuga.recurrence(second);

      for (const [x, y] of [
        [a, b],
        [b, a],
      ] as const) {
        const [calculated, generated] = bothWays(x, y);

        expect(generated.decided).toBe(true);
        expect(calculated.conflict).toBe(generated.conflict);
        expect(calculated.at?.$e ?? null).toBe(generated.at?.$e ?? null);
      }
    }
  );

  it.each([
    [undefined, "2024-03-30T00:00:00Z"],
    ["Pacific/Chatham", "2024-03-30 00:00"],
    ["America/New_York", "2024-03-10 02:00"],
    ["Australia/Lord_Howe", "2024-04-06 02:00"],
    ["Europe/Paris", "2024-03-31 02:00"],
  ])(
    "should keep the start of a rule none of whose moments match its hour (%s), against the other's",
    (zone, text) => {
      const start = zone ? yuga.tz(text, zone) : yuga(text);
      const build = (options: core.RecurrenceOptions, dates: core.Yuga[] = []) =>
        yuga.recurrence({ ...options, includeStart: true, dates }, start);
      const hourly = (interval: number, byHour: number, dates: core.Yuga[] = []) =>
        build({ frequency: "hourly", interval, byHour: [byHour] }, dates);
      const pairs = [
        [hourly(2, 23), hourly(3, 2)],
        [hourly(2, 23), hourly(3, 2, [start.add(12, "d")])],
        [
          build({ frequency: "minutely", interval: 7, byHour: [23] }),
          build({ frequency: "minutely", interval: 5, byHour: [4] }),
        ],
      ] as const;

      for (const [a, b] of pairs) {
        const [calculated, generated] = bothWays(a, b);

        expect(generated).toMatchObject({ conflict: true, decided: true });
        expect(calculated).toMatchObject({ conflict: true, decided: true });
        expect(calculated.at!.$e).toBe(generated.at!.$e);
        expect(calculated.at!.$e).toBe(start.$e);
      }
    }
  );

  it("should calculate a daily rule with a weekday filter and an interval of weeks", () => {
    const every = (byDay: core.RecurrenceOptions["byDay"]) =>
      utcRule({ frequency: "daily", interval: 7, byDay }, "2024-01-01 09:00");
    const weekly = utcRule(
      { frequency: "weekly", interval: 2, byDay: ["monday", "tuesday"] },
      "2024-01-09 09:00"
    );

    // NOTE: Every 7 days is always a Monday (the start's), a Tuesday filter leaves none.
    expect(every(["monday"]).conflicts(weekly)).toMatchObject({
      method: "calculated",
      conflict: true,
    });
    expect(every(["tuesday"]).conflicts(weekly)).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: true,
    });
  });

  it("should decide a count too long to list, without generating", () => {
    const long = utcRule({ frequency: "secondly", count: 999999999 }, "2024-01-01 00:00");
    const hourly = utcRule({ frequency: "hourly", count: 999999999 }, "2024-01-01 00:00");

    hooks.work = 0;

    expect(long.conflicts(hourly)).toMatchObject({
      method: "calculated",
      conflict: true,
      decided: true,
    });
    expect(hooks.work).toBe(0);
  });

  it("should give up on a range with too many transitions of time zones", () => {
    expect(longRule("Europe/Paris").conflicts(longRule("America/New_York"))).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: false,
    });
  });

  it("should check the start of includeStart as an extra date", () => {
    const start = utcRule({ frequency: "daily", count: 2, includeStart: true }, "2024-01-01 08:30");
    const other = utcRule({ frequency: "daily", interval: 2 }, "2024-01-01 08:30");

    // NOTE: A count with includeStart is calculated too (the start counts first).
    expect(start.conflicts(other)).toMatchObject({ method: "calculated", conflict: true });
    expect(
      asValid(start.with({ count: null, until: "2024-01-05" })).conflicts(other)
    ).toMatchObject({
      method: "calculated",
      conflict: true,
    });
    expect(
      utcRule({ frequency: "daily", includeStart: true, byHour: [12] }, "2024-01-01 08:30")
        .conflicts(
          utcRule({ frequency: "daily", includeStart: true, byHour: [13] }, "2024-01-01 08:30")
        )
        .at!.format("HH:mm")
    ).toBe("08:30");
  });

  it("should tell how it was found", () => {
    const daily = utcRule({ frequency: "daily" }, "2024-01-01 09:00");
    const monthly = utcRule({ frequency: "monthly", byMonthDay: 1 }, "2024-01-01 09:00");

    expect(daily.conflicts(utcRule({ frequency: "daily" }, "2024-01-01 10:00"))).toMatchObject({
      conflict: false,
      decided: true,
      at: null,
      method: "calculated",
    });
    expect(daily.conflicts(monthly).method).toBe("calculated");
    expect(daily.conflicts(monthly).at!.format("YYYY-MM-DD")).toBe("2024-01-01");
    // NOTE: BYSETPOS is calculated too, by the picks of each period.
    const setPos = utcRule(
      { frequency: "monthly", byMonthDay: [1, 2], byPosition: [1] },
      "2024-01-01 09:00"
    );

    expect(daily.conflicts(setPos).method).toBe("calculated");
    expect(daily.conflicts(setPos).at!.format("YYYY-MM-DD")).toBe("2024-01-01");
  });

  it("should generate nothing for simple pairs", () => {
    const hourly = (minute: number) =>
      utcRule(
        { frequency: "hourly", count: 100000 },
        `2024-01-01 00:${String(minute).padStart(2, "0")}`
      );
    const cases: [Rule, Rule][] = [
      [hourly(30), utcRule({ frequency: "daily" }, "2024-01-01 09:30")],
      [
        utcRule({ frequency: "daily" }, "2024-01-01 09:00"),
        utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-03 09:00"),
      ],
      [
        utcRule({ frequency: "daily", interval: 3 }, "2024-01-01 09:00"),
        utcRule({ frequency: "daily", interval: 5 }, "2024-01-02 09:00"),
      ],
      [
        utcRule({ frequency: "daily", interval: 2 }, "2024-01-01 09:00"),
        utcRule({ frequency: "daily", interval: 4 }, "2024-01-02 09:00"),
      ],
      [hourly(0), utcRule({ frequency: "daily", count: 100000 }, "2024-01-01 12:00")],
      [
        utcRule({ frequency: "daily", duration: "PT2H" }, "2024-01-01 09:00"),
        utcRule({ frequency: "daily", interval: 2, duration: "PT1H" }, "2024-01-01 10:30"),
      ],
    ];

    for (const [a, b] of cases) {
      hooks.work = 0;

      const result = a.conflicts(b);

      expect(result.method, `${a.toString()} / ${b.toString()}`).toBe("calculated");
      expect(hooks.work).toBe(0);
    }

    // NOTE: `exclude` goes on to the next conflict, `dates` are checked one by one.
    hooks.work = 0;

    const monday = utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 09:00");
    const everyDay = (options: Partial<core.RecurrenceOptions>) =>
      utcRule({ frequency: "daily", ...options }, "2024-01-03 09:00");
    const skipped = everyDay({ exclude: [yuga.tz("2024-01-08 09:00", "UTC")] }).conflicts(monday);

    expect(skipped.method).toBe("calculated");
    expect(skipped.at!.format("YYYY-MM-DD")).toBe("2024-01-15");
    expect(everyDay({ count: 3 }).conflicts(monday)).toMatchObject({
      conflict: false,
      decided: true,
      method: "calculated",
    });
    expect(
      everyDay({ count: 3, dates: [yuga.tz("2024-01-22 09:00", "UTC")] })
        .conflicts(monday)
        .at!.format("YYYY-MM-DD")
    ).toBe("2024-01-22");
    // NOTE: A date reads the one or two occurrences of the other rule next to it.
    expect(hooks.work).toBeLessThanOrEqual(4);

    // NOTE: Around the transitions of a zone a few days are generated (a gap or a repeated hour is
    // the generator's): far less than generating the rules.
    const inParis = zonedDaily("Europe/Paris", "02:30");
    const newYork = zonedDaily("America/New_York", "10:00");

    hooks.work = 0;
    expect(inParis.conflicts(newYork)).toMatchObject({ method: "calculated", decided: true });

    const calculatedWork = hooks.work;

    hooks.force = true;
    hooks.work = 0;
    inParis.conflicts(newYork);
    hooks.force = false;
    expect(calculatedWork).toBeLessThan(hooks.work / 10);

    // NOTE: Never meeting rules without an end, decided by arithmetic.
    expect(
      utcRule({ frequency: "daily", interval: 2 }, "2024-01-01 09:00").conflicts(
        utcRule({ frequency: "daily", interval: 2 }, "2024-01-02 09:00")
      )
    ).toMatchObject({ conflict: false, decided: true, method: "calculated" });
  });

  it("should generate nothing for calendar pairs, and give what generation gives", () => {
    const cases: [Rule, Rule, string | null][] = [
      // NOTE: The 2nd Monday of each month against every day at the same time.
      [
        utcRule(
          { frequency: "monthly", byDay: [{ weekday: "monday", nth: 2 }] },
          dayAt("2024-01-08")
        ),
        utcRule({ frequency: "daily" }, dayAt("2024-01-01")),
        "2024-01-08",
      ],
      // NOTE: The last day of each month (negative BYMONTHDAY) against Saturdays, a window apart.
      [
        utcRule({ frequency: "monthly", byMonthDay: [-1], interval: 5 }, dayAt("2024-01-31")),
        utcRule({ frequency: "weekly", byDay: ["saturday"] }, dayAt("2024-01-06")),
        "2024-11-30",
      ],
      // NOTE: Yearly rules: BYMONTH with a month day, BYYEARDAY, BYWEEKNO, and a nth weekday.
      [
        utcRule({ frequency: "yearly", byMonth: [2], byMonthDay: [29] }, dayAt("2024-02-29")),
        utcRule({ frequency: "yearly", byYearDay: [60], interval: 2 }, dayAt("2024-02-29")),
        "2024-02-29",
      ],
      [
        utcRule(
          { frequency: "yearly", byWeekNumber: [10], byDay: ["monday"] },
          dayAt("2024-03-04")
        ),
        utcRule(
          { frequency: "monthly", byDay: [{ weekday: "monday", nth: -1 }], byMonth: [3] },
          dayAt("2024-03-25")
        ),
        null,
      ],
      // NOTE: Every 5 months and every 3 years meet in February 2036 (the least common multiple).
      [
        utcRule({ frequency: "monthly", interval: 5, byMonthDay: [1] }, dayAt("2024-01-01")),
        utcRule(
          { frequency: "yearly", interval: 3, byMonth: [2], byMonthDay: [1] },
          dayAt("2024-02-01")
        ),
        "2036-02-01",
      ],
      [
        utcRule({ frequency: "daily", byMonth: [2, 3], byMonthDay: [29] }, dayAt("2024-01-01")),
        utcRule({ frequency: "weekly", byDay: ["thursday"], byMonth: [2] }, dayAt("2024-01-04")),
        "2024-02-29",
      ],
    ];

    for (const [a, b, day] of cases) {
      const [calculated, generated] = bothWays(a, b);

      hooks.work = 0;

      const result = a.conflicts(b);

      expect(result.method, `${a.toString()} / ${b.toString()}`).toBe("calculated");
      expect(hooks.work).toBe(0);
      expect(result.at?.format("YYYY-MM-DD") ?? null).toBe(day);
      expect(result.at?.$e ?? null).toBe(calculated.at?.$e ?? null);

      // NOTE: Generation that gave up (its caps) is no oracle, a calculation decides.
      expect(calculated.decided).toBe(true);
      expect(generated.decided ? (calculated.at?.$e ?? null) : null).toBe(
        generated.decided ? (generated.at?.$e ?? null) : null
      );
    }
  });

  it("should calculate hourly and faster rules with day and hour parts, all-day rules and includeStart", () => {
    const hourly = (options: Omit<core.RecurrenceOptions, "frequency">, time = "00:00") =>
      utcRule({ frequency: "hourly", ...options }, dayAt("2024-01-01", time));
    const cases: [Rule, Rule][] = [
      // NOTE: A weekday filter, then a month day and month with an interval across days.
      [
        hourly({ byDay: ["monday"] }),
        utcRule({ frequency: "daily" }, dayAt("2024-01-01", "09:00")),
      ],
      [
        hourly({ interval: 5, byMonth: [2], byMonthDay: [29] }),
        utcRule({ frequency: "daily", interval: 3 }, dayAt("2024-01-01", "04:00")),
      ],
      [
        hourly({ count: 100000, byDay: ["monday", "tuesday"], byHour: [7, 8] }),
        utcRule({ frequency: "weekly", byDay: ["tuesday"] }, dayAt("2024-01-02", "08:00")),
      ],
      [
        utcRule(
          { frequency: "minutely", interval: 7, byHour: [3], byMinute: [14, 15] },
          "2024-01-01 00:00"
        ),
        utcRule({ frequency: "monthly", byMonthDay: [-1] }, dayAt("2024-01-31", "03:14")),
      ],
      [
        utcRule(
          { frequency: "secondly", interval: 90, byDay: ["friday"], bySecond: [0, 30] },
          "2024-01-01 00:00"
        ),
        hourly({ byYearDay: [100] }, "00:00"),
      ],
      // NOTE: An all-day rule is at midnight.
      [
        utcRule({ frequency: "daily", allDay: true }, "2024-01-01 00:00"),
        utcRule(
          { frequency: "weekly", byDay: ["friday"], allDay: true, duration: "P1D" },
          "2024-01-05 00:00"
        ),
      ],
      [
        utcRule(
          { frequency: "monthly", byDay: [{ weekday: "monday", nth: 2 }], allDay: true },
          "2024-01-08 00:00"
        ),
        hourly({ interval: 24 }),
      ],
      // NOTE: includeStart counts the start first, then the occurrences after it.
      [
        hourly({ count: 100000, includeStart: true }, "00:30"),
        utcRule({ frequency: "daily", count: 3 }, dayAt("2024-03-01", "09:30")),
      ],
      [
        utcRule(
          { frequency: "monthly", count: 40, includeStart: true, byMonthDay: [5] },
          "2024-01-01 09:00"
        ),
        utcRule({ frequency: "yearly", byMonth: [3], byMonthDay: [5] }, "2025-03-05 09:00"),
      ],
    ];

    for (const [a, b] of cases) {
      const [calculated, generated] = bothWays(a, b);

      hooks.work = 0;
      a.conflicts(b);

      expect(calculated.method, `${a.toString()} / ${b.toString()}`).toBe("calculated");
      expect(hooks.work).toBe(0);
      expect(calculated.decided).toBe(true);
      expect(generated.decided ? (calculated.at?.$e ?? null) : null).toBe(
        generated.decided ? (generated.at?.$e ?? null) : null
      );
    }

    // NOTE: Every 2 hours from 23:00 is never at 12: no occurrence, a decided answer.
    expect(
      hourly({ interval: 2, byHour: [12] }, "23:00").conflicts(
        utcRule({ frequency: "daily" }, dayAt("2024-01-01", "12:00"))
      )
    ).toMatchObject({ method: "calculated", conflict: false, decided: true, at: null });
  });

  it("should generate nothing for BYSETPOS, a clock change of an endless pair, and extra dates", () => {
    const finite = { until: "2034-01-01" };
    const cases: [Rule, Rule][] = [
      // NOTE: The last weekday of a month, and the 2nd of two month days, by position.
      [
        utcRule(
          { frequency: "monthly", byDay: ["monday", "tuesday"], byPosition: [-1] },
          "2024-01-01 09:00"
        ),
        utcRule({ frequency: "daily" }, "2024-01-01 09:00"),
      ],
      // NOTE: Positions in a zone, where the repeated hour of 2024-10-27 doubles an instance.
      [
        zoneRule(
          "Europe/Paris",
          { frequency: "daily", byHour: [1, 2, 3], byPosition: [-1], ...finite },
          "2024-10-20 01:30"
        ),
        zoneRule("America/New_York", { frequency: "hourly", interval: 5 }, "2024-10-20 00:00"),
      ],
      [
        zoneRule(
          "Australia/Lord_Howe",
          { frequency: "yearly", byMonth: [4, 10], byDay: ["sunday"], byPosition: [1, -1] },
          "2024-04-07 02:00"
        ),
        zoneRule("Europe/Paris", { frequency: "weekly", byDay: ["sunday"] }, "2024-04-07 00:00"),
      ],
      // NOTE: Endless minutely and secondly pairs in zones with transitions.
      [
        zoneRule("Europe/Paris", { frequency: "minutely", interval: 7 }, "2024-03-01 00:00"),
        zoneRule("America/New_York", { frequency: "minutely", interval: 11 }, "2024-03-01 00:03"),
      ],
      [
        zoneRule(
          "Europe/Paris",
          { frequency: "secondly", interval: 3600, ...finite },
          "2024-03-01 00:00"
        ),
        zoneRule(
          "America/New_York",
          { frequency: "hourly", interval: 2, ...finite },
          "2024-03-01 00:00"
        ),
      ],
      [
        zoneRule(
          "Europe/Paris",
          { frequency: "minutely", byHour: [2], byMinute: [30], ...finite },
          "2024-03-01 00:00"
        ),
        zoneRule("Europe/Paris", { frequency: "daily", ...finite }, "2024-03-01 02:30"),
      ],
      // NOTE: Extra dates and excluded dates of both.
      [
        utcRule(
          { frequency: "daily", dates: ["2024-05-05 05:05"], exclude: ["2024-01-02 09:00"] },
          "2024-01-01 09:00"
        ),
        utcRule(
          { frequency: "monthly", byMonthDay: [1], dates: ["2024-02-02 02:02"] },
          "2024-01-01 09:00"
        ),
      ],
    ];

    for (const [a, b] of cases) {
      hooks.work = 0;

      const result = a.conflicts(b);

      expect(result.method, `${a.toString()} / ${b.toString()}`).toBe("calculated");
      expect(result.decided, `${a.toString()} / ${b.toString()}`).toBe(true);
      expect(hooks.work).toBe(0);

      // NOTE: A pair without an end is no oracle (generation stops at its caps), the rest is.
      const oracle = a.count < Infinity && b.count < Infinity ? bothWays(a, b) : null;

      expect(oracle ? (oracle[0].at?.$e ?? null) : null).toBe(
        oracle ? (oracle[1].at?.$e ?? null) : null
      );
    }
  }, 60000);

  it("should count and walk filtered rules by their hours, minutes and seconds", () => {
    const daily = utcRule({ frequency: "daily", count: 500 }, "2024-01-01 00:00");
    const rules = [
      utcRule(
        { frequency: "secondly", interval: 7, bySecond: [0, 30], count: 5000 },
        "2024-01-01 00:00"
      ),
      utcRule(
        { frequency: "minutely", byHour: [3], byMinute: [10, 20], count: 3000 },
        "2024-01-01 00:00"
      ),
      utcRule({ frequency: "hourly", byHour: [5, 6], count: 300 }, "2024-01-01 00:00"),
      utcRule({ frequency: "secondly", interval: 7, bySecond: [0, 30] }, "2024-01-01 00:00"),
    ];

    for (const rule of rules) {
      for (const [a, b] of [
        [rule, daily],
        [rule, utcRule({ frequency: "daily" }, "2024-01-02 03:10:30")],
      ] as const) {
        const [calculated, generated] = bothWays(a, b);

        expect(calculated.method).toBe("calculated");
        expect(generated.decided ? (calculated.at?.$e ?? null) : null).toBe(
          generated.decided ? (generated.at?.$e ?? null) : null
        );
      }
    }
  });

  it("should give up, undecided and without generating, on what it can't tell in time", () => {
    const caps = { maximumOccurrences: 50, maximumIterations: 50 };
    const mondays = utcRule(
      { frequency: "hourly", byDay: ["monday"], byHour: [8], ...caps },
      "2024-01-01 00:00"
    );
    const tuesdays = utcRule(
      { frequency: "weekly", byDay: ["tuesday"], ...caps },
      "2024-01-02 08:00"
    );
    // NOTE: A cycle of a hundred thousand years.
    const sparse = utcRule(
      { frequency: "yearly", interval: 100003, count: 2, ...caps },
      "2024-01-01 00:00"
    );
    const daily = utcRule({ frequency: "daily", count: 100, ...caps }, "2024-01-01 00:00");

    // NOTE: Mondays against Tuesdays: no common moment is on a Monday, decided by the classes of
    // the times of a day and the days they fall on.
    expect(mondays.conflicts(tuesdays)).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: true,
    });

    // NOTE: Moments of steps of a million hours and a million days are too far apart to tell.
    const hours = utcRule(
      { frequency: "hourly", interval: 999983, byHour: [8], ...caps },
      "2024-01-01 08:00"
    );
    const daily1M = utcRule({ frequency: "daily", interval: 1000003, ...caps }, "2024-01-01 08:00");
    // NOTE: Days that rarely pass (a Monday the 366th day of a year), too many to try for 1440 classes.
    const rarest = utcRule(
      { frequency: "secondly", byYearDay: [366], byDay: ["monday"], ...caps },
      "2024-01-01 00:00"
    );
    const everyMinute = utcRule({ frequency: "minutely", ...caps }, "2024-01-01 00:00");

    hooks.work = 0;

    for (const [a, b] of [
      [rarest, everyMinute],
      [hours, daily1M],
      [sparse, daily],
    ] as const) {
      expect(a.conflicts(b), `${a.toString()} / ${b.toString()}`).toMatchObject({
        method: "calculated",
        conflict: false,
        decided: false,
        at: null,
      });
    }

    expect(hooks.work).toBe(0);
  });

  it("should count and conflict a count past the last date without hanging", () => {
    const long = utcRule({ frequency: "daily", count: 999999999 }, "2024-01-01 00:00");
    const other = utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 00:00");

    expect(long.conflicts(other)).toMatchObject({ conflict: true, decided: true });
    // NOTE: Listed as far as `maximumOccurrences` (100,000 by default).
    expect(long.count).toBe(100000);
  }, 2000);

  it("should decide a conflict at the start of a count that ends thousands of years later", () => {
    const start = "2024-01-01 00:00";
    const weekly = zoneRule("Pacific/Chatham", { frequency: "weekly", byDay: ["monday"] }, start);

    // NOTE: A time zone with a clock change each year has too many transitions to search in full.
    for (const count of [1e7, 1e8, 999999999, 1e10]) {
      expect(
        zoneRule("Pacific/Chatham", { frequency: "hourly", count }, start).conflicts(weekly)
      ).toMatchObject({ conflict: true, decided: true });
    }
  }, 5000);

  it("should skip whole cycles of a long COUNT of a calendar rule", () => {
    const long = utcRule({ frequency: "daily", byMonth: [1, 2], count: 60000 }, "2024-01-01 09:00");
    const weekly = utcRule(
      { frequency: "weekly", byDay: ["monday"], count: 100 },
      "2024-01-01 09:00"
    );
    const late = utcRule({ frequency: "daily", count: 3 }, "2500-01-01 09:00");
    const [calculated, generated] = bothWays(long, weekly);

    expect(calculated).toMatchObject({ method: "calculated", conflict: true });
    expect(calculated.at?.$e).toBe(generated.at?.$e);
    expect(long.conflicts(late).method).toBe("calculated");
  });

  it("should go on past an excluded pair to the next one of the windows", () => {
    const [calculated, generated] = bothWays(
      excludedWindows("2024-02-01"),
      noonInstants("2024-02-01")
    );

    expect(calculated.method).toBe("calculated");
    expect(calculated.at?.$e).toBe(generated.at?.$e);
    expect(excludedWindows().conflicts(noonInstants())).toMatchObject({
      method: "calculated",
      conflict: true,
    });
  });

  it("should give up on a rule without an end whose cycle it can't search, unless it has a conflict", () => {
    const zone = "Europe/Paris";
    const start = yuga.tz("2024-01-01 00:00", zone);
    // NOTE: The steps are of wall clocks: the date is a wall clock of the second rule, far on.
    const far = yuga.tz(
      new Date(Date.UTC(2024, 0, 1, 0, 1) + 2018 * 6e4 * 1.5e6)
        .toISOString()
        .slice(0, 16)
        .replace("T", " "),
      zone
    );
    const steps = (interval: number, minute: number, extra: core.RecurrenceOptions["dates"] = []) =>
      yuga.recurrence(
        { frequency: "minutely", interval, dates: extra },
        asValid(asValid(start.add(minute, "m")))
      );

    // NOTE: Every 1009 minutes and every 2018 from a minute later never meet, in a cycle of 400
    // years times 1009 (more than 3,200 years): the date far on is no first conflict then.
    expect(steps(1009, 0, [far]).conflicts(steps(2018, 1))).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: false,
    });
  });

  it("should calculate filtered secondly and minutely rules in time zones by classes of times and days, not by walking candidates", () => {
    const pairs: [Rule, Rule][] = [
      [
        zoneRule(
          "Pacific/Chatham",
          { frequency: "secondly", byMinute: [15, 45], bySecond: [30] },
          "2024-10-27 15:45:00"
        ),
        zoneRule("Pacific/Chatham", { frequency: "minutely" }, "2024-09-08 08:45:00"),
      ],
      [
        zoneRule("Asia/Kolkata", { frequency: "daily", interval: 12 }, "2024-12-31 15:15"),
        zoneRule("America/New_York", { frequency: "secondly", bySecond: [30] }, "2024-10-06 13:15"),
      ],
      [
        zoneRule("Europe/Paris", { frequency: "secondly", bySecond: [30] }, "2024-03-01 00:00"),
        zoneRule(
          "America/New_York",
          { frequency: "weekly", byDay: ["monday"] },
          "2024-03-04 09:00"
        ),
      ],
      [
        zoneRule(
          "Australia/Lord_Howe",
          { frequency: "minutely", byHour: [3], byMinute: [10] },
          "2024-03-01 00:00"
        ),
        zoneRule("Europe/Paris", { frequency: "daily" }, "2024-03-01 03:10"),
      ],
      [
        zoneRule(
          "America/New_York",
          { frequency: "secondly", byMinute: [0], bySecond: [0, 30] },
          "2024-03-01 00:00"
        ),
        zoneRule("Pacific/Chatham", { frequency: "minutely", interval: 5 }, "2024-03-01 00:00"),
      ],
      [
        zoneRule(
          "Europe/Paris",
          { frequency: "secondly", bySecond: [30], byDay: ["monday"] },
          "2024-03-01 00:00"
        ),
        zoneRule(
          "America/New_York",
          { frequency: "weekly", byDay: ["tuesday"] },
          "2024-03-05 09:00:30"
        ),
      ],
      [
        zoneRule(
          "Europe/Paris",
          { frequency: "secondly", byDay: ["saturday"] },
          "2024-03-01 00:00"
        ),
        zoneRule("Europe/Paris", { frequency: "weekly", byDay: ["sunday"] }, "2024-03-03 12:00"),
      ],
    ];

    // NOTE: Counted by the day filters read and the offsets asked for: walking candidates one by
    // one took millions (5 to 30 seconds), the classes of the times of a day and the days they
    // fall on take a few thousand.
    const filters = vi.spyOn(yuga.$, "daysInMonth");
    const offsets = vi.spyOn(yuga.$, "offsetWindow");

    for (const [a, b] of pairs) {
      filters.mockClear();
      offsets.mockClear();

      const result = a.conflicts(b);

      expect(result.method).toBe("calculated");
      expect(result.decided).toBe(true);
      expect(filters.mock.calls.length).toBeLessThan(20000);
      expect(offsets.mock.calls.length).toBeLessThan(50000);
    }

    filters.mockRestore();
    offsets.mockRestore();

    // NOTE: Pair A never meets (its seconds are :30, the minutely rule's are :00).
    expect(pairs[0]![0].conflicts(pairs[0]![1])).toMatchObject({ conflict: false, at: null });
    expect(pairs[1]![0].conflicts(pairs[1]![1])).toMatchObject({ conflict: false, at: null });
  });

  it("should end a COUNT inside the hours of a clock change as generation does", () => {
    const hoursInParis = zoneRule(
      "Europe/Paris",
      { frequency: "hourly", count: 40 },
      "2024-03-29 12:00"
    );
    const daily = zoneRule("Europe/Paris", { frequency: "daily", count: 100 }, "2024-03-31 03:00");
    const [calculated, generated] = bothWays(hoursInParis, daily);

    expect(calculated).toMatchObject({ method: "calculated", conflict: true });
    expect(calculated.at?.$e).toBe(generated.at?.$e);
  });

  it("should meet filtered rules against windows by classes, not by walking their moments", () => {
    // NOTE: The :15 instants are on the exclusive ends of the half-hour windows: no conflict. It
    // took 20 minutes by walking 3.5 million moments, now a few classes of times of a day.
    const instants = zoneRule(
      "Asia/Kolkata",
      { frequency: "minutely", byMinute: [15] },
      "2024-01-01 05:15"
    );
    const windows = zoneRule(
      "Asia/Kolkata",
      { frequency: "hourly", duration: "PT30M" },
      "2024-12-30 06:45"
    );
    const filters = vi.spyOn(yuga.$, "daysInMonth");
    const offsets = vi.spyOn(yuga.$, "offsetWindow");

    hooks.work = 0;

    expect(instants.conflicts(windows)).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: true,
      at: null,
    });
    expect(hooks.work).toBe(0);
    expect(filters.mock.calls.length).toBeLessThan(2000);
    expect(offsets.mock.calls.length).toBeLessThan(2000);
    filters.mockRestore();
    offsets.mockRestore();

    // NOTE: A window of half an hour that does hold a :15 instant is found.
    expect(
      instants.conflicts(
        zoneRule("Asia/Kolkata", { frequency: "hourly", duration: "PT31M" }, "2024-12-30 06:45")
      )
    ).toMatchObject({ method: "calculated", conflict: true });
  });

  it("should give up undecided at any work cap, or give what it gives without one", () => {
    const filtered = zoneRule(
      "Asia/Kolkata",
      { frequency: "minutely", byMinute: [15] },
      "2024-01-01 05:15"
    );
    const windows = zoneRule(
      "Asia/Kolkata",
      { frequency: "hourly", duration: "PT31M" },
      "2024-12-30 06:45"
    );
    const pairs: [Rule, Rule][] = [
      [filtered, windows],
      [
        zoneRule(
          "Pacific/Chatham",
          { frequency: "secondly", byMonth: [2], byHour: [3], byMinute: [30] },
          "2024-01-01 00:00"
        ),
        zoneRule(
          "Pacific/Chatham",
          { frequency: "daily", interval: 3, duration: "PT25H" },
          "2024-01-01 00:00"
        ),
      ],
      [
        utcRule(
          { frequency: "monthly", byDay: ["monday", "tuesday"], byPosition: [-1], interval: 7 },
          "2024-01-01 09:00"
        ),
        utcRule(
          { frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1] },
          "2024-01-01 09:00"
        ),
      ],
      [
        utcRule({ frequency: "daily", interval: 4 }, "2024-01-01 00:00"),
        utcRule(
          { frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1], byMinute: [30] },
          "2024-01-01 00:00"
        ),
      ],
      [
        utcRule({ frequency: "daily", byMonth: [1, 2], count: 60000 }, "2024-01-01 09:00"),
        utcRule(
          { frequency: "weekly", interval: 5, byDay: ["friday"], count: 90000 },
          "2024-01-05 09:00"
        ),
      ],
      [
        zoneRule("Europe/Paris", { frequency: "minutely", interval: 7 }, "2024-03-01 00:00"),
        zoneRule(
          "America/New_York",
          { frequency: "minutely", interval: 11, duration: "PT1H" },
          "2024-03-01 00:03"
        ),
      ],
    ];

    for (const [a, b] of pairs) {
      hooks.cap = 1.5e6;

      const whole = a.conflicts(b);

      for (const cap of [0, 1, 3, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000]) {
        hooks.cap = cap;

        const capped = a.conflicts(b);

        hooks.cap = 1.5e6;
        expect(capped.method).toBe("calculated");

        // NOTE: Decided, it is what the whole calculation gives; undecided, no conflict and no date.
        expect({ conflict: capped.conflict, at: capped.at?.$e ?? null }).toEqual(
          capped.decided
            ? { conflict: whole.conflict, at: whole.at?.$e ?? null }
            : { conflict: false, at: null }
        );
      }
    }
    // NOTE: Under coverage (CI) the 13 caps of 6 pairs took over the default 5 s.
  }, 60000);

  it("should give up on steps whose common moments are too far apart, and on windows of over a year", () => {
    const far = utcRule(
      { frequency: "secondly", interval: 99999989, byMinute: [30] },
      "2024-01-01 00:00"
    );
    const farther = utcRule(
      { frequency: "minutely", interval: 99999971, duration: "PT1M" },
      "2024-01-01 00:00"
    );
    const year = utcRule(
      { frequency: "daily", interval: 7, duration: "P400D" },
      "2024-01-01 00:00"
    );
    const hourly = utcRule(
      { frequency: "hourly", interval: 5, byMinute: [30] },
      "2024-01-01 00:00"
    );

    hooks.work = 0;

    for (const [a, b] of [
      [far, farther],
      [year, hourly],
    ] as const) {
      expect(a.conflicts(b), `${a.toString()} / ${b.toString()}`).toMatchObject({
        method: "calculated",
        conflict: false,
        decided: false,
        at: null,
      });
    }

    expect(hooks.work).toBe(0);
  });

  it("should decide a counted rule of a cycle of more than 31,700 years against one occurrence", () => {
    const start = yuga.tz("2030-01-01T09:00:00", "UTC");
    const one = yuga.recurrence({ frequency: "daily", count: 1 }, start);
    const long = yuga.recurrence({ frequency: "daily", interval: 80, count: 200 }, start);
    const result = long.conflicts(one);

    expect(result).toMatchObject({ conflict: true, decided: true, method: "calculated" });
    expect(+result.at!).toBe(+start);
    expect(one.conflicts(long)).toMatchObject({ conflict: true, decided: true });
    expect(
      long.conflicts(yuga.recurrence({ frequency: "daily", count: 1 }, start.add(1, "hour")))
    ).toMatchObject({ conflict: false, decided: true, at: null });
  });

  it("should decide counted rules of large intervals as the occurrences they list", async () => {
    const lands = ["UTC", "America/New_York", "Pacific/Chatham", "Australia/Lord_Howe"] as const;
    const counted = fc.record({
      frequency: fc.constantFrom<core.RecurrenceOptions["frequency"][]>(
        "hourly",
        "minutely",
        "daily",
        "weekly"
      ),
      interval: fc.oneof(fc.constantFrom(80, 83, 89, 97, 101), fc.integer({ min: 79, max: 150 })),
      count: fc.oneof(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 1000 })),
      shift: fc.constantFrom(0, 0, 60, 1440),
    });
    await fc.assert(
      fc.property(fc.constantFrom(...lands), counted, counted, (zone, first, second) => {
        const [a, b] = [countedBy(zone, first), countedBy(zone, second)];
        const [left, right] = [a.all().map(Number), new Set(b.all().map(Number))];
        const common = left.filter((epoch) => right.has(epoch));
        const earliest = common.length ? Math.min(...common) : null;
        const outcomes = [a.conflicts(b), b.conflicts(a), ...yuga.recurrence.conflicts([a, b])];

        for (const outcome of outcomes) {
          expect(outcome.decided).toBe(true);
          expect(outcome.conflict).toBe(earliest !== null);
          expect(outcome.at === null ? null : +outcome.at).toBe(earliest);
        }
      }),
      { numRuns: 150 }
    );
  }, 60000);

  it("should give up, undecided, on a cycle of 1,200 years it can't prove in the work it has", () => {
    // NOTE: Every 2,800 days against the 1st of March every 3 years, at the same time: the days
    // of the first never are one of the second (1,600 of the 2,800 residues are), and a cycle of
    // thousands of years is over the work a calculation takes.
    const result = utcRule({ frequency: "daily", interval: 2800 }, "2024-03-08 00:00").conflicts(
      utcRule(
        { frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1] },
        "2024-03-08 00:00"
      )
    );

    expect(result).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: false,
      at: null,
    });
  });

  it("should decide by the times of the day around midnight, where a window wraps", () => {
    // NOTE: 23:30 for an hour is until 00:30 of the next day.
    const late = utcRule({ frequency: "daily", duration: "PT1H" }, "2024-01-01 23:30");
    const [inside, outside, touching] = [
      utcRule({ frequency: "weekly", byDay: ["tuesday"] }, "2024-01-02 00:15"),
      utcRule({ frequency: "weekly", byDay: ["tuesday"] }, "2024-01-02 00:45"),
      utcRule({ frequency: "weekly", byDay: ["tuesday"] }, "2024-01-02 00:30"),
    ] as const;

    expect(late.conflicts(inside)).toMatchObject({ conflict: true, decided: true });
    expect(late.conflicts(outside)).toMatchObject({ conflict: false, decided: true, at: null });
    expect(late.conflicts(touching)).toMatchObject({ conflict: false, decided: true, at: null });
    const pairs = yuga.recurrence.conflicts([late, inside, outside, touching]);

    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.b === inside).toBe(true);
  });

  it("should decide a cycle of 1,200 years when the rules are on other times of the day", () => {
    // NOTE: Every 4 days against the 1st of March every 3 years at :30: the same cycle, but the
    // times of the day never meet.
    const result = utcRule({ frequency: "daily", interval: 4 }, "2024-03-08 00:00").conflicts(
      utcRule(
        { frequency: "yearly", interval: 3, byMonth: [3], byMonthDay: [1], byMinute: [30] },
        "2024-03-08 00:00"
      )
    );

    expect(result).toMatchObject({
      method: "calculated",
      conflict: false,
      decided: true,
      at: null,
    });
  });

  it("should not throw when a filtered rule has no moments to meet", () => {
    // NOTE: Every 7 days from a Tuesday on Mondays: the rule has no occurrences at all.
    const none = utcRule(
      { frequency: "daily", interval: 7, byDay: ["monday"] },
      "2024-01-02 00:00"
    );
    const hourly = utcRule({ frequency: "hourly", byHour: [7] }, "2024-01-01 00:00");

    expect(none.conflicts(hourly)).toMatchObject({ conflict: false, decided: true, at: null });
    expect(hourly.conflicts(none)).toMatchObject({ conflict: false, decided: true, at: null });
  });

  it("should generate tiny finite pairs, and calculate the rest", () => {
    const small = utcRule({ frequency: "daily", count: 5 }, "2024-01-01 09:00");
    const other = utcRule({ frequency: "weekly", count: 4 }, "2024-01-02 09:00");
    const long = utcRule({ frequency: "daily", count: 50 }, "2024-01-01 09:00");

    expect(small.conflicts(other)).toMatchObject({ method: "generated", decided: true });
    expect(long.conflicts(other)).toMatchObject({ method: "calculated", decided: true });
    expect(small.conflicts(other).at?.$e).toBe(bothWays(small, other)[0].at?.$e);
    expect(asValid(small.with({ count: null })).conflicts(other).method).toBe("calculated");
  });

  it("should count a long COUNT of a calendar rule by cycles", () => {
    const daily = utcRule(
      { frequency: "daily", byMonth: [1, 2], count: 20000 },
      "2024-01-01 09:00"
    );
    const weekly = utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 09:00");
    const late = utcRule({ frequency: "daily", count: 3 }, "2200-01-01 09:00");
    const early = utcRule({ frequency: "daily", count: 3 }, "2030-03-01 09:00");

    hooks.work = 0;

    // NOTE: 20000 days of January and February end in the year 3300: the weekly one is there too.
    expect(daily.conflicts(weekly)).toMatchObject({ method: "calculated", conflict: true });
    expect(daily.conflicts(late)).toMatchObject({ method: "calculated", conflict: true });
    expect(hooks.work).toBe(0);

    const [calculated, generated] = bothWays(
      utcRule({ frequency: "daily", byMonth: [1, 2], count: 500 }, "2024-01-01 09:00"),
      early
    );

    expect(calculated).toMatchObject({ method: "calculated", conflict: false, decided: true });
    expect(generated.conflict).toBe(false);
  });

  it("should calculate a rule that never has an occurrence, an interval skipping its months", () => {
    const never = utcRule(
      { frequency: "monthly", interval: 4, byMonth: [12], count: 6 },
      "2024-03-09 09:00"
    );
    const daily = utcRule({ frequency: "daily" }, "2024-03-09 09:00");

    hooks.work = 0;

    expect(daily.conflicts(never).decided).toBe(true);
    expect(asValid(never.with({ count: null })).conflicts(daily)).toMatchObject({
      conflict: false,
      decided: true,
      method: "calculated",
    });
    expect(hooks.work).toBe(0);
  });

  it("should calculate windows of days, around midnight and longer than the other period", () => {
    const hourly = utcRule(
      { frequency: "hourly", interval: 5, duration: "PT90M" },
      "2024-01-01 00:00"
    );
    const weekly = utcRule(
      { frequency: "weekly", byDay: ["wednesday"], duration: "P2DT3H" },
      "2024-01-03 22:00"
    );
    const monthly = utcRule(
      { frequency: "monthly", byMonthDay: [31], duration: "P1D" },
      "2024-01-31 23:30"
    );
    const instants = utcRule({ frequency: "daily" }, "2024-01-02 01:00");

    for (const [a, b] of [
      [hourly, weekly],
      [weekly, monthly],
      [monthly, instants],
      [instants, weekly],
      [weekly, weekly.with({ duration: "P3D" })],
    ] as const) {
      const [calculated, generated] = bothWays(a, asValid(b));

      hooks.work = 0;
      a.conflicts(asValid(b));

      expect(calculated.method).toBe("calculated");
      expect(hooks.work).toBe(0);
      expect(generated.decided).toBe(true);
      expect(calculated).toMatchObject({ conflict: generated.conflict, decided: true });
      expect(calculated.at?.$e ?? null).toBe(generated.at?.$e ?? null);
    }
  });

  it("should check extra dates and excluded dates one by one, staying calculated", () => {
    const rule = utcRule(
      {
        frequency: "monthly",
        byDay: [{ weekday: "monday", nth: 1 }],
        dates: ["2024-02-03T12:00:00Z", "2024-02-03T12:30:00Z"],
        exclude: ["2024-02-05T09:00:00Z"],
      },
      "2024-01-02 09:00"
    );
    const other = utcRule(
      { frequency: "daily", exclude: ["2024-03-04T09:00:00Z"], dates: ["2024-02-03T12:00:00Z"] },
      "2024-01-02 09:00"
    );
    const [calculated, generated] = bothWays(rule, other);

    hooks.work = 0;

    const result = rule.conflicts(other);

    expect(result.method).toBe("calculated");
    // NOTE: Each date is tested against the other's wall clocks, nothing is generated.
    expect(hooks.work).toBe(0);
    expect(calculated.at?.$e).toBe(generated.at?.$e);
    expect(result.at?.utc().format("YYYY-MM-DD")).toBe("2024-02-03");
  });

  it("should calculate in time zones by transitions, generating little", () => {
    const parisStart = yuga.tz("2024-01-01 09:30", "Europe/Paris");
    const lordHowe = yuga.tz("2024-01-01 20:00", "Australia/Lord_Howe");
    const monthly = yuga.recurrence(
      { frequency: "monthly", byDay: [{ weekday: "sunday", nth: -1 }], until: "2124-01-01" },
      parisStart
    );
    const hourly = yuga.recurrence(
      { frequency: "hourly", interval: 7, byMinute: undefined, until: "2124-01-01" },
      lordHowe
    );
    const [calculated, generated] = bothWays(monthly, hourly);

    hooks.work = 0;
    monthly.conflicts(hourly);

    const work = hooks.work;

    hooks.force = true;
    hooks.work = 0;
    monthly.conflicts(hourly);
    hooks.force = false;

    expect(calculated.method).toBe("calculated");
    expect(calculated.at?.$e ?? null).toBe(generated.at?.$e ?? null);
    expect(work).toBeLessThan(hooks.work / 5);
  });

  it("should decide a rule without an end in a time zone, after the cycle of the calendar", () => {
    // NOTE: 02:30 on the 2nd Sunday of March doesn't exist (a gap), and one of November is repeated:
    // the rules agree with themselves shifted, and never meet at other hours.
    expect(
      newYorkMonthly(1).conflicts(asValid(newYorkMonthly(1).with({ interval: 2 })))
    ).toMatchObject({
      method: "calculated",
      decided: true,
    });
    expect(
      newYorkMonthly(1).conflicts(
        yuga.recurrence({ frequency: "daily" }, yuga.tz("2024-01-14 03:45", "America/New_York"))
      )
    ).toMatchObject({ method: "calculated", conflict: false, decided: true, at: null });
  });

  it("should place a gap and a repeated hour as Temporal does, for sub-daily rules too", () => {
    const zone = "America/New_York";
    // NOTE: Temporal (the oracle of offsets) puts 02:30 of 2024-03-10 (a gap) at 03:30 EDT, and
    // 01:30 of 2024-11-03 (repeated) at the first one, EDT.
    const gap = Temporal.ZonedDateTime.from(`2024-03-10T02:30:00[${zone}]`).epochMilliseconds;
    const repeated = Temporal.ZonedDateTime.from(`2024-11-03T01:30:00[${zone}]`).epochMilliseconds;
    const daily = (day: string, time: string) =>
      yuga.recurrence({ frequency: "daily" }, yuga.tz(`${day} ${time}`, zone));

    hooks.work = 0;

    for (const [rule, epoch] of [
      [daily("2024-03-01", "02:30"), gap],
      [daily("2024-10-01", "01:30"), repeated],
    ] as const) {
      const result = rule.conflicts(instant(epoch));

      expect(result).toMatchObject({ method: "calculated", conflict: true });
      expect(result.at!.$e).toBe(epoch);
    }

    // NOTE: A minutely rule in the gap: the 30 minutes of 02:00 to 03:00 are the 30 of 03:00.
    const minutely = yuga.recurrence({ frequency: "minutely" }, yuga.tz("2024-03-10 00:00", zone));
    const afterGap = instant(
      Temporal.ZonedDateTime.from(`2024-03-10T03:10:00[${zone}]`).epochMilliseconds
    );

    expect(minutely.conflicts(afterGap)).toMatchObject({ method: "calculated", conflict: true });
    expect(hooks.work).toBe(0);
  });

  describe("far-future windows", () => {
    // NOTE: The offsets of a stretch with no transition are read at its start, not its midpoint (a
    // stretch to the end of rules this long reaches an era with the other offset).
    it("places the first overlap at the offset of 5300 (hourly in Chatham, weekly in New York)", () => {
      const hourly = makeRule(
        { frequency: "hourly", count: 1e8 },
        yuga.tz("2024-01-01 00:00", "Pacific/Chatham")
      );
      const weekly = makeRule(
        { frequency: "weekly", byDay: ["monday"], duration: "PT1H" },
        yuga.tz("5300-01-01 00:00", "America/New_York")
      );
      const first = weekly.next("5299-12-31");
      const result = hourly.conflicts(weekly);

      expect(first!.toISOString()).toBe("5300-01-04T05:00:00.000Z");
      expect(result).toMatchObject({ conflict: true, decided: true, method: "calculated" });
      expect(result.at!.toISOString()).toBe("5300-01-04T05:15:00.000Z");
      expect(weekly.conflicts(hourly).at!.toISOString()).toBe("5300-01-04T05:15:00.000Z");
    });

    it("places the overlap of a daily rule at 9990 where the clock still has summer time", () => {
      const long = makeRule(
        { frequency: "daily", count: 21, duration: "P1D" },
        yuga.tz("9990-10-12 00:00", "America/New_York")
      );
      const last = long.all().at(-1)!;
      const short = makeRule(
        { frequency: "daily", count: 33 },
        last.subtract(1, "day").add(4, "hour")
      );

      for (const [one, other] of [
        [long, short],
        [short, long],
      ] as const) {
        const [calculated, generated] = bothPaths(one, other);

        expect(calculated).toMatchObject({ conflict: true, decided: true, method: "calculated" });
        expect(generated).toMatchObject({ conflict: true, decided: true, method: "generated" });
        expect(calculated!.at!.toISOString()).toBe("9990-10-31T08:00:00.000Z");
        expect(generated!.at!.toISOString()).toBe("9990-10-31T08:00:00.000Z");
      }
    });
  });
});

describe("a counted rule whose last occurrence is after the year 9999", () => {
  // NOTE: One day of February in each of 250,000 years: the count ends long after 9999.
  const options = {
    frequency: "daily",
    count: 250000,
    byMonth: [2],
    byPosition: [1],
    duration: "PT3H",
  } as const;
  const rule = () => yuga.recurrence(options, yuga.tz("2024-01-31 09:00", "America/New_York"));

  it("should be read to the year 9999 by contains", () => {
    // NOTE: The first of February of 9999 is at 00:00 in New York, 05:00 UTC.
    expect(rule().contains("9999-02-01T06:00:00Z", "year")).toBe(true);
    expect(rule().contains("9999-12-31T22:00:00Z", "year")).toBe(true);
    expect(rule().contains("9999-02-01T08:30:00Z")).toBe(false);
  });

  it("should have a decided conflict, the first one of the occurrences up to 9999", () => {
    const zone = "Antarctica/Troll";
    const long = yuga.recurrence(
      { frequency: "monthly", interval: 12, count: 150000, byMonthDay: [30], byPosition: [-1] },
      yuga.tz("0400-12-31 23:59", zone)
    );
    const late = yuga.recurrence(
      { frequency: "yearly", count: 3 },
      yuga.tz("9990-12-30 23:59", zone)
    );
    const never = yuga.recurrence(
      { frequency: "yearly", count: 3 },
      yuga.tz("9990-12-30 12:00", zone)
    );
    // NOTE: The occurrences up to 9999, listed (a count of 150,000 is more than they are).
    const listed = new Set(long.all().map((date) => date.valueOf()));
    const first = late.all().find((date) => listed.has(date.valueOf()));

    expect(listed.size).toBe(9599);
    expect(first?.toString()).toBe(yuga.tz("9990-12-30 23:59", zone).toString());
    expect(long.conflicts(late)).toMatchObject({ conflict: true, decided: true });
    expect(long.conflicts(late).at?.valueOf()).toBe(first!.valueOf());
    expect(long.conflicts(never)).toMatchObject({ conflict: false, decided: true, at: null });
  });
});

describe("conflicts of a range with too many time zone transitions", () => {
  it("should find the first conflict of a rule from 1583 in London, as the generated path does", () => {
    const zone = "Europe/London";
    const annual = yuga.recurrence({ frequency: "yearly" }, yuga.tz("1583-01-01 00:00", zone));
    const hourly = yuga.recurrence(
      { frequency: "hourly", count: 999999999 },
      yuga.tz("2024-01-31 09:00", zone)
    );
    const result = annual.conflicts(hourly);
    // NOTE: The first moment of the annual rule that the hourly one (from 2024) has: its 2025.
    const first = annual.all().find((date) => hourly.contains(date));

    expect(first?.toString()).toBe(yuga.tz("2025-01-01 00:00", zone).toString());
    expect(result).toMatchObject({ conflict: true, decided: true });
    expect(result.at?.valueOf()).toBe(first!.valueOf());
  });
});

const subset = <T>(values: T[], max = 3) =>
  fc.option(fc.subarray(values, { minLength: 1, maxLength: max }), { nil: undefined });
const checkEnd = (options: core.RecurrenceOptions, start: core.Yuga) => {
  const counted = yuga.recurrence(options, start);
  const list = counted.all().map(Number);

  // NOTE: A rule with no occurrence at all has no last one to probe.
  if (list.length < 2) return;

  const longer = yuga.recurrence({ ...options, count: <number>options.count + 1 }, start);
  const after = longer.all().map(Number)[list.length];

  for (const [epoch, wanted] of [
    [list.at(-1)!, true],
    [list[0]!, true],
    ...(after && !list.includes(after) ? [[after, false] as const] : []),
  ] as const) {
    const result = counted.conflicts(instant(epoch));

    expect(result.conflict).toBe(wanted);
    expect(result.at?.$e ?? null).toBe(wanted ? epoch : null);
  }
};
const windowOf = (
  time: string,
  duration: core.RecurrenceIsoDuration,
  count: number,
  zone = "UTC"
) =>
  yuga.recurrence(
    { frequency: "daily", count, duration, maximumOccurrences: 5000 },
    yuga.tz(`2024-01-01 ${time}`, zone)
  );
const openRule = (text: string, zone: string) => {
  const [rrule, start] = text.split(" @ ");

  return yuga.recurrence(`DTSTART;TZID=${zone}:${start}\nRRULE:${rrule}`);
};
const counts: Record<string, number[]> = {
  yearly: [40, 41, 120, 450, 1000],
  monthly: [40, 79, 260, 700, 5100],
  weekly: [40, 150, 700, 2500],
  daily: [33, 40, 64, 400, 1500],
  hourly: [40, 100, 700, 4000],
  minutely: [40, 300, 3000],
  secondly: [40, 300, 3000],
};
const countedRule = fc
  .record({
    zone: fc.constantFrom("UTC", "Europe/Paris", "America/New_York", "Australia/Lord_Howe"),
    start: fc.constantFrom(
      "2024-02-29 09:00",
      "2024-03-09 02:30",
      "2024-03-30 02:30",
      "2024-10-26 01:00",
      "2024-11-02 23:30",
      "2023-12-31 00:00"
    ),
    frequency: fc.constantFrom(
      "yearly",
      "monthly",
      "weekly",
      "daily",
      "hourly",
      "minutely",
      "secondly"
    ),
    pick: fc.nat(10),
    near: fc.integer({ min: 33, max: 130 }),
    dense: fc.boolean(),
    interval: fc.constantFrom(1, 1, 2, 3, 7),
    byDay: subset(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]),
    ordinals: subset(
      [
        { weekday: "monday", nth: 2 },
        { weekday: "friday", nth: -1 },
        { weekday: "sunday", nth: 1 },
        { weekday: "tuesday", nth: 3 },
      ],
      2
    ),
    byHour: subset([0, 1, 2, 3, 9, 12, 23]),
    byMinute: subset([0, 15, 30, 45], 2),
    bySecond: subset([0, 15, 30, 45], 2),
    byMonthDay: subset([1, 15, 29, 31, -1], 2),
    byMonth: subset([1, 2, 3, 10, 11, 12]),
    calendar: fc.boolean(),
    includeStart: fc.boolean(),
  })
  .map(
    ({ zone, start, frequency, pick, near, dense, interval, calendar, includeStart, ...parts }) => {
      const sizes = counts[frequency]!;
      const filters = (<Record<string, Partial<core.RecurrenceOptions>>>{
        yearly: calendar
          ? { byMonth: parts.byMonth, byDay: parts.ordinals }
          : { byMonth: parts.byMonth, byMonthDay: parts.byMonthDay },
        monthly: calendar
          ? { byDay: parts.ordinals }
          : { byMonthDay: parts.byMonthDay, byHour: parts.byHour },
        weekly: { byDay: parts.byDay, byHour: parts.byHour },
        daily: { byDay: parts.byDay, byHour: parts.byHour, byMonth: parts.byMonth },
        hourly: { byDay: parts.byDay, byHour: parts.byHour, byMinute: parts.byMinute },
        minutely: { byDay: parts.byDay, byHour: parts.byHour, byMinute: parts.byMinute },
        secondly: { byHour: parts.byHour, byMinute: parts.byMinute, bySecond: parts.bySecond },
      })[frequency]!;

      return {
        options: {
          frequency: frequency,
          interval,
          count:
            dense && ["hourly", "minutely", "daily"].includes(frequency)
              ? near
              : sizes[pick % sizes.length]!,
          maximumOccurrences: 20000,
          ...(includeStart ? { includeStart } : {}),
          ...filters,
        },
        start: yuga.tz(start, zone),
      };
    }
  );

// NOTE: The end of a rule with a `COUNT`, found by `conflicts` without generating it: instants at the
// rule's last occurrence (a conflict), at the one after (none), and at its first, against the
// occurrences `all()` lists.
describe("conflicts with the end of a counted rule", () => {
  // NOTE: The last occurrence of the counted rule conflicts with an instant there, the one after
  // (the rule with one more) doesn't.

  /* oxlint-disable vitest/no-conditional-expect */
  it("should find a conflict at the last occurrence and none at the one after", async () => {
    await fc.assert(
      fc.property(countedRule, ({ options, start }) => checkEnd(options, start)),
      { numRuns: 120 }
    );
  }, 60000);

  // NOTE: The 50 years of a count end where a window of a transition is cut by the range (2074-03-30
  // 03:30 UTC in Lord Howe, a transition 2 days after it): the occurrence of 31 March 2074 between
  // them was counted in both ranges, so the last of 260 was 30 September 2088, not 31 December.
  it("should not count an occurrence twice where a range of 50 years ends before a transition", () => {
    const options = {
      frequency: "monthly",
      interval: 3,
      count: 260,
      maximumOccurrences: 20000,
      byMonthDay: [-1],
    } as const;
    const start = yuga.tz("2024-03-30 02:30", "Australia/Lord_Howe");
    const list = yuga.recurrence(options, start).all();

    expect(list.at(-1)!.format("YYYY-MM-DDTHH:mm:ssZ")).toBe("2088-12-31T02:30:00+11:00");
    expect(() => checkEnd(options, start)).not.toThrow();
  });

  // NOTE: Lord Howe's clock moves 30 minutes (2024-10-06 02:00 goes to 02:30): the 02:15 of an hourly
  // rule with `BYMINUTE` moves to 02:45, after the 02:30 of the same hour. The two are in order
  // together, as the generator has them, so the 02:30 isn't passed and the count ends where
  // `all()` does (`checkEnd`: a conflict at the last occurrence, none at the one after).
  it.each([
    [
      "BYDAY and BYHOUR",
      { frequency: "hourly", count: 100, byDay: ["sunday"], byHour: [2], byMinute: [15, 30] },
    ],
    ["BYHOUR", { frequency: "hourly", count: 4000, byHour: [2, 9], byMinute: [15, 30] }],
  ] as const)(
    "should end a counted hourly rule where all() does, with two minutes in a gap (%s)",
    (_, parts) => {
      const options = {
        interval: 1,
        maximumOccurrences: 20000,
        ...parts,
      } as core.RecurrenceOptions;
      const start = yuga.tz("2024-02-29 09:00", "Australia/Lord_Howe");
      const list = yuga.recurrence(options, start).all();

      expect(list).toHaveLength(parts.count);
      expect(() => checkEnd(options, start)).not.toThrow();
    }
  );

  // NOTE: A start in or after the hour of a gap: the wall clocks of its hour before it (02:15 and 02:20
  // for a start at 02:45:30 after Lord Howe's gap) move to instants at or after it, so they are
  // occurrences. `conflicts` agrees with `all()`, and with `contains`.
  it.each([
    [
      "after the gap",
      "Australia/Lord_Howe",
      "2024-10-06 02:45:30",
      { frequency: "hourly", byMinute: [15, 20, 40], count: 61 },
    ],
    [
      "in a gap of 45 minutes, interval 3",
      "Pacific/Chatham",
      "2024-09-29 02:52:00",
      { frequency: "hourly", interval: 3, byMinute: [25], count: 37 },
    ],
    [
      "after a gap of 45 minutes",
      "Pacific/Chatham",
      "2024-09-29 03:58:00",
      { frequency: "hourly", interval: 2, byMinute: [15, 20, 30, 45], count: 39 },
    ],
  ] as const)(
    "should find the occurrences a gap moves to a start in its hour (%s, %s)",
    (_, zone, start, parts) => {
      const options = { maximumOccurrences: 20000, ...parts } as core.RecurrenceOptions;
      const first = yuga.tz(start, zone);
      const rule = yuga.recurrence(options, first);
      const list = rule.all().map(Number);
      const after = yuga
        .recurrence({ ...options, count: parts.count + 1 }, first)
        .all()
        .map(Number)[list.length]!;

      for (const [epoch, wanted] of [
        ...list.map((at) => [at, true] as const),
        [after, false],
      ] as const) {
        expect(rule.conflicts(instant(epoch)).conflict).toBe(wanted);
        expect(rule.contains(yuga.tz(epoch, "UTC"))).toBe(wanted);
      }

      expect(() => checkEnd(options, first)).not.toThrow();
    }
  );

  it.each([
    ["Europe/Paris", "2024-03-29 00:00", { frequency: "hourly" }],
    ["Europe/Paris", "2024-03-29 00:30", { frequency: "hourly", interval: 2 }],
    ["Europe/Paris", "2024-03-29 01:10", { frequency: "minutely", interval: 37 }],
    ["Europe/Paris", "2024-02-10 02:30", { frequency: "daily" }],
    ["America/New_York", "2024-11-01 00:00", { frequency: "hourly", interval: 3 }],
    ["America/New_York", "2024-03-07 02:30", { frequency: "daily" }],
    ["Australia/Lord_Howe", "2024-10-05 00:00", { frequency: "hourly", byHour: [1, 2, 3, 12] }],
    [
      "Europe/Paris",
      "2024-10-25 08:00",
      { frequency: "hourly", byDay: ["saturday", "sunday"], byHour: [0, 1, 2, 3, 4] },
    ],
  ] as const)(
    "should find the last occurrence of a rule counted up to a clock change (%s %s %j)",
    (zone, start, options) => {
      for (let count = 33; count <= 110; count++) {
        checkEnd({ ...options, count, maximumOccurrences: 5000 }, yuga.tz(start, zone));
      }
    },
    60000
  );

  it.each([
    [{ frequency: "yearly", byMonth: [3], byMonthDay: [1] }, 400],
    [{ frequency: "yearly", byMonth: [3], byDay: [{ weekday: "sunday", nth: 1 }] }, 400],
    [{ frequency: "yearly", byMonth: [2], byMonthDay: [29] }, 97],
    [{ frequency: "monthly", byMonthDay: [15] }, 4800],
    [{ frequency: "monthly", byDay: [{ weekday: "monday", nth: 2 }] }, 4800],
  ] as const)(
    "should find the last occurrence of a calendar rule counted over whole cycles of 400 years (%j)",
    (options, per) => {
      for (const count of [per - 1, per, per + 1, 2 * per - 1, 2 * per, 2 * per + 1]) {
        checkEnd(
          { ...options, count, maximumOccurrences: 20000 },
          yuga.tz("2024-01-01 09:00", "UTC")
        );
      }
    },
    60000
  );
  /* oxlint-enable vitest/no-conditional-expect */
});

describe("conflicts of windows that touch", () => {
  it.each([
    ["10:00", "PT1H", null],
    ["08:00", "PT1H", null],
    ["10:00", "PT0S", null],
    ["09:00", "PT0S", "09:00"],
    ["09:59", "PT1H", "09:59"],
    ["08:01", "PT1H", "09:00"],
    ["09:30", "PT10M", "09:30"],
    ["08:00", "PT3H", "09:00"],
  ])(
    "should find a window at %s of %s: the conflict at %s (the later start), none when they touch",
    (time, duration, wanted) => {
      // NOTE: A pair that is generated, one that is calculated, the same as the other.
      for (const count of [3, 60]) {
        const a = windowOf("09:00", "PT1H", count);
        const b = windowOf(time, <core.RecurrenceIsoDuration>duration, count);

        for (const [x, y] of [
          [a, b],
          [b, a],
        ]) {
          const result = x!.conflicts(y!);

          expect(result.decided).toBe(true);
          expect(result.conflict).toBe(wanted !== null);
          expect(result.at === null ? null : result.at.format("HH:mm")).toBe(wanted);
          // NOTE: The first day.
          expect(result.at === null ? "" : result.at.format("YYYY-MM-DD")).toBe(
            wanted ? "2024-01-01" : ""
          );
        }
      }
    }
  );
});

// NOTE: Rules without an end, whose first conflict is years away or that never conflict: the
// calendar repeats every 400 years (the months, the weeks), and a time zone's transitions after the
// rules change.
describe("conflicts of rules without an end that meet late or never", () => {
  it.each(
    ["UTC", "Europe/Paris", "Australia/Lord_Howe"].flatMap((zone) =>
      [
        [
          "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=15 @ 20240115T090000",
          "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=15 @ 20240215T090000",
          false,
        ],
        [
          "FREQ=MONTHLY;INTERVAL=5;BYMONTHDAY=15 @ 20240115T090000",
          "FREQ=MONTHLY;INTERVAL=7;BYMONTHDAY=15 @ 20240415T090000",
          true,
        ],
        [
          "FREQ=YEARLY;INTERVAL=3;BYMONTH=3;BYMONTHDAY=1 @ 20240301T090000",
          "FREQ=YEARLY;INTERVAL=4;BYMONTH=3;BYMONTHDAY=1 @ 20250301T090000",
          true,
        ],
        [
          "FREQ=YEARLY;INTERVAL=2;BYMONTH=3;BYMONTHDAY=1 @ 20240301T090000",
          "FREQ=YEARLY;INTERVAL=2;BYMONTH=3;BYMONTHDAY=1 @ 20250301T090000",
          false,
        ],
        [
          "FREQ=YEARLY;INTERVAL=4;BYMONTH=3;BYDAY=1SU @ 20240303T090000",
          "FREQ=YEARLY;BYMONTH=3;BYDAY=2SU @ 20240310T090000",
          false,
        ],
        [
          "FREQ=WEEKLY;INTERVAL=3;BYDAY=MO @ 20240101T090000",
          "FREQ=WEEKLY;INTERVAL=3;BYDAY=MO @ 20240108T090000",
          false,
        ],
        [
          "FREQ=WEEKLY;INTERVAL=4;BYDAY=MO @ 20240101T090000",
          "FREQ=WEEKLY;INTERVAL=6;BYDAY=MO @ 20240115T090000",
          true,
        ],
        [
          "FREQ=DAILY;INTERVAL=14 @ 20240101T090000",
          "FREQ=DAILY;INTERVAL=7 @ 20240102T090000",
          false,
        ],
        [
          "FREQ=DAILY;INTERVAL=14;BYDAY=MO,TU @ 20240101T090000",
          "FREQ=DAILY;INTERVAL=21;BYDAY=MO @ 20240115T090000",
          true,
        ],
        [
          "FREQ=MONTHLY;BYDAY=-1FR @ 20240126T090000",
          "FREQ=MONTHLY;BYDAY=4FR @ 20240126T090000",
          true,
        ],
        [
          "FREQ=YEARLY;BYYEARDAY=366 @ 20241231T090000",
          "FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=31 @ 20241231T090000",
          true,
        ],
        [
          "FREQ=YEARLY;BYYEARDAY=366 @ 20241231T090000",
          "FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=31;INTERVAL=3 @ 20231231T090000",
          true,
        ],
        [
          "FREQ=MONTHLY;BYMONTHDAY=29,30,31;BYMONTH=2 @ 20240229T090000",
          "FREQ=YEARLY;INTERVAL=3;BYMONTH=2;BYMONTHDAY=29 @ 20240229T090000",
          true,
        ],
      ].map(([a, b, conflict]) => [zone, a, b, conflict] as const)
    )
  )("should find the conflict of %s rules, %s and %s (%s)", (zone, a, b, conflict) => {
    const x = openRule(<string>a, zone);
    const y = openRule(<string>b, zone);

    for (const [first, second] of [
      [x, y],
      [y, x],
    ]) {
      const result = first!.conflicts(second!);

      expect(result.conflict).toBe(conflict);
    }
  });
});

describe("conflicts of rules of different factories", () => {
  const first = typedFactory(core.with(recurrence, recurrenceConflicts));
  const second = typedFactory(core.with(recurrence).with([recurrenceConflicts, <never>undefined]));

  it("keeps the dates of a rule in its factory when it conflicts with one of another", () => {
    const own = first.recurrence({
      frequency: "daily",
      start: second("2024-01-03T09:00Z", { utc: true }),
    });
    const other = second.recurrence({
      frequency: "weekly",
      byDay: ["monday"],
      start: first("2024-01-01T09:00Z", { utc: true }),
    });
    const result = own.conflicts(other);

    expect(result.at!.toISOString()).toBe("2024-01-08T09:00:00.000Z");
    expect(result.at!.constructor).toBe(first().constructor);
  });

  it("finds the pairs that conflict between rules of different factories", () => {
    const rules = [
      first.recurrence({ frequency: "daily", start: first("2024-01-03T09:00Z", { utc: true }) }),
      second.recurrence({
        frequency: "weekly",
        byDay: ["monday"],
        start: second("2024-01-01T09:00Z", { utc: true }),
      }),
      second.recurrence("not a rule"),
    ];
    const [pair] = first.recurrence.conflicts(rules);

    expect(pair!.at!.toISOString()).toBe("2024-01-08T09:00:00.000Z");
    expect(pair!.at!.constructor).toBe(first().constructor);
    expect(first.recurrence.conflicts(rules).length).toBeGreaterThanOrEqual(1);
    expect(rules[0]!.conflicts(rules[2]!).conflict).toBe(false);
  });
});

describe("conflicts of RSCALE rules", () => {
  const start = "DTSTART;TZID=UTC:20240321T090000\nRRULE:";

  it("should give conflicts on RSCALE rules what all() gives", () => {
    const a = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=MONTHLY;BYMONTHDAY=1;SKIP=FORWARD`);
    const b = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=1,15`);
    const result = a.conflicts(b);
    const first = a.between("2024-01-01", "2030-01-01").find((date) => b.contains(date));

    expect(result.method).toBe("generated");
    expect(result.conflict).toBe(!!first);
    expect(result.at?.$e).toBe(first?.$e);
    expect(a.conflicts(yuga.recurrence(`${start}FREQ=DAILY;COUNT=3`)).decided).toBe(true);

    // NOTE: A limit that is hit leaves the result undecided.
    const never = yuga.recurrence(
      `${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=31`,
      undefined,
      undefined
    );
    const capped = never.with({ maximumIterations: 20 });

    expect(
      asValid(capped).conflicts(
        asValid(yuga.recurrence(`${start}FREQ=DAILY`).with({ maximumIterations: 20 }))
      ).decided
    ).toBe(false);
  });
});

describe("the recurrence-conflicts addon", () => {
  const start = yuga.tz("2024-01-01 00:00", "America/New_York");

  it("should install conflicts on the rules and on yuga.recurrence", () => {
    const rule = yuga.recurrence({ frequency: "daily" }, start);

    expect(rule.conflicts(rule)).toMatchObject({ conflict: true, decided: true });
    expect(yuga.recurrence.conflicts([rule, rule])).toHaveLength(1);
  });

  it("should add nothing to a factory without it", () => {
    const bare = typedFactory(core.with(recurrence));
    const rule = bare.recurrence({ frequency: "daily" }, "2024-01-01");

    expect("conflicts" in rule).toBe(false);
    expect("conflicts" in bare.recurrence).toBe(false);
  });

  it("should read a count past maximumOccurrences by the rule, not by its first 200,000 occurrences", () => {
    const rule = yuga.recurrence({ frequency: "secondly", count: 999999999 }, start);

    expect(rule.contains(start.add(1e6, "s"))).toBe(true);
  });
});

// NOTE: A window against a dense rule overlaps it at more differences of their steps than the
// congruence tries one by one.
const shift = (hours: number, zone = "UTC", options: Partial<core.RecurrenceOptions> = {}) =>
  zoneRule(zone, { frequency: "daily", duration: { hours }, ...options }, "2024-04-18T00:00:00");
const dense = (options: core.RecurrenceOptions, zone = "UTC", start = "2024-04-19T03:15:00") =>
  zoneRule(zone, options, start);
const answerOf = (result: Conflict) => ({
  conflict: result.conflict,
  decided: result.decided,
  at: result.at?.toISOString() ?? null,
});
const meetsAt = (time: string) => ({ conflict: true, decided: true, at: time });

// NOTE: The first conflict of windows of `hours` with instants, by every occurrence of both.
const bruteForce = (windows: Rule, hours: number, instants: Rule) => {
  const times = instants.all().map((time) => time.valueOf());
  const first = windows
    .all()
    .flatMap((start) =>
      times.filter((time) => time >= start.valueOf() && time < start.valueOf() + hours * 36e5)
    );

  return first.length
    ? meetsAt(new Date(Math.min(...first)).toISOString())
    : { conflict: false, decided: true, at: null };
};

describe("conflicts of long windows against dense rules", () => {
  it.each([
    [
      "1 hour, minutely",
      shift(1),
      dense({ frequency: "minutely" }, "UTC", "2024-04-19T00:15:00"),
      "2024-04-19T00:15:00.000Z",
    ],
    ["5 hours, minutely", shift(5), dense({ frequency: "minutely" }), "2024-04-19T03:15:00.000Z"],
    ["8 hours, minutely", shift(8), dense({ frequency: "minutely" }), "2024-04-19T03:15:00.000Z"],
    ["8 hours, secondly", shift(8), dense({ frequency: "secondly" }), "2024-04-19T03:15:00.000Z"],
    [
      "24 hours, every 5 minutes",
      shift(24),
      dense({ frequency: "minutely", interval: 5 }),
      "2024-04-19T03:15:00.000Z",
    ],
    [
      "8 hours, minutely windows of 30 minutes",
      shift(8),
      dense({ frequency: "minutely", duration: { minutes: 30 } }),
      "2024-04-19T03:15:00.000Z",
    ],
    [
      "8 hours until May, minutely until May",
      shift(8, "UTC", { until: "2024-05-01" }),
      dense({ frequency: "minutely", until: "2024-05-01" }),
      "2024-04-19T03:15:00.000Z",
    ],
    [
      "8 hours, minutely without the first shared moment",
      shift(8),
      dense({ frequency: "minutely", exclude: [yuga.tz("2024-04-19T03:15:00", "UTC")] }),
      "2024-04-19T03:16:00.000Z",
    ],
    [
      "8 hours in Paris, minutely in New York",
      shift(8, "Europe/Paris"),
      dense({ frequency: "minutely" }, "America/New_York", "2024-04-19T00:00:00"),
      "2024-04-19T04:00:00.000Z",
    ],
    [
      "8 hours in Paris, minutely at the autumn clock change",
      shift(8, "Europe/Paris"),
      dense({ frequency: "minutely" }, "Europe/Paris", "2024-10-27T02:30:00"),
      "2024-10-27T00:30:00.000Z",
    ],
  ])("should find the first shared moment, %s, in both orders", (_name, a, b, at) => {
    expect(answerOf(a.conflicts(b))).toEqual(meetsAt(at));
    expect(answerOf(b.conflicts(a))).toEqual(meetsAt(at));
  });

  it("should list the pair in the static form", () => {
    const a = shift(8);
    const b = dense({ frequency: "minutely" });

    expect(yuga.recurrence.conflicts([a, b]).map(answerOf)).toEqual([
      meetsAt("2024-04-19T03:15:00.000Z"),
    ]);
  });

  it.each([
    ["a count", { count: 2 }],
    ["an until", { until: "2024-04-19T00:00:00Z" }],
  ])("should decide no conflict for windows ended by %s before the other starts", (_name, end) => {
    const a = shift(8, "UTC", end);
    const b = dense({ frequency: "minutely" }, "UTC", "2024-04-19T08:00:00");

    expect(answerOf(a.conflicts(b))).toEqual({ conflict: false, decided: true, at: null });
    expect(answerOf(b.conflicts(a))).toEqual({ conflict: false, decided: true, at: null });
  });

  it("should find the pair after an excluded one of long windows, read step by step", () => {
    const a = shift(24 * 200);
    const b = dense({ frequency: "secondly", exclude: [yuga.tz("2024-04-19T03:15:00", "UTC")] });

    expect(answerOf(a.conflicts(b))).toEqual(meetsAt("2024-04-19T03:15:01.000Z"));
    expect(answerOf(b.conflicts(a))).toEqual(meetsAt("2024-04-19T03:15:01.000Z"));
  });

  it("should find the first shared moment that every occurrence gives", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("UTC", "Europe/Paris", "Australia/Lord_Howe"),
        fc.constantFrom("2024-03-30T00:00:00", "2024-04-06T12:00:00", "2024-10-26T20:00:00"),
        fc.integer({ min: 5, max: 20 }),
        fc.constantFrom<[core.RecurrenceOptions["frequency"], number]>(
          ["minutely", 1],
          ["minutely", 5],
          ["secondly", 37]
        ),
        fc.integer({ min: -1500, max: 3000 }),
        (zone, start, hours, [frequency, interval], minutes) => {
          // NOTE: `until`, not `count`: a counted rule is walked, never tried by differences.
          const begin = yuga.tz(start, zone);
          const a = yuga.recurrence(
            { frequency: "daily", duration: { hours }, until: begin.add(2, "day") },
            begin
          );
          const first = asValid(asValid(begin.add(minutes, "minute")));
          const length = frequency === "secondly" ? 7200 : 200 * interval * 60;
          const late = yuga.recurrence(
            { frequency, interval, until: asValid(first.add(length, "second")) },
            first
          );

          expect(answerOf(a.conflicts(late))).toEqual(bruteForce(a, hours, late));
          expect(answerOf(late.conflicts(a))).toEqual(bruteForce(a, hours, late));
        }
      ),
      { numRuns: 30 }
    );
  }, 60000);
});

// NOTE: In a time zone with clock changes, windows of months put the whole search of endless rules
// next to a change, where their occurrences are read: only up to the first pair.
const inZone = (zone: string, options: core.RecurrenceOptions, time = "2024-01-01T09:00:00") =>
  yuga.recurrence(options, yuga.tz(time, zone));
const months = (zone: string, days: number, options: Partial<core.RecurrenceOptions> = {}) =>
  inZone(zone, { frequency: "yearly", duration: { days }, ...options });

describe("conflicts of windows of months in time zones with clock changes", () => {
  it.each(
    ["Europe/Paris", "Asia/Jerusalem"].flatMap((zone) =>
      (
        [
          ["secondly", 90],
          ["secondly", 300],
          ["minutely", 120],
          ["minutely", 300],
          ["hourly", 120],
          ["hourly", 300],
        ] as const
      ).map(([frequency, days]) => [frequency, days, zone] as const)
    )
  )("should find the start, %s against %d days in %s", (frequency, days, zone) => {
    const a = inZone(zone, { frequency });
    const b = months(zone, days);
    const at = yuga.tz("2024-01-01T09:00:00", zone).toISOString();

    expect(answerOf(a.conflicts(b))).toEqual(meetsAt(at));
    expect(answerOf(b.conflicts(a))).toEqual(meetsAt(at));
  });

  it("should find the pair after an excluded one", () => {
    const start = yuga.tz("2024-01-01T09:00:00", "Europe/Paris");
    const a = inZone("Europe/Paris", { frequency: "secondly", exclude: [start] });
    const b = months("Europe/Paris", 300);

    expect(answerOf(a.conflicts(b))).toEqual(meetsAt("2024-01-01T08:00:01.000Z"));
    expect(answerOf(b.conflicts(a))).toEqual(meetsAt("2024-01-01T08:00:01.000Z"));
  });

  it("should find the window of an extra date against a dense rule", () => {
    const a = months("Europe/Paris", 300, {
      dates: [yuga.tz("2023-06-01T09:00:00", "Europe/Paris")],
    });
    const b = inZone("Europe/Paris", { frequency: "secondly" }, "2023-07-01T00:00:00");

    expect(answerOf(a.conflicts(b))).toEqual(meetsAt("2023-06-30T22:00:00.000Z"));
    expect(answerOf(b.conflicts(a))).toEqual(meetsAt("2023-06-30T22:00:00.000Z"));
  });

  // NOTE: Every December only: the windows of the spring have none of them.
  it.each([
    ["a window", {}],
    ["an extra date", { dates: [yuga.tz("2025-01-01T09:00:00", "Europe/Paris")] }],
  ])("should decide no conflict for %s with no moment of the other in it", (_name, options) => {
    const a = months("Europe/Paris", 150, options);
    const b = inZone("Europe/Paris", { frequency: "secondly", byMonth: [12] });

    expect(answerOf(a.conflicts(b))).toEqual({ conflict: false, decided: true, at: null });
    expect(answerOf(b.conflicts(a))).toEqual({ conflict: false, decided: true, at: null });
  });

  // NOTE: A window of a day every minute of January and February, against every December second:
  // too many windows to look up one by one.
  it("should give up soon on many windows with no pair", () => {
    const a = inZone("Europe/Paris", {
      frequency: "minutely",
      byMonth: [1, 2],
      duration: { days: 1 },
    });
    const b = inZone("Europe/Paris", { frequency: "secondly", byMonth: [12] });

    expect(answerOf(a.conflicts(b))).toEqual({ conflict: false, decided: false, at: null });
    expect(answerOf(b.conflicts(a))).toEqual({ conflict: false, decided: false, at: null });
  });

  it.each([
    [
      "monthly windows of 10 days",
      { frequency: "monthly", duration: { days: 10 } },
      6,
      "2024-06-01T09:00:00",
    ],
    [
      "daily windows of 2 days",
      { frequency: "daily", duration: { days: 2 } },
      4,
      "2024-04-01T00:00:00",
    ],
  ] as const)(
    "should pass the %s before the first month of a dense rule",
    (_name, options, month, first) => {
      const a = inZone("Europe/Paris", options);
      const b = inZone("Europe/Paris", { frequency: "secondly", byMonth: [month] });
      const at = yuga.tz(first, "Europe/Paris").toISOString();

      expect(answerOf(a.conflicts(b))).toEqual(meetsAt(at));
      expect(answerOf(b.conflicts(a))).toEqual(meetsAt(at));
    }
  );

  // NOTE: Every December, and one day of 2000: no moment of it is calculated, so the windows of a
  // year are read through, too many for a low cap.
  it("should give up on reads that pass the cap before a pair", () => {
    const a = months("Europe/Paris", 150);
    const b = inZone("Europe/Paris", {
      frequency: "secondly",
      byMonth: [12],
      dates: [yuga.tz("2000-06-01T09:00:00", "Europe/Paris")],
    });

    hooks.cap = 3000;

    expect(answerOf(a.conflicts(b))).toEqual({ conflict: false, decided: false, at: null });
    expect(answerOf(b.conflicts(a))).toEqual({ conflict: false, decided: false, at: null });
  });

  // NOTE: Ended before the other starts, too many windows to look up one by one: read whole.
  it("should decide no conflict for a rule that ends before windows of months start", () => {
    const a = inZone(
      "America/New_York",
      { frequency: "minutely", duration: { days: 72 } },
      "2024-04-06T00:45:00"
    );
    const b = inZone(
      "Asia/Kathmandu",
      { frequency: "minutely", count: 104 },
      "2024-04-06T03:22:00"
    );

    expect(answerOf(a.conflicts(b))).toEqual({ conflict: false, decided: true, at: null });
    expect(answerOf(b.conflicts(a))).toEqual({ conflict: false, decided: true, at: null });
  });
});

const weeklyInParis = (time: string, hours: number) =>
  yuga.recurrence({
    start: yuga.tz(time, "Europe/Paris"),
    frequency: "weekly",
    duration: { hours },
  });
const dailyFromApril = (zone: string, time: string, minutes: number) =>
  yuga.recurrence({
    start: yuga.tz(`2024-04-18 ${time}`, zone),
    frequency: "daily",
    duration: { minutes },
  });

describe("conflicts of rules without an end near clock changes", () => {
  it.each([
    // NOTE: A skipped wall clock is moved on by the shift.
    ["Europe/Paris", "02:30", "Europe/Paris", "03:30", "2025-03-30T01:30:00.000Z"],
    ["America/New_York", "02:30", "America/New_York", "03:30", "2025-03-09T07:30:00.000Z"],
    ["Australia/Lord_Howe", "02:15", "Australia/Lord_Howe", "02:45", "2024-10-05T15:45:00.000Z"],
    // NOTE: Paris changes its clocks a week before New York in autumn, the offsets are an hour closer.
    ["Europe/Paris", "15:00", "America/New_York", "10:00", "2024-10-27T14:00:00.000Z"],
  ])("finds that %s at %s meets %s at %s around a clock change", (zone, time, other, at, first) => {
    const result = dailyFromApril(zone, time, 10).conflicts(dailyFromApril(other, at, 10));

    expect([result.conflict, result.decided, result.at?.toISOString()]).toStrictEqual([
      true,
      true,
      first,
    ]);
  });

  it.each([
    ["Europe/Paris", "09:00", "Europe/Paris", "11:00", 60],
    ["Europe/Paris", "02:30", "Europe/Paris", "04:30", 30],
    ["America/New_York", "01:00", "America/New_York", "03:00", 60],
    ["Australia/Lord_Howe", "02:15", "Australia/Lord_Howe", "03:15", 15],
    ["Pacific/Chatham", "02:50", "Pacific/Chatham", "05:00", 30],
    ["Europe/Paris", "09:00", "America/New_York", "11:00", 60],
  ])("finds that %s at %s never meets %s at %s", (zone, time, other, at, minutes) => {
    expect(
      dailyFromApril(zone, time, minutes).conflicts(dailyFromApril(other, at, minutes))
    ).toStrictEqual({
      conflict: false,
      decided: true,
      at: null,
      method: "calculated",
    });
  });

  it("finds a window of 24 hours that meets the next day only when an hour is skipped", () => {
    const result = weeklyInParis("2024-04-20 09:00", 24).conflicts(
      weeklyInParis("2024-04-21 09:00", 1)
    );

    expect([result.conflict, result.at?.toISOString()]).toStrictEqual([
      true,
      "2025-03-30T07:00:00.000Z",
    ]);
  });
});

// NOTE: The windows of the occurrences, compared pair by pair.
// NOTE: A date rule is read in the zone of the other rule, the same days.
const windowsOfRule = (rule: Rule, zone: string | null) =>
  rule.all().map((given) => {
    const text = rule.duration(given);
    // NOTE: Two date rules compare their dates, as UTC ones do.
    const date = rule.options.allDay ? yuga.tz(String(given), zone ?? "UTC") : given;
    const own = text === null ? null : yuga.duration(String(text));
    const allDay = rule.options.allDay;
    const end = own
      ? asValid(asValid(date.add(own)))
      : allDay
        ? date.add(1, "day").startOf("day")
        : date;

    return [date.valueOf(), end.valueOf()] as const;
  });
const hourAt = (time: string, overrides: core.RecurrenceOptions["overrides"] = []) =>
  makeRule({ frequency: "daily", duration: "PT1H", overrides }, `2024-05-15 ${time}`);
const firstAt = (a: Rule, b: Rule) =>
  bothPaths(a, b).map(({ at: found }) => found?.format("MM-DD HH:mm") ?? null);

const firstOf = (a: Rule, b: Rule) => {
  let first = Infinity;

  for (const [x, endX] of windowsOfRule(a, b.timeZoneId)) {
    for (const [y, endY] of windowsOfRule(b, a.timeZoneId)) {
      if ((x < endY && y < endX) || x === y) first = Math.min(first, Math.max(x, y));
    }
  }

  return first;
};

describe("conflicts of rules with overrides", () => {
  const rules = fc.record({
    zone: fc.constantFrom("UTC", "America/New_York", "Australia/Lord_Howe", "Europe/Paris"),
    allDay: fc.boolean(),
    calendar: fc.constantFrom(undefined, "hebrew"),
    every: fc.integer({ min: 1, max: 3 }),
    hour: fc.integer({ min: 8, max: 12 }),
    day: fc.integer({ min: 0, max: 6 }),
    duration: fc.constantFrom(undefined, "PT1H" as const, "PT3H" as const),
    changes: fc.array(
      fc.record({
        at: fc.nat(30),
        by: fc.integer({ min: -30, max: 30 }),
        length: fc.option(fc.integer({ min: 0, max: 100 })),
      }),
      { maxLength: 6 }
    ),
  });
  type Options = Parameters<Parameters<typeof rules.map>[0]>[0];

  const built = (
    { allDay, calendar, every, hour, day, duration, changes }: Options,
    zone: string,
    count: number | null
  ) => {
    const start = asValid(
      asValid(asValid(yuga.tz("2024-03-01", zone).add(day, "day"))).set("hour", allDay ? 0 : hour)
    );
    const options = {
      frequency: "daily" as const,
      interval: every,
      allDay,
      calendar,
      count,
      duration: allDay ? undefined : duration,
    };
    const dates = makeRule(options, start).all(31);
    const overrides = new Map(
      changes.map(({ at, by, length }) => {
        const date = dates[at % dates.length]!;

        return [
          String(date),
          {
            date,
            start: asValid(asValid(date.add(by, allDay ? "day" : "hour"))),
            duration: length === null ? undefined : { hours: allDay ? length * 24 : length },
          },
        ];
      })
    );

    return makeRule({ ...options, overrides: [...overrides.values()] }, start);
  };

  test.prop([rules, rules], { numRuns: 80 })(
    "should find what comparing the windows finds",
    (a, b) => {
      const [x, y] = [built(a, a.zone, 40), built(b, b.zone, 40)];
      const first = firstOf(x, y);

      for (const result of bothPaths(x, y)) {
        expect(result.decided).toBe(true);
        expect(result.conflict).toBe(first < Infinity);
        // NOTE: Of two date rules `at` is a date, the windows above are in UTC.
        const at = result.at?.valueOf();
        expect(
          at === undefined ? Infinity : typeof at === "number" ? at : yuga.utc(String(at)).valueOf()
        ).toBe(first);
      }
    }
  );

  test.prop([rules, rules], { numRuns: 60 })(
    "should calculate endless rules as it generates them",
    (a, b) => {
      const [x, y] = [built(a, a.zone, null), built(b, a.zone, null)];
      const calculated = x.conflicts(y);

      hooks.force = true;

      const generated = x.conflicts(y);

      hooks.force = false;

      if (generated.conflict) {
        expect(calculated).toMatchObject({ conflict: true, decided: true });
        expect(String(calculated.at)).toBe(String(generated.at));
      } else expect(calculated.conflict).toBe(false);
    },
    import.meta.env["MUTATION"] ? 120_000 : 30_000
  );

  it("should use an occurrence's own length, longer and shorter", () => {
    // NOTE: A long one reaches the other rule, days later too.
    expect(
      firstAt(hourAt("09:00", [{ date: "2024-05-20 09:00", duration: "PT2H" }]), hourAt("10:00"))
    ).toEqual(["05-20 10:00", "05-20 10:00"]);
    expect(
      firstAt(hourAt("09:00", [{ date: "2024-05-20 09:00", duration: "P3D" }]), hourAt("12:00"))
    ).toEqual(["05-20 12:00", "05-20 12:00"]);
    // NOTE: Every shared window but the later ones is too short.
    expect(
      firstAt(
        hourAt("09:00", [
          { date: "2024-05-15 09:00", duration: "PT15M" },
          { date: "2024-05-16 09:00", duration: "PT30M" },
        ]),
        hourAt("09:45")
      )
    ).toEqual(["05-17 09:45", "05-17 09:45"]);
  });

  it("should not take quadratic time for thousands of overrides", () => {
    const pair = (size: number) => {
      const start = yuga.utc("2024-01-01 09:00");
      const overrides = Array.from({ length: size }, (_, at) => ({
        date: asValid(asValid(start.add(at, "day"))),
        duration: "PT10M" as const,
      }));

      return () => {
        makeRule({ frequency: "daily", duration: "PT1H", overrides }, start).conflicts(
          makeRule({ frequency: "daily", duration: "PT1H" }, start.add(30, "minute"))
        );
      };
    };

    expect(
      makeRule(
        {
          frequency: "daily",
          duration: "PT1H",
          overrides: [{ date: "2024-05-15 09:00", duration: "PT10M" }],
        },
        "2024-05-15 09:00"
      ).conflicts(makeRule({ frequency: "daily", duration: "PT1H" }, "2024-05-15 09:30"))
    ).toMatchObject({ conflict: true, decided: true });
    // NOTE: Ten times as many are about ten times as slow, a hundred times when quadratic.
    checkRatio(pair(10_000), pair(1000), 30);
  });
});

describe("conflicts of a date rule with overrides, read in the other rule's zone", () => {
  it.each(["Pacific/Kiritimati", "Etc/GMT+12", "Pacific/Apia"])(
    "should reach the moved day and its own length in %s",
    (zone) => {
      const days = asValid(
        yuga.recurrence(
          {
            frequency: "weekly",
            count: 3,
            overrides: [{ date: "2024-05-08", start: "2024-05-10", duration: { days: 2 } }],
          },
          yuga.plainDate("2024-05-01")
        )
      );
      const timed = (start: string) =>
        yuga.recurrence({ frequency: "daily", count: 1, duration: "PT1H" }, yuga.tz(start, zone));

      for (const [start, conflict] of [
        ["2024-05-08 12:00", false],
        ["2024-05-10 00:00", true],
        ["2024-05-11 23:00", true],
        ["2024-05-12 00:00", false],
        ["2024-05-15 12:00", true],
      ] as const) {
        const other = timed(start);

        expect([start, days.conflicts(other).conflict]).toEqual([start, conflict]);
        expect([start, other.conflicts(days).conflict]).toEqual([start, conflict]);
        expect([start, days.conflicts([other])[0]!.conflict]).toEqual([start, conflict]);
      }

      expect(yuga.recurrence.conflicts([days, timed("2024-05-11 23:00")])).toHaveLength(1);
    }
  );
});

const nine = () =>
  makeRule(
    { frequency: "daily", count: 3, duration: "PT1H" },
    <core.Parsable>(<object>yuga.plainDateTime("2024-03-01T09:00"))
  );

const zonedAt = (time: string, zone = "Europe/Paris") =>
  makeRule({ frequency: "daily", count: 3, duration: "PT1H" }, yuga.tz(`2024-03-01 ${time}`, zone));

describe("a rule of date-times against a zoned rule", () => {
  it.each(["Europe/Paris", "Pacific/Kiritimati", "Pacific/Pago_Pago"])(
    "keeps its hours in %s, in every overload and both orders",
    (zone) => {
      for (const [time, meets] of [
        ["09:00", true],
        ["00:30", false],
      ] as const) {
        const [a, b] = [nine(), zonedAt(time, zone)];
        const results = [
          ...bothPaths(a, b),
          ...bothPaths(b, a),
          a.conflicts([b])[0]!,
          b.conflicts([a])[0]!,
        ];

        expect(results.map((result) => result.conflict)).toEqual(results.map(() => meets));
        expect(yuga.recurrence.conflicts([a, b]).length).toBe(+meets);
        expect(yuga.recurrence.conflicts([b, a]).length).toBe(+meets);
      }
    }
  );

  it("keeps its clock when the zone skips its start", () => {
    // NOTE: 02:30 doesn't exist in Paris on March 31, the later days are at 02:30.
    const floating = makeRule(
      { frequency: "daily", count: 3, duration: "PT15M" },
      <core.Parsable>(<object>yuga.plainDateTime("2024-03-31T02:30"))
    );
    const at = (time: string) =>
      makeRule(
        { frequency: "daily", count: 1, duration: "PT15M" },
        yuga.tz(`2024-04-01 ${time}`, "Europe/Paris")
      );

    expect(bothPaths(floating, at("02:30")).map((result) => result.conflict)).toEqual([true, true]);
    expect(bothPaths(floating, at("03:30")).map((result) => result.conflict)).toEqual([
      false,
      false,
    ]);
  });

  test.prop(
    [
      fc.constantFrom("Europe/Paris", "America/New_York", "Pacific/Kiritimati"),
      // NOTE: Days around the clock changes, hours no zone here skips.
      fc.array(
        fc.record({
          day: fc.integer({ min: 27, max: 31 }),
          hour: fc.integer({ min: 4, max: 23 }),
          minutes: fc.constantFrom(30, 60, 1500),
          moved: fc.option(fc.integer({ min: -30, max: 30 })),
          zoned: fc.boolean(),
        }),
        { minLength: 2, maxLength: 2 }
      ),
    ],
    { numRuns: 60 }
  )("finds what comparing every pair of windows finds", (zone, given) => {
    const rules = given.map(({ day, hour, minutes, moved, zoned }) => {
      const clock = `2024-03-${day}T${String(hour).padStart(2, "0")}:00`;
      const start = <core.Parsable>(
        (<object>(zoned ? yuga.tz(clock, zone) : yuga.plainDateTime(clock)))
      );
      const rule = makeRule({ frequency: "daily", count: 4, duration: `PT${minutes}M` }, start);
      const date = asValid(yuga.plainDateTime(String(rule.all()[1]).slice(0, 19)));

      return moved === null ? rule : <Rule>rule.with({
            overrides: [
              {
                date: String(date),
                start: String(date.add(moved, "hour")),
                duration: "PT2H",
              },
            ],
          });
    });
    const windows = rules.map((rule) =>
      rule.all().map((date) => {
        const start = Temporal.PlainDateTime.from(String(date).slice(0, 19)).toZonedDateTime(zone);
        const end = start.add(Temporal.Duration.from(String(rule.duration(date))));

        return [start.epochMilliseconds, end.epochMilliseconds] as const;
      })
    );
    const overlap = windows[0]!.some(([from, to]) =>
      windows[1]!.some(([start, end]) => from < end && start < to)
    );
    const [a, b] = <[Rule, Rule]>rules;

    // NOTE: Two rules without a zone compare their clocks, not those of a zone.
    if (given.some(({ zoned }) => zoned)) {
      expect([...bothPaths(a, b), ...bothPaths(b, a)].map((result) => result.conflict)).toEqual(
        Array.from({ length: 4 }, () => overlap)
      );
    }
  });
});

describe("until of a rule without a zone, at a clock the other rule's zone skips", () => {
  const rule = (options: object) =>
    yuga.recurrence({
      byMinute: [5, 20],
      until: "2024-03-10T02:30",
      duration: "PT5M",
      start: yuga.plainDateTime("2024-03-10T02:20"),
      ...(<{ frequency: "hourly" }>options),
    });
  const at = (wall: string) =>
    yuga.recurrence(
      { frequency: "daily", count: 1, duration: "PT5M" },
      yuga.tz(wall, "America/New_York")
    );

  it("should compare until with the rule's own clock", () => {
    for (const options of [{ frequency: "hourly" }, { frequency: "daily", byHour: [2, 3] }]) {
      const own = rule(options);

      expect(at("2024-03-10 03:05").conflicts(own).conflict).toBe(false);
      expect(own.conflicts(at("2024-03-10 03:05")).conflict).toBe(false);
      // NOTE: 02:20 is skipped there, it is at 03:20.
      expect(at("2024-03-10 03:20").conflicts(own).conflict).toBe(true);
      expect(own.conflicts(at("2024-03-10 03:20")).conflict).toBe(true);
    }
  });

  it("should keep until in a repeated hour and outside a gap", () => {
    for (const [day, hour] of [
      ["2024-11-03", "01"],
      ["2024-05-14", "09"],
    ]) {
      const own = yuga.recurrence({
        frequency: "hourly",
        byMinute: [5, 20, 35],
        until: `${day}T${hour}:20`,
        duration: "PT5M",
        start: yuga.plainDateTime(`${day}T${hour}:05`),
      });

      for (const [minute, hit] of [
        ["20", true],
        ["35", false],
      ] as const) {
        const other = at(`${day} ${hour}:${minute}`);

        expect(other.conflicts(own).conflict).toBe(hit);
        expect(own.conflicts(other).conflict).toBe(hit);
      }
    }
  });
});
