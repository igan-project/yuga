import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
// cspell:ignore BYEASTER VEVENT VTODO VALARM valarm nrrule lundi Dezember Dienstag Monate dimanche jeudi vendredi février juillet août avril décembre novembre octobre septembre mois semaine semaines chaque tous toutes fois partir jusqu totext مارس شهران ديسمبر الثلاثاء März مايو juin dans WEEKNO SETPOS
import { chronology } from "@/addons/chronology/index.js";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
} from "@/addons/custom-chronology/index.js";
import { yuga as core } from "@/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { duration as durations } from "@/addons/duration/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { interval as intervalAddon } from "@/addons/interval/index.js";
import { fc, test } from "@fast-check/vitest";
import { toText } from "rrule-temporal/totext";
import { RRuleTemporal } from "rrule-temporal";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRatio, inspect, stubSystemZone } from "./helpers.js";

declare global {
  interface ImportMeta {
    // NOTE: Vitest's `env` (`MUTATION` is set by `vitest.mutation.config.ts`), the tests have no Vite
    // types.
    readonly env: Record<string, string | undefined>;
  }
}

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

let reads = 0;

const yuga = core.with(recurrence, durations, chronology, inputs, get, zoneNames).with([
  customChronology,
  {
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
      // NOTE: The same, counting its reads.
      "flat-late-counted": {
        ...flat(12, 30, (year) => (year > 70 ? NaN : 30)),
        daysInMonth: (year, month) => {
          reads++;

          return flat(12, 30, (y) => (y > 70 ? NaN : 30)).daysInMonth(year, month);
        },
      },
    },
  },
]);

// NOTE: The types of this factory's rules, the plain ones are another factory's.
type Rule = ReturnType<typeof yuga.recurrence>;
type Pair = ReturnType<typeof yuga.recurrence.conflicts>[number];
type Conflict = Omit<Pair, "a" | "b">;

const paris = (input: string) => yuga.tz(input, "Europe/Paris");
const iso = (list: readonly core.Yuga<"format">[]) =>
  list.map((date) => date.format("YYYY-MM-DDTHH:mm:ssZ"));
// NOTE: A copy with the same date parts.
const copy = (rule: Rule) => rule.with({ interval: 2 });
const local = (list: readonly core.Yuga<"format">[]) =>
  list.map((date) => date.format("YYYY-MM-DD HH:mm"));

/**
 * The work of a query on `rule`, counted rather than timed (a timed ratio of two different
 * workloads differs by engine). It counts the steps of the expansion and of the search back (each
 * reads the rule's `until` or `maximumIterations`), the reads of a month's length (`matches` reads
 * two per day it doesn't rule out by `byMonth`), and the wall clocks converted to epochs
 * (`yuga.$`). Past `budget`, the next one throws, so a query past its caps ends there rather than
 * at the end of the range of dates.
 */
const workOf = (rule: Rule, query: (rule: Rule) => unknown, budget = Infinity): number => {
  const { daysInMonth, fromWall } = yuga.$;
  const compiled = (<{ $r?: Record<string, unknown> }>(<unknown>rule)).$r;
  const over = new Error("over budget");
  let work = 0;
  const count = () => {
    if (++work > budget) throw over;
  };

  const months = vi.spyOn(yuga.$, "daysInMonth").mockImplementation((...values) => {
    count();
    return daysInMonth(...values);
  });
  const walls = vi.spyOn(yuga.$, "fromWall").mockImplementation((...values) => {
    count();
    return fromWall(...values);
  });

  // NOTE: An invalid rule has none.
  const saved = compiled
    ? (["until", "maximumIterations"] as const).map((key) => [key, compiled[key]] as const)
    : [];

  for (const [key, value] of saved) {
    Object.defineProperty(compiled, key, {
      get: () => {
        count();
        return value;
      },
    });
  }

  try {
    query(rule);
  } catch (error) {
    if (error !== over) throw error;
  } finally {
    months.mockRestore();
    walls.mockRestore();

    for (const [key, value] of saved) {
      Object.defineProperty(compiled, key, { value, writable: true });
    }
  }

  return work;
};

const untilRule = (until: string) =>
  `DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=DAILY;UNTIL=${until}`;

const until = (start: core.Yuga) =>
  yuga
    .recurrence({ frequency: "daily", until: start.add(2, "day") }, start)
    .toString()
    .split("\n")[1];

const ny = (start: string, options: Partial<core.RecurrenceOptions>) =>
  yuga.recurrence({ frequency: "daily", ...options }, yuga.tz(start, "America/New_York"));

const weeks = (weekStart: core.RecurrenceWeekday) =>
  yuga
    .recurrence(
      { frequency: "yearly", byWeekNumber: [1, -1], byDay: "monday", weekStart, count: 4 },
      yuga.utc("2024-01-01")
    )
    .all()
    .map((date) => date.format("YYYY-MM-DD"));

const nth = (options: Partial<core.RecurrenceOptions>) =>
  yuga
    .recurrence({ frequency: "yearly", count: 2, ...options }, yuga.utc("2024-01-01"))
    .all()
    .map((date) => date.format("YYYY-MM-DD"));

const allDay = (text: string, count = 4) =>
  yuga
    .recurrence(text)
    .all(count)
    .map((date) => date.format("YYYY-MM-DD HH:mm"));

const yearly = (start: string, rule: string) =>
  yuga
    .recurrence(`DTSTART:${start}\nRRULE:FREQ=YEARLY;${rule};COUNT=3`)
    .all()
    .map((date) => date.format("YYYY-MM-DD"));

const dailyIn = (start: string, zone: string, options: Partial<core.RecurrenceOptions> = {}) =>
  iso(yuga.recurrence({ frequency: "daily", count: 3, ...options }, yuga.tz(start, zone)).all());

/**
 * An invalid rule, the same as an invalid date: no occurrences, and the rules from it invalid too.
 */
const expectInvalid = (rule: Rule) => {
  expect(rule.isValid()).toBe(false);
  expect(yuga.isRecurrence(rule)).toBe(true);
  expect(rule.toString()).toBe("Invalid Recurrence");
  expect(rule.toJSON()).toBeNull();
  expect(JSON.stringify({ rule })).toBe('{"rule":null}');
  expect([...rule]).toEqual([]);
  expect(rule.all()).toEqual([]);
  expect(rule.all(5)).toEqual([]);
  expect(rule.between("2000-01-01", "2100-01-01", true)).toEqual([]);
  expect(rule.iterate("2024-01-01").toArray()).toEqual([]);
  expect(rule.next("2000-01-01")).toBeNull();
  expect(rule.previous("2100-01-01")).toBeNull();
  expect(rule.contains("2024-01-01")).toBe(false);
  expect(rule.count()).toBe(0);
  expect(rule.locale()).toBe(yuga.locale());
  expect(rule.locale("fr")).toBe(rule);
  expect(rule.tz("Europe/Paris")).toBe(rule);
  expect(rule.with({ frequency: "daily", start: "2024-01-01" }).isValid()).toBe(false);
};

describe("Creating", () => {
  it("should read options with a start", () => {
    const rule = yuga.recurrence(
      { frequency: "weekly", byDay: ["monday", "wednesday"], count: 4 },
      paris("2024-01-01 09:00")
    );

    expect(iso(rule.all())).toEqual([
      "2024-01-01T09:00:00+01:00",
      "2024-01-03T09:00:00+01:00",
      "2024-01-08T09:00:00+01:00",
      "2024-01-10T09:00:00+01:00",
    ]);
    expect(rule.options.start.tz()).toBe("Europe/Paris");
    expect(yuga.isRecurrence(rule)).toBe(true);
    expect(yuga.isRecurrence({})).toBe(false);
  });

  it("should read the start of the options, the argument wins", () => {
    const options = {
      frequency: "daily",
      count: 1,
      start: paris("2024-01-01 09:00"),
    } as const;

    expect(iso(yuga.recurrence(options).all())).toEqual(["2024-01-01T09:00:00+01:00"]);
    expect(iso(yuga.recurrence(options, paris("2024-02-01 10:00")).all())).toEqual([
      "2024-02-01T10:00:00+01:00",
    ]);
  });

  it("should read frequencies and units in any spelling", () => {
    const start = yuga.utc("2024-01-31T10:20:30");
    const second = (frequency: string) =>
      yuga
        .recurrence({ frequency: <core.RecurrenceFrequency>frequency, count: 2 }, start)
        .all()[1]!
        .toISOString();

    expect(second("YEARLY")).toBe("2025-01-31T10:20:30.000Z");
    expect(second("year")).toBe("2025-01-31T10:20:30.000Z");
    expect(second("M")).toBe("2024-03-31T10:20:30.000Z");
    expect(second("months")).toBe("2024-03-31T10:20:30.000Z");
    expect(second("w")).toBe("2024-02-07T10:20:30.000Z");
    expect(second("Days")).toBe("2024-02-01T10:20:30.000Z");
    expect(second("hour")).toBe("2024-01-31T11:20:30.000Z");
    expect(second("m")).toBe("2024-01-31T10:21:30.000Z");
    expect(second("secondly")).toBe("2024-01-31T10:20:31.000Z");

    for (const frequency of ["quarter", "date", "ms", "nope", 1]) {
      expectInvalid(yuga.recurrence(<never>{ frequency, count: 2 }, start));
    }
  });

  it("should start now by default, to the second", () => {
    vi.useFakeTimers({ now: Date.UTC(2024, 0, 1, 9, 0, 0, 500) });

    const rule = yuga.recurrence({ frequency: "daily" });

    expect(rule.options.start.valueOf()).toBe(Date.UTC(2024, 0, 1, 9));
    expect(rule.next()!.toISOString()).toBe("2024-01-02T09:00:00.000Z");
    expect(rule.previous()!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
    expect(yuga.recurrence("FREQ=DAILY").options.start.valueOf()).toBe(Date.UTC(2024, 0, 1, 9));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should normalize the options", () => {
    const rule = yuga.recurrence(
      {
        frequency: "monthly",
        byMonthDay: [15, -1, 15],
        byMonth: 3,
        byDay: [
          { weekday: "friday", nth: -1 },
          { weekday: "friday", nth: -1 },
          { weekday: "sunday" },
          { weekday: "tuesday", nth: 2 },
          "monday",
        ],
        byHour: [10, 9],
        until: "2025-01-01",
        dates: ["2024-05-02", "2024-05-01", "2024-05-01"],
        except: [yuga.utc("2024-06-01")],
      },
      paris("2024-01-01 09:00:00.500")
    );
    const { options } = rule;

    expect(options.frequency).toBe("monthly");
    expect(options.interval).toBe(1);
    expect(options.count).toBeNull();
    expect(options.byMonthDay).toEqual([-1, 15]);
    expect(options.byMonth).toEqual([3]);
    expect(options.byDay).toEqual([
      { weekday: "friday", nth: -1 },
      "sunday",
      { weekday: "tuesday", nth: 2 },
      "monday",
    ]);
    expect(options.byHour).toEqual([9, 10]);
    expect(options.byWeekNumber).toBeNull();
    expect(options.weekStart).toBe("monday");
    expect(options.start.millisecond()).toBe(0);
    expect(options.until!.tz()).toBe("Europe/Paris");
    expect(options.dates).toHaveLength(2);
    expect(options.except[0]!.tz()).toBe("Europe/Paris");
    expect(options.includeStart).toBe(false);
    expect(options.allDay).toBe(false);
    expect(options.maximumIterations).toBe(1e4);
    expect(options.maximumCandidates).toBe(1e6);
    expect(options.maximumOccurrences).toBe(1e5);
  });

  it("should have null for the options that are unset, and read them back", () => {
    const rule = yuga.recurrence({ frequency: "weekly", count: 3 }, yuga.utc("2024-01-01"));
    const { options } = rule;

    expect([options.until, options.byMonth, options.byDay, options.byPosition]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(yuga.recurrence(options).toString()).toBe(rule.toString());
    expect(
      yuga
        .recurrence({
          frequency: "daily",
          count: null,
          until: null,
          byDay: null,
          byMonth: null,
        })
        .isValid()
    ).toBe(true);
    expect(rule.with({ count: null }).options.count).toBeNull();
  });

  it("should be invalid for invalid options", () => {
    const start = yuga.utc("2024-01-01");
    const make = (options: object) =>
      yuga.recurrence(<core.RecurrenceOptions>{ frequency: "daily", ...options }, start);

    for (const options of [
      { interval: 0 },
      { interval: 1.5 },
      { count: 0 },
      { byMonth: 13 },
      { byMonth: 0 },
      { byMonthDay: 0 },
      { byMonthDay: -32 },
      { byYearDay: 367 },
      { byWeekNumber: 54 },
      { byHour: 24 },
      { byMinute: 60 },
      { bySecond: 60 },
      { byPosition: 0 },
      { byHour: 1.5 },
      { byDay: "XX" },
      { byDay: "MO" },
      { byDay: "Monday" },
      { byDay: "2MO" },
      { byDay: { weekday: "monday", nth: 0 } },
      { byDay: { weekday: "monday", nth: 54 } },
      // NOTE: An unknown key, such as the old `n`, isn't every Monday.
      { byDay: { weekday: "monday", n: 1 } },
      { byDay: { weekday: "monday", nth: 1, week: 2 } },
      { byDay: { weekday: 7 } },
      { byDay: { weekday: 1 } },
      { byDay: { weekday: 1, n: 2 } },
      { byDay: ["MO", { weekday: 1, nth: 2 }] },
      { byDay: { weekday: "MO" } },
      { byDay: { weekday: 1, nth: 1.5 } },
      { byDay: { weekday: 1, nth: 0 } },
      { weekStart: "MO" },
      { weekStart: { weekday: "monday", nth: 1 } },
      { weekStart: "XX" },
      { until: "garbage" },
      { dates: [null] },
      { maximumIterations: 0 },
      { maximumOccurrences: 0 },
      { count: 2, until: "2025-01-01" },
      { frequency: "yearly", byWeekNumber: 1, byDay: { weekday: "monday", nth: -1 } },
      // NOTE: One nth weekday among plain ones is enough.
      { frequency: "yearly", byWeekNumber: [20], byDay: ["monday", { weekday: "monday", nth: 2 }] },
    ]) {
      expectInvalid(make(options));
    }

    expectInvalid(yuga.recurrence({ frequency: "daily" }, "garbage"));
    expect(make({ interval: 0 }).options).toEqual({
      frequency: "daily",
      interval: 0,
      start,
    });
  });

  it.each(["byDay", "byMonth", "byMonthDay", "byPosition"])(
    "should read an empty %s as no list, in the options and the text",
    (key) => {
      const rule = yuga.recurrence(
        { frequency: "yearly", [key]: [], count: 2 },
        "2024-01-01 09:00"
      );

      expect(rule.options[<"byDay">key]).toBe(null);
      expect(rule.toString()).toBe("DTSTART:20240101T090000\nRRULE:FREQ=YEARLY;COUNT=2");
    }
  );
});

describe("Abbreviated option names", () => {
  const start = yuga.utc("2024-01-01");

  it("should read the old names as unknown options", () => {
    // NOTE: A rule without `frequency` is invalid.
    expectInvalid(yuga.recurrence(<never>{ freq: "daily" }, start));

    // NOTE: The other old names are unknown keys, ignored (the options keep their defaults).
    const { options } = yuga.recurrence(
      <never>{
        frequency: "daily",
        bySetPos: [1],
        byWeekNo: [1],
        rscale: "hebrew",
        maxIterations: 1,
        maxCandidates: 1,
        maxOccurrences: 1,
      },
      start
    );

    expect(options.byPosition).toBeNull();
    expect(options.byWeekNumber).toBeNull();
    expect(options.calendar).toBeNull();
    expect([
      options.maximumIterations,
      options.maximumCandidates,
      options.maximumOccurrences,
    ]).toEqual([1e4, 1e6, 1e5]);
  });

  it("should write RRULE text with the RFC names, from the written out ones", () => {
    const rule = yuga.recurrence(
      {
        frequency: "monthly",
        calendar: "hebrew",
        byDay: ["monday", { weekday: "friday", nth: -1 }],
        byPosition: 1,
        weekStart: "sunday",
        count: 3,
      },
      start
    );

    expect(rule.toString()).toBe(
      "DTSTART:20240101T000000Z\nRRULE:RSCALE=HEBREW;FREQ=MONTHLY;COUNT=3;BYDAY=MO,-1FR;BYSETPOS=1;WKST=SU"
    );
    expect(yuga.recurrence(rule.toString()).options).toEqual(rule.options);
  });
});

const withParams = (params: string) =>
  yuga.recurrence(`dtstart${params}:20240101T090000\nrrule:freq=daily;count=1`);

const listOptions = (parts: string) =>
  yuga.recurrence(`FREQ=MONTHLY;${parts};COUNT=1`, "2024-01-01").options;

const byDays = (byDay: string, frequency = "MONTHLY") =>
  yuga.recurrence(`FREQ=${frequency};BYDAY=${byDay}`, "2024-01-01");

const dayOptions = (byDay: unknown) =>
  yuga.recurrence({
    frequency: "monthly",
    start: "2024-01-01",
    byDay: <never>byDay,
  });

const dtstartAt = (date: string, zone = "") =>
  yuga.recurrence(`DTSTART${zone}:${date}\nRRULE:FREQ=DAILY;COUNT=1`);

describe("Parsing", () => {
  it("should read a bare RRULE with a start", () => {
    expect(iso(yuga.recurrence("FREQ=DAILY;COUNT=2", paris("2024-01-01 09:00")).all())).toEqual([
      "2024-01-01T09:00:00+01:00",
      "2024-01-02T09:00:00+01:00",
    ]);
  });

  it("should read TZID, UTC and floating times", () => {
    const zoned = yuga.recurrence(
      "DTSTART;TZID=Asia/Tokyo:20240101T090000\nRRULE:FREQ=DAILY;COUNT=1"
    );
    const utc = yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=1");
    const floating = yuga.recurrence("dtstart:20240101T090000\r\nrrule:freq=daily;count=1");

    expect(zoned.options.start.tz()).toBe("Asia/Tokyo");
    expect(zoned.all()[0]!.toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(utc.options.start.tz()).toBe("UTC");
    expect(utc.all()[0]!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
    // NOTE: The default time zone, the system's.
    expect(floating.options.start.$z).toBeUndefined();
    expect(floating.all()[0]!.toISOString()).toBe(new Date(2024, 0, 1, 9).toISOString());
  });

  it("should read folded lines, X- parts and empty parts", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=Europe/Paris:20240101T090000\r\nRRULE:FREQ=WEEKLY;\r\n BYDAY=MO,TU;X-NAME=1;;COUNT=3\n\n"
    );

    expect(local(rule.all())).toEqual(["2024-01-01 09:00", "2024-01-02 09:00", "2024-01-08 09:00"]);
  });

  it("should read UNTIL in the rule's time zone", () => {
    expect(yuga.recurrence(untilRule("20240103T080000Z")).all()).toHaveLength(3);
    expect(yuga.recurrence(untilRule("20240103T075959Z")).all()).toHaveLength(2);
    // NOTE: A floating UNTIL is in the rule's time zone, a date is its whole day.
    expect(yuga.recurrence(untilRule("20240103T090000")).all()).toHaveLength(3);
    expect(yuga.recurrence(untilRule("20240103")).all()).toHaveLength(3);
  });

  it("should read VALUE=DATE as the start of the day", () => {
    const rule = yuga.recurrence(
      "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;UNTIL=20240104\nRDATE;VALUE=DATE:20240110\nEXDATE;VALUE=DATE:20240102"
    );

    expect(rule.options.allDay).toBe(true);
    expect(local(rule.all())).toEqual([
      "2024-01-01 00:00",
      "2024-01-03 00:00",
      "2024-01-04 00:00",
      "2024-01-10 00:00",
    ]);
    expect(rule.toString()).toBe(
      "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;UNTIL=20240104\nRDATE;VALUE=DATE:20240110\nEXDATE;VALUE=DATE:20240102"
    );

    const zoned = yuga.recurrence(
      "DTSTART;TZID=Asia/Tokyo;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=1"
    );

    expect(zoned.all()[0]!.toISOString()).toBe("2023-12-31T15:00:00.000Z");
    expect(zoned.toString()).toBe(
      "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=1\nX-YUGA-TZID:Asia/Tokyo"
    );
  });

  it("should read RDATE and EXDATE with their own TZID", () => {
    const rule = yuga.recurrence(
      [
        "DTSTART:20240101T090000Z",
        "RRULE:FREQ=DAILY;COUNT=3",
        "RDATE;TZID=Asia/Tokyo:20240110T180000,20240111T180000",
        'EXDATE;TZID="Europe/Paris":20240102T100000',
        "EXDATE:20240103T090000Z",
      ].join("\n")
    );

    expect(rule.all().map((date) => date.toISOString())).toEqual([
      "2024-01-01T09:00:00.000Z",
      "2024-01-10T09:00:00.000Z",
      "2024-01-11T09:00:00.000Z",
    ]);
  });

  it("should be invalid for text it can't read", () => {
    for (const text of [
      "",
      "DTSTART:20240101T090000Z",
      "FREQ=DAILY\nRRULE:FREQ=WEEKLY",
      "FREQ=DAILY;RSCALE=NOPE",
      "FREQ=DAILY;BYEASTER=0",
      "FREQ=DAILY;COUNT=x",
      "FREQ=DAILY;BYHOUR=a",
      "FREQ=SOMETIMES",
      "DTSTART;TZID=Nowhere/Never:20240101T090000\nRRULE:FREQ=DAILY",
      "RDATE;VALUE=PERIOD:20240101T090000Z/PT1H\nRRULE:FREQ=DAILY",
      "BEGIN:VEVENT\nRRULE:FREQ=DAILY",
      "FREQ=DAILY;COUNT=3;UNTIL=20250101T000000Z",
      "FREQ=YEARLY;BYWEEKNO=1;BYDAY=1MO",
    ]) {
      expectInvalid(yuga.recurrence(text, yuga.utc("2024-01-01")));
    }

    expectInvalid(yuga.recurrence("DTSTART:2024-01-01\nRRULE:FREQ=DAILY"));
    expect(yuga.recurrence("FREQ=NEVER").options).toMatchObject({
      frequency: "NEVER",
    });
    expect(yuga.recurrence("BEGIN:VEVENT").options).toEqual({});
  });

  it("should read a line folded at any place, with a tab or a space, and a last line with a CR", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=Europe/Paris:\r\n 2024010\r\n\t1T090000\nRRU\n LE:FREQ=WEEKLY;BYDAY=\r\n -1MO,\n +2TU;COUNT=2\r"
    );

    expect(rule.toString()).toBe(
      "DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=WEEKLY;COUNT=2;BYDAY=-1MO,2TU"
    );
  });

  it("should read parameters in any case, quoted, with the last of a name winning", () => {
    expect(withParams(';tzid="Asia/Tokyo"').options.start.tz()).toBe("Asia/Tokyo");
    expect(withParams(";TzId=Asia/Tokyo;X-A=b").options.start.tz()).toBe("Asia/Tokyo");
    expect(withParams(";TZID=Europe/Paris;TZID=Asia/Tokyo").options.start.tz()).toBe("Asia/Tokyo");
    // NOTE: A second `=` ends a value, and so does the end of the quotes.
    expect(withParams(";TZID=Asia/Tokyo=Paris").options.start.tz()).toBe("Asia/Tokyo");
    expect(withParams(';X-NOTE="a;b";TZID=Asia/Tokyo').options.start.tz()).toBe("Asia/Tokyo");
    expect(withParams(';X-NOTE="a=b=c";VALUE=DATE-TIME').options.start.$z).toBeUndefined();
    expect(withParams(";VALUE=PERIOD").isValid()).toBe(false);
    expect(withParams(";value=period").isValid()).toBe(false);
    expect(withParams(";TZID").isValid()).toBe(false);
    expect(withParams(";TZID=").isValid()).toBe(false);
    expect(withParams(';TZID=""').isValid()).toBe(false);
    expect(withParams(";TZID=Nowhere/Never").isValid()).toBe(false);
    // NOTE: A parameter with no name, and a `:` inside a quoted value end the parameters.
    expect(withParams(";").isValid()).toBe(false);
    expect(withParams(";;TZID=Asia/Tokyo").isValid()).toBe(false);
    expect(withParams(';TZID="Asia:Tokyo"').isValid()).toBe(false);
  });

  it("should read a bare RRULE value, even with a ':' or a line break in it", () => {
    expect(yuga.recurrence("FREQ=DAILY;COUNT=1", "2024-01-01").isValid()).toBe(true);
    expect(yuga.recurrence("freq=daily;count=1", "2024-01-01").isValid()).toBe(true);
    expect(yuga.recurrence("FREQ=DAILY:x", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY;COUNT=1\ru", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("RRULE:FREQ=DAILY;\u2028COUNT=1", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("RRULE;:FREQ=DAILY", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("  RRULE:FREQ=DAILY;COUNT=1  ", "2024-01-01").isValid()).toBe(true);
    expect(yuga.recurrence("1RRULE:FREQ=DAILY", "2024-01-01").isValid()).toBe(false);
  });

  it("should read the numbers of the lists with a sign, and no other", () => {
    expect(listOptions("BYMONTHDAY=+3,-1,05").byMonthDay).toEqual([-1, 3, 5]);
    expect(listOptions("BYSETPOS=-1,+1").byPosition).toEqual([-1, 1]);
    expect(listOptions("bymonth=2,1").byMonth).toEqual([1, 2]);

    for (const bad of [
      "",
      "+",
      "-",
      "1.0",
      "1e1",
      "0x1",
      " 1",
      "1 ",
      "١",
      "1,",
      ",1",
      "--1",
      "+-1",
    ]) {
      expect(yuga.recurrence(`FREQ=MONTHLY;BYMONTHDAY=${bad}`, "2024-01-01").isValid()).toBe(false);
    }

    // NOTE: The numbers of the other parts have no sign.
    expect(yuga.recurrence("FREQ=DAILY;INTERVAL=+2", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY;INTERVAL=-2", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY;INTERVAL=", "2024-01-01").isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY;INTERVAL=02;COUNT=1", "2024-01-01").options.interval).toBe(
      2
    );
  });

  it("should read BYDAY with signed ordinals, in any case", () => {
    expect(byDays("-1SU,+2mo,3Th,fr").options.byDay).toEqual([
      { weekday: "sunday", nth: -1 },
      { weekday: "monday", nth: 2 },
      { weekday: "thursday", nth: 3 },
      "friday",
    ]);
    expect(byDays("01MO,+01TU").options.byDay).toEqual([
      { weekday: "monday", nth: 1 },
      { weekday: "tuesday", nth: 1 },
    ]);
    expect(byDays("53MO,-53SU").options.byDay).toEqual([
      { weekday: "monday", nth: 53 },
      { weekday: "sunday", nth: -53 },
    ]);

    for (const bad of [
      "54MO",
      "-54MO",
      "0MO",
      "+0MO",
      "00MO",
      "100MO",
      "001MO",
      "++1MO",
      "1XX",
      "1",
      "M",
      "",
      "1 MO",
      "MO ",
      "ſU",
      "ſA",
      "1ſU",
      "ǅO",
    ]) {
      expect(byDays(bad).isValid()).toBe(false);
    }

    // NOTE: Options give the weekday as a name, or as an object of a name or a number.

    expect(
      dayOptions([{ weekday: "sunday", nth: -1 }, { weekday: "monday" }, "wednesday"]).options.byDay
    ).toEqual([{ weekday: "sunday", nth: -1 }, "monday", "wednesday"]);
    // NOTE: The forms of 0.4.0 are invalid: a number is no weekday, `n` is no `nth`.
    for (const old of [
      { weekday: 7 },
      { weekday: 1 },
      { weekday: 1, n: 2 },
      { weekday: 0, n: -1 },
    ]) {
      expect(dayOptions(old).isValid()).toBe(false);
      expect(dayOptions([old]).isValid()).toBe(false);
    }

    expect(dayOptions({ weekday: "monday", nth: 0 }).isValid()).toBe(false);
    expect(dayOptions({ weekday: "monday", nth: 1.5 }).isValid()).toBe(false);
    expect(dayOptions({ weekday: "monday", nth: NaN }).isValid()).toBe(false);
    expect(dayOptions({ weekday: "monday", nth: 54 }).isValid()).toBe(false);
    expect(dayOptions(5).isValid()).toBe(false);
    // NOTE: The names are written out, in lowercase.
    for (const bad of ["MO", "Monday", "mon", "2MO", "-1FR", "su"]) {
      expect(dayOptions(bad).isValid()).toBe(false);
      expect(dayOptions({ weekday: bad }).isValid()).toBe(false);
    }

    expect(
      yuga.recurrence({
        frequency: "weekly",
        start: "2024-01-01",
        weekStart: "sunday",
      }).options.weekStart
    ).toBe("sunday");

    for (const weekStart of ["SU", "su", "Sunday", "1SU", 0, { weekday: "sunday", nth: 1 }]) {
      expect(
        yuga
          .recurrence({ frequency: "weekly", start: "2024-01-01", weekStart: <never>weekStart })
          .isValid()
      ).toBe(false);
    }
  });

  it("should read dates with and without a Z, in either case", () => {
    const tokyo = ";TZID=Asia/Tokyo";

    expect(dtstartAt("20240101T090000Z", tokyo).all()[0]!.toISOString()).toBe(
      "2024-01-01T09:00:00.000Z"
    );
    expect(dtstartAt("20240101t090000z", tokyo).all()[0]!.toISOString()).toBe(
      "2024-01-01T09:00:00.000Z"
    );
    expect(dtstartAt("20240101T090000", tokyo).all()[0]!.toISOString()).toBe(
      "2024-01-01T00:00:00.000Z"
    );
    expect(dtstartAt(" 20240101T090000Z ").all()[0]!.toISOString()).toBe(
      "2024-01-01T09:00:00.000Z"
    );
    expect(dtstartAt("20240101", tokyo).options.allDay).toBe(true);
    expect(dtstartAt(" 20240101 ", tokyo).options.allDay).toBe(true);
    expect(dtstartAt("20240101T000000", tokyo).options.allDay).toBe(false);
    expect(dtstartAt("20240101Z").isValid()).toBe(false);
    // NOTE: A floating time ends in a `z`, its time zone is UTC (also in lower case).
    expect(dtstartAt("20240101T090000z").options.start.tz()).toBe("UTC");

    for (const bad of [
      "",
      "2024",
      "2024010",
      "202401011",
      "20240101T",
      "20240101T09000",
      "20240101T0900000",
      "20240101 090000",
      "20240101T090000ZZ",
      "20240101T090000Y",
      "20240101X090000Z",
      "2024-01-01",
      "2024010a",
      "a0240101",
      "20240101T09000a",
      "20240101Ta90000",
      "20240101T090a00Z",
      "٢٠٢٤٠١٠١",
    ]) {
      expectInvalid(dtstartAt(bad, tokyo));
    }
  });

  it("should read an UNTIL date with and without a Z, and invalid ones", () => {
    expect(yuga.recurrence(untilRule("20240103t080000z")).all()).toHaveLength(3);

    for (const text of [
      "2024010",
      "20240103T0900",
      "20240103T09000Z",
      "x",
      "",
      "2024-01-03",
      "20240103T090000ZZ",
    ]) {
      expectInvalid(yuga.recurrence(untilRule(text)));
    }
  });

  it("should leave out experimental lines and parts", () => {
    const rule = yuga.recurrence(
      "DTSTART:20240101T090000Z\nX-WR-TIMEZONE:Europe/Paris\nRRULE:FREQ=DAILY;X-NAME=a;COUNT=2"
    );

    expect(rule.toString()).toBe("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=2");
  });
});

describe("Output", () => {
  it("should write the iCalendar lines and read them back", () => {
    const rule = yuga.recurrence(
      {
        frequency: "monthly",
        interval: 2,
        count: 10,
        byMonth: [1, 3, 5, 7],
        byMonthDay: [1, -1],
        byDay: ["monday", { weekday: "friday", nth: -1 }],
        byHour: [9, 17],
        byMinute: 30,
        bySecond: 15,
        byPosition: [1, -1],
        weekStart: "sunday",
        // NOTE: In New York, an hour ahead of Chicago.
        dates: [yuga.tz("2024-02-14 12:00", "America/New_York")],
        except: [yuga.tz("2024-03-01 09:30:15", "America/New_York")],
      },
      yuga.tz("2024-01-01 09:00", "America/Chicago")
    );
    const text =
      "DTSTART;TZID=America/Chicago:20240101T090000\n" +
      "RRULE:FREQ=MONTHLY;INTERVAL=2;COUNT=10;BYMONTH=1,3,5,7;BYMONTHDAY=-1,1;BYDAY=MO,-1FR;BYHOUR=9,17;BYMINUTE=30;BYSECOND=15;BYSETPOS=-1,1;WKST=SU\n" +
      "RDATE;TZID=America/Chicago:20240214T110000\n" +
      "EXDATE;TZID=America/Chicago:20240301T083015";

    expect(rule.toString()).toBe(text);
    expect(rule.toJSON()).toBe(text);
    expect(JSON.stringify({ rule })).toBe(JSON.stringify({ rule: text }));
    expect(iso(yuga.recurrence(text).all())).toEqual(iso(rule.all()));
  });

  it("should write UNTIL in UTC, floating or as a date", () => {
    expect(until(paris("2024-01-01 09:00"))).toBe("RRULE:FREQ=DAILY;UNTIL=20240103T080000Z");
    expect(until(yuga.utc("2024-01-01T09:00"))).toBe("RRULE:FREQ=DAILY;UNTIL=20240103T090000Z");
    expect(until(yuga("2024-01-01 09:00"))).toBe("RRULE:FREQ=DAILY;UNTIL=20240103T090000");
    expect(yuga.recurrence("DTSTART:20240101T090000\nRRULE:FREQ=DAILY").toString()).toBe(
      "DTSTART:20240101T090000\nRRULE:FREQ=DAILY"
    );
  });
});

describe("Querying", () => {
  const rule = yuga.recurrence(
    {
      frequency: "weekly",
      byDay: ["monday", "friday"],
      dates: ["2024-01-03 12:00"],
      except: ["2024-01-08 09:00"],
    },
    yuga("2024-01-01 09:00")
  );

  it("should find the next and previous occurrences", () => {
    expect(local([rule.next("2024-01-01 09:00")!])).toEqual(["2024-01-03 12:00"]);
    expect(local([rule.next("2024-01-01 09:00", true)!])).toEqual(["2024-01-01 09:00"]);
    expect(local([rule.next("2024-01-05 10:00")!])).toEqual(["2024-01-12 09:00"]);
    expect(local([rule.next("2023-01-01")!])).toEqual(["2024-01-01 09:00"]);
    expect(local([rule.next("2030-06-01")!])).toEqual(["2030-06-03 09:00"]);
    expect(local([rule.previous("2024-01-12 09:00")!])).toEqual(["2024-01-05 09:00"]);
    expect(local([rule.previous("2024-01-12 09:00", true)!])).toEqual(["2024-01-12 09:00"]);
    expect(local([rule.previous("2024-01-05 09:00")!])).toEqual(["2024-01-03 12:00"]);
    expect(local([rule.previous("2030-06-01")!])).toEqual(["2030-05-31 09:00"]);
    expect(rule.previous("2024-01-01 09:00")).toBeNull();
    expect(rule.previous("2023-01-01")).toBeNull();
    expect(rule.next("garbage")).toBeNull();
    expect(rule.previous("garbage")).toBeNull();
    expect(rule.between("garbage", "2024-02-01")).toEqual([]);
    expect(rule.between("2024-01-01", "garbage")).toEqual([]);
    expect(rule.iterate("garbage").toArray()).toEqual([]);
    expect(rule.contains("garbage")).toBe(false);
  });

  it("should list the occurrences between two dates", () => {
    expect(local(rule.between("2024-01-01 09:00", "2024-01-12 09:00"))).toEqual([
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(local(rule.between("2024-01-01 09:00", "2024-01-12 09:00", true))).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
      "2024-01-12 09:00",
    ]);
    expect(local(rule.between("2050-01-01", "2050-01-08"))).toEqual([
      "2050-01-03 09:00",
      "2050-01-07 09:00",
    ]);
  });

  it("should iterate lazily", () => {
    const seen: string[] = [];

    for (const date of rule) {
      seen.push(date.format("YYYY-MM-DD"));
      if (seen.length === 4) break;
    }

    expect(seen).toEqual(["2024-01-01", "2024-01-03", "2024-01-05", "2024-01-12"]);
    expect(local(rule.iterate("2024-01-12 09:00").take(2).toArray())).toEqual([
      "2024-01-12 09:00",
      "2024-01-15 09:00",
    ]);
    expect(local(rule.iterate().take(1).toArray())).toEqual(["2024-01-01 09:00"]);
  });

  it("should check whether a date is an occurrence", () => {
    expect(rule.contains("2024-01-05 09:00")).toBe(true);
    expect(rule.contains("2024-01-03 12:00")).toBe(true);
    expect(rule.contains("2024-01-08 09:00")).toBe(false);
    expect(rule.contains("2024-01-05 09:01")).toBe(false);
    expect(rule.contains("2040-01-07 09:00")).toBe(false);
    expect(rule.with({ count: 1 }).contains("2030-01-01")).toBe(false);
  });

  it("should list the first `maximumOccurrences` of a rule without an end", () => {
    expect(local(rule.with({ maximumOccurrences: 3 }).all())).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(rule.with({ maximumOccurrences: 3 }).all(2)).toHaveLength(2);
    expect(rule.count()).toBe(Infinity);
    expect(rule.with({ maximumOccurrences: 3 }).count()).toBe(Infinity);
  });

  it("should list 100,000 occurrences of a rule without an end by default", () => {
    const all = rule.all();

    expect(all).toHaveLength(1e5);
    expect(local([all.at(-1)!])).toEqual([
      rule.next(all.at(-2), false)!.format("YYYY-MM-DD HH:mm"),
    ]);
  });

  it("should limit all and count", () => {
    expect(rule.all(0)).toEqual([]);
    expect(local(rule.all(3))).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(rule.with({ count: 5 }).count()).toBe(5);
    // NOTE: The excluded date counts toward `count`, a date added doesn't.
    expect(rule.with({ count: 3 }).count()).toBe(3);
    expect(local(rule.with({ count: 3 }).all())).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(rule.with({ until: "2024-01-12 09:00" }).count()).toBe(4);
  });

  it("should query a rule with a count from its cache", () => {
    const counted = yuga.recurrence({ frequency: "daily", count: 5 }, yuga.utc("2024-01-01T09:00"));

    expect(counted.next("2024-01-03T09:00Z")!.toISOString()).toBe("2024-01-04T09:00:00.000Z");
    expect(counted.previous("2024-01-03T09:00Z")!.toISOString()).toBe("2024-01-02T09:00:00.000Z");
    expect(counted.previous("2030-01-01")!.toISOString()).toBe("2024-01-05T09:00:00.000Z");
    expect(counted.next("2024-01-05T09:00Z")).toBeNull();
    expect(counted.between("2024-01-02T00:00Z", "2024-01-04T00:00Z")).toHaveLength(2);
    expect(counted.all()).toHaveLength(5);
    expect(counted.all()[0]).toBe(counted.all()[0]);
  });

  it("should add the start with includeStart", () => {
    const start = yuga.utc("2024-01-01T09:00");
    const included = yuga.recurrence(
      { frequency: "weekly", byDay: "tuesday", includeStart: true },
      start
    );

    expect(iso(included.all(3))).toEqual([
      "2024-01-01T09:00:00+00:00",
      "2024-01-02T09:00:00+00:00",
      "2024-01-09T09:00:00+00:00",
    ]);
    expect(included.previous("2024-01-02T09:00Z")!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
    expect(included.with({ count: 2 }).all()).toHaveLength(2);
    // NOTE: A start that matches is there once.
    expect(included.with({ byDay: "monday", count: 2 }).all()).toHaveLength(2);
    expect(included.with({ byDay: "monday" }).all(2)).toHaveLength(2);
    expect(included.next("2023-12-01")!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
  });

  it("should add a start on the weekday of an nth one that isn't the nth with includeStart", () => {
    // NOTE: 2014-04-26 is a Saturday, not the last one of its year (2014-12-27 is).
    const lastSaturday = yuga.recurrence(
      "DTSTART:20140426T000000Z\nRRULE:FREQ=YEARLY;BYDAY=-1SA;COUNT=3"
    );

    expect(iso(lastSaturday.with({ includeStart: true }).all())).toEqual([
      "2014-04-26T00:00:00+00:00",
      "2014-12-27T00:00:00+00:00",
      "2015-12-26T00:00:00+00:00",
    ]);
    expect(iso(lastSaturday.all())).toEqual([
      "2014-12-27T00:00:00+00:00",
      "2015-12-26T00:00:00+00:00",
      "2016-12-31T00:00:00+00:00",
    ]);
  });

  it("should end at UNTIL even with a previous after it", () => {
    const ending = yuga.recurrence(
      { frequency: "daily", until: "2024-01-03 09:00" },
      yuga("2024-01-01 09:00")
    );

    expect(local([ending.previous("2099-01-01")!])).toEqual(["2024-01-03 09:00"]);
    expect(ending.next("2024-01-03 09:00")).toBeNull();
  });

  it("should not return an RDATE equal to the start as previous when it is the query", () => {
    const subject = yuga.recurrence(
      "DTSTART:20240115T093000\nRRULE:FREQ=WEEKLY;BYDAY=TU\nRDATE:20240115T093000"
    );

    expect(subject.previous("2024-01-15T09:30")).toBeNull();
  });

  it("should read an nth weekday in a weekly subject as any weekday", () => {
    expect(
      local(yuga.recurrence("DTSTART:20240115T093000\nRRULE:FREQ=WEEKLY;BYDAY=1MO;COUNT=3").all())
    ).toEqual(["2024-01-15 09:30", "2024-01-22 09:30", "2024-01-29 09:30"]);
  });

  it("should leave the start out of next and out of previous unless asked", () => {
    const start = yuga("2024-01-15T09:30");
    const subject = yuga.recurrence(
      { frequency: "daily", byDay: ["monday", "wednesday"], includeStart: true },
      start
    );
    const other = yuga.recurrence(
      { frequency: "daily", byDay: ["tuesday"], until: "2024-01-31", includeStart: true },
      start
    );

    expect(local([subject.next(start)!])).toEqual(["2024-01-17 09:30"]);
    expect(local([subject.next(start, true)!])).toEqual(["2024-01-15 09:30"]);
    expect(local([other.next(start, true)!])).toEqual(["2024-01-15 09:30"]);
    expect(subject.previous(start)).toBeNull();
    expect(local([subject.previous(start, true)!])).toEqual(["2024-01-15 09:30"]);
  });

  it("should yield a start that is also an occurrence once", () => {
    const start = yuga("2024-01-15T09:30");
    const subject = yuga.recurrence(
      { frequency: "daily", byDay: ["monday"], includeStart: true },
      start
    );

    expect(local(subject.all(3))).toEqual([
      "2024-01-15 09:30",
      "2024-01-22 09:30",
      "2024-01-29 09:30",
    ]);
    expect(local(subject.iterate(start).take(2).toArray())).toEqual([
      "2024-01-15 09:30",
      "2024-01-22 09:30",
    ]);
  });

  it("should handle dates after the subject ended", () => {
    const start = "DTSTART:20240115T093000\n";
    const counted = yuga.recurrence(
      `${start}RRULE:FREQ=DAILY;COUNT=2\nRDATE:20240116T093000,20240120T093000,20240125T093000\nEXDATE:20240120T093000`
    );
    const ended = yuga.recurrence(
      `${start}RRULE:FREQ=DAILY;UNTIL=20240116T093000\nRDATE:20240116T093000,20240120T093000\nEXDATE:20240120T093000`
    );

    // NOTE: An excluded one stays out, and one equal to the last occurrence is there once.
    expect(local(counted.all())).toEqual([
      "2024-01-15 09:30",
      "2024-01-16 09:30",
      "2024-01-25 09:30",
    ]);
    expect(local(ended.all())).toEqual(["2024-01-15 09:30", "2024-01-16 09:30"]);
    expect(local(counted.between("2024-01-01", "2024-02-01"))).toEqual(local(counted.all()));
  });

  it("should end previous at an all-day UNTIL", () => {
    const subject = yuga.recurrence(
      "DTSTART;VALUE=DATE:20240115\nRRULE:FREQ=WEEKLY;UNTIL=20240205"
    );

    expect(subject.previous("2024-02-10")?.format("YYYY-MM-DD")).toBe("2024-02-05");
  });

  describe("previous across a far period", () => {
    const start = yuga("2024-01-15T09:30");
    const prev = (options: Partial<core.RecurrenceOptions>, at: string) =>
      yuga
        .recurrence(<core.RecurrenceOptions>options, start)
        .previous(at)
        ?.format("YYYY-MM-DD HH:mm") ?? null;

    it("should step back over days that do not match under small caps", () => {
      expect(
        prev(
          {
            frequency: "hourly",
            byDay: ["sunday"],
            maximumIterations: 10,
            maximumCandidates: 10,
          },
          "2024-02-10"
        )
      ).toBe("2024-02-04 23:30");
      expect(
        prev(
          { frequency: "daily", byDay: ["sunday"], maximumIterations: 3, maximumCandidates: 3 },
          "2024-02-10"
        )
      ).toBe(null);
    });

    it("should give up where the caps say", () => {
      const sparse = {
        frequency: "monthly",
        byMonthDay: [31],
        maximumIterations: 1,
        maximumCandidates: 30,
      };

      expect(
        prev(
          {
            frequency: "hourly",
            byMonthDay: [1],
            byHour: [3],
            maximumIterations: 10,
            maximumCandidates: 10,
          },
          "2025-01-02"
        )
      ).toBe(null);
      expect(
        prev(
          {
            frequency: "hourly",
            byMonthDay: [1],
            byHour: [3],
            maximumIterations: 3,
            maximumCandidates: 3,
          },
          "2025-01-02"
        )
      ).toBe(null);
      expect(
        prev(
          {
            frequency: "yearly",
            byWeekNumber: [-1],
            maximumIterations: 3,
            maximumCandidates: 3,
            until: "2026-02-01",
          },
          "2026-01-02"
        )
      ).toBe(null);
      expect(
        prev(
          {
            frequency: "yearly",
            byWeekNumber: [1],
            byDay: ["thursday"],
            maximumIterations: 3,
            maximumCandidates: 3,
          },
          "2026-01-02"
        )
      ).toBe("2026-01-01 09:30");
      expect(
        prev(
          {
            frequency: "yearly",
            byWeekNumber: [1],
            byDay: ["thursday"],
            maximumIterations: 10,
            maximumCandidates: 10,
          },
          "2030-12-31"
        )
      ).toBe("2030-01-03 09:30");
      expect(prev(<never>sparse, "2024-03-01")).toBe("2024-01-31 09:30");
      expect(prev(<never>sparse, "2024-07-01")).toBe("2024-05-31 09:30");
    });

    it("should find a week-number subject far from the start", () => {
      const subject = yuga.recurrence(
        { frequency: "yearly", byWeekNumber: [20], byDay: ["monday"] },
        yuga.tz("2024-01-15T09:30", "America/New_York")
      );
      const at = yuga.tz("2030-01-01", "America/New_York");

      expect(subject.next(at)!.toISOString()).toBe("2030-05-13T13:30:00.000Z");
      expect(subject.previous(at)!.toISOString()).toBe("2029-05-14T13:30:00.000Z");
      expect(
        prev({ frequency: "yearly", byWeekNumber: [1], byDay: ["thursday"] }, "2026-01-02")
      ).toBe("2026-01-01 09:30");
    });
  });
});

describe("Changing", () => {
  const rule = yuga.recurrence(
    { frequency: "daily", count: 2 },
    yuga.tz("2024-01-01 09:00", "America/New_York")
  );

  it("should change options", () => {
    expect(
      rule
        .with({
          count: undefined,
          until: yuga.tz("2024-01-03 09:00", "America/New_York"),
        })
        .all()
    ).toHaveLength(3);
    expect(rule.with({ frequency: "weekly" }).all()[1]!.format("YYYY-MM-DD")).toBe("2024-01-08");
  });

  it("should move to another time zone", () => {
    expect(iso(rule.tz("Europe/Paris").all())).toEqual([
      "2024-01-01T15:00:00+01:00",
      "2024-01-02T15:00:00+01:00",
    ]);
    expect(iso(rule.tz("Europe/Paris", true).all())).toEqual([
      "2024-01-01T09:00:00+01:00",
      "2024-01-02T09:00:00+01:00",
    ]);
    const moved = rule
      .with({
        count: undefined,
        until: "2024-01-02 09:00",
        dates: ["2024-02-01"],
        except: ["2024-01-02 09:00"],
      })
      .tz("Asia/Tokyo");

    expect(moved.options.until!.tz()).toBe("Asia/Tokyo");
    expect(moved.options.dates[0]!.tz()).toBe("Asia/Tokyo");
    expect(moved.options.except[0]!.tz()).toBe("Asia/Tokyo");
  });

  it("should change the locale of the occurrences", () => {
    expect(rule.locale()).toBe("en");
    expect(rule.locale("fr").locale()).toBe("fr");
    expect(rule.locale("fr").all()[0]!.format("dddd")).toBe("lundi");
  });
});

describe("Semantics", () => {
  it("should keep the wall clock across DST", () => {
    expect(iso(ny("2024-03-08 09:00", { count: 3 }).all())).toEqual([
      "2024-03-08T09:00:00-05:00",
      "2024-03-09T09:00:00-05:00",
      "2024-03-10T09:00:00-04:00",
    ]);
  });

  it("should move times the time zone skips forward by the gap (RFC 5545 3.3.5)", () => {
    expect(iso(ny("2024-03-08 02:30", { count: 3 }).all())).toEqual([
      "2024-03-08T02:30:00-05:00",
      "2024-03-09T02:30:00-05:00",
      "2024-03-10T03:30:00-04:00",
    ]);
    // NOTE: The hour 02:00 is 03:00, there once.
    expect(iso(ny("2024-03-10 00:00", { frequency: "hourly", count: 3 }).all())).toEqual([
      "2024-03-10T00:00:00-05:00",
      "2024-03-10T01:00:00-05:00",
      "2024-03-10T03:00:00-04:00",
    ]);
  });

  it("should use the earlier of a repeated time, and the start's own", () => {
    expect(iso(ny("2024-11-02 01:30", { count: 2 }).all())).toEqual([
      "2024-11-02T01:30:00-04:00",
      "2024-11-03T01:30:00-04:00",
    ]);
    // NOTE: Hourly rules count wall-clock hours, a repeated hour is there once.
    expect(iso(ny("2024-11-03 00:00", { frequency: "hourly", count: 3 }).all())).toEqual([
      "2024-11-03T00:00:00-04:00",
      "2024-11-03T01:00:00-04:00",
      "2024-11-03T02:00:00-05:00",
    ]);

    const later = yuga.tz("2024-11-03 01:30", "America/New_York").add(1, "hour");

    expect(later.format("HH:mm Z")).toBe("01:30 -05:00");
    expect(iso(yuga.recurrence({ frequency: "daily", count: 2 }, later).all())).toEqual([
      "2024-11-03T01:30:00-05:00",
      "2024-11-04T01:30:00-05:00",
    ]);
  });

  it("should leave out dates that don't exist", () => {
    expect(
      local(yuga.recurrence({ frequency: "yearly", count: 2 }, yuga("2024-02-29 12:00")).all())
    ).toEqual(["2024-02-29 12:00", "2028-02-29 12:00"]);
  });

  it("should read week numbers with the week start, of the weeks of the year", () => {
    expect(weeks("monday")).toEqual(["2024-01-01", "2024-12-23", "2024-12-30", "2025-12-22"]);
    // NOTE: With Sunday weeks the last week of 2025 is December 28 to January 3.
    expect(weeks("sunday")).toEqual(["2024-01-01", "2024-12-23", "2024-12-30", "2025-12-29"]);
    // NOTE: Only `byWeekNumber`: the start's weekday.
    expect(
      yuga
        .recurrence({ frequency: "yearly", byWeekNumber: 20, count: 2 }, yuga.utc("2024-01-03"))
        .all()
        .map((date) => date.format("YYYY-MM-DD dd"))
    ).toEqual(["2024-05-15 We", "2025-05-14 We"]);
  });

  it("should read the nth weekday of the year, and of the month with byMonth", () => {
    expect(nth({ byDay: { weekday: "monday", nth: -1 } })).toEqual(["2024-12-30", "2025-12-29"]);
    expect(nth({ byDay: { weekday: "monday", nth: 1 }, byMonth: 2 })).toEqual([
      "2024-02-05",
      "2025-02-03",
    ]);
    // NOTE: Both weekdays and nth weekdays, faster rules ignore the n.
    expect(
      nth({ frequency: "monthly", byDay: [{ weekday: "friday", nth: 1 }, "saturday"], count: 3 })
    ).toEqual(["2024-01-05", "2024-01-06", "2024-01-13"]);
    expect(nth({ frequency: "daily", byDay: { weekday: "friday", nth: 1 }, count: 2 })).toEqual([
      "2024-01-05",
      "2024-01-12",
    ]);
  });

  it("should expand times within faster rules", () => {
    const start = yuga.utc("2024-01-01T09:00");

    expect(
      yuga
        .recurrence(
          {
            frequency: "secondly",
            byHour: 10,
            byMinute: [0, 30],
            bySecond: [0, 1],
            count: 5,
          },
          start
        )
        .all()
        .map((date) => date.format("DD HH:mm:ss"))
    ).toEqual(["01 10:00:00", "01 10:00:01", "01 10:30:00", "01 10:30:01", "02 10:00:00"]);
    expect(
      yuga
        .recurrence(
          {
            frequency: "minutely",
            interval: 5,
            byHour: 11,
            byMinute: [0, 5, 10],
            count: 3,
          },
          start
        )
        .all()
        .map((date) => date.format("DD HH:mm"))
    ).toEqual(["01 11:00", "01 11:05", "01 11:10"]);
    expect(
      yuga
        .recurrence({ frequency: "hourly", byMinute: [0, 30], byPosition: -1, count: 2 }, start)
        .all()
        .map((date) => date.format("HH:mm"))
    ).toEqual(["09:30", "10:30"]);
  });

  it("should stop for a rule that never matches", () => {
    const start = yuga.utc("2024-01-01");
    // NOTE: Its periods are on Mondays (`start`), there are Tuesdays: it runs to the caps.
    const never = yuga.recurrence({ frequency: "daily", interval: 7, byDay: "tuesday" }, start);

    // NOTE: One search runs to the default caps; the others stop sooner, as each would scan as far.
    const capped = never.with({ maximumIterations: 500 });

    expect(never.isValid()).toBe(true);
    expect(never.next()).toBeNull();
    expect(capped.previous("+200000-01-01")).toBeNull();
    expect(capped.with({ count: 3 }).all()).toEqual([]);
    expect(
      yuga
        .recurrence(
          { frequency: "hourly", interval: 168, byDay: "tuesday", maximumCandidates: 1e4 },
          start
        )
        .next()
    ).toBeNull();
    expect(
      yuga
        .recurrence(
          { frequency: "minutely", interval: 120, byHour: 1, maximumIterations: 100 },
          start
        )
        .next()
    ).toBeNull();
  });

  it("should end at once a rule no day matches, with the same occurrences", () => {
    const start = yuga.utc("2024-01-01");

    for (const options of <Partial<core.RecurrenceOptions>[]>[
      { byMonth: 2, byMonthDay: 30 },
      { byMonth: [4, 6, 9, 11], byMonthDay: [31, -31] },
      { frequency: "yearly", byMonth: 2, byMonthDay: 31 },
      { frequency: "daily", byYearDay: 1, byMonthDay: 2 },
      { frequency: "minutely", byMonth: 1, byYearDay: -1 },
      { frequency: "hourly", byWeekNumber: 1, byMonth: 6 },
      {
        frequency: "monthly",
        byDay: { weekday: "monday", nth: 5 },
        byMonth: 2,
        byMonthDay: [1, 2, 3, 4, 5, 6, 7],
      },
    ]) {
      const rule = yuga.recurrence({ frequency: "secondly", ...options }, start);

      expect(rule.isValid()).toBe(true);
      expect(rule.next()).toBeNull();
      expect(rule.previous("9999-01-01")).toBeNull();
      expect(rule.all()).toEqual([]);
      expect(rule.with({ count: 3, byPosition: 1 }).all()).toEqual([]);
      expect(rule.count()).toBe(0);
      expect(rule.with({ includeStart: true }).count()).toBe(1);
      // NOTE: The rule is read when it's made, its queries do no work (see `workOf`, the reads of
      // its caps), rather than a million days or more each.
      expect(
        workOf(yuga.recurrence({ frequency: "secondly", ...options }, start), (of) => {
          of.next();
          of.previous("9999-01-01");
          of.between("2024-01-01", "9999-01-01");
          of.count();
        })
      ).toBeLessThanOrEqual(6);
      // NOTE: The start of `includeStart` and `dates` are still occurrences.
      expect(
        iso(
          rule
            .with({
              includeStart: true,
              dates: [yuga.utc("2024-03-01")],
              count: 2,
            })
            .all()
        )
      ).toEqual(["2024-01-01T00:00:00+00:00", "2024-03-01T00:00:00+00:00"]);
      expect(rule.with({ includeStart: true }).previous("2025-01-01")?.isSame(start)).toBe(true);
    }

    expect(yuga.recurrence("FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30", start).count()).toBe(0);

    // NOTE: It's read up to `until`: the lengths of a few months, rather than of a 400-year cycle.
    const impossible = {
      frequency: "secondly",
      byYearDay: 1,
      byMonthDay: 2,
    } as const;
    const near = (end: string) => () =>
      yuga.recurrence({ ...impossible, until: yuga.utc(end) }, start);

    const work = workOf(near("2024-02-01")(), near("2024-02-02"));

    expect(work).toBeGreaterThan(0);
    expect(work).toBeLessThanOrEqual(100);
    expect(near("2024-02-01")().next()).toBeNull();
    // NOTE: A copy over the same days isn't read again.
    expect(workOf(near("2024-02-01")(), (of) => of.tz("Asia/Tokyo"))).toBeLessThanOrEqual(4);

    // NOTE: A copy (`with`, `tz`, `locale`) of an endless one isn't read again, its date parts are
    // kept. A copy with days that match has occurrences.
    const endlessRule = yuga.recurrence({ ...impossible, byMonth: [1, 3] }, start);

    expect(
      workOf(endlessRule, (of) => [of.with({ interval: 2 }), of.tz("Asia/Tokyo"), of.locale("fr")])
    ).toBeLessThanOrEqual(4);
    expect(iso(endlessRule.with({ byMonthDay: 1, count: 2 }).all())).toEqual([
      "2024-01-01T00:00:00+00:00",
      "2024-01-01T00:00:01+00:00",
    ]);
    expect(endlessRule.tz("Asia/Tokyo").with({ byYearDay: 62 }).next(start)?.toISOString()).toBe(
      "2024-03-01T15:00:00.000Z"
    );

    // NOTE: The last 100 are kept: past them, the oldest is read again (these are read up to
    // `until`, a few weeks).
    const bounded = (n: number) =>
      yuga.recurrence({ ...impossible, until: start.add(40 + n, "day") }, start);
    const first = bounded(0);
    const second = bounded(1);

    expect(workOf(first, copy)).toBeLessThanOrEqual(4);

    for (let n = 2; n <= 100; n++) bounded(n);

    expect(workOf(second, copy)).toBeLessThanOrEqual(4);
    expect(workOf(first, copy)).toBeGreaterThan(20);

    // NOTE: A rule with a day before `until` (in its time zone) still has it, and one whose next
    // day is after it has none.
    const kiritimati = yuga.tz("2024-01-01", "Pacific/Kiritimati");

    expect(
      iso(
        yuga
          .recurrence(
            {
              frequency: "daily",
              byMonthDay: 15,
              until: yuga.tz("2024-01-15", "Pacific/Kiritimati"),
            },
            kiritimati
          )
          .all()
      )
    ).toEqual(["2024-01-15T00:00:00+14:00"]);
    expect(
      yuga
        .recurrence(
          {
            frequency: "hourly",
            byMonth: 2,
            byMonthDay: 29,
            byDay: "monday",
            until: yuga.utc("2040-01-01"),
          },
          start
        )
        .all()
    ).toEqual([]);

    // NOTE: A rule with a day decades away isn't one.
    expect(
      iso(
        yuga
          .recurrence(
            {
              frequency: "hourly",
              byMonth: 2,
              byMonthDay: 29,
              byDay: "monday",
              count: 2,
            },
            start
          )
          .all()
      )
    ).toEqual(["2044-02-29T00:00:00+00:00", "2044-02-29T01:00:00+00:00"]);
    expect(
      yuga
        .recurrence({ frequency: "yearly", byMonth: 2, byMonthDay: 29, byDay: "monday" }, start)
        .previous("2100-01-01")
        ?.format("YYYY-MM-DD")
    ).toBe("2072-02-29");
  });

  it("should end in the year 9999, the last one RFC 5545 writes", () => {
    const rule = yuga.recurrence({ frequency: "yearly" }, yuga.utc("9998-06-01"));

    expect(iso(rule.all(5))).toEqual(["9998-06-01T00:00:00+00:00", "9999-06-01T00:00:00+00:00"]);
    expect(rule.next("9999-07-01")).toBeNull();
    expect(rule.previous("+010001-01-01")!.year()).toBe(9999);
    expect(rule.all()).toHaveLength(2);
    expect(rule.count()).toBe(Infinity);
    expectInvalid(yuga.recurrence({ frequency: "monthly" }, yuga.utc("+275760-09-01T00:00")));
    expectInvalid(yuga.recurrence({ frequency: "monthly" }, yuga.utc("-000001-01-01")));
    expectInvalid(yuga.recurrence({ frequency: "monthly", until: "+010000-01-01" }, "2024-01-01"));
  });

  it("should stop at the same place each time a cap stops it", () => {
    const rule = yuga.recurrence(
      {
        frequency: "yearly",
        byMonth: 2,
        byMonthDay: 29,
        count: 5,
        maximumIterations: 2,
      },
      yuga.utc("2024-01-01")
    );
    const first = local(rule.all());

    expect(first).toEqual(["2024-02-29 00:00"]);
    expect(local(rule.all())).toEqual(first);
    expect(rule.count()).toBe(1);
    expect(rule.next("2024-03-01")).toBeNull();
    expect(local(rule.with({ maximumIterations: 4 }).all())).toEqual([
      "2024-02-29 00:00",
      "2028-02-29 00:00",
      "2032-02-29 00:00",
      "2036-02-29 00:00",
      "2040-02-29 00:00",
    ]);
  });

  it("should list and count `maximumOccurrences` at most", () => {
    const start = yuga.utc("2024-01-01");
    const rule = yuga.recurrence(
      { frequency: "secondly", until: "9999-12-31", maximumOccurrences: 5 },
      start
    );

    expect(rule.options.maximumOccurrences).toBe(5);
    expect(rule.all()).toHaveLength(5);
    expect(rule.all(3)).toHaveLength(3);
    expect(rule.count()).toBe(5);
    expect(rule.count()).toBe(rule.all().length);
    expect(rule.between(start, start.add(10, "second"))).toHaveLength(5);

    const huge = yuga.recurrence({ frequency: "secondly", count: 999_999_999 }, start);

    expect(huge.count()).toBe(1e5);
    expect(huge.count()).toBe(huge.all().length);
  });

  it("should find the previous occurrence of a sparse rule faster than daily quickly", () => {
    const rule = yuga.recurrence(
      { frequency: "secondly", byMonth: [1, 2, 3, 4, 5, 6, 7, 8] },
      yuga.utc("2000-01-01")
    );

    expect(rule.previous(yuga.utc("2024-11-15"))!.toISOString()).toBe("2024-08-31T23:59:59.000Z");
    expect(
      yuga
        .recurrence({ frequency: "hourly", byMonth: 2, byMonthDay: 29 }, yuga.utc("2000-01-01"))
        .previous(yuga.utc("2027-01-01"))!
        .toISOString()
    ).toBe("2024-02-29T23:00:00.000Z");
    expect(
      yuga
        .recurrence({ frequency: "minutely", byHour: 3, byMinute: 0 }, yuga.utc("2000-01-01"))
        .previous(yuga.utc("2024-06-01T12:00"))!
        .toISOString()
    ).toBe("2024-06-01T03:00:00.000Z");
  });
});

describe("Skipping ahead", () => {
  // NOTE: `next` without `count` skips the days and times before its date and the weekdays a rule
  // can't be on, `all` with `count` expands from the start: both find the same occurrences.
  it.each([
    ["FREQ=MONTHLY;BYDAY=-1FR"],
    ["FREQ=WEEKLY;BYDAY=MO,WE,FR"],
    ["FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=-1,1"],
    ["FREQ=YEARLY;BYDAY=20MO,-1SU"],
    ["FREQ=YEARLY;BYMONTH=3,11;BYDAY=SU;BYHOUR=1,2"],
    ["FREQ=MONTHLY;BYMONTHDAY=31,-31"],
    ["FREQ=WEEKLY;INTERVAL=3;BYDAY=SA,SU;WKST=SU"],
    ["FREQ=DAILY;BYDAY=TU;BYMONTH=2"],
  ])("should find the same occurrences either way, %s", (rule) => {
    const text = `DTSTART;TZID=America/New_York:20240101T013000\nRRULE:${rule}`;
    const counted = yuga.recurrence(`${text};COUNT=40`).all();
    const open = yuga.recurrence(text);

    for (let at = 1; at < counted.length; at++) {
      const before = counted[at - 1]!;

      expect(open.next(before)!.valueOf()).toBe(counted[at]!.valueOf());
      expect(open.next(before.add(1, "minute"))!.valueOf()).toBe(counted[at]!.valueOf());
      expect(open.next(counted[at]!, true)!.valueOf()).toBe(counted[at]!.valueOf());
      expect(open.previous(counted[at])!.valueOf()).toBe(before.valueOf());
    }
  });
});

describe("Time zones and all-day rules", () => {
  it("should keep the days a time zone starts after midnight", () => {
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Santiago:20240906\nRRULE:FREQ=DAILY;COUNT=4")
    ).toEqual(["2024-09-06 00:00", "2024-09-07 00:00", "2024-09-08 01:00", "2024-09-09 00:00"]);
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=Asia/Beirut:20240330\nRRULE:FREQ=DAILY;COUNT=3")
    ).toEqual(["2024-03-30 00:00", "2024-03-31 01:00", "2024-04-01 00:00"]);
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Sao_Paulo:20181103\nRRULE:FREQ=DAILY;COUNT=3")
    ).toEqual(["2018-11-03 00:00", "2018-11-04 01:00", "2018-11-05 00:00"]);
    // NOTE: A start on such a day, the next ones are at midnight.
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Santiago:20240908\nRRULE:FREQ=YEARLY;COUNT=3", 3)
    ).toEqual(["2024-09-08 01:00", "2025-09-08 00:00", "2026-09-08 00:00"]);
  });

  it("should put the dates of an all-day rule at their start of day", () => {
    const rule = yuga.recurrence(
      {
        frequency: "daily",
        count: 2,
        allDay: true,
        dates: [paris("2024-01-10 10:30")],
        except: [paris("2024-01-02 23:00")],
      },
      paris("2024-01-01 10:30")
    );

    expect(local(rule.all())).toEqual(["2024-01-01 00:00", "2024-01-10 00:00"]);
    expect(rule.toString()).toBe(
      "DTSTART;VALUE=DATE:20240101\n" +
        "RRULE:FREQ=DAILY;COUNT=2\n" +
        "RDATE;VALUE=DATE:20240110\n" +
        "EXDATE;VALUE=DATE:20240102\n" +
        "X-YUGA-TZID:Europe/Paris"
    );
  });

  it("should keep the dates of an all-day rule in another time zone", () => {
    const rule = yuga
      .recurrence("DTSTART;VALUE=DATE;TZID=Europe/Paris:20240101\nRRULE:FREQ=DAILY;COUNT=2")
      .tz("America/New_York");

    expect(local(rule.all())).toEqual(["2024-01-01 00:00", "2024-01-02 00:00"]);
    expect(rule.toString()).toBe(
      "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:America/New_York"
    );
  });

  it("should read the days of a UTC all-day rule back in UTC in any system time zone", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", count: 3, allDay: true },
      yuga.tz("2020-01-01 00:00", "UTC")
    );
    const text = rule.toString();

    // NOTE: A day has no `Z` (nor a `TZID`, RFC 5545 3.2.19), so UTC is an `X-YUGA-TZID`.
    expect(text).toBe("DTSTART;VALUE=DATE:20200101\nRRULE:FREQ=DAILY;COUNT=3\nX-YUGA-TZID:UTC");

    try {
      for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
        yuga.tz.setDefault(zone);
        expect(
          yuga
            .recurrence(text)
            .all()
            .map((date) => date.toISOString())
        ).toEqual([
          "2020-01-01T00:00:00.000Z",
          "2020-01-02T00:00:00.000Z",
          "2020-01-03T00:00:00.000Z",
        ]);
      }
    } finally {
      yuga.tz.setDefault(undefined);
    }
  });

  it("should keep includeStart in the text, in any system time zone", () => {
    const starts = [
      yuga.tz("2020-01-01 09:00", "UTC"),
      yuga.tz("2020-01-01", "UTC"),
      yuga.tz("2024-03-10", "Pacific/Chatham"),
      yuga.tz("2024-03-13 09:30", "Europe/Paris"),
    ];

    try {
      for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
        yuga.tz.setDefault(zone);

        for (const start of starts) {
          for (const count of [undefined, 4]) {
            const rule = yuga.recurrence(
              {
                frequency: "daily",
                byDay: ["monday"],
                count,
                includeStart: true,
                allDay: start.hour() === 0,
              },
              start
            );
            const text = rule.toString();
            const back = yuga.recurrence(text);

            expect(text.endsWith("\nX-YUGA-INCLUDE-START:TRUE")).toBe(true);
            expect(back.options.includeStart).toBe(true);
            expect(back.all(10).map(String)).toEqual(rule.all(10).map(String));
            expect(back.toString()).toBe(text);
          }
        }
      }
    } finally {
      yuga.tz.setDefault(undefined);
    }
  });

  it("should read the includeStart line", () => {
    const base = "DTSTART:20240103T090000Z\nRRULE:FREQ=DAILY;COUNT=2;BYDAY=MO";
    const included = (extra: string) => yuga.recurrence(`${base}${extra}`).options.includeStart;

    expect(included("")).toBe(false);
    expect(yuga.recurrence(base).toString()).toBe(base);
    expect(included("\nX-YUGA-INCLUDE-START:TRUE")).toBe(true);
    expect(included("\nx-yuga-include-start: true ")).toBe(true);
    expect(included("\nX-YUGA-INCLUDE-START:FALSE")).toBe(false);
    expect(included("\nX-YUGA-INCLUDE-START:")).toBe(false);
    expect(included("\nX-YUGA-INCLUDE-START:yes")).toBe(false);
    expect(included("\nX-OTHER:TRUE")).toBe(false);
    expect(included("\nX-YUGA-INCLUDE-START;FOO=1:TRUE")).toBe(true);
    // NOTE: The last line wins.
    expect(included("\nX-YUGA-INCLUDE-START:TRUE\nX-YUGA-INCLUDE-START:FALSE")).toBe(false);
    expect(included("\nX-YUGA-INCLUDE-START:FALSE\nX-YUGA-INCLUDE-START:TRUE")).toBe(true);
    expect(
      yuga.recurrence(`X-YUGA-INCLUDE-START:TRUE\r\n${base.replaceAll("\n", "\r\n")}`).options
        .includeStart
    ).toBe(true);
    expect(yuga.recurrence(`${base}\nX-YUGA-INCLUDE-START:FALSE`).toString()).toBe(base);
  });

  it("should move the times a time zone skips forward before `byPosition`", () => {
    const sundays = yuga.recurrence(
      "DTSTART;TZID=America/New_York:20240101T020000\n" +
        "RRULE:FREQ=MONTHLY;BYDAY=SU;BYSETPOS=2;COUNT=3"
    );

    // NOTE: March 10 at 02:00 doesn't exist, it is 03:00.
    expect(local(sundays.all())).toEqual([
      "2024-01-14 02:00",
      "2024-02-11 02:00",
      "2024-03-10 03:00",
    ]);

    // NOTE: Samoa skipped December 30, 2011: it is the 31st, there once.
    const ends = yuga.recurrence(
      "DTSTART;TZID=Pacific/Apia:20111101T090000\n" +
        "RRULE:FREQ=MONTHLY;BYMONTHDAY=29,30,31;BYSETPOS=2;COUNT=3"
    );

    expect(local(ends.all())).toEqual(["2011-11-30 09:00", "2011-12-31 09:00", "2012-01-30 09:00"]);
  });

  it("should expand `byWeekNumber` in the days of the calendar year", () => {
    // NOTE: December 30, 2019 is in the first week of 2020.
    expect(yearly("20191230T090000Z", "INTERVAL=2;BYWEEKNO=1;BYDAY=MO")).toEqual([
      "2019-12-30",
      "2021-01-04",
      "2023-01-02",
    ]);
    // NOTE: January 1, 2021 is in the 53rd week of 2020.
    expect(yearly("20210101T090000Z", "BYWEEKNO=53;BYDAY=FR")).toEqual([
      "2021-01-01",
      "2027-01-01",
      "2032-12-31",
    ]);
    // NOTE: January 2, 2011 is a Sunday in the 52nd week of 2010 (a 52-week year, ISO 8601), where
    // rrule.js leaves it out (it counts 53 weeks in 2010).
    expect(
      yuga
        .recurrence(
          "DTSTART:19950101T000000Z\nRRULE:FREQ=YEARLY;BYWEEKNO=52;BYMONTHDAY=-30,-1;BYDAY=SU;COUNT=5"
        )
        .all()
        .map((date) => date.format("YYYY-MM-DD"))
    ).toEqual(["1995-12-31", "2000-01-02", "2000-12-31", "2006-12-31", "2011-01-02"]);
  });
});

const epochIn = (text: string, zone = "UTC") =>
  Number(Temporal.ZonedDateTime.from(`${text}[${zone}]`).epochMilliseconds);

const rdateRule = (options: Partial<core.RecurrenceOptions>, start: core.Yuga) =>
  yuga.recurrence({ frequency: "yearly", count: 1, ...options }, start);
const epochList = (list: readonly core.Yuga[]) => list.map(Number);

describe("Dates and exceptions in the rule's time zone (RFC 5545 RDATE and EXDATE)", () => {
  it("should read a string in a UTC rule's zone, whatever the system's", () => {
    for (const system of ["Pacific/Chatham", "Europe/Berlin", "America/New_York"]) {
      stubSystemZone(system);

      const rule = rdateRule(
        { dates: ["2024-02-03 12:00"], except: ["2024-02-04 09:00"] },
        yuga.tz("2024-01-02 09:00", "UTC")
      );

      expect(iso(rule.options.dates)).toEqual(["2024-02-03T12:00:00+00:00"]);
      expect(rule.options.dates.map(Number)).toEqual([epochIn("2024-02-03T12:00:00")]);
      expect(rule.options.except.map(Number)).toEqual([epochIn("2024-02-04T09:00:00")]);
      expect(epochList(rule.all())).toEqual([
        epochIn("2024-01-02T09:00:00"),
        epochIn("2024-02-03T12:00:00"),
      ]);
    }
  });

  it("should read an excluded string in the zone too", () => {
    stubSystemZone("Pacific/Chatham");

    const rule = yuga.recurrence(
      { frequency: "daily", count: 3, except: ["2024-01-03 09:00"] },
      yuga.tz("2024-01-02 09:00", "UTC")
    );

    expect(iso(rule.all())).toEqual(["2024-01-02T09:00:00+00:00", "2024-01-04T09:00:00+00:00"]);
  });

  it("should resolve a wall clock in a gap or an overlap as yuga.tz and Temporal do", () => {
    const zone = "America/New_York";
    const walls = ["2024-03-10T02:30:00", "2024-11-03T01:30:00", "2024-03-10T03:30:00"];
    const rule = rdateRule(
      { dates: walls.map((wall) => wall.replace("T", " ")) },
      yuga.tz("2024-01-01 09:00", zone)
    );

    expect(epochList(rule.options.dates)).toEqual(
      walls
        .map((wall) =>
          Number(
            Temporal.ZonedDateTime.from(`${wall}[${zone}]`, {
              disambiguation: "compatible",
            }).epochMilliseconds
          )
        )
        .toSorted((a, b) => a - b)
        .filter((epoch, at, list) => list.indexOf(epoch) === at)
    );
    expect(iso(rule.options.dates)).toEqual([
      "2024-03-10T03:30:00-04:00",
      "2024-11-03T01:30:00-04:00",
    ]);
  });

  it("should keep the moment of an instance, a Date, a number and a string with an offset", () => {
    stubSystemZone("Pacific/Chatham");

    const moment = epochIn("2024-02-03T12:00:00");
    const rule = rdateRule(
      {
        dates: [
          yuga.tz("2024-02-03 12:00", "UTC"),
          new Date(moment + 36e5),
          moment + 72e5,
          "2024-02-03T15:00:00Z",
          "2024-02-03T11:00:00+05:00",
        ],
      },
      yuga.tz("2024-01-02 09:00", "America/New_York")
    );

    expect(epochList(rule.options.dates)).toEqual([
      epochIn("2024-02-03T06:00:00"),
      moment,
      moment + 36e5,
      moment + 72e5,
      moment + 36e5 * 3,
    ]);
  });

  it("should put the dates of an all-day rule at their start of day in the zone", () => {
    stubSystemZone("Pacific/Chatham");

    const rule = yuga.recurrence(
      { frequency: "yearly", count: 1, allDay: true, dates: ["2024-02-03 12:00"] },
      yuga.tz("2024-01-02", "America/New_York")
    );

    expect(iso(rule.options.dates)).toEqual(["2024-02-03T00:00:00-05:00"]);
  });

  it("should make the rule invalid for a string it can't read", () => {
    expect(rdateRule({ dates: ["nope"] }, yuga.tz("2024-01-02 09:00", "UTC")).isValid()).toBe(
      false
    );
    expect(rdateRule({ except: ["nope"] }, yuga.tz("2024-01-02 09:00", "UTC")).isValid()).toBe(
      false
    );
  });

  it("should read the dates the same in with(), keep their moment in tz(), and round-trip", () => {
    stubSystemZone("Pacific/Chatham");

    const zone = "America/New_York";
    const rule = rdateRule({ dates: ["2024-02-03 12:00"] }, yuga.tz("2024-01-02 09:00", zone));
    const moment = epochIn("2024-02-03T12:00:00", zone);

    expect(epochList(rule.with({ interval: 2 }).options.dates)).toEqual([moment]);
    expect(epochList(rule.with({ dates: ["2024-02-04 12:00"] }).options.dates)).toEqual([
      epochIn("2024-02-04T12:00:00", zone),
    ]);
    expect(epochList(rule.tz("Asia/Tokyo").options.dates)).toEqual([moment]);
    expect(iso(rule.tz("Asia/Tokyo").options.dates)).toEqual(["2024-02-04T02:00:00+09:00"]);

    const again = yuga.recurrence(rule.toString());

    expect(epochList(again.options.dates)).toEqual([moment]);
    expect(again.toString()).toBe(rule.toString());
  });

  it("should read every string as yuga.tz does in any zone", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom(
          "UTC",
          "America/New_York",
          "Europe/Paris",
          "Asia/Kolkata",
          "Australia/Lord_Howe",
          "Pacific/Chatham",
          "America/Sao_Paulo"
        ),
        fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2040, 0, 1) }),
        fc.boolean(),
        (zone, at, wall) => {
          const text = new Date(at).toISOString().slice(0, 16).replace("T", " ");
          const start = yuga.tz("2024-01-02 09:00", zone);
          const rule = rdateRule(wall ? { dates: [text] } : { except: [text] }, start);

          expect((wall ? rule.options.dates : rule.options.except).map(Number)).toEqual([
            Number(yuga.tz(text, zone).startOf("second")),
          ]);
        }
      )
    );
  });
});

describe("The until of a rule in its time zone", () => {
  it("should read a string in a UTC rule's zone, whatever the system's", () => {
    for (const system of ["Pacific/Chatham", "America/New_York"]) {
      stubSystemZone(system);

      const rule = yuga.recurrence(
        { frequency: "daily", until: "2024-01-04 09:00" },
        yuga.tz("2024-01-02 09:00", "UTC")
      );

      expect(Number(rule.options.until)).toBe(epochIn("2024-01-04T09:00:00"));
      expect(iso(rule.all())).toEqual([
        "2024-01-02T09:00:00+00:00",
        "2024-01-03T09:00:00+00:00",
        "2024-01-04T09:00:00+00:00",
      ]);
    }
  });

  it("should keep the moment of an instance, a Date, a number and a string with an offset", () => {
    stubSystemZone("America/New_York");

    const moment = epochIn("2024-01-04T09:00:00");
    const start = yuga.tz("2024-01-02 09:00", "Europe/Paris");

    for (const end of [
      yuga.tz("2024-01-04 09:00", "UTC"),
      new Date(moment),
      moment,
      "2024-01-04T09:00:00Z",
      "2024-01-04T14:00:00+05:00",
    ]) {
      expect(Number(yuga.recurrence({ frequency: "daily", until: end }, start).options.until)).toBe(
        moment
      );
    }
  });

  it("should resolve a wall clock in a gap or an overlap as Temporal does", () => {
    const zone = "America/New_York";

    for (const wall of ["2024-03-10T02:30:00", "2024-11-03T01:30:00"]) {
      const rule = yuga.recurrence(
        { frequency: "daily", until: wall.replace("T", " ") },
        yuga.tz("2024-01-01 09:00", zone)
      );

      expect(Number(rule.options.until)).toBe(
        Number(
          Temporal.ZonedDateTime.from(`${wall}[${zone}]`, { disambiguation: "compatible" })
            .epochMilliseconds
        )
      );
    }
  });

  it("should put the until of an all-day rule at its start of day in the zone", () => {
    stubSystemZone("Pacific/Chatham");

    const rule = yuga.recurrence(
      { frequency: "daily", allDay: true, until: "2024-01-04 12:00" },
      yuga.tz("2024-01-02", "America/New_York")
    );

    expect(iso([rule.options.until!])).toEqual(["2024-01-04T00:00:00-05:00"]);
    expect(rule.all()).toHaveLength(3);
  });

  it("should round-trip through toString, with() and tz()", () => {
    stubSystemZone("Pacific/Chatham");

    const zone = "America/New_York";
    const rule = yuga.recurrence(
      { frequency: "daily", until: "2024-01-04 09:00" },
      yuga.tz("2024-01-02 09:00", zone)
    );
    const moment = epochIn("2024-01-04T09:00:00", zone);

    expect(Number(rule.options.until)).toBe(moment);
    expect(Number(rule.with({ interval: 2 }).options.until)).toBe(moment);
    expect(Number(rule.with({ until: "2024-01-05 09:00" }).options.until)).toBe(
      epochIn("2024-01-05T09:00:00", zone)
    );
    expect(Number(rule.tz("Asia/Tokyo").options.until)).toBe(moment);
    expect(Number(yuga.recurrence(rule.toString()).options.until)).toBe(moment);
    expect(yuga.recurrence(rule.toString()).toString()).toBe(rule.toString());
  });
});

describe("Times a time zone skips (RFC 5545 3.3.5)", () => {
  it("should move them forward by the length of the gap", () => {
    expect(dailyIn("2024-03-30 02:30", "Europe/Berlin")).toEqual([
      "2024-03-30T02:30:00+01:00",
      "2024-03-31T03:30:00+02:00",
      "2024-04-01T02:30:00+02:00",
    ]);
    // NOTE: Lord Howe skips 30 minutes.
    expect(dailyIn("2024-10-05 02:15", "Australia/Lord_Howe")).toEqual([
      "2024-10-05T02:15:00+10:30",
      "2024-10-06T02:45:00+11:00",
      "2024-10-07T02:15:00+11:00",
    ]);
  });

  it("should have a moment once, in order", () => {
    // NOTE: Samoa skipped December 30, 2011: its 09:00 is the 31st's.
    expect(dailyIn("2011-12-29 09:00", "Pacific/Apia")).toEqual([
      "2011-12-29T09:00:00-10:00",
      "2011-12-31T09:00:00+14:00",
      "2012-01-01T09:00:00+14:00",
    ]);
    // NOTE: 02:00 to 02:29 are 02:30 to 02:59.
    const howe = yuga.tz("2024-10-06 01:58", "Australia/Lord_Howe");

    expect(iso(yuga.recurrence({ frequency: "minutely", count: 4 }, howe).all())).toEqual([
      "2024-10-06T01:58:00+10:30",
      "2024-10-06T01:59:00+10:30",
      "2024-10-06T02:30:00+11:00",
      "2024-10-06T02:31:00+11:00",
    ]);

    const times = { byHour: [2, 3], byMinute: [0, 30] };

    expect(dailyIn("2024-03-09 00:00", "America/New_York", { ...times, count: 6 })).toEqual([
      "2024-03-09T02:00:00-05:00",
      "2024-03-09T02:30:00-05:00",
      "2024-03-09T03:00:00-05:00",
      "2024-03-09T03:30:00-05:00",
      "2024-03-10T03:00:00-04:00",
      "2024-03-10T03:30:00-04:00",
    ]);
    expect(
      dailyIn("2024-03-09 00:00", "America/New_York", {
        ...times,
        byPosition: [1, -1],
        count: 4,
      })
    ).toEqual([
      "2024-03-09T02:00:00-05:00",
      "2024-03-09T03:30:00-05:00",
      "2024-03-10T03:00:00-04:00",
      "2024-03-10T03:30:00-04:00",
    ]);
  });
});

// NOTE: `byPosition` picks its positions on the wall clocks of a period and converts only the ones it
// picks (and the ones around a transition). The oracle is the expansion it replaced: every wall clock
// of a period converted, in order and without duplicates, then the positions. It is built from the
// occurrences of the same rule without `byPosition` (which converts every wall clock), started at the
// first moment of the rule's first period so none is left out, grouped by period.
//
// NOTE: Its parts are all explicit (the times, a day part slower than daily): the defaults from the
// start would differ between the two starts. The time zones skip or repeat times within a day, so a
// moved wall clock stays in its period.

type SetPosFreq = "yearly" | "monthly" | "weekly" | "daily";

type SetPosRule = {
  frequency: SetPosFreq;
  interval: number;
  zone: string;
  start: number;
  byMonth: number[] | null;
  byWeekNumber: number[] | null;
  byYearDay: number[] | null;
  byMonthDay: number[] | null;
  byDay: string[] | null;
  byHour: number[];
  byMinute: number[];
  bySecond: number[];
  byPosition: number[];
  weekStart: "MO" | "SU" | "WE";
  count: number | null;
  until: number | null;
};

/**
 * Whether to report how often the generators reach their edge cases (`FC_STATS=1`, opt-in).
 */
const stats = !!(<{ process?: { env: Record<string, string> } }>globalThis).process?.env[
  "FC_STATS"
];

/**
 * The time zone the tests run in (`TZ`, another in the nightly run), the rules' `"system"`.
 */
const systemZone = Temporal.Now.timeZoneId();

const periodUnits = {
  yearly: "year",
  monthly: "month",
  weekly: "week",
  daily: "day",
} as const;
const horizons = { yearly: 2, monthly: 8, weekly: 8, daily: 12 };
const weekdayCodes = <const>["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const weekdayNames = <const>[
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const wallFormat = "YYYY-MM-DD HH:mm:ss";

const signedTo = (max: number) =>
  fc.oneof(fc.integer({ min: 1, max }), fc.integer({ min: -max, max: -1 }));

// NOTE: Mostly unset, a date part rules out most days of a transition.
const rarely = <T>(item: fc.Arbitrary<T>, maxLength = 3) =>
  fc.oneof(
    { arbitrary: fc.constant(null), weight: 3 },
    fc.uniqueArray(item, { minLength: 1, maxLength })
  );

/**
 * A random rule with `byPosition`, half of its starts within two hours of a transition of the time
 * zone (either side of a time it skips or repeats, the later of a repeated time too) or up to 10
 * days before it. Half of those, and of the pairs of hours around the edges of its 3 days, are on
 * its days only, the transition's at the hours around it.
 */
const setPosRule = (frequency: SetPosFreq): fc.Arbitrary<SetPosRule> =>
  fc
    .record({
      frequency: fc.constant(frequency),
      interval: fc.oneof(fc.constant(1), fc.integer({ min: 1, max: 3 })),
      zone: fc.constantFrom(
        "America/New_York",
        "Australia/Lord_Howe",
        "Europe/Paris",
        "UTC",
        "system"
      ),
      start: fc.tuple(
        fc.integer({ min: Date.UTC(2010, 0, 1), max: Date.UTC(2026, 0, 1) }),
        fc.boolean(),
        fc.oneof(fc.integer({ min: -120, max: 120 }), fc.integer({ min: -14_400, max: 0 })),
        fc.boolean(),
        fc.boolean()
      ),
      byMonth: rarely(fc.integer({ min: 1, max: 12 })),
      byWeekNumber: rarely(signedTo(53)),
      byYearDay: rarely(signedTo(366)),
      byMonthDay: rarely(signedTo(31)),
      byDay: rarely(
        fc.oneof(
          fc.constantFrom(...weekdayCodes),
          fc.tuple(signedTo(5), fc.constantFrom(...weekdayCodes)).map(([n, code]) => `${n}${code}`)
        ),
        5
      ),
      // NOTE: Mostly the hours and minutes DST changes happen in.
      byHour: fc.uniqueArray(
        fc.oneof(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 0, max: 23 })),
        { minLength: 1, maxLength: 3 }
      ),
      byMinute: fc.uniqueArray(fc.constantFrom(0, 30, 0, 30, 15, 45), {
        minLength: 1,
        maxLength: 2,
      }),
      bySecond: fc.constantFrom<number[]>([0], [0], [0, 30]),
      byPosition: fc.uniqueArray(fc.oneof(signedTo(3), signedTo(8)), {
        minLength: 1,
        maxLength: 3,
      }),
      weekStart: fc.constantFrom<"MO" | "SU" | "WE">("MO", "SU", "WE"),
      count: fc.option(fc.integer({ min: 1, max: 20 })),
      // NOTE: The part of the horizon up to `until`, in eighths (a double is mostly near 0, a rule
      // that ends at its start).
      until: fc.option(fc.integer({ min: 1, max: 8 }).map((eighths) => eighths / 8)),
    })
    .map((rule) => {
      const { zone } = rule;
      const [epoch, near, minutes, edges, around] = rule.start;
      const minute = Math.floor(epoch / 6e4) * 6e4;
      const id = zone === "system" ? systemZone : zone;
      // NOTE: A transition of the time zone after the epoch, moved by the minutes.
      const transition =
        (near || edges) && zone !== "UTC"
          ? new Temporal.ZonedDateTime(BigInt(minute) * 1_000_000n, id).getTimeZoneTransition(
              "next"
            )?.epochMilliseconds
          : undefined;
      // NOTE: The addon converts the wall clocks within 3 days of a transition only. Two hours an
      // offset apart, one on each side of an edge (the hour of the transition in UTC, before it in
      // a time zone east of UTC, after it west), the epoch of the inner one is the other's wall
      // clock as UTC.
      const offsets = [-1, 1].map(
        (side) =>
          new Temporal.ZonedDateTime(BigInt((transition ?? 0) + side) * 1_000_000n, id)
            .offsetNanoseconds / 36e11
      );
      const hour = new Date(transition ?? 0).getUTCHours() - Number(offsets[0]! < 0);
      const offset = offsets[Math.abs(minutes) % 2]!;
      // NOTE: The wall clocks a transition skips, repeats, or moves onto the next ones (`byPosition`
      // counts those once): the hour before it and the 2 after it.
      const wall =
        around && !edges && transition !== undefined
          ? new Temporal.ZonedDateTime(BigInt(transition - 1) * 1_000_000n, id)
          : undefined;
      const byHour =
        edges && transition !== undefined
          ? [hour, hour - offset].map((item) => (Math.floor(item) + 24) % 24)
          : wall
            ? [0, 1, 2].map((item) => (wall.hour + item) % 24)
            : rule.byHour;
      // NOTE: Those hours on their days only (the edges', the transition's), so that the positions
      // reach them: the months and days (yearly), the days (monthly), the weekdays (weekly).
      const days =
        around && transition !== undefined
          ? (edges ? [-3, 3] : [0]).map((side) => {
              const date = new Date(
                transition + side * 864e5 + (wall?.offsetNanoseconds ?? 0) / 1e6
              );

              return <const>[date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCDay()];
            })
          : undefined;
      const pick = (at: 0 | 1 | 2) => [...new Set(days!.map((day) => day[at]))];
      // NOTE: The parts RFC 5545 allows in each frequency, the nth weekdays in monthly and yearly
      // rules only (without `byWeekNumber`).
      const byWeekNumber = frequency === "yearly" && !days ? rule.byWeekNumber : null;
      const byYearDay = frequency === "yearly" && !days ? rule.byYearDay : null;
      const byMonthDay =
        frequency === "weekly"
          ? null
          : !days
            ? rule.byMonthDay
            : frequency === "daily"
              ? null
              : pick(1);
      const byDay = days
        ? frequency === "weekly"
          ? pick(2).map((weekday) => weekdayCodes[weekday]!)
          : null
        : rule.byDay && [
            ...new Set(
              frequency === "weekly" || frequency === "daily" || byWeekNumber
                ? rule.byDay.map((code) => code.slice(-2))
                : rule.byDay
            ),
          ];

      return Object.assign(rule, {
        // NOTE: The edges and the hours around a transition a few days before it, so that the rule
        // reads them.
        start:
          transition === undefined
            ? minute
            : transition + (edges || wall ? -4 * 864e5 - (minutes % 1440) * 6e4 : minutes * 6e4),
        byHour,
        byMinute: edges && transition !== undefined ? [30] : rule.byMinute,
        byMonth: days ? (frequency === "yearly" ? pick(0) : null) : rule.byMonth,
        byWeekNumber,
        byYearDay,
        byMonthDay,
        // NOTE: A day part, the default would be the start's (`byWeekNumber` alone is on its weekday).
        byDay: byYearDay || byMonthDay || byDay || frequency === "daily" ? byDay : ["SU", "WE"],
      });
    });

/**
 * An instance in a time zone (`"system"` is the system's).
 */
const inZone = (input: number | string, zone: string) =>
  zone === "system" ? yuga(input) : yuga.tz(input, zone);

/**
 * The options of a rule and its start, and the end the oracle reads up to: the rule's `until`
 * within the horizon of the frequency, or the horizon of a rule with a `count` (RFC 5545 has
 * either).
 */
/**
 * A `byDay` item of an RFC 5545 code (`"-1FR"`).
 */
const dayOf = (code: string): core.RecurrenceDay => {
  const ordinal = parseInt(code, 10);
  const weekday = weekdayNames[weekdayCodes.indexOf(<never>code.slice(-2))]!;

  return ordinal ? { weekday, nth: ordinal } : weekday;
};

const setPosOptions = ({
  zone,
  start: epoch,
  until: at,
  count,
  byDay,
  weekStart,
  ...rule
}: SetPosRule) => {
  const first = inZone(epoch, zone);
  const horizon = first.add(horizons[rule.frequency], periodUnits[rule.frequency]).valueOf();
  const end = inZone(at === null ? horizon : epoch + Math.floor((horizon - epoch) * at), zone);
  const options = {
    ...rule,
    byDay: byDay && byDay.map(dayOf),
    weekStart: weekdayNames[weekdayCodes.indexOf(weekStart)]!,
    ...(count === null ? { until: end } : { count }),
  };

  return { options, first, end: count === null ? end : inZone(horizon, zone) };
};

/**
 * The period of a date, a number in order.
 */
const periodKey = (date: core.Yuga, frequency: SetPosFreq, weekStart: number) => {
  const days = Date.UTC(date.year(), date.month(), date.date()) / 864e5;

  return frequency === "yearly"
    ? date.year()
    : frequency === "monthly"
      ? date.year() * 12 + date.month()
      : frequency === "weekly"
        ? days - ((((days + 4 - weekStart) % 7) + 7) % 7)
        : days;
};

/**
 * The occurrences (epochs) of a rule up to `end` as it expanded before: every wall clock of a
 * period converted, then the positions.
 */
const everyWallClock = (
  options: core.RecurrenceOptions & { frequency: SetPosFreq },
  first: core.Yuga<"format">,
  end: core.Yuga
) => {
  const { frequency, byPosition, count, until: _, ...rest } = options;
  const zone = first.$z ?? "system";
  const weekStart = weekdayNames.indexOf(options.weekStart!);
  // NOTE: The first moment of the start's period, and the end of the period of `end`.
  const from =
    frequency === "yearly"
      ? `${first.year()}-01-01`
      : frequency === "monthly"
        ? first.format("YYYY-MM-01")
        : yuga.utc(periodKey(first, frequency, weekStart) * 864e5).format("YYYY-MM-DD");
  const every = yuga.recurrence(
    { frequency, ...rest, until: end.add(1, periodUnits[frequency]) },
    inZone(from, zone)
  );
  const periods = new Map<number, number[]>();

  for (const date of every.all()) {
    // NOTE: The start keeps its offset at a time the time zone repeats, the later one.
    const epoch =
      date.valueOf() < first.valueOf() &&
      date.valueOf() + 864e5 > first.valueOf() &&
      date.format(wallFormat) === first.format(wallFormat)
        ? first.valueOf()
        : date.valueOf();
    const period = periodKey(date, frequency, weekStart);

    periods.set(period, [...(periods.get(period) ?? []), epoch]);
  }

  const result: number[] = [];
  let yielded = -Infinity;

  for (const epochs of periods.values()) {
    const sorted = [...new Set(epochs)].toSorted((a, b) => a - b);
    const positions = new Set<number>();

    for (const position of [byPosition!].flat()) {
      const index = position > 0 ? position - 1 : sorted.length + position;

      if (index >= 0 && index < sorted.length) positions.add(index);
    }

    for (const index of [...positions].toSorted((a, b) => a - b)) {
      const epoch = sorted[index]!;

      if (epoch < first.valueOf() || epoch <= yielded) continue;
      if (epoch > end.valueOf()) return result.slice(0, count ?? Infinity);

      result.push((yielded = epoch));
    }
  }

  return result.slice(0, count ?? Infinity);
};

/**
 * An RFC 5545 example with `BYSETPOS` (3.8.5.3) in New York at 09:00, its times explicit.
 */
const rfcSetPos = (
  byDay: string[],
  byPosition: number[],
  date: number,
  count: number | null
): SetPosRule => ({
  frequency: "monthly",
  interval: 1,
  zone: "America/New_York",
  start: Date.UTC(1997, 8, date, 13),
  byMonth: null,
  byWeekNumber: null,
  byYearDay: null,
  byMonthDay: null,
  byDay,
  byHour: [9],
  byMinute: [0],
  bySecond: [0],
  byPosition,
  weekStart: "MO",
  count,
  until: null,
});

/**
 * A rule in New York with its times explicit, the rest of `rfcSetPos`'s.
 */
const dstSetPos = (rule: Partial<SetPosRule>): SetPosRule => ({
  ...rfcSetPos([], [1], 1, null),
  byDay: null,
  ...rule,
});

// NOTE: The wall clocks a spring forward moves onto later ones (the first is a week before it), a
// half-hour one (Lord Howe), and a start at the later of a repeated time.
const dstExamples = [
  dstSetPos({
    frequency: "weekly",
    start: Date.UTC(2013, 2, 3, 12),
    byDay: ["SU"],
    byHour: [2, 3, 4],
    byMinute: [0, 30],
    byPosition: [3],
    count: 10,
  }),
  dstSetPos({
    frequency: "daily",
    start: Date.UTC(2024, 2, 9, 12),
    byHour: [2, 3],
    byMinute: [0, 30],
    byPosition: [3, -1],
  }),
  dstSetPos({
    frequency: "daily",
    zone: "Australia/Lord_Howe",
    start: Date.UTC(2024, 9, 4),
    byHour: [2],
    byMinute: [0, 30],
    byPosition: [2],
  }),
  // NOTE: The wall clocks an offset apart on either side of the 3 days around a transition, the
  // epoch of the converted one is the other's wall clock as UTC (both occurrences).
  dstSetPos({
    zone: "Europe/Paris",
    start: Date.UTC(2024, 1, 29, 23, 30),
    byDay: ["TH"],
    byHour: [0, 1],
    byMinute: [30],
    byPosition: [7, 8],
    count: 2,
  }),
  dstSetPos({
    start: Date.UTC(2024, 2, 1, 10),
    byDay: ["WE"],
    byHour: [5, 9],
    byPosition: [-6, -5],
    count: 2,
  }),
  dstSetPos({
    frequency: "daily",
    start: Date.UTC(2024, 10, 3, 6, 30),
    byHour: [1],
    byMinute: [30],
    byPosition: [1],
    count: 3,
  }),
];

const rfcThird = rfcSetPos(["TU", "WE", "TH"], [3], 4, 3);
const rfcSecondToLast = rfcSetPos(["MO", "TU", "WE", "TH", "FR"], [-2], 29, null);

/**
 * The first 7 occurrences of an example.
 */
const rfcDates = (rule: SetPosRule) => {
  const { options, first } = setPosOptions(rule);

  return local(yuga.recurrence(options, first).all(7));
};

const firstAndLastWeekdays = (zone: string) =>
  yuga.recurrence(
    `DTSTART;TZID=${zone}:20240101T090000\n` +
      "RRULE:FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=1,-1;COUNT=200"
  );

// NOTE: 2024 has 366 days and 12 wall clocks, its first is before the start: 378 candidates without
// an occurrence. The position reads one of them.
const firstOfQuarters = (maximumCandidates: number) =>
  yuga.recurrence(
    {
      frequency: "yearly",
      byMonth: [1, 4, 7, 10],
      byMonthDay: [1, 15, -1],
      byPosition: 1,
      maximumCandidates,
    },
    yuga.utc("2024-06-01")
  );

describe("byPosition against every wall clock converted", () => {
  // NOTE: A property for each frequency.
  const examples = [rfcThird, rfcSecondToLast, ...dstExamples];

  describe.each(<SetPosFreq[]>["yearly", "monthly", "weekly", "daily"])("%s", (frequency) => {
    test.prop([setPosRule(frequency)], {
      numRuns: 100,
      // NOTE: "The third instance into the month of one of Tuesday, Wednesday, or Thursday, for the
      // next 3 months", "The second-to-last weekday of the month" (monthly), and the DST ones.
      examples: examples.filter((rule) => rule.frequency === frequency).map((rule) => [rule]),
    })("should pick the same occurrences", (rule) => {
      const { options, first, end } = setPosOptions(rule);
      // NOTE: perf, a rule with a `count` that never occurs (its positions past a period's wall
      // clocks, or parts that rule out every day) would scan to the caps, thousands of years. The
      // start's period to the horizon's is `horizons[frequency] + 1` periods, the cap ends a scan only
      // past that many without an occurrence: it changes nothing the oracle lists.
      const occurrences = yuga
        .recurrence({ ...options, maximumIterations: horizons[frequency] + 1 }, first)
        .all();
      const expected = everyWallClock(options, first, end);

      // NOTE: A rule with a `count` can go on past the horizon, the oracle lists the ones before it.
      expect(
        occurrences
          .slice(0, rule.count === null ? Infinity : expected.length)
          .map((date) => date.valueOf())
      ).toEqual(expected);
      expect(new Set(occurrences.map((date) => date.$z))).toEqual(
        new Set(occurrences.length ? [first.$z] : [])
      );
    });
  });

  it("should list the RFC 5545 examples", () => {
    expect(rfcDates(rfcThird)).toEqual([
      "1997-09-04 09:00",
      "1997-10-07 09:00",
      "1997-11-06 09:00",
    ]);
    expect(rfcDates(rfcSecondToLast)).toEqual([
      "1997-09-29 09:00",
      "1997-10-30 09:00",
      "1997-11-27 09:00",
      "1997-12-30 09:00",
      "1998-01-29 09:00",
      "1998-02-26 09:00",
      "1998-03-30 09:00",
    ]);
  });
  it("should keep the wall clocks an offset apart around the edges of a transition's 3 days", () => {
    expect(
      local(
        yuga
          .recurrence(
            "DTSTART;TZID=Europe/Paris:20240301T003000\n" +
              "RRULE:FREQ=MONTHLY;BYDAY=TH;BYHOUR=0,1;BYMINUTE=30;BYSECOND=0;BYSETPOS=7,8;COUNT=2"
          )
          .all()
      )
    ).toEqual(["2024-03-28 00:30", "2024-03-28 01:30"]);
    expect(
      local(
        yuga
          .recurrence(
            "DTSTART;TZID=America/New_York:20240301T050000\n" +
              "RRULE:FREQ=MONTHLY;BYDAY=WE;BYHOUR=5,9;BYMINUTE=0;BYSECOND=0;BYSETPOS=-6,-5;COUNT=2"
          )
          .all()
      )
    ).toEqual(["2024-03-13 05:00", "2024-03-13 09:00"]);
  });

  it("should convert only the wall clocks it picks, and the ones around a transition", () => {
    const fromWall = vi.spyOn(yuga.$, "fromWall");

    try {
      // NOTE: A year has 261 weekdays (more than 26,000 in 100 years), New York two transitions:
      // the weekdays within 3 days of each, about 10.
      expect(firstAndLastWeekdays("UTC").all()).toHaveLength(200);
      // NOTE: The occurrences, and the start's `DTSTART`.
      expect(fromWall.mock.calls.length).toBeLessThanOrEqual(201);
      fromWall.mockClear();
      expect(firstAndLastWeekdays("America/New_York").all()).toHaveLength(200);
      expect(fromWall.mock.calls.length).toBeLessThan(100 * 16);
    } finally {
      fromWall.mockRestore();
    }
  });

  it("should count the wall clocks it doesn't read toward `maximumCandidates`", () => {
    expect(firstOfQuarters(377).all(1)).toEqual([]);
    expect(firstOfQuarters(378).all(1)[0]!.format("YYYY-MM-DD")).toBe("2025-01-01");
  });
});

// NOTE: Opt-in (`pnpm test:edge-cases`, and the nightly run): how often the generator above reaches
// what it is shaped for, the occurrences next to a transition. A change to it that stops reaching
// them passes every property on the fixed seed, this shows it.
describe.runIf(stats)("byPosition edge cases (FC_STATS=1)", () => {
  it.each(<SetPosFreq[]>["yearly", "monthly", "weekly", "daily"])(
    "should reach the occurrences next to a transition (%s)",
    async (frequency) => {
      const counts: Record<string, number> = {};
      const runs = 300;

      const result = await fc.statistics(
        setPosRule(frequency),
        (rule) => {
          const { options, first } = setPosOptions(rule);
          const id = rule.zone === "system" ? systemZone : rule.zone;
          const occurrences = yuga
            .recurrence({ ...options, maximumIterations: horizons[frequency] + 1 }, first)
            .all();
          // NOTE: The transitions from the start to the last occurrence (and one after).
          const transitions: number[] = [];

          for (
            let at: Temporal.ZonedDateTime | null = new Temporal.ZonedDateTime(
              BigInt(first.valueOf()) * 1_000_000n,
              id
            );
            (at = at.getTimeZoneTransition("next")) &&
            transitions.length < 50 &&
            !(transitions.at(-1)! > (occurrences.at(-1)?.valueOf() ?? first.valueOf()));
          )
            transitions.push(at.epochMilliseconds);

          const near = (hours: number) =>
            occurrences.some((date) =>
              transitions.some((at) => Math.abs(date.valueOf() - at) <= hours * 36e5)
            );
          const label = !occurrences.length
            ? "no occurrence"
            : near(3)
              ? "an occurrence within 3 hours of a transition"
              : near(72)
                ? "an occurrence within 3 days of a transition"
                : "occurrences away from transitions";

          counts[label] = (counts[label] ?? 0) + 1;

          return label;
        },
        { numRuns: runs }
      );

      fc.logStatistics(result, (line) => console.log(`byPosition ${frequency}: ${line}`));

      expect(counts["an occurrence within 3 hours of a transition"] ?? 0).toBeGreaterThan(0);
    }
  );
});

describe("Never throwing", () => {
  it("should read a frequency the same as a unit, an unknown one is invalid", () => {
    expect(yuga.recurrence({ frequency: <never>"isoWeek" }, "2024-01-01").options.frequency).toBe(
      "weekly"
    );
    expect(yuga.recurrence({ frequency: <never>"day" }, "2024-01-01").options.frequency).toBe(
      "daily"
    );

    for (const frequency of ["fortnightly", "", 5, null, Symbol("daily"), 1n, {}, []]) {
      expectInvalid(yuga.recurrence({ frequency: <never>frequency }, "2024-01-01"));
    }

    expectInvalid(yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=FORTNIGHTLY"));
  });

  it("should make an invalid rule from options it can't read", () => {
    const { Temporal } = <{ Temporal?: { Now: { instant: () => unknown } } }>globalThis;

    for (const input of [
      undefined,
      null,
      5,
      Symbol("rule"),
      Object.create(null),
      { frequency: "daily", count: 5n },
      { frequency: "daily", interval: 0 },
      { frequency: "daily", byMonth: [2n] },
      { frequency: "daily", byDay: Symbol("monday") },
      { frequency: "daily", dates: 5 },
      { frequency: "daily", start: Symbol("start") },
      {
        frequency: "daily",
        start: Temporal?.Now.instant() ?? Symbol("instant"),
        until: new Map(),
      },
    ]) {
      expectInvalid(yuga.recurrence(<never>input));
      // NOTE: About as fast as reading a valid rule and its occurrences, nothing is expanded (a
      // `dates` that isn't a list is a caught `TypeError`, its stack is the slowest of these).
      checkRatio(
        () => yuga.recurrence(<never>input),
        () => yuga.recurrence({ frequency: "daily", count: 5 }, "2024-01-01").all(),
        10
      );
    }

    const rule = yuga.recurrence({ frequency: "daily" }, "2024-01-01");

    expect(rule.isValid()).toBe(true);
    expectInvalid(rule.tz("Nowhere/Never"));
    expectInvalid(rule.tz(<never>Symbol("zone")));
  });

  // NOTE: One test per rule, each in the default timeout. A rule no day matches ends at once (see
  // `compile`), one with times it never lands on (`FREQ=HOURLY;INTERVAL=2;BYHOUR=1`, at even hours)
  // runs to `maximumIterations`, the others find occurrences or end with their range.
  // NOTE: These and the next test are skipped by mutation testing (`vitest.mutation.config.ts`),
  // Stryker's instrumentation makes a run to the caps slower than the timeout. Its own timeout still
  // catches a mutant that hangs.
  const starts = [undefined, "2024-01-01", 8.64e15 - 5000, -8.64e15, "9999-12-31"];
  const args: unknown[][] = [
    [],
    [1n],
    [Symbol("at"), Symbol("to")],
    ["+200000-01-01"],
    [1n, { roundingMode: "bogus" }],
    ["2024-01-01", "9999-01-01"],
  ];

  it.skipIf(import.meta.env["MUTATION"]).each(<
    [string, { starts: unknown[]; args: unknown[][] }][]
  >[
    ["FREQ=MINUTELY;BYDAY=MO", { starts, args }],
    ["FREQ=SECONDLY", { starts, args }],
    ["FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30", { starts, args }],
    ["FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30", { starts, args }],
    ["FREQ=HOURLY;INTERVAL=2;BYHOUR=1", { starts, args }],
    ["FREQ=DAILY;COUNT=1e21", { starts, args }],
    ["FREQ=DAILY;INTERVAL=0", { starts, args }],
    ["FREQ=DAILY;UNTIL=99999999T000000Z", { starts, args }],
    ["FREQ=MONTHLY;BYDAY=60MO", { starts, args }],
    ["FREQ=SECONDLY;COUNT=999999999", { starts, args }],
  ])("should end every query fast: %s", (text, sweep) => {
    const queries = ["next", "previous", "between", "all", "contains", "count"] as const;
    // NOTE: None throws, and none does more than 60 times the work of expanding 10,000 occurrences.
    // The most is `all()` of an endless rule, run to `maximumOccurrences`.
    const base = workOf(
      yuga.recurrence({ frequency: "minutely", count: 1e4 }, "2024-01-01"),
      (rule) => rule.all()
    );
    const budget = 60 * base;
    // NOTE: The queries over it, by name.
    const over: string[] = [];

    // NOTE: Every occurrence is counted 4 times or more (a step, `until`, a wall clock), the counts
    // still reach the steps.
    expect(base).toBeGreaterThanOrEqual(4e4);

    for (const start of sweep.starts) {
      let rule = yuga.recurrence(text, <never>start);

      for (const list of sweep.args) {
        for (const query of queries) {
          const run = (of: Rule) => (<(...args: unknown[]) => unknown>of[query]).apply(of, list);

          if (workOf(rule, run, budget) > budget) {
            over.push(`${String(start)}: ${query}(${list.map(String).join(", ")})`);
            // NOTE: A query stopped over budget leaves the rule's expansion half done, the next
            // ones get a new rule.
            rule = yuga.recurrence(text, <never>start);
          }
        }
      }
    }

    expect(over).toEqual([]);
  });

  it.skipIf(import.meta.env["MUTATION"])("should keep the caps under twice their defaults", () => {
    const caps = {
      maximumIterations: 1e21,
      maximumCandidates: 1e21,
      maximumOccurrences: 1e21,
    };
    const rule = yuga.recurrence({ frequency: "secondly", ...caps }, "2024-01-01");
    // NOTE: Both are at even hours and never at 1 AM: the first on every day, it runs to
    // `maximumIterations`, the next on the days of February 29 on a Monday (one every 28 years or so),
    // it runs to `maximumCandidates`.
    const evenHours = yuga.recurrence(
      { frequency: "hourly", interval: 2, byHour: 1, ...caps },
      "2024-01-01"
    );
    const never = yuga.recurrence(
      {
        frequency: "hourly",
        interval: 2,
        byHour: 1,
        byMonth: 2,
        byMonthDay: 29,
        byDay: "monday",
        ...caps,
      },
      "2024-01-01"
    );
    const daily = yuga.recurrence({ frequency: "daily" }, "2024-01-01");

    expect(rule.options).toMatchObject({
      maximumIterations: 2e4,
      maximumCandidates: 2e6,
      maximumOccurrences: 2e5,
    });
    // NOTE: About 150 ms each, not timed: coverage makes them up to 8 times slower in CI.
    expect(rule.all()).toHaveLength(2e5);
    expect(rule.between("2024-01-01", "2025-01-01")).toHaveLength(2e5);
    expect(evenHours.next()).toBeNull();
    expect(never.next()).toBeNull();
    expect(daily.all(<never>1n)).toHaveLength(1);
    expect(daily.all(<never>Symbol("limit"))).toEqual([]);
  });
});

/**
 * Monthly and yearly rules from an ISO start, built after the global chronology changes.
 */
const monthlyFrom = () =>
  yuga.recurrence({ frequency: "monthly", count: 4 }, yuga.utc("2024-01-31T10:00:00"));
const yearlyFrom = () => yuga.recurrence({ frequency: "yearly" }, yuga.utc("2024-01-31T10:00:00"));

describe("recurrence in another chronology", () => {
  afterEach(() => {
    yuga.chronology("iso8601");
    yuga.locale("en");
  });

  // NOTE: RFC 5545's calendar is the ISO one: a global chronology (`yugajs/addons/chronology`)
  // read the periods of a rule in Persian years and months against its ISO start.
  it.each([() => yuga.chronology("persian"), () => yuga.locale("fa-u-ca-persian")])(
    "should expand the ISO periods with another global chronology (%#)",
    (set) => {
      const expected = monthlyFrom().all().map(String);
      const between = monthlyFrom()
        .between(yuga.utc("2024-03-01"), yuga.utc("2024-12-31"))
        .map(String);
      const after = String(monthlyFrom().next(yuga.utc("2024-04-01")));

      set();

      expect(monthlyFrom().all().map(String)).toEqual(expected);
      expect(
        monthlyFrom().between(yuga.utc("2024-03-01"), yuga.utc("2024-12-31")).map(String)
      ).toEqual(between);
      expect(String(monthlyFrom().next(yuga.utc("2024-04-01")))).toBe(after);
      expect(
        monthlyFrom()
          .all()
          .map((date) => date.chronology())
      ).toEqual(Array(4).fill("iso8601"));

      // NOTE: A period far from the start is found from its index (the ISO year and month).
      expect(yearlyFrom().next(yuga.utc("2090-06-01"))?.toISOString()).toBe(
        "2091-01-31T10:00:00.000Z"
      );
      expect(
        yearlyFrom().between(yuga.utc("2090-01-01"), yuga.utc("2092-12-31")).map(String)
      ).toEqual(
        [2090, 2091, 2092].map((year) =>
          String(yuga.utc(`${year}-01-31T10:00:00`).chronology("iso8601"))
        )
      );
    }
  );
});

describe.runIf(inspect)("inspect", () => {
  it.each([
    "DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=DAILY;COUNT=3",
    "DTSTART:20240101T090000Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE\nEXDATE:20240103T090000Z",
    "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1",
  ])("should inspect %j as its RFC 5545 text", (text) => {
    expect(inspect!(yuga.recurrence(text))).toBe(`Recurrence<${text}>`);
  });

  it("should inspect an invalid rule", () => {
    expect(inspect!(yuga.recurrence("garbage"))).toBe("Recurrence<Invalid Recurrence>");
    expect(inspect!(yuga.recurrence(<never>{ frequency: "never" }))).toBe(
      "Recurrence<Invalid Recurrence>"
    );
  });
});

describe("The cached system time zone", () => {
  it("should repeat in the zone core cached, not the live one", () => {
    stubSystemZone("Europe/Berlin");

    const rule = yuga.recurrence({ frequency: "daily", count: 3 }, yuga("2024-03-30T09:00"));

    expect(rule.all().map(Number)).toEqual(
      yuga
        .recurrence({ frequency: "daily", count: 3 }, yuga.tz("2024-03-30T09:00", "Europe/Berlin"))
        .all()
        .map(Number)
    );
    expect(rule.all().map((date) => date.format("HH:mm"))).toEqual(["09:00", "09:00", "09:00"]);
  });
});

// NOTE: The days and milliseconds the interval addon reads.
const units = (rule: Rule) => (<{ $u: [number, number] | null }>(<unknown>rule)).$u;
const make = (duration: core.RecurrenceOptions["duration"]) =>
  yuga.recurrence({ frequency: "weekly", byDay: ["monday"], duration }, "2024-01-01 09:00");

const alarm = (trigger: string) => `BEGIN:VALARM\nACTION:DISPLAY\n${trigger}\nEND:VALARM`;

describe("Durations (#302)", () => {
  const weekly = { frequency: "weekly", byDay: ["monday"] } as const;
  const start = "2024-01-01 09:00";

  it("should read milliseconds, ISO 8601 text and durations", () => {
    expect(make(36e5).options.duration).toBe("PT1H");
    expect(make("PT1H").options.duration).toBe("PT1H");
    expect(make("PT1H30M").options.duration).toBe("PT1H30M");
    expect(make("P1DT2H").options.duration).toBe("P1DT2H");
    expect(make("P2W").options.duration).toBe("P2W");
    expect(make("P1W1D").options.duration).toBe("P8D");
    expect(make("PT2.0S").options.duration).toBe("PT2S");
    expect(make("pt3,0s").options.duration).toBe("PT3S");
    expect(make("+PT1M").options.duration).toBe("PT1M");
    expect(make(0).options.duration).toBe("PT0S");
    expect(make("P0D").options.duration).toBe("PT0S");
    expect(make(26 * 36e5).options.duration).toBe("PT26H");
    expect(make(yuga.duration({ hours: 1, minutes: 30 })).options.duration).toBe("PT1H30M");
    expect(make(yuga.duration("P1DT2H")).options.duration).toBe("P1DT2H");
    expect(make(yuga.duration("P2W")).options.duration).toBe("P2W");
    expect(make(yuga.duration({ weeks: 1, days: 2, seconds: 3 })).options.duration).toBe("P9DT3S");
    expect(make(yuga.duration(5e3)).options.duration).toBe("PT5S");
  });

  it("should make a rule with a duration of a fraction of a second invalid", () => {
    // NOTE: RFC 5545 has whole seconds only.
    for (const duration of [
      "PT1.5S",
      "pt0,5s",
      "PT1.001S",
      59999.9,
      0.5,
      0.4,
      1500,
      1500.5,
      yuga.duration(1500.5),
      yuga.duration({ milliseconds: 1.6 }),
      yuga.duration({ seconds: 1.5 }),
      yuga.duration("PT0.5S"),
      yuga.duration(1500),
      yuga.duration(1.5, "s"),
      yuga.duration({ days: 1, milliseconds: 1 }),
    ]) {
      const rule = make(duration);

      expect(rule.isValid()).toBe(false);
      expect(rule.duration).toBeNull();
      expect(rule.toString()).not.toContain("DURATION:PT");
    }

    // NOTE: A float error of a fraction of a millisecond isn't a fraction of a second.
    expect(make({ hours: 0.1 }).options.duration).toBe("PT6M");
    expect(make(yuga.duration({ hours: 0.1 })).options.duration).toBe("PT6M");
    expect(make("PT1.0S").options.duration).toBe("PT1S");
    expect(make(yuga.duration({ seconds: 1.5 }).add(500, "ms")).options.duration).toBe("PT2S");
    expect(yuga.recurrence("FREQ=DAILY\nDURATION:PT1.5S", start).isValid()).toBe(false);
  });

  it("should keep days and weeks nominal, not 24 hours", () => {
    expect(units(make("P1D"))).toEqual([1, 0]);
    expect(units(make("P1W"))).toEqual([7, 0]);
    expect(units(make("P1DT2H"))).toEqual([1, 72e5]);
    expect(units(make("PT24H"))).toEqual([0, 864e5]);

    for (const text of ["P1D", "P1W", "P2W", "P3D", "P1DT2H", "PT24H", "P1DT1S"]) {
      const back = yuga.recurrence(make(text).toString());

      expect(make(text).toString().split("\n").at(-1)).toBe(`DURATION:${text}`);
      expect(back.options.duration).toBe(text);
      expect(units(back)).toEqual(units(make(text)));
      expect(back.toString()).toBe(make(text).toString());
    }
  });

  it("should read `duration` as a duration, its days staying days", () => {
    for (const [input, text] of [
      ["P1D", "P1D"],
      ["PT1H30M", "PT1H30M"],
      ["P1DT2H", "P1DT2H"],
      [36e5, "PT1H"],
    ] as const) {
      const { duration } = make(input);

      expect(yuga.isDuration(duration)).toBe(true);
      expect((<core.Duration>duration).toISOString()).toBe(text);
    }

    expect((<core.Duration>make("P1D").duration).asDays()).toBe(1);
    // NOTE: A week count is days in a duration.
    expect((<core.Duration>make("P2W").duration).toISOString()).toBe("P14D");
    expect(make("P2W").options.duration).toBe("P2W");
    expect(make("P1D").with({ duration: make("P1DT2H").duration }).options.duration).toBe("P1DT2H");
    expect(make("P1D").with({ duration: "PT2H" }).options.duration).toBe("PT2H");
  });

  it("should read `duration` as text without the duration addon", () => {
    const fresh = core.with(recurrence);

    const rule = fresh.recurrence({ frequency: "weekly", duration: "P1DT2H" }, "2024-01-01 09:00");

    expect(rule.duration).toBe("P1DT2H");
    expect(fresh.recurrence({ frequency: "weekly" }, "2024-01-01 09:00").duration).toBeNull();
    expect(
      fresh.recurrence({ frequency: "weekly", duration: "bogus" }, "2024-01-01").duration
    ).toBeNull();

    // NOTE: A factory with the duration addon reads it as a duration.
    const withDuration = fresh.with(durations);
    const read = withDuration.recurrence({ frequency: "weekly", duration: "P1DT2H" }, "2024-01-01");

    expect(withDuration.isDuration(read.duration)).toBe(true);
    expect((<core.Duration>read.duration).toISOString()).toBe("P1DT2H");
  });

  it("should have no duration unless it is set", () => {
    const rule = yuga.recurrence(weekly, start);

    expect(rule.duration).toBeNull();
    expect(rule.options.duration).toBeNull();
    expect(yuga.recurrence({ ...weekly, duration: null }, start).duration).toBeNull();
    expect(yuga.recurrence(weekly, start).toString()).not.toContain("DURATION");
  });

  it("should read a duration of milliseconds or a unit of fixed length as exact time", () => {
    expect(make(yuga.duration(26 * 36e5)).options.duration).toBe("PT26H");
    expect(make(yuga.duration(5, "hours")).options.duration).toBe("PT5H");
    expect(make(yuga.duration(90, "m")).options.duration).toBe("PT1H30M");
    expect(make(yuga.duration(90, "seconds")).options.duration).toBe("PT1M30S");
    expect(make(yuga.duration(5e3, "ms")).options.duration).toBe("PT5S");
    expect(make(yuga.duration(40 * 864e5)).options.duration).toBe("PT960H");
    expect(make(yuga.duration(4e11)).options.duration).toBe("PT111111H6M40S");
    expect(make(yuga.duration(36e5).add(25, "h")).options.duration).toBe("PT26H");
    expect(make(yuga.duration(48 * 36e5).subtract(1, "h")).options.duration).toBe("PT47H");
    expect(make(yuga.duration(36e5).add(yuga.duration(36e5))).options.duration).toBe("PT2H");
    expect(units(make(yuga.duration(26 * 36e5)))).toEqual([0, 26 * 36e5]);
    // NOTE: A copy is the same duration.
    expect(units(make(yuga.duration(yuga.duration(26 * 36e5))))).toEqual([0, 26 * 36e5]);
    expect(units(make(yuga.duration(26 * 36e5).clone()))).toEqual([0, 26 * 36e5]);
    expect(units(make(yuga.duration({ hours: 26 }).clone()))).toEqual([0, 26 * 36e5]);
    expect(units(make(yuga.duration(26 * 36e5).locale("fr")))).toEqual([0, 26 * 36e5]);
  });

  it("should keep the days of a duration of days, weeks, parts or ISO text nominal", () => {
    expect(units(make(yuga.duration({ days: 1, hours: 2 })))).toEqual([1, 72e5]);
    expect(units(make(yuga.duration("P31D")))).toEqual([31, 0]);
    expect(units(make(yuga.duration({ days: 31 })))).toEqual([31, 0]);
    expect(units(make(yuga.duration(31, "d")))).toEqual([31, 0]);
    expect(units(make(yuga.duration(31, "days")))).toEqual([31, 0]);
    expect(units(make(yuga.duration(5, "weeks")))).toEqual([35, 0]);
    expect(make(yuga.duration(31, "d")).options.duration).toBe("P31D");
    expect(make(yuga.duration(2, "w")).options.duration).toBe("P2W");
    expect(make(yuga.duration(5, "w")).options.duration).toBe("P5W");
    // NOTE: Added, subtracted, copied: the days stay days, exact time stays exact.
    expect(make(yuga.duration("P1D").add(1, "h")).options.duration).toBe("P1DT1H");
    expect(make(yuga.duration(36e5).add(1, "d")).options.duration).toBe("P1DT1H");
    expect(make(yuga.duration(2, "d").subtract(1, "d")).options.duration).toBe("P1D");
    expect(make(yuga.duration(48 * 36e5).add("P1D")).options.duration).toBe("P1DT48H");
    expect(make(yuga.duration(2, "d").clone()).options.duration).toBe("P2D");
    expect(make(yuga.duration(365, "d").add(1, "h")).options.duration).toBe("P365DT1H");
    expect(make(yuga.duration("PT36H").add(0)).options.duration).toBe("PT36H");
    expect(make(yuga.duration(36, "h")).options.duration).toBe("PT36H");
    expect(make(36 * 36e5).options.duration).toBe("PT36H");
    for (const same of [
      yuga.duration("P1D"),
      yuga.duration("P1D").clone(),
      yuga.duration("P1D").locale("fr"),
      yuga.duration("P1D").add(0),
      yuga.duration(yuga.duration("P1D")),
    ]) {
      expect(make(same).options.duration).toBe("P1D");
    }

    expect(units(make(yuga.duration(yuga.duration({ days: 1, hours: 2 }))))).toEqual([1, 72e5]);
  });

  it("should make a rule with a duration of months or years invalid, also as a unit", () => {
    for (const duration of [
      yuga.duration(1, "month"),
      yuga.duration(1, "months"),
      yuga.duration(1, "M"),
      yuga.duration(1, "y"),
      yuga.duration(2, "year"),
      yuga.duration(1, "years"),
      yuga.duration(1, "month").clone(),
      yuga.duration(1, "month").add(1, "h"),
      yuga.duration(1, "h").add(1, "y"),
      yuga.duration(1, "y").subtract(1, "d"),
      yuga.duration(1, "y").add(1, "month"),
      yuga.duration({ months: 1 }),
      yuga.duration({ months: 1 }).add(0),
      yuga.duration({ months: 1 }).clone(),
      yuga.duration(1, "M").subtract(1, "M"),
      yuga.duration(1, <never>"foo"),
    ]) {
      const rule = make(duration);

      expect(rule.isValid()).toBe(false);
      expect(rule.duration).toBeNull();
    }
  });

  it("should make a duration of a fraction of a day or of mixed signs invalid, without borrowing", () => {
    for (const duration of [
      { days: 1.5 },
      yuga.duration({ days: 1.5 }),
      yuga.duration(1.5, "d"),
      { weeks: 0.5 },
      { days: 2, hours: -1 },
      yuga.duration({ days: 2, hours: -1 }),
      yuga.duration(2, "d").subtract(1, "h"),
      { days: -1, hours: 30 },
      { days: 1, hours: -24 },
      { days: 1, months: 1 },
      { years: 1 },
    ]) {
      const rule = make(<never>duration);

      expect(rule.isValid()).toBe(false);
      expect(rule.duration).toBeNull();
    }

    expect(make({ hours: 1, minutes: 30 }).options.duration).toBe("PT1H30M");
    expect(make({ Days: 1, hour: 2 }).options.duration).toBe("P1DT2H");
    expect(make({ weeks: 2 }).options.duration).toBe("P2W");
    expect(make({}).isValid()).toBe(false);
    expect(make(<never>{ days: "1" }).isValid()).toBe(false);
  });

  it("should make a rule with a duration past the dates' range invalid", () => {
    const rule = make("PT9999999999999999999999H");

    expect(rule.isValid()).toBe(false);
    expect(rule.duration).toBeNull();
    // NOTE: 8.64e15 milliseconds, the dates' range: 2.4e9 hours or 1e8 days.
    expect(make("PT2400000000H").options.duration).toBe("PT2400000000H");
    expect(make("PT2400000001H").isValid()).toBe(false);
    expect(make("P100000000D").options.duration).toBe("P100000000D");
    expect(make("P100000001D").isValid()).toBe(false);
    expect(make("P100000000DT1S").isValid()).toBe(false);
    expect(make(8.64e15).options.duration).toBe("PT2400000000H");
    expect(make(8.64e15 + 1000).isValid()).toBe(false);
    expect(make(Number.MAX_SAFE_INTEGER).isValid()).toBe(false);
    expect(make(yuga.duration(1e8, "d")).options.duration).toBe("P100000000D");
    expect(make(yuga.duration(1e8 + 1, "d")).isValid()).toBe(false);
    // NOTE: What it writes reads back, without an exponent.
    expect(yuga.recurrence(make(8.64e15).toString()).duration).not.toBeNull();
    expect(yuga.recurrence(make("P100000000D").toString()).duration).not.toBeNull();
  });

  it("should make a rule with an invalid duration invalid", () => {
    for (const duration of [
      -1,
      NaN,
      Infinity,
      "",
      "1H",
      "P",
      "PT",
      "P1D2H",
      "P1Y",
      "P1M",
      "-PT1H",
      "PT1H ago",
      "PT-1H",
      "soon",
      true,
      [],
      {},
      Symbol("ten"),
      { valueOf: () => 5e3 },
      { valueOf: () => NaN },
      {
        valueOf: () => {
          throw new Error("no");
        },
      },
      new Date(5e3),
      yuga("2024-01-01"),
      yuga.duration("P1Y"),
      yuga.duration("P1M"),
      yuga.duration("P1Y2M3D"),
      yuga.duration(-36e5),
      yuga.duration(NaN),
      yuga.duration("PT9999999999999999999999H"),
      yuga.duration({ days: 1, hours: -25 }),
      yuga.duration({ days: 1, months: 1 }),
      yuga.duration({ years: 1, days: 1 }),
      "PT9999999999999999999999H",
      "PT9007199254740992S",
      { days: 1e300 },
    ]) {
      const rule = yuga.recurrence({ ...weekly, duration: <never>duration }, start);

      expect(rule.isValid()).toBe(false);
      expect(rule.duration).toBeNull();
      expect(rule.all()).toEqual([]);
    }

    expect(yuga.recurrence("FREQ=DAILY\nDURATION:soon", start).isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY\nDURATION:PT1H\nDURATION:PT2H", start).isValid()).toBe(
      false
    );
  });

  it("should change the duration with `with`", () => {
    const rule = yuga.recurrence({ ...weekly, duration: "PT1H" }, start);

    expect(rule.with({ duration: "PT2H" }).options.duration).toBe("PT2H");
    expect(rule.with({ duration: 1e3 }).options.duration).toBe("PT1S");
    expect(rule.with({ duration: null }).duration).toBeNull();
    expect(rule.with({ duration: undefined }).duration).toBeNull();
    expect(rule.with({ interval: 2 }).options.duration).toBe("PT1H");
    expect(units(rule.with({ interval: 2 }))).toEqual([0, 36e5]);
    expect(rule.with({ duration: "bogus" }).isValid()).toBe(false);
    expect(rule.tz("Asia/Tokyo").options.duration).toBe("PT1H");
    expect(rule.options.duration).toBe("PT1H");
  });

  it("should write a DURATION line and read it back", () => {
    for (const [duration, text] of <const>[
      [36e5, "PT1H"],
      [54e5, "PT1H30M"],
      [6e4, "PT1M"],
      [1000, "PT1S"],
      [0, "PT0S"],
      [26 * 36e5, "PT26H"],
      [90061000, "PT25H1M1S"],
    ]) {
      const rule = yuga.recurrence({ ...weekly, duration }, start);
      const lines = rule.toString().split("\n");

      expect(lines.at(-1)).toBe(`DURATION:${text}`);

      const back = yuga.recurrence(rule.toString());

      expect(back.options.duration).toBe(text);
      expect(units(back)).toEqual([0, duration]);
      expect(back.toString()).toBe(rule.toString());
    }
  });

  it("should read a DURATION line of any spelling", () => {
    expect(yuga.recurrence("FREQ=DAILY\nduration:P1DT1H", start).options.duration).toBe("P1DT1H");
    expect(yuga.recurrence("DURATION;X-A=b:PT5M\nFREQ=DAILY", start).options.duration).toBe("PT5M");
    expect(yuga.recurrence("RRULE:FREQ=DAILY\r\nDURATION:PT5M\r\n", start).options.duration).toBe(
      "PT5M"
    );
  });

  it("should leave out the lines of an alarm, a DURATION there is the alarm's", () => {
    expect(
      yuga.recurrence(`FREQ=DAILY\nDURATION:PT1H\n${alarm("DURATION:PT15M")}`, start).options
        .duration
    ).toBe("PT1H");
    expect(
      yuga.recurrence(`FREQ=DAILY\n${alarm("DURATION:PT15M")}\nDURATION:PT1H`, start).options
        .duration
    ).toBe("PT1H");
    // NOTE: Not twice, the alarm's isn't the event's.
    expect(
      yuga.recurrence(`FREQ=DAILY\nDURATION:PT1H\n${alarm("DURATION:PT15M")}`, start).isValid()
    ).toBe(true);
    expect(yuga.recurrence(`FREQ=DAILY\n${alarm("DURATION:PT15M")}`, start).duration).toBeNull();
    expect(yuga.recurrence(`FREQ=DAILY\n${alarm("DURATION:PT15M")}`, start).isValid()).toBe(true);
    expect(
      yuga.recurrence(`FREQ=DAILY\n${alarm("DURATION:PT15M")}`, start).options.duration
    ).toBeNull();
    // NOTE: Any line of an alarm, even one that isn't valid in a rule, and `begin:valarm` in any case.
    expect(
      yuga.recurrence(
        `FREQ=DAILY\nbegin:valarm\nTRIGGER:-PT15M\nnot a line\nEND:VALARM\nDURATION:PT2H`,
        start
      ).options.duration
    ).toBe("PT2H");
    // NOTE: Another component is still a line it can't read.
    expect(yuga.recurrence("FREQ=DAILY\nBEGIN:VTODO\nEND:VTODO", start).isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY\nEND:VALARM", start).isValid()).toBe(false);
    // NOTE: An alarm that is never closed would swallow the rest.
    expect(yuga.recurrence("FREQ=DAILY\nBEGIN:VALARM\nTRIGGER:-PT15M", start).isValid()).toBe(
      false
    );
    expect(
      yuga.recurrence("FREQ=DAILY\nBEGIN:VALARM\nDURATION:PT15M\nDURATION:PT1H", start).isValid()
    ).toBe(false);
  });

  it("should keep the text of a rule's duration through `with`", () => {
    for (const text of ["P1D", "PT24H", "P2W", "P1DT2H"]) {
      const rule = make(text);

      expect(rule.with({ duration: rule.duration }).duration?.toString()).toBe(
        rule.duration?.toString()
      );
      expect(rule.with({ duration: rule.duration }).options.duration).toBe(text);
      expect(yuga.recurrence(rule.toString()).options.duration).toBe(text);
    }
  });

  it("should round trip through JSON", () => {
    const rule = yuga.recurrence(
      { ...weekly, duration: "PT90M", count: 3, start: "2024-01-01T09:00:00Z" },
      undefined
    );
    const back = yuga.recurrence(JSON.parse(JSON.stringify({ rule })).rule);

    expect(rule.toJSON()).toBe(rule.toString());
    expect(back.options.duration).toBe("PT1H30M");
    expect(back.toJSON()).toBe(rule.toJSON());
    expect(iso(back.all())).toEqual(iso(rule.all()));
    expect(yuga.recurrence({ ...weekly, duration: "bogus" }, start).toJSON()).toBeNull();
  });

  it("should not change the occurrences", () => {
    const a = yuga.recurrence({ ...weekly, count: 3 }, start);
    const b = a.with({ duration: "PT3H" });

    expect(iso(b.all())).toEqual(iso(a.all()));
    // NOTE: A date inside a window is in the rule, the occurrences are the same.
    expect(b.contains("2024-01-01 11:00")).toBe(true);
    expect(b.contains("2024-01-01 13:00")).toBe(false);
    expect(b.between("2023-12-31", "2024-01-08")).toHaveLength(1);
  });

  describe("without the duration addon", () => {
    it("should read the same inputs as the same ISO text", () => {
      const fresh = core.with(recurrence);

      const text = (duration: unknown) =>
        fresh.recurrence({ ...weekly, duration: <never>duration }, start).options.duration;

      expect(text({ hours: 1, minutes: 30 })).toBe("PT1H30M");
      expect(text({ hours: 0.1 })).toBe("PT6M");
      expect(text({ weeks: 2 })).toBe("P2W");
      expect(text({ days: 1, hours: 2 })).toBe("P1DT2H");

      for (const input of ["P1D", "PT24H", "P2W", "P1DT2H"]) {
        const rule = fresh.recurrence({ ...weekly, duration: input }, start);
        const back = fresh.recurrence(rule.toString());

        expect(rule.options.duration).toBe(input);
        expect(back.options.duration).toBe(input);
        expect(back.toString()).toBe(rule.toString());
        expect(yuga.recurrence({ ...weekly, duration: input }, start).options.duration).toBe(input);
      }

      for (const bad of [
        { days: 1.5 },
        { days: 2, hours: -1 },
        { months: 1 },
        { hours: "1" },
        {},
      ]) {
        expect(fresh.recurrence({ ...weekly, duration: <never>bad }, start).isValid()).toBe(false);
      }
    });
  });

  describe("without the interval addon", () => {
    it("should have no `intervals` and not throw", () => {
      const fresh = core.with(recurrence);

      const rule = fresh.recurrence({ ...weekly, duration: "PT1H" }, start);

      expect("intervals" in rule).toBe(false);
      expect(rule.between("2024-01-01", "2024-01-31")).toHaveLength(5);
      expect(rule.between(<never>{ start: 1, end: 2 }, <never>true)).toEqual([]);
      // NOTE: No duration addon, no duration to read: any object is invalid.
      expect(
        fresh.recurrence({ ...weekly, duration: <never>{ valueOf: () => 5 } }, start).isValid()
      ).toBe(false);
    });
  });

  describe.each(["recurrence then interval", "interval then recurrence"])("%s", (order) => {
    it("should have `intervals` whichever is installed second", () => {
      const fresh = order.startsWith("recurrence")
        ? core.with(recurrence, intervalAddon)
        : core.with(intervalAddon, recurrence);

      const rule = fresh.recurrence({ ...weekly, duration: "PT1H" }, start);
      const [first] = rule.intervals("2024-01-01", "2024-01-31");

      expect(rule.intervals("2024-01-01", "2024-01-31")).toHaveLength(5);
      expect(first!.toISOString()).toBe(
        `${fresh("2024-01-01 09:00").toISOString()}/${fresh("2024-01-01 10:00").toISOString()}`
      );
      expect(fresh.isInterval(first)).toBe(true);
      expect(rule.between(fresh.interval("2024-01-01", "2024-01-31"))).toHaveLength(5);
      expect(rule.next("2024-01-01")!.format("HH")).toBe("09");
    });
  });
});

const wall = (time: string) =>
  yuga.recurrence({ frequency: "daily" }, yuga.tz(`2024-03-29 ${time}`, "Europe/Paris"));

const makeRule = (options: core.RecurrenceOptions, start: core.Parsable) =>
  yuga.recurrence(options, start);

const hooks = (<{ $x: { force: boolean; work: number; cap: number } }>(<unknown>yuga.recurrence))
  .$x;

// NOTE: A failed expect before a test's own reset must not leak the hooks into the next tests.
afterEach(() => {
  hooks.force = false;
  hooks.cap = 1.5e6;
});

const allDayMonday = () =>
  makeRule({ frequency: "weekly", byDay: ["monday"], allDay: true }, "2024-01-01");
const allDayUntil = (day: "monday" | "tuesday") =>
  makeRule({ frequency: "weekly", byDay: [day], allDay: true, until: "2024-06-01" }, "2024-01-01");
const timedMonday = (duration = "PT1H") =>
  makeRule({ frequency: "weekly", byDay: ["monday"], duration }, "2024-01-01 10:00");
const bothPaths = (a: Rule, b: Rule) => {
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
      { frequency: "daily", count: 3, except: ["2024-01-01 09:00", "2024-01-02 09:00"] },
      "2024-01-01 09:00"
    );
    const extra = makeRule(
      { frequency: "daily", count: 1, dates: ["2024-01-03 09:00"] },
      "2024-02-01"
    );

    expect(daily.conflicts(excluded).at!.format("YYYY-MM-DD")).toBe("2024-01-03");
    expect(
      makeRule(
        { frequency: "daily", count: 2, except: ["2024-01-01 09:00", "2024-01-02 09:00"] },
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

    const options = {
      frequency: "yearly",
      byMonth: [2],
      byMonthDay: [29],
      byDay: ["monday"],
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

    const options = {
      frequency: "yearly",
      byMonth: [2],
      byMonthDay: [29],
      byDay: ["monday"],
    } as const;
    const long = makeRule({ frequency: "daily", count: 20000 }, "2024-01-01 09:00");

    for (const end of [{ until: "9000-01-01" }, { count: 3 }]) {
      const capped = makeRule({ ...options, ...end, maximumIterations: 5 }, "2024-01-01 09:00");
      const open = makeRule({ ...options, ...end }, "2024-01-01 09:00");

      expect(capped.conflicts(long)).toMatchObject({ conflict: false, decided: false, at: null });
      expect(long.conflicts(capped).decided).toBe(false);
      // NOTE: The same rule at the default caps reaches 2044-02-29.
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
        expect(result.at!.format("YYYY-MM-DD HH:mm")).toBe("2024-01-08 00:00");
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

    it.each([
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
            new Date(start.valueOf() + hours * 36e5)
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
        const other = yuga.recurrence({ frequency: "daily", count: 38 }, new Date(instant));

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

    it.each(["P340D", "P365D", "P366D"])(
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
        const dayWindows = wholeDay
          .all()
          .map((d) => [d.valueOf(), d.add(1, "d").valueOf()] as const);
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
  at: result.at && [result.at.valueOf(), result.at.tz()],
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
  utcRule({ frequency: "daily", interval: 2800 }, "2024-03-08 00:00"),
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
const ids = new Map<unknown, number>();
const idOf = (value: unknown): number => {
  if (!ids.has(value)) ids.set(value, ids.size);

  return ids.get(value)!;
};
const expected = (list: unknown[]) => {
  const pairs: unknown[] = [];

  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const result =
        a instanceof Object && "conflicts" in a
          ? (<Rule>a).conflicts(<never>list[j])
          : { conflict: false, decided: false, at: null, method: "generated" as const };

      if (result.conflict || !result.decided)
        pairs.push({ a: idOf(a), b: idOf(list[j]), ...plain(result) });
    }
  }

  return pairs;
};
const plainPair = (pair: Pair) => ({
  a: idOf(pair.a),
  b: idOf(pair.b),
  ...plain(pair),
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

    const undecided = yuga.recurrence.conflicts(listOfRules().slice(8, 10));

    expect(undecided).toHaveLength(1);
    expect(undecided[0]).toMatchObject({ conflict: false, decided: false, method: "calculated" });
  });

  it("should pair an entry that isn't a rule with every other, undecided", () => {
    const [x, y] = [
      makeRule({ frequency: "daily" }, "2024-01-01 09:00"),
      makeRule({ frequency: "daily" }, "2024-01-01 10:00"),
    ] as const;
    const list = [x, null, y, yuga.recurrence("bad"), "text"] as never[];
    const pairs = yuga.recurrence.conflicts(list);

    expect(pairs.map(plainPair)).toEqual(expected(list));
    expect(pairs.map(({ a, b }) => [list.indexOf(a as never), list.indexOf(b as never)])).toEqual([
      [0, 1],
      [0, 3],
      [0, 4],
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 3],
      [2, 4],
      [3, 4],
    ]);
    expect(pairs.every(({ conflict, decided }) => !conflict && !decided)).toBe(true);
    expect(yuga.recurrence.conflicts(<never>"abc")).toEqual([]);
    expect(yuga.recurrence.conflicts(<never>null)).toEqual([]);
    expect(yuga.recurrence.conflicts(<never>undefined)).toEqual([]);
    const holes: Rule[] = [];

    holes[1] = x;

    expect(yuga.recurrence.conflicts(<never>holes).map(({ a }) => a)).toEqual([undefined]);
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
  const options: Record<string, unknown> =
    frequency === "monthly"
      ? shape < 2
        ? { byMonthDay: byMonthDay ?? [1] }
        : { byDay: ordinals ?? [{ weekday: "monday", nth: 2 }], byMonth }
      : frequency === "yearly"
        ? [
            { byMonth: byMonth ?? [3], byMonthDay: byMonthDay ?? [1] },
            { byMonth: byMonth ?? [2], byDay: ordinals ?? [{ weekday: "sunday", nth: 1 }] },
            { byYearDay: byYearDay ?? [100] },
            { byWeekNumber: byWeekNumber ?? [10], byDay: ["monday", "thursday"] },
          ][shape]!
        : frequency === "daily" || frequency === "weekly"
          ? { byMonth, ...(frequency === "daily" ? { byMonthDay } : {}) }
          : {};

  if ((frequency === "monthly" || frequency === "yearly") && setPos) {
    options["byPosition"] = [setPos];
  }

  return <never>options;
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
      except: [yuga.tz("2024-01-02 09:00", "UTC")],
      ...(end ? { until: end } : {}),
    },
    "2024-01-02 09:00"
  );
const noonInstants = (end?: string) =>
  utcRule({ frequency: "daily", ...(end ? { until: end } : {}) }, "2024-01-02 12:00");

const zoneRule = (zone: string, options: core.RecurrenceOptions, start: string) =>
  yuga.recurrence(options, yuga.tz(start, zone));

const countedDaily = (count: number) => utcRule({ frequency: "daily", count }, "2024-01-01 00:00");
const countedHourly = (count: number) =>
  utcRule({ frequency: "hourly", count }, "2024-01-01 00:00");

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
    yuga.tz("2030-01-01T09:00:00", zone).add(input.shift, "minute")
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
        frequency: <never>input.frequency,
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
                  ? start.add(input.size * (input.frequency === "yearly" ? 12 : 1), "M")
                  : start.add(input.size, "d"),
            }
          : {}),
        ...calendarParts(input),
        ...(input.duration ? { duration: input.duration } : {}),
        dates: input.extra
          .filter(([date]) => date)
          .map(([, at, hour]) => start.add(at, "d").hour(hour)),
        except: input.extra
          .filter(([date]) => !date)
          .map(([, at, hour]) => start.add(at, "d").hour(hour)),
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

            const bounded = cut(a).conflicts(cut(b));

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
    expect(start.with({ count: null, until: "2024-01-05" }).conflicts(other)).toMatchObject({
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

    // NOTE: `except` goes on to the next conflict, `dates` are checked one by one.
    hooks.work = 0;

    const monday = utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 09:00");
    const everyDay = (options: Partial<core.RecurrenceOptions>) =>
      utcRule({ frequency: "daily", ...options }, "2024-01-03 09:00");
    const skipped = everyDay({ except: [yuga.tz("2024-01-08 09:00", "UTC")] }).conflicts(monday);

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
      // NOTE: Extra dates and exceptions of both.
      [
        utcRule(
          { frequency: "daily", dates: ["2024-05-05 05:05"], except: ["2024-01-02 09:00"] },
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
      const oracle = a.count() < Infinity && b.count() < Infinity ? bothWays(a, b) : null;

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

  it("should read a count whose last occurrence is past the last date as without an end", () => {
    const probe = "2030-01-01T00:00:00Z";
    const cases: [string, core.RecurrenceOptions, string, boolean][] = [
      ["UTC", { frequency: "daily", count: 999999999 }, "2024-01-01 00:00", true],
      [
        "UTC",
        { frequency: "weekly", byDay: ["monday"], count: 999999999 },
        "2024-01-01 00:00",
        false,
      ],
      ["UTC", { frequency: "daily", count: 999999999, interval: 999 }, "2024-01-01 00:00", false],
      [
        "UTC",
        { frequency: "weekly", count: 999999999, interval: 53, byDay: ["monday", "tuesday"] },
        "2024-01-01 00:00",
        false,
      ],
      ["UTC", { frequency: "daily", count: 1e8 }, "2024-01-01 00:00", true],
      ["UTC", { frequency: "weekly", count: 1e8 }, "2024-01-01 00:00", false],
      ["Asia/Kolkata", { frequency: "daily", count: 999999999 }, "2024-01-01 00:00", true],
      [
        "Pacific/Chatham",
        { frequency: "monthly", interval: 11, byMonthDay: [31], count: 999999999 },
        "2024-01-01 00:00",
        false,
      ],
      [
        "Pacific/Chatham",
        { frequency: "daily", byMonth: [2], byMonthDay: [29], count: 999999999 },
        "2024-01-01 00:00",
        false,
      ],
      [
        "Pacific/Chatham",
        { frequency: "yearly", byWeekNumber: [53], byDay: ["monday"], count: 999999999 },
        "2024-01-01 00:00",
        false,
      ],
      ["UTC", { frequency: "daily", count: 999999999 }, "5000-03-03 00:00", false],
    ];

    for (const [zone, options, start, want] of cases) {
      const rule = zoneRule(zone, options, start);

      // NOTE: Midnight of 2030-01-01 in the rule's zone.
      expect(rule.contains(zone === "Asia/Kolkata" ? "2030-01-01T00:00:00+05:30" : probe)).toBe(
        want
      );
    }

    // NOTE: A last occurrence in the last millennia of the range is found (a midpoint of two epochs
    // there isn't exact in a sum), and bounds the rule.
    const first = Date.UTC(2024, 0, 1);

    for (const count of [6e7, 8e7, 9.9e7]) {
      const bounded = utcRule({ frequency: "daily", count }, "2024-01-01 00:00");
      const last = first + (count - 1) * 864e5;

      expect(bounded.contains(probe)).toBe(true);
      expect(bounded.contains(last)).toBe(true);
      expect(bounded.contains(last + 864e5)).toBe(false);
    }

    // NOTE: An occurrence far past 2030 is one as well.
    expect(
      utcRule({ frequency: "daily", count: 999999999 }, "2024-01-01 00:00").contains(
        "2500-06-01T00:00:00Z"
      )
    ).toBe(true);
  }, 2000);

  it("should find a last occurrence at the very end of the range", () => {
    const chatham = (count: number) =>
      zoneRule("Pacific/Chatham", { frequency: "daily", count }, "2024-01-01 00:00");

    // NOTE: The last date, 8.64e15, is the 99,980,278th day (the 2,399,526,649th hour): included.
    expect(countedDaily(99980278).contains(8.64e15)).toBe(true);
    expect(countedDaily(99980278).contains(8.64e15 - 36e5)).toBe(false);
    expect(countedHourly(2399526649).contains(8.64e15)).toBe(true);
    expect(countedHourly(2399526649).contains(8.64e15 - 18e5)).toBe(false);

    // NOTE: One less ends a day before, and the date at the end is not one of its occurrences.
    expect(countedDaily(99980277).contains(8639999913600000)).toBe(true);
    expect(countedDaily(99980277).contains(8.64e15)).toBe(false);
    expect(countedHourly(2399526648).contains(8639999996400000)).toBe(true);
    expect(countedHourly(2399526648).contains(8.64e15)).toBe(false);

    // NOTE: One more has no last date (it would be past the range): without an end, as no count.
    for (const probe of ["2030-01-01T00:00:00Z", 8639999913600000, 8.64e15]) {
      expect(countedDaily(99980279).contains(probe)).toBe(
        utcRule({ frequency: "daily" }, "2024-01-01 00:00").contains(probe)
      );
      expect(countedHourly(2399526650).contains(probe)).toBe(
        utcRule({ frequency: "hourly" }, "2024-01-01 00:00").contains(probe)
      );
    }

    // NOTE: In a zone, the last occurrence is a local midnight (12:45 ahead).
    expect(chatham(99980277).contains(8639999867700000)).toBe(true);
    expect(chatham(99980277).contains(8639999954100000)).toBe(false);
    expect(chatham(99980278).contains(8639999954100000)).toBe(true);
    expect(chatham(99980278).contains(8639999954100000 - 864e5)).toBe(true);
    expect(chatham(99980279).contains(8639999954100000)).toBe(
      zoneRule("Pacific/Chatham", { frequency: "daily" }, "2024-01-01 00:00").contains(
        8639999954100000
      )
    );
  }, 2000);

  it("should count and conflict a count past the last date without hanging", () => {
    const long = utcRule({ frequency: "daily", count: 999999999 }, "2024-01-01 00:00");
    const other = utcRule({ frequency: "weekly", byDay: ["monday"] }, "2024-01-01 00:00");

    expect(long.conflicts(other)).toMatchObject({ conflict: true, decided: true });
    // NOTE: Listed as far as `maximumOccurrences` (100,000 by default).
    expect(long.count()).toBe(100000);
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
      yuga.recurrence({ frequency: "minutely", interval, dates: extra }, start.add(minute, "m"));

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
    expect(small.with({ count: null }).conflicts(other).method).toBe("calculated");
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
    expect(never.with({ count: null }).conflicts(daily)).toMatchObject({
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
      const [calculated, generated] = bothWays(a, b);

      hooks.work = 0;
      a.conflicts(b);

      expect(calculated.method).toBe("calculated");
      expect(hooks.work).toBe(0);
      expect(generated.decided).toBe(true);
      expect(calculated).toMatchObject({ conflict: generated.conflict, decided: true });
      expect(calculated.at?.$e ?? null).toBe(generated.at?.$e ?? null);
    }
  });

  it("should check extra dates and exceptions one by one, staying calculated", () => {
    const rule = utcRule(
      {
        frequency: "monthly",
        byDay: [{ weekday: "monday", nth: 1 }],
        dates: ["2024-02-03T12:00:00Z", "2024-02-03T12:30:00Z"],
        except: ["2024-02-05T09:00:00Z"],
      },
      "2024-01-02 09:00"
    );
    const other = utcRule(
      { frequency: "daily", except: ["2024-03-04T09:00:00Z"], dates: ["2024-02-03T12:00:00Z"] },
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
    expect(newYorkMonthly(1).conflicts(newYorkMonthly(1).with({ interval: 2 }))).toMatchObject({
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

// NOTE: rrule-temporal's `toText` writes "9 AM" for a time on the hour where yuga's `LT` is
// "9:00 AM" (it has no minutes only when all of them are 0), "9:30:00 AM" in a list with a time on
// the hour, and its spaces are narrow no-break ones. All are normalized before comparing.
const same = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/(?<![:\d])(\d{1,2}) (AM|PM)/g, "$1:00 $2")
    .replace(/(\d:\d\d):00 /g, "$1 ");
const spaced = (value: string) => value.replace(/\s/g, " ");

const throwing = (): never => {
  throw new Error("no");
};

const part = (max: number, min = 1) =>
  fc.option(fc.array(fc.integer({ min, max }), { maxLength: 4 }), { nil: undefined });

describe("humanize (#388)", () => {
  const zones = ["America/New_York", "Europe/Paris", "UTC", "Pacific/Chatham"];
  const shapes = [
    "FREQ=DAILY",
    "FREQ=DAILY;INTERVAL=3;COUNT=5",
    "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10",
    "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
    "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU",
    "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TU,WE,TH,FR",
    "FREQ=WEEKLY",
    "FREQ=MONTHLY;BYDAY=2TU,-1FR;UNTIL=20251231T000000Z",
    "FREQ=MONTHLY;BYMONTHDAY=1,15,-1",
    "FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=1",
    "FREQ=MONTHLY;INTERVAL=3",
    "FREQ=YEARLY;BYMONTH=3,5;BYMONTHDAY=1,-1",
    "FREQ=YEARLY;BYMONTH=1,2,3",
    "FREQ=YEARLY;BYYEARDAY=1,100;BYWEEKNO=2",
    "FREQ=YEARLY;INTERVAL=2;BYMONTH=11;BYDAY=1TH",
    "FREQ=DAILY;BYHOUR=9,17;BYMINUTE=0,30",
    "FREQ=HOURLY;INTERVAL=3;BYMINUTE=0,30",
    "FREQ=HOURLY;BYHOUR=8,12",
    "FREQ=MINUTELY;COUNT=1",
    "FREQ=MINUTELY;INTERVAL=15;BYSECOND=30",
    "FREQ=SECONDLY;INTERVAL=10",
    "FREQ=WEEKLY;BYDAY=SU;WKST=SU",
  ];

  for (const zone of zones) {
    for (const time of ["090000", "093000", "000000", "173005"]) {
      for (const shape of shapes) {
        it(`${shape} at ${time} in ${zone}`, () => {
          const text = `DTSTART;TZID=${zone}:20250106T${time}\nRRULE:${shape}`;
          const rule = yuga.recurrence(text);

          for (const [mine, theirs] of [
            [undefined, {}],
            [
              { start: true, zone: false },
              { includeDtstart: true, excludeTzAbbreviation: true },
            ],
          ] as const) {
            expect(same(rule.humanize(mine))).toBe(same(toText(text, "en", theirs)));
          }
        });
      }
    }
  }

  it("should be the same for all-day rules, dates and exceptions", () => {
    for (const text of [
      "DTSTART;VALUE=DATE;TZID=America/New_York:20250106\nRRULE:FREQ=DAILY",
      "DTSTART;VALUE=DATE;TZID=America/New_York:20250106\nRRULE:FREQ=WEEKLY;BYDAY=MO,FR;COUNT=4",
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY\nRDATE;TZID=Europe/Paris:20250107T093000",
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY\nEXDATE;TZID=Europe/Paris:20250108T093000,20250109T093000",
    ]) {
      expect(same(yuga.recurrence(text).humanize())).toBe(same(toText(text, "en")));
    }
  });

  it("should differ from toText only where documented", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=America/New_York:20250106T093000\nRRULE:FREQ=MONTHLY;BYDAY=-2FR,-1MO;BYMONTHDAY=-3,2"
    );

    // NOTE: toText writes "last" for any negative position ({ weekday: "friday", nth: -2 } is "last Friday"), yuga says "2nd
    // to last". Both put the positions from the start of the period first, in the order given, yuga's
    // sorted: positive ones, then negative ones.
    expect(rule.humanize()).toBe(
      "every month on 2nd to last Friday and last Monday on the 2nd and 3rd to last day of the month at 9:30 AM EST"
    );
    // NOTE: toText writes "week starts on" when the rule has a `WKST`, yuga when it isn't Monday
    // (the default is not told from a `WKST=MO`).
    expect(yuga.recurrence("DTSTART:20250106T000000Z\nRRULE:FREQ=WEEKLY;WKST=MO").humanize()).toBe(
      "every week on Monday"
    );
  });

  it("should leave out the start and keep the zone by default, and add them on request", () => {
    const rule = yuga.recurrence("DTSTART;TZID=America/New_York:20250106T093000\nRRULE:FREQ=DAILY");

    expect(rule.humanize()).toBe("every day at 9:30 AM EST");
    expect(rule.humanize({})).toBe("every day at 9:30 AM EST");
    expect(rule.humanize({ zone: false })).toBe("every day at 9:30 AM");
    expect(rule.humanize({ start: true })).toBe(
      "every day at 9:30 AM EST starting from January 6, 2025"
    );
    expect(rule.humanize({ start: true, zone: false })).toBe(
      "every day at 9:30 AM starting from January 6, 2025"
    );
  });

  it("should write 'Invalid Recurrence' for an invalid rule", () => {
    for (const rule of [
      yuga.recurrence("nonsense"),
      yuga.recurrence({ frequency: "weekly", interval: 2, count: 1, until: "2030-01-01" }),
      yuga.recurrence({ frequency: "weekly", byHour: <number>25 }),
    ]) {
      expect(rule.isValid()).toBe(false);
      expect(rule.humanize()).toBe("Invalid Recurrence");
      expect(rule.humanize({ start: true, zone: false })).toBe("Invalid Recurrence");
      expect(rule.humanize()).toBe(rule.toString());
    }
  });

  it("should use the names, ordinals, units, times and dates of the rule's locale", () => {
    const text =
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=MONTHLY;INTERVAL=2;BYDAY=2TU;BYMONTH=3,5;UNTIL=20271231T000000Z";
    const rule = yuga.recurrence(text);

    // NOTE: Locales `Intl` builds have no words of their own: the connecting words are English's,
    // everything else is the locale's.
    expect(spaced(rule.locale("en-gb").humanize({ start: true }))).toBe(
      "every 2 months on 2nd Tuesday in March and May at 09:30 GMT+1 starting from 6 January 2025 until 31 December 2027"
    );
    expect(spaced(rule.locale("fr").humanize({ start: true, zone: false }))).toBe(
      "every 2 mois on 2 mardi in mars and mai at 09:30 starting from 6 janvier 2025 until 31 décembre 2027"
    );
    expect(spaced(rule.locale("de").humanize({ zone: false }))).toBe(
      "every 2 Monate on 2 Dienstag in März and Mai at 09:30 until 31. Dezember 2027"
    );
    expect(spaced(rule.locale("ja").humanize({ zone: false }))).toBe(
      "every 2 か月 on 2 火曜日 in 3月 and 5月 at 9:30 until 2027年12月31日"
    );
    expect(spaced(rule.locale("ar").humanize({ zone: false, start: false }))).toBe(
      "every شهران on 2 الثلاثاء in مارس and مايو at 9:30 ص until 31 ديسمبر 2027"
    );
    expect(spaced(rule.locale("en").humanize({ zone: false }))).toBe(
      "every 2 months on 2nd Tuesday in March and May at 9:30 AM until December 31, 2027"
    );

    // NOTE: No comma after the Arabic month, as in Chromium and Firefox (WebKit has one in `Intl`).
    expect(spaced(rule.locale("ar-sa").humanize({ zone: false, start: true }))).not.toContain("،");
  });

  it("should use the connecting words and the unit words a locale supplies", () => {
    const fr: core.Locale<"recurrence" | "relativeTime" | "localizedFormat"> = {
      name: "x-fr",
      months:
        "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(
          " "
        ),
      weekdays: "dimanche lundi mardi mercredi jeudi vendredi samedi".split(" "),
      ordinal: (n) => (n === 1 ? "1er" : `${n}e`),
      formats: { LT: "HH:mm", LL: "D MMMM YYYY" },
      relativeTime: {
        future: "dans %s",
        past: "il y a %s",
        y: "un an",
        yy: (n) => `${n} ${n > 1 ? "ans" : "an"}`,
        M: "un mois",
        MM: "%d mois",
        w: "une semaine",
        ww: "%d semaines",
        d: "un jour",
        dd: "%d jours",
      },
      recurrence: {
        every: (interval, unit) =>
          interval > 1 ? (unit === "w" ? "toutes les" : "tous les") : "chaque",
        on: "le",
        and: "et",
        at: "à",
        until: "jusqu'au",
        for: "pendant",
        times: "fois",
        startingFrom: "à partir du %s",
        weekday: "jour de semaine",
      },
    };
    const at = (rule: string) =>
      yuga.recurrence(`DTSTART;TZID=UTC:20250106T093000\nRRULE:${rule}`).locale(fr);

    expect(at("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10").humanize({ zone: false })).toBe(
      "toutes les 2 semaines le lundi et mercredi à 09:30 pendant 10 fois"
    );
    expect(at("FREQ=DAILY;INTERVAL=3;UNTIL=20250301T000000Z").humanize({ start: true })).toBe(
      "tous les 3 jours à 09:30 UTC à partir du 6 janvier 2025 jusqu'au 1 mars 2025"
    );
    expect(at("FREQ=YEARLY;BYMONTH=3,5;BYMONTHDAY=1,-1").humanize()).toBe(
      "chaque an in mars et mai on the 1er et last day of the month à 09:30 UTC"
    );
    expect(at("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR").humanize({ zone: false })).toBe(
      "chaque jour de semaine à 09:30"
    );
  });

  it("should take the words added to a locale built from Intl, the rest staying English", () => {
    yuga.locale("fr", { recurrence: { every: "chaque", and: "et" } } as never);

    try {
      const rule = yuga
        .recurrence("DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE")
        .locale("fr");

      expect(rule.humanize({ zone: false })).toBe("chaque semaine on lundi et mercredi at 09:30");
    } finally {
      // NOTE: The nightly run shuffles the tests: the others find "fr" built from Intl again.
      delete yuga.locales["fr"];
      yuga.locale("en");
    }
  });

  it("should fall back to English for each word and part a locale gets wrong", () => {
    const text = "DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,-2FR";
    const cases: [object, string][] = [
      [
        {
          recurrence: { every: throwing, on: 5, and: null, at: undefined },
          ordinal: throwing,
        },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [
        { recurrence: { every: () => 5 } },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [
        { recurrence: { every: () => "" } },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [
        {
          get recurrence() {
            return throwing();
          },
        },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [
        {
          recurrence: {
            get on() {
              return throwing();
            },
          },
        },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [
        { recurrence: new Proxy({}, { ownKeys: throwing }) },
        "every week on Monday and 2nd to last Friday at 9:30 AM",
      ],
      [{ months: 5, weekdays: "x" }, "every week on Monday and 2nd to last Friday at 9:30 AM"],
    ];

    cases.forEach(([custom, words], at) => {
      // NOTE: A full locale under a name of its own, so no case sees another's.
      const name = `x-humanize-${at}`;
      const full = Object.defineProperties(
        { ...yuga.en, name },
        Object.getOwnPropertyDescriptors(custom)
      );

      yuga.locale(<never>full, undefined, true);
      expect(yuga.recurrence(text).locale(name).humanize({ zone: false })).toBe(words);
    });

    // NOTE: A valid locale with empty names gets English's, one name at a time.
    const blank = { ...yuga.en, name: "x-humanize-blank" };

    blank.weekdays = ["", "", "Dienstag", "", "", "", ""];
    blank.months = ["", "", "", "", "Mai", "", "", "", "", "", "", ""];
    yuga.locale(<never>blank, undefined, true);
    expect(
      yuga
        .recurrence("DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=YEARLY;BYMONTH=3,5;BYDAY=MO,TU")
        .locale("x-humanize-blank")
        .humanize({ zone: false })
    ).toBe("every year on Monday and Dienstag in March and Mai at 9:30 AM");
  });

  it("should count the additional dates and the excluded one, singular or plural, as toText does", () => {
    const start = "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY";

    for (const [lines, words] of [
      [
        "RDATE;TZID=Europe/Paris:20250107T093000,20250108T093000",
        "every day at 9:30 AM GMT+1 with 2 additional dates",
      ],
      ["EXDATE;TZID=Europe/Paris:20250108T093000", "every day at 9:30 AM GMT+1 excluding 1 date"],
    ] as const) {
      const text = `${start}\n${lines}`;

      expect(yuga.recurrence(text).humanize()).toBe(words);
      expect(same(yuga.recurrence(text).humanize())).toBe(same(toText(text, "en")));
    }
  });

  it("should write the first 100 times of a rule with more, not millions", () => {
    const hours = Array.from({ length: 24 }, (_, hour) => hour);
    const text = `DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=DAILY;BYHOUR=${hours};BYMINUTE=0,15,30,45,50`;
    // NOTE: By hand, the hours 0 to 19 each at 5 minutes are the 100 first.
    const times = hours
      .slice(0, 20)
      .flatMap((hour) =>
        [0, 15, 30, 45, 50].map(
          (minute) =>
            `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`
        )
      );

    expect(times).toHaveLength(100);
    expect(yuga.recurrence(text).humanize()).toBe(
      `every day at ${times.slice(0, -1).join(", ")} and ${times.at(-1)} UTC`
    );
  });

  it("should give a rule of an unregistered locale English's words", () => {
    const text = "DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=DAILY";
    const named = { ...yuga.en, name: "x-humanize-gone", recurrence: { every: "chaque" } };

    yuga.locale(<never>named, undefined, true);

    const rule = yuga.recurrence(text).locale("x-humanize-gone");

    try {
      expect(rule.humanize({ zone: false })).toBe("chaque day at 9:30 AM");
      delete yuga.locales["x-humanize-gone"];
      expect(rule.humanize({ zone: false })).toBe("every day at 9:30 AM");
    } finally {
      delete yuga.locales["x-humanize-gone"];
    }
  });

  it("should give the unit's letter to the every of a locale: m for minutes, s for seconds", () => {
    const named = {
      ...yuga.en,
      name: "x-humanize-every",
      recurrence: { every: (interval: number, unit: string) => `${unit}:${interval}` },
    };

    yuga.locale(<never>named, undefined, true);

    try {
      for (const [freq, words] of [
        ["SECONDLY", "s:5 5 seconds"],
        ["MINUTELY", "m:5 5 minutes"],
        ["HOURLY", "h:5 5 hours"],
        ["DAILY", "d:5 5 days"],
        ["MONTHLY", "M:5 5 months"],
      ] as const) {
        const text = `DTSTART;TZID=UTC:20250106T000000\nRRULE:FREQ=${freq};INTERVAL=5`;

        expect(yuga.recurrence(text).locale("x-humanize-every").humanize({ zone: false })).toBe(
          words
        );
      }
    } finally {
      delete yuga.locales["x-humanize-every"];
    }
  });

  it("should give an invalid recurrence for a locale whose formats throw, never throw", () => {
    const named = Object.defineProperties(
      { ...yuga.en, name: "x-humanize-formats" },
      { formats: { get: throwing, enumerable: true } }
    );

    yuga.locale(<never>named, undefined, true);

    try {
      const rule = yuga
        .recurrence("DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=DAILY")
        .locale("x-humanize-formats");

      expect(rule.humanize()).toBe("Invalid Recurrence");
    } finally {
      delete yuga.locales["x-humanize-formats"];
    }
  });

  it("should strip the count of one in any digits, and show no zone for a floating rule", () => {
    expect(yuga.recurrence("DTSTART:20250106T093000\nRRULE:FREQ=DAILY").humanize()).toBe(
      "every day at 9:30 AM"
    );
    expect(
      yuga.recurrence("DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=DAILY").locale("fa").humanize()
    ).not.toMatch(/[\u06f1\u09e7]/);
  });

  it("should never throw, and always give a string", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("yearly", "monthly", "weekly", "daily", "hourly", "minutely", "secondly"),
        fc.record(
          {
            interval: fc.integer({ min: -2, max: 9 }),
            count: fc.integer({ min: -1, max: 50 }),
            byMonth: part(13, 0),
            byMonthDay: part(31, -32),
            byYearDay: part(366, -367),
            byWeekNumber: part(53, -54),
            byHour: part(24, 0),
            byMinute: part(60, 0),
            bySecond: part(60, 0),
            byPosition: part(5, -5),
            byDay: fc.option(
              fc.array(
                fc.constantFrom(
                  "monday",
                  "tuesday",
                  "wednesday",
                  "thursday",
                  "friday",
                  "saturday",
                  "sunday",
                  { weekday: "monday", nth: 2 },
                  { weekday: "friday", nth: -1 },
                  "MO",
                  "9XX",
                  ""
                ),
                { maxLength: 8 }
              ),
              { nil: undefined }
            ),
            weekStart: fc.constantFrom("monday", "sunday", "ZZ", "MO"),
            allDay: fc.boolean(),
          },
          { requiredKeys: [] }
        ),
        fc.constantFrom("en", "fr", "ja", "ar", "he", "hi", "unknown"),
        fc.boolean(),
        fc.boolean(),
        (frequency, rest, locale, start, zone) => {
          const rule = yuga
            .recurrence(<core.RecurrenceOptions>{
              frequency,
              ...rest,
              start: "2025-01-06T09:30:00",
            })
            .locale(locale);
          const text = rule.humanize({ start, zone });

          expect(typeof text).toBe("string");
          expect(text.length).toBeGreaterThan(0);
          expect(text === "Invalid Recurrence").toBe(!rule.isValid());
        }
      ),
      { numRuns: 300 }
    );
  });
});

const york = (input: string) => yuga.tz(input, "America/New_York");

const weekly = (options: Partial<core.RecurrenceOptions>, start: string) =>
  yuga.recurrence({ frequency: "weekly", ...options }, york(start));

describe("contains with a unit", () => {
  it("should read the unit in the rule's time zone", () => {
    // NOTE: Fridays at 09:00 in New York, the day is New York's whatever the system's zone.
    const rule = weekly({}, "2024-01-05 09:00");

    expect(rule.contains(york("2024-01-05 00:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-05 23:59:59"), "day")).toBe(true);
    expect(rule.contains("2024-01-06T04:59:59Z", "day")).toBe(true);
    expect(rule.contains("2024-01-06T05:00:00Z", "day")).toBe(false);
    expect(rule.contains("2024-01-05T04:59:59Z", "day")).toBe(false);
    expect(rule.contains(york("2024-01-06 12:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-01-12 18:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-05 09:00"))).toBe(true);
    expect(rule.contains(york("2024-01-05 10:00"))).toBe(false);
  });

  it("should read an hour, a month and a year", () => {
    const rule = weekly({}, "2024-01-05 09:30");

    expect(rule.contains(york("2024-01-05 09:59"), "hour")).toBe(true);
    expect(rule.contains(york("2024-01-05 10:00"), "hour")).toBe(false);
    expect(rule.contains(york("2024-01-05 09:00"), "hour")).toBe(true);
    expect(rule.contains(york("2024-03-20"), "month")).toBe(true);
    expect(rule.contains(york("2024-03-20"), "year")).toBe(true);
    expect(rule.contains(york("2023-12-31 23:59"), "year")).toBe(false);
    expect(rule.contains(york("2023-12-31 23:59"), "month")).toBe(false);
    // NOTE: January 1 is before the first Friday, the 5th.
    expect(rule.contains(york("2024-01-01"), "day")).toBe(false);
    expect(rule.contains(york("2024-01-01"), "month")).toBe(true);
  });

  it("should start the week on the locale's first day", () => {
    // NOTE: Sundays, January 7. The week of Saturday the 6th starts on Sunday the 7th in `en`
    // (without the 7th), on Monday the 1st in `fr` (with it), and `isoWeek` starts on Monday.
    const sunday = weekly({}, "2024-01-07 10:00");
    const french = sunday.locale("fr");

    expect(sunday.locale()).not.toBe("fr");
    expect(sunday.contains(york("2024-01-06 12:00"), "week")).toBe(false);
    expect(sunday.contains(york("2024-01-08 12:00"), "week")).toBe(true);
    expect(french.contains(york("2024-01-06 12:00"), "week")).toBe(true);
    expect(french.contains(york("2024-01-08 12:00"), "week")).toBe(true);
    expect(sunday.contains(york("2024-01-06 12:00"), "isoWeek")).toBe(true);
    expect(sunday.contains(york("2024-01-08 12:00"), "isoWeek")).toBe(true);
    expect(french.contains(york("2024-01-01 00:00"), "week")).toBe(true);
    expect(french.contains(york("2023-12-31 23:59"), "week")).toBe(false);
  });

  it("should read the days of a daylight saving change", () => {
    // NOTE: 2024-03-10 is 23 hours long in New York, 2024-11-03 is 25.
    const spring = weekly({}, "2024-03-10 00:30");
    const fall = weekly({}, "2024-11-03 23:45");
    const late = weekly({}, "2024-03-17 23:45");

    expect(spring.contains(york("2024-03-10 23:59:59"), "day")).toBe(true);
    expect(spring.contains(york("2024-03-11 00:00"), "day")).toBe(false);
    expect(spring.contains("2024-03-10T04:59:59Z", "day")).toBe(false);
    expect(spring.contains("2024-03-10T05:00:00Z", "day")).toBe(true);
    expect(fall.contains("2024-11-04T04:59:59Z", "day")).toBe(true);
    expect(fall.contains("2024-11-03T03:59:59Z", "day")).toBe(false);
    expect(late.contains("2024-03-18T03:59:59Z", "day")).toBe(true);
    expect(late.contains("2024-03-18T04:00:00Z", "day")).toBe(false);

    // NOTE: 02:30 is in the gap of the 10th: the occurrence is read with the offset before it.
    const gap = yuga.recurrence(
      { frequency: "daily", byHour: [2], byMinute: [30] },
      york("2024-03-09 02:30")
    );

    expect(gap.contains(york("2024-03-10 12:00"), "day")).toBe(true);
    expect(gap.contains(york("2024-03-10 12:00"), "hour")).toBe(false);
    expect(gap.contains(york("2024-11-03 12:00"), "day")).toBe(true);
  });

  it("should read all-day rules by their day", () => {
    const rule = weekly({ allDay: true, byDay: ["monday"] }, "2024-01-01 00:00");

    expect(rule.contains(york("2024-01-08 15:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-09 00:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-01-07 23:59"), "day")).toBe(false);
    // NOTE: An all-day occurrence lasts the day (RFC 5545): a moment of it is in the rule.
    expect(rule.contains(york("2024-01-08 15:00"))).toBe(true);
    expect(rule.contains(york("2024-01-08 00:00"))).toBe(true);
    expect(rule.contains(york("2024-01-09 00:00"))).toBe(false);
    expect(rule.contains(york("2024-01-07 23:59:59"))).toBe(false);
    // NOTE: An explicit duration wins, PT0S is an instant.
    expect(rule.with({ duration: "PT0S" }).contains(york("2024-01-08 15:00"))).toBe(false);
    expect(rule.with({ duration: "P2D" }).contains(york("2024-01-09 15:00"))).toBe(true);
  });

  it("should read the day of an all-day rule on a daylight saving change", () => {
    const rule = weekly({ allDay: true }, "2024-03-10 00:00");

    expect(rule.contains("2024-03-10T04:59:59Z")).toBe(false);
    expect(rule.contains("2024-03-10T05:00:00Z")).toBe(true);
    // NOTE: A day of 23 hours: it ends at midnight of the 11th, 04:00Z.
    expect(rule.contains("2024-03-11T03:59:59Z")).toBe(true);
    expect(rule.contains("2024-03-11T04:00:00Z")).toBe(false);
  });

  it("should answer by the rule's count, not by the occurrences all() lists", () => {
    const start = york("2024-01-01 09:00");
    const long = yuga.recurrence({ frequency: "daily", count: 150000 }, start);
    const day120k = start.add(119999, "d");

    expect(long.all()).toHaveLength(1e5);
    expect(long.contains(day120k)).toBe(true);
    expect(long.contains(day120k, "day")).toBe(true);
    expect(long.contains(start.add(149999, "d"))).toBe(true);
    expect(long.contains(start.add(150000, "d"))).toBe(false);
    expect(long.contains(start.add(150000, "d"), "day")).toBe(false);

    const small = yuga.recurrence({ frequency: "daily", count: 20, maximumOccurrences: 5 }, start);

    expect(small.contains(start.add(9, "d"))).toBe(true);
    expect(small.contains(start.add(19, "d"))).toBe(true);
    expect(small.contains(start.add(20, "d"))).toBe(false);
    expect(small.with({ except: [start.add(9, "d")] }).contains(start.add(9, "d"))).toBe(false);

    // NOTE: The first Monday or Tuesday of each month, 30 of them.
    const picks = yuga.recurrence(
      {
        frequency: "monthly",
        byDay: ["monday", "tuesday"],
        byPosition: [1],
        count: 30,
        maximumOccurrences: 5,
      },
      start
    );

    expect(picks.contains(york("2026-03-02 09:00"))).toBe(true);
    expect(picks.contains(york("2026-03-02 09:00"), "day")).toBe(true);
    expect(picks.contains(york("2026-07-06 09:00"), "day")).toBe(false);
    expect(
      yuga
        .recurrence({ frequency: "secondly", count: 999999999 }, start)
        .contains(start.add(1e6, "s"))
    ).toBe(true);
  });

  it("should leave out the exceptions and add the dates", () => {
    const rule = yuga.recurrence(
      {
        frequency: "daily",
        count: 10,
        except: [york("2024-01-02 09:00")],
        dates: [york("2024-01-20 12:00"), york("2024-03-05 12:00")],
      },
      york("2024-01-01 09:00")
    );

    expect(rule.contains(york("2024-01-02 12:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-01-03 12:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-20 23:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-19 23:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-03-01"), "month")).toBe(true);
    expect(rule.contains(york("2024-02-15"), "month")).toBe(false);
    expect(rule.contains(york("2024-03-05 12:00"))).toBe(true);
  });

  it("should stop at the count and the until", () => {
    const counted = yuga.recurrence({ frequency: "daily", count: 3 }, york("2024-01-01 09:00"));
    const ended = yuga.recurrence(
      { frequency: "daily", until: york("2024-01-03 09:00") },
      york("2024-01-01 09:00")
    );

    for (const rule of [counted, ended]) {
      expect(rule.contains(york("2024-01-03 20:00"), "day")).toBe(true);
      expect(rule.contains(york("2024-01-04 08:00"), "day")).toBe(false);
      expect(rule.contains(york("2024-02-15"), "month")).toBe(false);
      expect(rule.contains(york("2024-01-15"), "month")).toBe(true);
      expect(rule.contains(york("2023-12-31 12:00"), "day")).toBe(false);
      expect(rule.contains(york("2024-06-01"), "year")).toBe(true);
      expect(rule.contains(york("2025-06-01"), "year")).toBe(false);
    }
  });

  it("should answer a sparse rule without generating its days", () => {
    const leap = yuga.recurrence(
      { frequency: "yearly", byMonth: [2], byMonthDay: [29] },
      york("2024-02-29 09:00")
    );

    expect(leap.contains(york("2025-02-10"), "month")).toBe(false);
    expect(leap.contains(york("2028-02-10"), "month")).toBe(true);
    expect(leap.contains(york("2028-02-29 20:00"), "day")).toBe(true);
    expect(leap.contains(york("2028-02-28 20:00"), "day")).toBe(false);
  });

  it("should be false for what it can't read, without throwing", () => {
    const rule = weekly({}, "2024-01-05 09:00");

    expect(rule.contains("garbage", "day")).toBe(false);
    expect(rule.contains(null as never, "day")).toBe(false);
    expect(rule.contains(york("2024-01-05 09:00"), "fortnight" as never)).toBe(false);
    expect(rule.contains(york("2024-01-05 09:00"), "" as never)).toBe(false);
    expect(rule.contains(NaN, "day")).toBe(false);
    expect(rule.contains(8.64e15, "year")).toBe(false);
    expect(rule.contains(-8.64e15, "year")).toBe(false);
    expect(yuga.recurrence("garbage").contains(york("2024-01-05 09:00"), "day")).toBe(false);
    // NOTE: No unit is the exact match, a nullish one too.
    expect(rule.contains(york("2024-01-05 09:00"), undefined)).toBe(true);
    expect(rule.contains(york("2024-01-05 09:00"), null as never)).toBe(true);
  });
});

const nightly = (options: Partial<core.RecurrenceOptions> = {}) =>
  weekly({ frequency: "daily", duration: "PT2H", ...options }, "2024-03-04 23:00");

describe("contains with a duration", () => {
  it("should count the windows that overlap the unit, from the day before", () => {
    const rule = nightly();

    // NOTE: The 23:00 occurrence of the 4th runs until 01:00 on the 5th.
    expect(rule.contains(york("2024-03-05"), "day")).toBe(true);
    expect(rule.contains(york("2024-03-04 12:00"), "day")).toBe(true);
    // NOTE: The first one starts on the 4th at 23:00: nothing overlaps the 3rd.
    expect(rule.contains(york("2024-03-03 12:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-03-05 00:30"), "hour")).toBe(true);
    expect(rule.contains(york("2024-03-05 01:30"), "hour")).toBe(false);
    // NOTE: A window ending where the unit starts is out (01:00 is the end, not in it).
    expect(rule.contains(york("2024-03-05 01:00"), "hour")).toBe(false);
    expect(rule.contains(york("2024-03-05 00:59"), "hour")).toBe(true);
    expect(rule.contains(york("2024-03-04"), "month")).toBe(true);
  });

  it("should count a date inside a window without a unit", () => {
    const rule = nightly();

    expect(rule.contains(york("2024-03-04 23:00"))).toBe(true);
    expect(rule.contains(york("2024-03-05 00:59:59"))).toBe(true);
    expect(rule.contains(york("2024-03-05 01:00"))).toBe(false);
    expect(rule.contains(york("2024-03-04 22:59:59"))).toBe(false);
    expect(rule.contains(york("2024-03-05 23:30"))).toBe(true);
    // NOTE: No duration, or one of no length: the start alone.
    expect(rule.with({ duration: null }).contains(york("2024-03-05 00:30"))).toBe(false);
    expect(rule.with({ duration: "PT0S" }).contains(york("2024-03-04 23:00"), "day")).toBe(true);
    expect(rule.with({ duration: "PT0S" }).contains(york("2024-03-05 00:30"))).toBe(false);
  });

  it("should add the duration to each occurrence across a daylight saving change", () => {
    // NOTE: 2024-03-10 skips 02:00 to 03:00 in New York: one hour after 01:30 is 03:30.
    const rule = weekly({ duration: "PT1H" }, "2024-03-10 01:30");

    expect(rule.contains("2024-03-10T07:29:59Z", "minute")).toBe(true);
    expect(rule.contains(york("2024-03-10 03:29"))).toBe(true);
    expect(rule.contains(york("2024-03-10 03:30"))).toBe(false);
    // NOTE: Days are calendar days: P1D from the 9th ends at midnight of the 10th, 23 hours later.
    const days = weekly({ duration: "P1D", frequency: "daily" }, "2024-03-09 12:00");

    expect(days.contains(york("2024-03-10 11:59"))).toBe(true);
    expect(days.contains(york("2024-03-10 12:00"), "hour")).toBe(true);
    const long = yuga.recurrence(
      { frequency: "daily", duration: "P2D", count: 1 },
      york("2024-03-09")
    );

    expect(long.contains(york("2024-03-10 12:00"), "day")).toBe(true);
    expect(long.contains(york("2024-03-11 00:00"), "day")).toBe(false);
  });

  it("should count windows longer than the gap between occurrences", () => {
    // NOTE: Every day at 09:00 for three days: the window of the 4th runs into the 7th.
    const rule = yuga.recurrence(
      { frequency: "daily", duration: "P3D", count: 1 },
      york("2024-03-04 09:00")
    );

    expect(rule.contains(york("2024-03-06 12:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-03-07 08:59"))).toBe(true);
    expect(rule.contains(york("2024-03-07 09:00"))).toBe(false);
    expect(rule.contains(york("2024-03-07 12:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-03-08 12:00"), "day")).toBe(false);

    const overlapping = yuga.recurrence(
      { frequency: "daily", duration: "PT50H", count: 2 },
      york("2024-03-04 09:00")
    );

    expect(overlapping.contains(york("2024-03-07 09:00"), "day")).toBe(true);
    expect(overlapping.contains(york("2024-03-07 12:00"), "day")).toBe(true);
    expect(overlapping.contains(york("2024-03-07 12:00"))).toBe(false);
    expect(overlapping.contains(york("2024-03-08 12:00"), "day")).toBe(false);
  });

  it("should leave out the windows of excluded, past-the-count and past-the-until occurrences", () => {
    const except = nightly({ except: [york("2024-03-05 23:00")] });

    expect(except.contains(york("2024-03-06 00:30"), "hour")).toBe(false);
    expect(except.contains(york("2024-03-06 00:30"))).toBe(false);
    expect(except.contains(york("2024-03-05 00:30"))).toBe(true);
    expect(except.contains(york("2024-03-07 00:30"), "hour")).toBe(true);

    const counted = nightly({ count: 2 });

    expect(counted.contains(york("2024-03-06 00:30"), "hour")).toBe(true);
    expect(counted.contains(york("2024-03-07 00:30"), "hour")).toBe(false);

    const ended = nightly({ until: york("2024-03-05 22:00") });

    expect(ended.contains(york("2024-03-06 00:30"), "hour")).toBe(false);
    expect(ended.contains(york("2024-03-05 00:30"), "hour")).toBe(true);

    // NOTE: An extra date has the duration too.
    const dates = nightly({ count: 1, dates: [york("2024-03-20 23:00")] });

    expect(dates.contains(york("2024-03-21 00:30"), "hour")).toBe(true);
    expect(dates.contains(york("2024-03-21 00:30"))).toBe(true);
  });

  it("should read an all-day rule's windows by day", () => {
    const rule = yuga.recurrence(
      { frequency: "weekly", allDay: true, duration: "P2D" },
      york("2024-01-01")
    );

    expect(rule.contains(york("2024-01-02 12:00"), "day")).toBe(true);
    expect(rule.contains(york("2024-01-03 00:00"), "day")).toBe(false);
    expect(rule.contains(york("2024-01-02 12:00"))).toBe(true);
  });

  it("should count a window longer than the last date and one that starts before the first", () => {
    // NOTE: 100,000,000 days are 8.64e15 ms: the window of each occurrence ends past the last date.
    const forever = yuga.recurrence(
      { frequency: "daily", count: 3, duration: "P100000000D" },
      yuga.tz("2024-01-01 09:00", "UTC")
    );

    expect(forever.contains("2024-01-01T09:00:00Z")).toBe(true);
    expect(forever.contains("2030-01-02T00:00:00Z")).toBe(true);
    expect(forever.contains("2024-01-02", "day")).toBe(true);
    expect(forever.contains("2024-01-01T08:59:59Z")).toBe(false);
    expect(forever.contains("2023-12-31", "year")).toBe(false);

    // NOTE: A date near the first one, a day of look-back before it is out of range.
    const daily = yuga.recurrence(
      { frequency: "daily", duration: "P1D" },
      yuga.tz("0000-01-01 00:00", "UTC")
    );

    expect(daily.contains(-8.64e15 + 1000)).toBe(false);
    expect(daily.contains(-8.64e15 + 1000, "year")).toBe(false);
    expect(daily.contains(yuga.tz("0000-01-01 12:00", "UTC"))).toBe(true);
  });
});

describe("contains on a long counted rule, in any time zone", () => {
  const cases: [string, core.RecurrenceOptions, number, "days" | "weeks" | "hours" | "seconds"][] =
    [
      ["Asia/Kolkata", { frequency: "daily", count: 250000 }, 249999, "days"],
      ["Pacific/Chatham", { frequency: "daily", count: 250000 }, 249999, "days"],
      ["Pacific/Chatham", { frequency: "secondly", count: 999999999 }, 1e6, "seconds"],
      ["America/New_York", { frequency: "weekly", count: 400000 }, 250000, "weeks"],
      ["America/Sao_Paulo", { frequency: "daily", count: 250000, interval: 3 }, 100000, "days"],
    ];

  it.each(cases)("should find the occurrence of %s %j at %d", (zone, options, at, unit) => {
    const start = yuga.tz("2024-01-01 00:00", zone);
    const rule = yuga.recurrence(options, start);
    const step = options.interval ?? 1;
    const midnight = Temporal.PlainDateTime.from("2024-01-01T00:00");
    // NOTE: The rule counts wall clocks: a time in a gap is moved on, one in an overlap is the first.
    const occurrence = (index: number) =>
      Number(midnight.add({ [unit]: index * step }).toZonedDateTime(zone).epochMilliseconds);
    const last = options.count! - 1;

    expect(rule.contains(occurrence(at))).toBe(true);
    expect(rule.contains(occurrence(at) + 1)).toBe(false);

    // NOTE: A rule of seconds ends later than the wall clocks count: those in a skipped hour are
    // moved on and listed once, so its last is not read from them.
    const ends = unit === "seconds" ? [] : [last];

    for (const index of ends) {
      expect(rule.contains(occurrence(index))).toBe(true);
      expect(rule.contains(occurrence(index) + 1)).toBe(false);
      expect(rule.contains(occurrence(index + 1))).toBe(false);
    }
  });

  it("should end an hourly rule where all() does, past the occurrences of a rule", () => {
    // NOTE: A time in a skipped hour is the next hour's, listed once: the rule ends later than the
    // wall clock counts.
    for (const zone of ["Pacific/Chatham", "America/New_York", "Asia/Kolkata"]) {
      const start = yuga.tz("2024-01-01 00:00", zone);
      const listed = yuga.recurrence(
        { frequency: "hourly", count: 150000, maximumOccurrences: 2e5 },
        start
      );
      const rule = yuga.recurrence({ frequency: "hourly", count: 150000 }, start);
      const all = listed.all().map(Number);

      expect(all).toHaveLength(150000);
      expect(rule.contains(all.at(-1)!)).toBe(true);
      expect(rule.contains(all[120000]!)).toBe(true);
      expect(rule.contains(all.at(-1)! + 36e5)).toBe(false);
    }
  });

  it("should count as all() does where it lists them", () => {
    for (const zone of ["Asia/Kolkata", "Pacific/Chatham", "America/New_York"]) {
      for (const frequency of <const>["daily", "weekly"]) {
        const rule = yuga.recurrence({ frequency, count: 300 }, yuga.tz("2024-01-01 00:00", zone));
        const all = rule.all().map(Number);
        const unit = frequency === "daily" ? 864e5 : 6048e5;

        expect(all.every((epoch) => rule.contains(epoch))).toBe(true);
        expect(rule.contains(all.at(-1)! + unit)).toBe(false);
      }
    }
  });

  it("should answer a counted rule that is generated by its count, not by the cap of all()", () => {
    // NOTE: Hourly rules with a position or an hour set aren't calculated, they are read up to
    // 200,000 occurrences.
    const mondays = yuga.recurrence(
      { frequency: "hourly", byDay: ["monday"], count: 300000 },
      yuga.tz("2024-01-01 00:00", "UTC")
    );
    const picked = yuga.recurrence(
      { frequency: "hourly", byDay: ["monday", "tuesday"], byPosition: [1, 2], count: 300000 },
      yuga.tz("2024-01-01 00:00", "UTC")
    );
    const hours = yuga.recurrence(
      { frequency: "hourly", byHour: [1, 5, 9], count: 300000 },
      yuga.tz("2024-01-01 00:00", "UTC")
    );

    expect(mondays.all()).toHaveLength(1e5);
    expect(mondays.contains("2024-01-08T05:00:00Z")).toBe(true);
    expect(mondays.contains("2024-01-09T05:00:00Z")).toBe(false);
    expect(picked.contains("2024-01-01T01:00:00Z")).toBe(true);
    expect(picked.contains("2024-01-03T03:00:00Z")).toBe(false);
    expect(hours.contains("2024-01-01T05:00:00Z")).toBe(true);
    expect(hours.contains("2024-01-01T06:00:00Z")).toBe(false);
    expect(hours.contains("2200-01-01T05:00:00Z")).toBe(true);
    expect(hours.contains("2300-01-01T05:00:00Z")).toBe(false);
  });

  it("should answer the same when its count takes too much work to calculate", () => {
    const rules = [
      { frequency: "daily", byDay: ["monday", "wednesday"], count: 999999999 },
      { frequency: "monthly", byMonthDay: [13], byDay: ["friday"], count: 999999999 },
      { frequency: "daily", byHour: [9], count: 999999999 },
    ] as const;
    const probes = ["2024-06-03T13:00:00Z", "2024-06-04T13:00:00Z", "2150-06-02T13:00:00Z"];
    const answers = (cap: number) => {
      hooks.cap = cap;

      return rules.map((options) =>
        probes.map((probe) =>
          yuga.recurrence(options, yuga.tz("1990-01-01 09:00", "America/New_York")).contains(probe)
        )
      );
    };
    const whole = answers(1.5e6);
    // NOTE: The truth, listed: the occurrences of the same rules up to 2200, without a count.
    const truth = rules.map((options) => {
      const listed = yuga
        .recurrence(
          { ...options, count: null, until: "2200-01-01", maximumOccurrences: 2e5 },
          yuga.tz("1990-01-01 09:00", "America/New_York")
        )
        .all();
      const epochs = new Set(listed.map((date) => date.valueOf()));

      return probes.map((probe) => epochs.has(yuga(probe).valueOf()));
    });

    expect(whole).toEqual(truth);

    for (const cap of [0, 1, 3, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000]) {
      expect(answers(cap)).toEqual(whole);
    }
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

describe("contains and between on minutely and secondly occurrences a clock change moves (#445)", () => {
  it("should contain the secondly occurrences a 30-minute gap moves", () => {
    const rule = yuga.recurrence(
      { frequency: "secondly", byMinute: [15, 25, 50], bySecond: [0] },
      yuga.tz("2024-10-06 01:56:00", "Australia/Lord_Howe")
    );

    expect(iso(rule.all(4))).toEqual([
      "2024-10-06T02:45:00+11:00",
      "2024-10-06T02:55:00+11:00",
      "2024-10-06T03:15:00+11:00",
      "2024-10-06T03:25:00+11:00",
    ]);
    expect(rule.contains("2024-10-06 02:45:00")).toBe(true);
    expect(rule.contains("2024-10-06 02:55:00")).toBe(true);
    expect(rule.contains("2024-10-06 02:44:00")).toBe(false);
    expect(
      iso(
        rule.between(
          yuga.tz("2024-10-06 02:00:00", "Australia/Lord_Howe"),
          yuga.tz("2024-10-06 03:20:00", "Australia/Lord_Howe")
        )
      )
    ).toEqual([
      "2024-10-06T02:45:00+11:00",
      "2024-10-06T02:55:00+11:00",
      "2024-10-06T03:15:00+11:00",
    ]);
  });

  it("should contain the minutely occurrences a 1-hour gap moves", () => {
    const rule = yuga.recurrence(
      { frequency: "minutely", interval: 7 },
      yuga.tz("2024-03-10 01:50:00", "America/New_York")
    );
    const list = iso(
      rule.between(
        yuga.tz("2024-03-10 01:00:00", "America/New_York"),
        yuga.tz("2024-03-10 04:00:00", "America/New_York")
      )
    );

    expect(list).toContain("2024-03-10T03:04:00-04:00");
    expect(rule.contains("2024-03-10T03:04:00-04:00")).toBe(true);
  });
});

describe("contains and between agree with the list around a clock change (#445)", () => {
  type ClockRule = {
    frequency: "hourly" | "minutely" | "secondly";
    interval: number;
    byMinute?: number[];
    bySecond?: number[];
  };
  const seconds = { hourly: 3600, minutely: 60, secondly: 1 };
  // NOTE: The oracle is Temporal: the wall clocks of the rule in order, each one read as a moment the
  // way a clock does (a skipped one moved later by the gap, a repeated one at its first), and one
  // that comes out at or before the last is left out (a moment once, in order).
  const listOf = (zone: string, start: string, hours: number, rule: ClockRule) => {
    const first = Temporal.PlainDateTime.from(start);
    const count = Math.ceil((hours * 3600) / (seconds[rule.frequency] * rule.interval));
    const epochs: number[] = [];

    for (let n = 0; n < count; n++) {
      const base = first.add({ seconds: n * rule.interval * seconds[rule.frequency] });
      const clocks =
        rule.frequency === "hourly" && rule.byMinute
          ? rule.byMinute.map((minute) => base.with({ minute }))
          : [base];

      for (const clock of clocks) {
        if (rule.frequency !== "hourly" && rule.byMinute && !rule.byMinute.includes(clock.minute)) {
          continue;
        }

        if (rule.bySecond && !rule.bySecond.includes(clock.second)) continue;

        const epoch = clock.toZonedDateTime(zone, {
          disambiguation: "compatible",
        }).epochMilliseconds;

        if (!(epoch <= (epochs.at(-1) ?? -Infinity))) epochs.push(epoch);
      }
    }

    return epochs;
  };
  const rules: ClockRule[] = [
    { frequency: "minutely", interval: 7 },
    { frequency: "minutely", interval: 1, byMinute: [0, 14, 30, 45, 49] },
    { frequency: "minutely", interval: 2, byMinute: [0, 14, 30, 45, 49] },
    { frequency: "minutely", interval: 7, byMinute: [0, 14, 30, 45, 49] },
    { frequency: "minutely", interval: 13, byMinute: [0, 13, 26, 39, 52] },
    { frequency: "secondly", interval: 13 },
    { frequency: "secondly", interval: 13, byMinute: [15, 25, 50], bySecond: [0, 13, 26, 39, 52] },
    { frequency: "secondly", interval: 7, byMinute: [30, 45] },
    { frequency: "secondly", interval: 600 },
    { frequency: "secondly", interval: 13, byMinute: [0, 15, 30, 45, 50] },
    { frequency: "hourly", interval: 1 },
    { frequency: "hourly", interval: 5, byMinute: [10, 40] },
  ];
  // NOTE: [zone, the start's wall clock, the first wall clock checked, hours checked, the change].
  const changes = [
    ["America/New_York", "2024-03-10T00:00:00", "2024-03-10T00:30:00", 6, "spring forward"],
    ["America/New_York", "2024-11-03T00:00:00", "2024-11-03T00:30:00", 6, "fall back"],
    ["Australia/Lord_Howe", "2024-10-06T00:00:00", "2024-10-06T00:30:00", 6, "spring forward"],
    ["Australia/Lord_Howe", "2024-04-07T00:00:00", "2024-04-07T00:30:00", 6, "fall back"],
    ["Pacific/Chatham", "2024-09-29T00:00:00", "2024-09-29T00:30:00", 6, "spring forward"],
    ["Pacific/Chatham", "2024-04-07T00:00:00", "2024-04-07T00:30:00", 6, "fall back"],
    // NOTE: Troll skips 2 hours, Samoa skipped a day (it lost December 30, 2011).
    ["Antarctica/Troll", "2024-03-31T00:00:00", "2024-03-31T00:30:00", 8, "spring forward"],
    ["Pacific/Apia", "2011-12-29T22:00:00", "2011-12-29T22:30:00", 30, "skipped day"],
  ] as const;

  it.each(
    changes.flatMap(([zone, start, from, hours, name]) =>
      rules
        .filter((rule) => hours < 10 || rule.frequency !== "secondly")
        .map((rule) => [zone, name, rule, start, from, hours] as const)
    )
  )(
    "should list, count and contain the same occurrences (%s, %s: %j)",
    (zone, _name, rule, start, from, hours) => {
      const lo = Temporal.PlainDateTime.from(from).toZonedDateTime(zone, {
        disambiguation: "earlier",
      }).epochMilliseconds;
      const hi = lo + hours * 36e5;
      const all = listOf(zone, start, hours + (rule.frequency === "secondly" ? 26 : 50), rule);
      const wanted = all.filter((epoch) => epoch >= lo && epoch < hi);
      const rrule = yuga.recurrence(rule, yuga.tz(start, zone));
      const listed: number[] = [];

      for (const date of rrule.iterate(lo)) {
        if (date.valueOf() >= hi) break;

        listed.push(date.valueOf());
      }

      expect(wanted.length).toBeGreaterThan(0);
      expect(listed).toEqual(wanted);
      expect(rrule.between(lo - 1, hi).map((date) => date.valueOf())).toEqual(wanted);

      const wantedSet = new Set(wanted);
      const step = rule.frequency === "secondly" ? 1e3 : 6e4;

      for (let epoch = lo; epoch < hi; epoch += step) {
        expect(rrule.contains(epoch)).toBe(wantedSet.has(epoch));
      }

      // NOTE: The occurrence before and after every 5 minutes and half a second.
      for (let epoch = lo; epoch < hi; epoch += 3.005e5) {
        expect(rrule.previous(epoch)?.valueOf() ?? null).toBe(
          all.findLast((one) => one < epoch) ?? null
        );
        expect(rrule.next(epoch)?.valueOf()).toBe(all.find((one) => one > epoch));
      }
    }
  );

  it("should find the occurrence before and after a date just past a 30-minute gap", () => {
    const rule = yuga.recurrence(
      { frequency: "minutely" },
      yuga.tz("2024-10-05 21:00:00", "Australia/Lord_Howe")
    );

    expect(rule.previous("2024-10-05T16:04:14Z")?.toISOString()).toBe("2024-10-05T16:04:00.000Z");

    // NOTE: Lord Howe's 02:14 is 02:44, 14 minutes into the gap's half hour.
    const sparse = yuga.recurrence(
      { frequency: "minutely", byMinute: [0, 14, 30, 45, 49] },
      yuga.tz("2024-10-05 20:00:00", "Australia/Lord_Howe")
    );

    expect(sparse.previous("2024-10-05T15:44:00.500Z")?.toISOString()).toBe(
      "2024-10-05T15:44:00.000Z"
    );

    // NOTE: A minute that stays in the gap's hour (03:02 in New York) is not one of the list's.
    const newYork = yuga.recurrence(
      { frequency: "minutely", interval: 7 },
      yuga.tz("2024-03-10 00:00:00", "America/New_York")
    );

    expect(newYork.previous("2024-03-10T07:05:00Z")?.toISOString()).toBe(
      "2024-03-10T06:59:00.000Z"
    );
    expect(newYork.previous("2024-03-10T07:15:00Z")?.toISOString()).toBe(
      "2024-03-10T07:13:00.000Z"
    );

    for (const minutes of [5, 15, 29, 30, 31, 45]) {
      const at = Date.parse("2024-10-05T15:30:00Z") + minutes * 6e4;

      expect(rule.previous(at, true)?.valueOf()).toBe(at);
      expect(rule.next(at - 1)?.valueOf()).toBe(at);
    }
  });

  it("should contain a minutely occurrence the skipped day of Samoa moves", () => {
    const rule = yuga.recurrence(
      { frequency: "minutely", interval: 7 },
      yuga.tz("2011-12-29 22:00:00", "Pacific/Apia")
    );

    // NOTE: 00:06 and 00:13 of the skipped December 30 are those of the 31st, 24 hours later.
    expect(rule.contains("2011-12-30T10:06:00Z")).toBe(true);
    expect(rule.contains("2011-12-30T10:05:00Z")).toBe(false);
    expect(
      rule.between("2011-12-30T10:00:00Z", "2011-12-30T10:20:00Z").map((date) => date.toISOString())
    ).toEqual(["2011-12-30T10:06:00.000Z", "2011-12-30T10:13:00.000Z"]);
  });
});

describe("contains on a day whose midnight is skipped", () => {
  it("should end an all-day occurrence at the start of the next day, as Temporal does", () => {
    const zone = "America/Sao_Paulo";
    const rule = yuga.recurrence(
      { frequency: "daily", allDay: true, count: 6, except: ["2018-11-05"] },
      yuga.tz("2018-11-01", zone)
    );
    const end = Temporal.PlainDate.from("2018-11-05").toZonedDateTime(zone).epochMilliseconds;

    expect(rule.contains(end - 1)).toBe(true);
    expect(rule.contains(end)).toBe(false);
    expect(rule.contains("2018-11-05T02:30:00Z")).toBe(false);
  });
});

describe("contains reads a date without an offset in the rule's zone", () => {
  // NOTE: Auckland is neither of the zones the tests run in, UTC+13 in January.
  const zone = "Pacific/Auckland";
  const mondays = yuga.recurrence(
    { frequency: "weekly", allDay: true, byDay: ["monday"] },
    yuga.tz("2024-01-01", zone)
  );
  const hourly = yuga.recurrence(
    { frequency: "weekly", byDay: ["monday"], duration: "PT2H" },
    yuga.tz("2024-01-01 23:00", zone)
  );

  it("should read a plain date and a wall-clock string in the zone", () => {
    expect(mondays.contains(Temporal.PlainDate.from("2024-01-08"), "day")).toBe(true);
    expect(mondays.contains(Temporal.PlainDate.from("2024-01-09"), "day")).toBe(false);
    expect(mondays.contains(Temporal.PlainDate.from("2024-01-08"))).toBe(true);
    expect(mondays.contains(Temporal.PlainDate.from("2024-01-09"))).toBe(false);
    expect(mondays.contains("2024-01-08", "day")).toBe(true);
    expect(mondays.contains("2024-01-09", "day")).toBe(false);
    expect(mondays.contains("2024-01-08 23:30", "day")).toBe(true);
    expect(mondays.contains("2024-01-09 00:00", "day")).toBe(false);
    expect(mondays.contains("2024-01-08 00:00")).toBe(true);
    expect(mondays.contains("2024-01-08 00:01")).toBe(true);
    expect(mondays.contains("2024-01-09 00:00")).toBe(false);
    expect(mondays.contains("2024-01-08", "month")).toBe(true);
    expect(mondays.contains("2024-02-02", "week")).toBe(true);
    expect(mondays.contains("2024-01-13", "isoWeek")).toBe(true);
    expect(hourly.contains("2024-01-08 23:30")).toBe(true);
    expect(hourly.contains("2024-01-09 00:30", "hour")).toBe(true);
    expect(hourly.contains("2024-01-09 01:30", "hour")).toBe(false);
    expect(hourly.contains(Temporal.PlainDate.from("2024-01-09"), "day")).toBe(true);
    expect(hourly.contains(Temporal.PlainDate.from("2024-01-10"), "day")).toBe(false);
  });

  it("should keep the moment of an instance, a date, an epoch and a string with an offset", () => {
    const monday = Date.UTC(2024, 0, 7, 11);

    expect(mondays.contains(new Date(monday), "day")).toBe(true);
    expect(mondays.contains(new Date(monday - 1), "day")).toBe(false);
    expect(mondays.contains(monday, "day")).toBe(true);
    expect(mondays.contains("2024-01-07T11:00:00Z", "day")).toBe(true);
    expect(mondays.contains("2024-01-08T00:00:00+13:00", "day")).toBe(true);
    expect(mondays.contains("2024-01-07T10:59:59Z", "day")).toBe(false);
    expect(mondays.contains(yuga.utc("2024-01-07T11:00:00"))).toBe(true);
    expect(mondays.contains(yuga.utc("2024-01-08T00:00:00"), "day")).toBe(true);
    expect(mondays.contains(yuga.utc("2024-01-08T11:00:00"))).toBe(false);
  });
});

const strictOptions = (options: core.RecurrenceOptions) =>
  yuga.recurrence(options, "2024-01-01 09:00", true).isValid();
const lenientOptions = (options: core.RecurrenceOptions) =>
  yuga.recurrence(options, "2024-01-01 09:00").isValid();
const kind = (text: string, strict?: boolean) => yuga.recurrence(text, undefined, strict).isValid();
const theirs = (text: string) => {
  try {
    new RRuleTemporal({ rruleString: text, strict: true }).all((_, index) => index < 2);
    return true;
  } catch {
    return false;
  }
};

// NOTE: Strict reading (`yuga.recurrence(text, start, strict)`), RFC 5545's MUST and MUST NOT: each row
// is a rule text, whether it is valid read strictly, and whether it is read leniently (the default,
// as before). rrule-temporal with `strict: true` is the oracle for the rows it agrees with RFC 5545 on;
// the rows marked `rfc` are the ones it reads its own way (it accepts them) and RFC 5545 is followed.
describe("strict", () => {
  const start = "DTSTART;TZID=America/New_York:20240101T090000";
  const utc = "DTSTART:20240101T090000Z";
  const floating = "DTSTART:20240101T090000";
  const day = "DTSTART;VALUE=DATE:20240101";
  const rows: [name: string, text: string, strict: boolean, lenient: boolean, rfc?: true][] = [
    ["date UNTIL, date-time DTSTART", `${start}\nRRULE:FREQ=DAILY;UNTIL=20240110`, false, true],
    ["date UNTIL, date DTSTART", `${day}\nRRULE:FREQ=DAILY;UNTIL=20240110`, true, true],
    [
      "date-time UNTIL, date DTSTART",
      `${day}\nRRULE:FREQ=DAILY;UNTIL=20240110T000000Z`,
      false,
      true,
    ],
    ["local UNTIL, TZID DTSTART", `${start}\nRRULE:FREQ=DAILY;UNTIL=20240110T090000`, false, true],
    ["UTC UNTIL, TZID DTSTART", `${start}\nRRULE:FREQ=DAILY;UNTIL=20240110T140000Z`, true, true],
    ["local UNTIL, UTC DTSTART", `${utc}\nRRULE:FREQ=DAILY;UNTIL=20240110T090000`, false, true],
    ["UTC UNTIL, UTC DTSTART", `${utc}\nRRULE:FREQ=DAILY;UNTIL=20240110T090000Z`, true, true],
    [
      "local UNTIL, floating DTSTART",
      `${floating}\nRRULE:FREQ=DAILY;UNTIL=20240110T090000`,
      true,
      true,
    ],
    [
      "UTC UNTIL, floating DTSTART",
      `${floating}\nRRULE:FREQ=DAILY;UNTIL=20240110T090000Z`,
      false,
      true,
      true,
    ],
    ["COUNT with UNTIL", `${start}\nRRULE:FREQ=DAILY;COUNT=3;UNTIL=20240110T140000Z`, false, false],
    ["BYWEEKNO, monthly", `${start}\nRRULE:FREQ=MONTHLY;BYWEEKNO=2`, false, true],
    ["BYWEEKNO, yearly", `${start}\nRRULE:FREQ=YEARLY;BYWEEKNO=2`, true, true],
    ["BYYEARDAY, daily", `${start}\nRRULE:FREQ=DAILY;BYYEARDAY=5`, false, true],
    ["BYYEARDAY, weekly", `${start}\nRRULE:FREQ=WEEKLY;BYYEARDAY=5`, false, true],
    ["BYYEARDAY, monthly", `${start}\nRRULE:FREQ=MONTHLY;BYYEARDAY=5`, false, true],
    ["BYYEARDAY, hourly", `${start}\nRRULE:FREQ=HOURLY;BYYEARDAY=5`, true, true],
    ["BYYEARDAY, yearly", `${start}\nRRULE:FREQ=YEARLY;BYYEARDAY=5`, true, true],
    ["BYMONTHDAY, weekly", `${start}\nRRULE:FREQ=WEEKLY;BYMONTHDAY=5`, false, true],
    ["BYMONTHDAY, monthly", `${start}\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1`, true, true],
    ["nth BYDAY, weekly", `${start}\nRRULE:FREQ=WEEKLY;BYDAY=1MO`, false, true],
    ["nth BYDAY, daily", `${start}\nRRULE:FREQ=DAILY;BYDAY=1MO`, false, true],
    [
      "nth BYDAY, yearly with BYWEEKNO",
      `${start}\nRRULE:FREQ=YEARLY;BYWEEKNO=2;BYDAY=1MO`,
      false,
      false,
    ],
    [
      "nth BYDAY, yearly with BYMONTH",
      `${start}\nRRULE:FREQ=YEARLY;BYMONTH=1;BYDAY=1MO`,
      true,
      true,
    ],
    ["BYSETPOS alone", `${start}\nRRULE:FREQ=DAILY;BYSETPOS=1`, false, true],
    ["BYSETPOS with BYDAY", `${start}\nRRULE:FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=1`, true, true],
    ["duplicated part", `${start}\nRRULE:FREQ=DAILY;COUNT=3;COUNT=4`, false, true, true],
    ["duplicated FREQ", `${start}\nRRULE:FREQ=DAILY;FREQ=WEEKLY`, false, true, true],
    ["empty part", `${start}\nRRULE:FREQ=DAILY;;COUNT=2`, false, true, true],
    ["trailing semicolon", `${start}\nRRULE:FREQ=DAILY;COUNT=2;`, false, true, true],
    ["second equals sign", `${start}\nRRULE:FREQ=DAILY=3;COUNT=2`, false, true, true],
    ["signed BYMONTH", `${start}\nRRULE:FREQ=YEARLY;BYMONTH=+1;COUNT=2`, false, true, true],
    ["signed BYHOUR", `${start}\nRRULE:FREQ=DAILY;BYHOUR=+9;COUNT=2`, false, true, true],
    ["signed BYMONTHDAY", `${start}\nRRULE:FREQ=MONTHLY;BYMONTHDAY=+5;COUNT=2`, true, true],
    ["signed BYDAY", `${start}\nRRULE:FREQ=MONTHLY;BYDAY=+1MO;COUNT=2`, true, true],
    ["space after a part", `${start}\nRRULE:FREQ=DAILY; COUNT=2`, false, true, true],
    ["space in a list", `${start}\nRRULE:FREQ=WEEKLY;BYDAY=MO, TU`, false, false, true],
    ["space after the line", `${start}\nRRULE:FREQ=DAILY;COUNT=2 `, false, true, true],
    ["no DTSTART", "RRULE:FREQ=DAILY;COUNT=2", false, true],
    ["bare rule, no DTSTART", "FREQ=DAILY;COUNT=2", false, true],
    ["duplicated DTSTART", `${start}\n${start}\nRRULE:FREQ=DAILY;COUNT=2`, false, true, true],
    [
      "TZID on a UTC time",
      "DTSTART;TZID=America/New_York:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
      true,
    ],
    [
      "TZID on a date",
      "DTSTART;VALUE=DATE;TZID=America/New_York:20240101\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
      true,
    ],
    [
      "TZID on RDATE UTC",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nRDATE;TZID=America/New_York:20240201T140000Z`,
      false,
      true,
      true,
    ],
    [
      "day that doesn't exist, DTSTART",
      "DTSTART:20240230T090000\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
    ],
    [
      "day that doesn't exist, UNTIL",
      `${start}\nRRULE:FREQ=DAILY;UNTIL=20240230T000000Z`,
      false,
      true,
    ],
    [
      "day that doesn't exist, EXDATE",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nEXDATE:20240230T090000`,
      false,
      true,
    ],
    [
      "day that doesn't exist, RDATE",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nRDATE;VALUE=DATE:20230229`,
      false,
      true,
    ],
    [
      "29 February of a leap year",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nEXDATE:20240229T090000`,
      true,
      true,
    ],
    ["31 April", `${start}\nRRULE:FREQ=DAILY;COUNT=2\nEXDATE:20240431T090000`, false, true],
    // NOTE: A year divisible by 400 is a leap year, one divisible by 100 and not by 400 is not.
    ["29 February 2000, DTSTART", "DTSTART:20000229T090000\nRRULE:FREQ=DAILY;COUNT=2", true, true],
    ["29 February 1900, DTSTART", "DTSTART:19000229T090000\nRRULE:FREQ=DAILY;COUNT=2", false, true],
    ["29 February 2100, DTSTART", "DTSTART:21000229T090000\nRRULE:FREQ=DAILY;COUNT=2", false, true],
    ["29 February 2000, UNTIL", `${start}\nRRULE:FREQ=DAILY;UNTIL=20000229T140000Z`, true, true],
    ["29 February 1900, UNTIL", `${start}\nRRULE:FREQ=DAILY;UNTIL=19000229T140000Z`, false, true],
    ["29 February 2100, UNTIL", `${start}\nRRULE:FREQ=DAILY;UNTIL=21000229T140000Z`, false, true],
    ["hour 25", "DTSTART:20240101T250000\nRRULE:FREQ=DAILY;COUNT=2", false, true],
    // NOTE: RFC 5545 has a leap second (60), yugajs reads it as the next minute, as it does leniently.
    ["second 60", "DTSTART:20240101T090060\nRRULE:FREQ=DAILY;COUNT=2", true, true],
    [
      "DURATION in weeks and days",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nDURATION:P1W2D`,
      false,
      true,
      true,
    ],
    [
      "DURATION of hours and seconds",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nDURATION:PT1H30S`,
      false,
      true,
      true,
    ],
    [
      "DURATION of days and a time",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nDURATION:P1DT1H30M5S`,
      true,
      true,
    ],
    ["DURATION of weeks", `${start}\nRRULE:FREQ=DAILY;COUNT=2\nDURATION:P2W`, true, true],
    ["DURATION of nothing", `${start}\nRRULE:FREQ=DAILY;COUNT=2\nDURATION:PT`, false, false],
    [
      "X-YUGA-INCLUDE-START other than a boolean",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-INCLUDE-START:maybe`,
      false,
      true,
      true,
    ],
    [
      "X-YUGA-INCLUDE-START",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-INCLUDE-START:TRUE`,
      true,
      true,
    ],
    [
      "VALUE=DATE on a date-time",
      "DTSTART;VALUE=DATE:20240101T090000\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
      true,
    ],
    [
      "VALUE=DATE-TIME on a date",
      "DTSTART;VALUE=DATE-TIME:20240101\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
      true,
    ],
    [
      "VALUE=DATE on EXDATE date-time",
      `${start}\nRRULE:FREQ=DAILY;COUNT=3\nEXDATE;VALUE=DATE:20240102T090000`,
      false,
      true,
      true,
    ],
    [
      "VALUE=DATE-TIME on RDATE date",
      `${start}\nRRULE:FREQ=DAILY;COUNT=3\nRDATE;VALUE=DATE-TIME:20240102`,
      false,
      true,
      true,
    ],
    [
      "DTSTART date without VALUE=DATE",
      "DTSTART:20240101\nRRULE:FREQ=DAILY;COUNT=2",
      false,
      true,
      true,
    ],
    [
      "RDATE date without VALUE=DATE",
      `${start}\nRRULE:FREQ=DAILY;COUNT=3\nRDATE:20240201`,
      false,
      true,
      true,
    ],
    [
      "EXDATE date without VALUE=DATE",
      `${start}\nRRULE:FREQ=DAILY;COUNT=3\nEXDATE:20240102`,
      false,
      true,
      true,
    ],
    [
      "X-YUGA-INCLUDE-START with a space",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-INCLUDE-START: TRUE`,
      false,
      true,
      true,
    ],
    [
      "X-YUGA-INCLUDE-START twice",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-INCLUDE-START:TRUE\nX-YUGA-INCLUDE-START:TRUE`,
      false,
      true,
      true,
    ],
    [
      "X-YUGA-TZID of an all-day rule",
      `${day}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Asia/Tokyo`,
      true,
      true,
      true,
    ],
    [
      "X-YUGA-TZID twice",
      `${day}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Asia/Tokyo\nX-YUGA-TZID:Asia/Tokyo`,
      false,
      true,
      true,
    ],
    [
      "X-YUGA-TZID unknown",
      `${day}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Foo/Bar`,
      false,
      false,
      true,
    ],
    // NOTE: Still read strictly: what RFC 5545 allows or doesn't forbid.
    [
      "lowercase names and values",
      "dtstart;tzid=America/New_York:20240101T090000\nrrule:freq=weekly;byday=mo;count=2",
      true,
      true,
    ],
    ["lowercase T and Z", "DTSTART:20240101t090000z\nRRULE:FREQ=DAILY;COUNT=2", true, true],
    ["X- part and line", `${start}\nRRULE:FREQ=DAILY;COUNT=2;X-A=B\nX-FOO:bar`, true, true],
    ["folded line", `${start}\nRRULE:FREQ=DAI\n LY;COUNT=3`, true, true],
    ["CRLF line breaks", `${start}\r\nRRULE:FREQ=DAILY;COUNT=3`, true, true],
    ["parts in any order", `${start}\nRRULE:COUNT=3;FREQ=DAILY`, true, true],
    ["start after the rule", `RRULE:FREQ=DAILY;COUNT=3\n${start}`, true, true],
    [
      "EXDATE as a date, DTSTART a date-time",
      `${start}\nRRULE:FREQ=DAILY;COUNT=3\nEXDATE;VALUE=DATE:20240102`,
      true,
      true,
    ],
    ["UNTIL before DTSTART", `${start}\nRRULE:FREQ=DAILY;UNTIL=20231201T000000Z`, true, true],
    [
      "alarm",
      `${start}\nRRULE:FREQ=DAILY;COUNT=2\nBEGIN:VALARM\nDESCRIPTION:a b\nDURATION:PT5M\nEND:VALARM`,
      true,
      true,
    ],
  ];

  it.each(rows)("%s", (_, text, strict, lenient, rfc) => {
    expect(kind(text, true)).toBe(strict);
    expect(kind(text)).toBe(lenient);
    expect(kind(text, false)).toBe(lenient);

    // NOTE: Where rrule-temporal reads the rule its own way (`rfc`), it is no oracle: RFC 5545 is. It
    // reads a rule with its own `DTSTART` only, and no lines it doesn't know (`X-`, `VALARM`).
    const comparable = !rfc && text.startsWith("DTSTART") && !/X-|VALARM|DURATION/.test(text);

    expect(comparable ? theirs(text.replace(/\r?\n[ \t]/g, "")) : strict).toBe(strict);
  });

  it("is lenient by default, and reads strictly the same text that is valid", () => {
    const text = `${start}\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4`;

    expect(yuga.recurrence(text, undefined, true).all()).toEqual(yuga.recurrence(text).all());
    expect(yuga.recurrence(text, undefined, true).toString()).toBe(
      yuga.recurrence(text).toString()
    );
  });

  it("makes a rule that deviates invalid, never throws", () => {
    const rule = yuga.recurrence(`${start}\nRRULE:FREQ=DAILY;UNTIL=20240110`, undefined, true);

    expect(rule.isValid()).toBe(false);
    expect(rule.all()).toEqual([]);
    expect(rule.next()).toBeNull();
  });

  it("needs a start, from the text or the argument", () => {
    expect(yuga.recurrence("FREQ=DAILY;COUNT=2", "2024-01-01 09:00", true).all()).toHaveLength(2);
    expect(yuga.recurrence("RRULE:FREQ=DAILY;COUNT=2", "2024-01-01 09:00", true).isValid()).toBe(
      true
    );
    expect(yuga.recurrence("FREQ=DAILY;COUNT=2", undefined, true).isValid()).toBe(false);
  });

  it("reads a date UNTIL with a date-time start argument as the end of the day only leniently", () => {
    const text = "FREQ=DAILY;UNTIL=20240103";

    expect(yuga.recurrence(text, "2024-01-01 09:00").all()).toHaveLength(3);
    expect(yuga.recurrence(text, "2024-01-01 09:00", true).isValid()).toBe(false);
    expect(
      yuga.recurrence("FREQ=DAILY;UNTIL=20240103T235959Z", "2024-01-01 09:00", true).isValid()
    ).toBe(true);
  });

  it("reads the options of a rule the same way, with the parts RFC 5545 allows with the frequency", () => {
    const invalid: core.RecurrenceOptions[] = [
      { frequency: "monthly", byWeekNumber: 2 },
      { frequency: "daily", byYearDay: 5 },
      { frequency: "weekly", byYearDay: 5 },
      { frequency: "monthly", byYearDay: 5 },
      { frequency: "weekly", byMonthDay: 5 },
      { frequency: "weekly", byDay: { weekday: "monday", nth: 1 } },
      { frequency: "daily", byDay: { weekday: "friday", nth: -1 } },
      { frequency: "daily", byPosition: 1 },
    ];
    const valid: core.RecurrenceOptions[] = [
      { frequency: "yearly", byWeekNumber: 2 },
      { frequency: "hourly", byYearDay: 5 },
      { frequency: "monthly", byMonthDay: 5 },
      { frequency: "monthly", byDay: { weekday: "monday", nth: 1 } },
      { frequency: "yearly", byDay: { weekday: "friday", nth: -1 }, byMonth: 1 },
      { frequency: "monthly", byDay: ["monday", "tuesday"], byPosition: 1 },
      { frequency: "weekly", byDay: "monday" },
    ];

    for (const options of invalid) {
      expect([options, strictOptions(options), lenientOptions(options)]).toEqual([
        options,
        false,
        true,
      ]);
    }

    for (const options of valid)
      expect([options, strictOptions(options), lenientOptions(options)]).toEqual([
        options,
        true,
        true,
      ]);
  });
  it("reads the time zone of an all-day rule from X-YUGA-TZID, and the old TZID on a date only leniently", () => {
    const text = `${day}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Asia/Tokyo`;
    const old = "DTSTART;VALUE=DATE;TZID=Asia/Tokyo:20240101\nRRULE:FREQ=DAILY;COUNT=2";

    for (const strict of [true, false]) {
      expect(yuga.recurrence(text, undefined, strict).all()[0]!.toISOString()).toBe(
        "2023-12-31T15:00:00.000Z"
      );
    }

    expect(yuga.recurrence(old).all()[0]!.toISOString()).toBe("2023-12-31T15:00:00.000Z");
    expect(yuga.recurrence(old, undefined, true).isValid()).toBe(false);
  });

  it("leaves X-YUGA-TZID out of a rule that isn't all-day leniently, and rejects it strictly", () => {
    for (const first of [start, utc, floating]) {
      const text = `${first}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Nope`;

      expect(yuga.recurrence(text).all()).toEqual(
        yuga.recurrence(`${first}\nRRULE:FREQ=DAILY;COUNT=2`).all()
      );
      expect(yuga.recurrence(text, undefined, true).isValid()).toBe(false);
      expect(
        yuga
          .recurrence(`${first}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Asia/Tokyo`, undefined, true)
          .isValid()
      ).toBe(false);
    }
  });

  it("uses the TZID of a date over X-YUGA-TZID leniently, and rejects both strictly", () => {
    const text =
      "DTSTART;VALUE=DATE;TZID=Asia/Tokyo:20240101\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Europe/Paris";

    expect(yuga.recurrence(text).all()[0]!.toISOString()).toBe("2023-12-31T15:00:00.000Z");
    expect(yuga.recurrence(text, undefined, true).isValid()).toBe(false);
  });

  it("writes text that reads back strictly, to the same rule", () => {
    const texts = [
      ...rows.filter(([, , strict]) => strict).map(([, text]) => text),
      `${day}\nRRULE:FREQ=DAILY;COUNT=3\nRDATE;VALUE=DATE:20240110\nEXDATE;VALUE=DATE:20240102\nX-YUGA-TZID:Asia/Tokyo`,
      `${day}\nRRULE:FREQ=DAILY;COUNT=3\nX-YUGA-TZID:UTC`,
      `${start}\nRRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20240301T000000Z\nDURATION:PT1H\nX-YUGA-INCLUDE-START:TRUE`,
    ];

    for (const text of texts) {
      const rule = yuga.recurrence(text, undefined, true);
      const again = yuga.recurrence(rule.toString(), undefined, true);

      expect([text, again.isValid()]).toEqual([text, true]);
      expect(again.toString()).toBe(rule.toString());
      expect(again.all(5).map((date) => date.valueOf())).toEqual(
        rule.all(5).map((date) => date.valueOf())
      );
    }

    // NOTE: Also in the system time zone of the days read back (a day has no `Z`).
    try {
      for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
        yuga.tz.setDefault(zone);
        expect(
          yuga
            .recurrence(`${day}\nRRULE:FREQ=DAILY;COUNT=3\nX-YUGA-TZID:UTC`, undefined, true)
            .all()
            .map((date) => date.toISOString())
        ).toEqual([
          "2024-01-01T00:00:00.000Z",
          "2024-01-02T00:00:00.000Z",
          "2024-01-03T00:00:00.000Z",
        ]);
      }
    } finally {
      yuga.tz.setDefault();
    }
  });

  it("stays strict through with, tz and locale", () => {
    const rule = yuga.recurrence(
      { frequency: "weekly", byDay: "monday" },
      "2024-01-01 09:00",
      true
    );
    const text = yuga.recurrence(`${start}\nRRULE:FREQ=WEEKLY;BYDAY=MO`, undefined, true);

    expect(rule.with({ byWeekNumber: [1] }).isValid()).toBe(false);
    expect(text.with({ byMonthDay: [5] }).isValid()).toBe(false);
    expect(text.with({ byDay: ["monday", "tuesday"] }).isValid()).toBe(true);
    expect(
      text
        .tz("Asia/Tokyo")
        .with({ byDay: null, byPosition: [1] })
        .isValid()
    ).toBe(false);
    expect(
      text
        .locale("fr")
        .with({ byYearDay: [1] })
        .isValid()
    ).toBe(false);
    expect(
      yuga
        .recurrence({ frequency: "weekly", byDay: "monday" }, "2024-01-01 09:00")
        .with({ byWeekNumber: [1] })
        .isValid()
    ).toBe(true);
  });

  it("counts an empty list as absent in every part", () => {
    for (const options of [
      { frequency: "day", byPosition: [1], byDay: [] },
      { frequency: "day", byPosition: [1], byMonth: [] },
      { frequency: "month", byWeekNumber: [], byYearDay: [], byMonthDay: [] },
    ] as core.RecurrenceOptions[]) {
      expect(yuga.recurrence(options, "2024-01-01 09:00", true).isValid()).toBe(
        !("byPosition" in options)
      );
    }
  });
});

// NOTE: RFC 7529 (`RSCALE` and `SKIP`): the rules recur in the calendar of a chronology, the dates stay
// Gregorian instants. rrule-temporal (Chinese, Hebrew, Indian) and Temporal are the oracles.
const isoDays = (list: readonly core.Yuga<"format">[]) =>
  list.map((date) => date.format("YYYY-MM-DD"));
const hijriOf = (at: string) => Temporal.PlainDate.from(at).withCalendar("islamic-civil");

declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "flat-360": true;
      "flat-zero": true;
      "flat-negative": true;
      "flat-nan": true;
      "flat-huge": true;
      "flat-13": true;
      "flat-leap": true;
      "flat-late": true;
      "flat-late-counted": true;
      "flat-early": true;
      "flat-rare-a": true;
      "flat-rare-b": true;
      "flat-rare-late": true;
      "flat-sparse": true;
    }
  }
}

const rscaleStart = "DTSTART;TZID=UTC:20240321T090000\nRRULE:";

const rareRule = (id: string, at: string) =>
  yuga.recurrence({
    frequency: "yearly",
    start: at,
    calendar: id,
    byMonth: { month: 12, leap: true },
  });
const spoken = (rule: string) => yuga.recurrence(`${rscaleStart}${rule}`).humanize();
const customRule = (id: string, extra = "FREQ=YEARLY") =>
  yuga.recurrence(`${rscaleStart}RSCALE=${id};${extra}`);
const validMonth = (scale: string, month: string) =>
  yuga.recurrence(`${rscaleStart}RSCALE=${scale};FREQ=YEARLY;BYMONTH=${month}`).isValid();
const objectMonth = (byMonth: core.RecurrenceOptions["byMonth"], calendar = "hebrew") =>
  yuga.recurrence({ frequency: "yearly", start: "2024-03-21", calendar, byMonth }).isValid();
const hebrewOf = (at: string) => Temporal.PlainDate.from(at).withCalendar("hebrew");
const listedDays = (scale: string, from: string, days: number, rule: number, skip: string) => {
  const found: string[] = [];

  for (let at = 0; at < days; at++) {
    const date = Temporal.PlainDate.from(from).add({ days: at }).withCalendar(scale);
    const before = date.subtract({ days: 1 });

    if (
      date.day === rule ||
      (skip === "forward" && date.day === 1 && before.daysInMonth < rule) ||
      (skip === "backward" && date.day === date.daysInMonth && date.daysInMonth < rule)
    ) {
      found.push(date.withCalendar("iso8601").toString());
    }
  }

  return found;
};
const chineseDay = (year: number, code: string) =>
  Temporal.PlainDate.from({ year, monthCode: code, day: 12, calendar: "chinese" })
    .withCalendar("iso8601")
    .toString();

describe("RSCALE and SKIP (RFC 7529)", () => {
  const start = rscaleStart;
  const ours = (rule: string) => isoDays(yuga.recurrence(`${start}${rule}`).all());
  const oracle = (rule: string) =>
    new RRuleTemporal({ rruleString: `${start}${rule}` })
      .all()
      .map((date) => date.toString().slice(0, 10));

  /**
   * Whether the tests run in WebKit, whose Temporal's Chinese months aren't V8's and SpiderMonkey's
   * (#444): it has no `M12L` in 2117 and starts 2027's 1st month a day later, as rrule-temporal
   * does.
   */
  const webkit =
    typeof navigator !== "undefined" &&
    /AppleWebKit/.test(navigator.userAgent) &&
    !/Chrome/.test(navigator.userAgent);

  // NOTE: The truth is the engine's Chinese calendar (Temporal), counted in its own year and month
  // code: the 12th of the 2nd month (the start's day) in the month `M12L` or, where a year hasn't
  // got it, the month RFC 7529 4.1's SKIP moves it to. rrule-temporal is not the oracle here: its
  // SKIP=OMIT jumps to 2501 (the first `M12L` is in 2117) and its FORWARD is a day late in 2027.
  // The dates are V8's and SpiderMonkey's, so WebKit checks only BACKWARD (see `webkit`).
  it.each(
    [
      ["omit", ["2118-02-02", "2137-02-02", "2156-02-03"]],
      ["forward", ["2025-02-09", "2026-02-28", "2027-02-17"]],
      ["backward", ["2025-01-11", "2026-01-30", "2027-01-19"]],
    ].filter(([skip]) => !webkit || skip === "backward")
  )("should move a missing leap 12th month of a yearly rule with SKIP=%s", (skip, wanted) => {
    const text = `${start}RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=12L;SKIP=${skip};COUNT=3`;
    const options = yuga.recurrence({
      frequency: "yearly",
      start: "2024-03-21",
      calendar: "chinese",
      byMonth: { month: 12, leap: true },
      skip: skip as "omit",
      count: 3,
    });

    expect(isoDays(yuga.recurrence(text).all())).toEqual(wanted);
    expect(isoDays(options.all())).toEqual(wanted);
  });

  it("should leave out a leap month moved to a year the calendar can't read", () => {
    // NOTE: The start is in the year 53. `M12L` is in the odd years, the even ones move it to the
    // 1st month of the next year: the year 70's would be in the year 71, which is not read.
    const rule = yuga.recurrence({
      frequency: "yearly",
      start: "2024-03-21",
      calendar: "flat-rare-late",
      byMonth: { month: 12, leap: true },
      skip: "forward",
    });
    const calendar = rare(2);
    const fields = rule
      .all()
      .map((date) => calendar.fieldsOf({ year: date.y, month: date.M + 1, day: date.D }))
      .map(({ year, month, day }) => [year, month, day]);
    const day = calendar.fieldsOf({ year: 2024, month: 3, day: 21 }).day;
    const wanted = [[53, 13, day]];

    for (let year = 55; year < 70; year += 2) wanted.push([year, 1, day], [year, 13, day]);

    expect(fields).toEqual(wanted);
  });

  // NOTE: V8's and SpiderMonkey's Chinese calendar (see `webkit`).
  it.skipIf(webkit)(
    "should take the days of the months of the Chinese calendar from Temporal",
    () => {
      expect(chineseDay(2117, "M12L")).toBe("2118-02-02");
      expect(chineseDay(2025, "M01")).toBe("2025-02-09");
      expect(chineseDay(2026, "M01")).toBe("2026-02-28");
      expect(chineseDay(2027, "M01")).toBe("2027-02-17");
      expect(chineseDay(2024, "M12")).toBe("2025-01-11");
    }
  );

  it("should read, write and keep RSCALE, SKIP and leap months", () => {
    const rule = yuga.recurrence(
      `${start}RSCALE=hebrew;FREQ=YEARLY;BYMONTH=5L,3,6;SKIP=forward;COUNT=2`
    );

    expect(rule.isValid()).toBe(true);
    expect(rule.options.calendar).toBe("hebrew");
    expect(rule.options.skip).toBe("forward");
    expect(rule.options.byMonth).toEqual([3, { month: 5, leap: true }, 6]);
    expect(rule.toString()).toContain(
      "RRULE:RSCALE=HEBREW;FREQ=YEARLY;COUNT=2;BYMONTH=3,5L,6;SKIP=FORWARD"
    );
    expect(yuga.recurrence(rule.toString()).toString()).toBe(rule.toString());
    expect(rule.with({ interval: 2 }).options.byMonth).toEqual(rule.options.byMonth);

    const options = yuga.recurrence({
      frequency: "yearly",
      start: "2024-03-21T09:00:00Z",
      calendar: "ISLAMICC",
      byMonth: [{ month: 5, leap: true }].length ? [9] : null,
    });

    expect(options.options.calendar).toBe("islamic-civil");
    expect(options.options.skip).toBe("omit");
    expect(options.toString()).toContain("RSCALE=ISLAMIC-CIVIL;FREQ=YEARLY;BYMONTH=9");
    expect(options.toString()).not.toContain("SKIP");
    expect(yuga.recurrence(`${start}RSCALE=GREGORY;FREQ=DAILY;COUNT=1`).options.calendar).toBe(
      "gregory"
    );
    expect(yuga.recurrence(`${start}RSCALE=GREGORIAN;FREQ=DAILY;COUNT=1`).toString()).toContain(
      "RSCALE=GREGORIAN;FREQ=DAILY"
    );
  });

  it("should give Gregorian February 29 the three SKIPs (RFC 7529 4.3.4)", () => {
    const text = "DTSTART;VALUE=DATE:20120229\nRRULE:RSCALE=GREGORIAN;FREQ=YEARLY;COUNT=5";
    const dates = (skip: string) => isoDays(yuga.recurrence(`${text};SKIP=${skip}`).all());

    expect(dates("FORWARD")).toEqual([
      "2012-02-29",
      "2013-03-01",
      "2014-03-01",
      "2015-03-01",
      "2016-02-29",
    ]);
    expect(dates("BACKWARD")).toEqual([
      "2012-02-29",
      "2013-02-28",
      "2014-02-28",
      "2015-02-28",
      "2016-02-29",
    ]);
    expect(dates("OMIT")).toEqual([
      "2012-02-29",
      "2016-02-29",
      "2020-02-29",
      "2024-02-29",
      "2028-02-29",
    ]);
    expect(isoDays(yuga.recurrence(text).all())).toEqual(dates("OMIT"));
  });

  it("should move the Hebrew leap month Adar I with SKIP (RFC 7529 4.3.3)", () => {
    const rule = "RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L;BYMONTHDAY=1;COUNT=4";

    // NOTE: 5784 (2024) is a leap year, 5785 to 5786 and 5788 are not (5787 and 5790 are).
    for (const at of ours(rule)) {
      const date = Temporal.PlainDate.from(at).withCalendar("hebrew");

      expect([date.monthCode, date.day]).toEqual(["M05L", 1]);
    }
    expect(ours(rule)).toEqual(["2027-02-08", "2030-02-04", "2033-01-31", "2035-02-10"]);
    expect(ours(`${rule};SKIP=OMIT`)).toEqual(ours(rule));
    // NOTE: A common year has no 5L, forward is month 6 (Adar), backward is month 5 (Shevat).
    expect(ours(`${rule};SKIP=FORWARD`).slice(0, 4)).toEqual([
      "2025-03-01",
      "2026-02-18",
      "2027-02-08",
      "2028-02-28",
    ]);
    expect(ours(`${rule};SKIP=BACKWARD`).slice(0, 4)).toEqual([
      "2025-01-30",
      "2026-01-19",
      "2027-02-08",
      "2028-01-29",
    ]);
    for (const skip of ["OMIT", "FORWARD", "BACKWARD"]) {
      expect(ours(`${rule};SKIP=${skip}`)).toEqual(oracle(`${rule};SKIP=${skip}`));
    }
    // NOTE: A plain 5 is Shevat only, never the leap month after it.
    expect(ours("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=1;COUNT=2")).toEqual([
      "2025-01-30",
      "2026-01-19",
    ]);
  });

  it("should end a rule that skips a month forward past 9999 with no occurrence", () => {
    // NOTE: A Chinese year has no 12L, SKIP=FORWARD moves it to the next year's first month: the
    // one of 9999 is in 10000 (30 January, by Temporal), after the last year a
    // rule has, and the one before it (9 February 9999) is before this start.
    const text = "DTSTART;TZID=UTC:99990301T090000\nRRULE:";
    const rule = "RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=12L;BYMONTHDAY=1;SKIP=FORWARD;COUNT=3";

    expect(yuga.recurrence(`${text}${rule}`).all()).toEqual([]);
    expect(
      new RRuleTemporal({ rruleString: `${text}${rule}` }).all().every((date) => date.year > 9999)
    ).toBe(true);
  });

  it("should recur in the Chinese calendar with its leap months", () => {
    const leap = "RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=6L;BYMONTHDAY=1;COUNT=2";

    expect(ours(leap)).toEqual(oracle(leap));
    expect(ours(leap)[0]).toBe("2025-07-25");
    expect(ours("RSCALE=CHINESE;FREQ=YEARLY;COUNT=3")).toEqual(
      oracle("RSCALE=CHINESE;FREQ=YEARLY;COUNT=3")
    );
    expect(ours("RSCALE=CHINESE;FREQ=MONTHLY;BYMONTHDAY=30;SKIP=BACKWARD;COUNT=8")).toEqual(
      oracle("RSCALE=CHINESE;FREQ=MONTHLY;BYMONTHDAY=30;SKIP=BACKWARD;COUNT=8")
    );
  });

  it("should recur on the end of an Islamic month with day 30 and SKIP", () => {
    const rule = "RSCALE=ISLAMIC-CIVIL;FREQ=MONTHLY;BYMONTHDAY=30;COUNT=6";
    const omit = ours(rule);
    const backward = ours(`${rule};SKIP=BACKWARD`);
    const forward = ours(`${rule};SKIP=FORWARD`);

    for (const at of omit) expect(hijriOf(at).day).toBe(30);
    for (const at of backward) expect(hijriOf(at).day).toBeGreaterThanOrEqual(29);
    for (const at of forward) expect([1, 30]).toContain(hijriOf(at).day);
    expect(omit.length).toBe(6);
    // NOTE: Every month is in `backward`, the ones of 29 days on their last day.
    expect(backward.map((at) => hijriOf(at).monthCode)).toEqual(
      [...Array(6).keys()].map((at) => hijriOf(backward[0]!).add({ months: at }).monthCode)
    );
    expect(yuga.recurrence(`${start}${rule};SKIP=BACKWARD`).all().length).toBe(6);
  });

  it("should recur in the Indian calendar", () => {
    for (const rule of [
      "RSCALE=INDIAN;FREQ=YEARLY;COUNT=3",
      "RSCALE=INDIAN;FREQ=MONTHLY;BYMONTHDAY=31;SKIP=BACKWARD;COUNT=8",
      "RSCALE=INDIAN;FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;SKIP=FORWARD;COUNT=3",
    ]) {
      expect(ours(rule)).toEqual(oracle(rule));
    }
  });

  it("should be invalid for an unknown calendar", async () => {
    expect(yuga.recurrence(`${start}RSCALE=NOPE;FREQ=DAILY`).isValid()).toBe(false);
    expect(
      yuga.recurrence({ frequency: "daily", start: "2024-01-01", calendar: "" }).isValid()
    ).toBe(false);
    expect(
      yuga.recurrence({ frequency: "daily", start: "2024-01-01", calendar: 5 as never }).isValid()
    ).toBe(false);
    expect(
      yuga
        .recurrence({ frequency: "daily", start: "2024-01-01", skip: "sideways" as never })
        .isValid()
    ).toBe(false);
  });

  it("should be invalid without the chronology addon", () => {
    const bare = core.with(recurrence);

    expect(bare.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY`).isValid()).toBe(false);
    expect(bare.recurrence(`${start}RSCALE=GREGORIAN;FREQ=YEARLY;SKIP=FORWARD`).isValid()).toBe(
      true
    );
    expect(
      bare.recurrence({ frequency: "yearly", start: "2024-01-01", calendar: "hebrew" }).toString()
    ).toBe("Invalid Recurrence");
  });

  it("should reject BYWEEKNO in a calendar that isn't Gregorian", () => {
    expect(yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYWEEKNO=1`).isValid()).toBe(false);
    expect(
      yuga.recurrence(`${start}RSCALE=GREGORIAN;FREQ=YEARLY;BYWEEKNO=1;BYDAY=TH;COUNT=2`).all()
        .length
    ).toBe(2);
  });

  it("should take SKIP without RSCALE and a leap month without it", () => {
    const text = `${start}FREQ=DAILY;SKIP=FORWARD;COUNT=2`;

    expect(yuga.recurrence(text).isValid()).toBe(true);
    expect(yuga.recurrence(text).options.skip).toBe("omit");
    expect(yuga.recurrence(text, undefined, true).isValid()).toBe(false);
    expect(
      yuga
        .recurrence({ frequency: "daily", start: "2024-01-01", skip: "forward" }, undefined, true)
        .isValid()
    ).toBe(false);
    expect(
      yuga.recurrence({ frequency: "daily", start: "2024-01-01", skip: "omit" }).isValid()
    ).toBe(true);
    expect(
      yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=DAILY;SKIP=FORWARD`, undefined, true).isValid()
    ).toBe(true);
    expect(yuga.recurrence(`${start}FREQ=YEARLY;BYMONTH=5L`).isValid()).toBe(false);
    expect(
      yuga
        .recurrence({ frequency: "yearly", start: "2024-01-01", byMonth: { month: 5, leap: true } })
        .isValid()
    ).toBe(false);
    expect(
      yuga.recurrence({
        frequency: "yearly",
        start: "2024-01-01",
        calendar: "hebrew",
        byMonth: { month: 5, leap: false },
      }).options.byMonth
    ).toEqual([5]);
    expect(yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=0L`).isValid()).toBe(false);
    expect(yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5l`).isValid()).toBe(true);
    expect(
      yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5l`, undefined, true).isValid()
    ).toBe(false);
    expect(yuga.recurrence(`${start}FREQ=YEARLY;BYMONTH=13`).isValid()).toBe(false);
    expect(
      yuga.recurrence({
        frequency: "yearly",
        start: "2024-01-01",
        byMonth: { month: 5, leap: false },
      }).options.byMonth
    ).toEqual([5]);
  });

  it("should write the months of a rule in another calendar as numbers", () => {
    expect(spoken("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L,6;BYMONTHDAY=1")).toContain("in 5L and 6");
    expect(spoken("RSCALE=GREGORIAN;FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1")).toContain("March");
    expect(spoken("FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1")).toContain("March");
  });

  it("should keep RSCALE through with, tz and strict", () => {
    const rule = yuga.recurrence(
      `${start}RSCALE=HEBREW;FREQ=MONTHLY;SKIP=BACKWARD;COUNT=3`,
      undefined,
      true
    );
    const moved = rule.tz("Asia/Tokyo");

    expect(moved.options.calendar).toBe("hebrew");
    expect(moved.options.skip).toBe("backward");
    expect(moved.isValid()).toBe(true);
    expect(rule.with({ byWeekNumber: [1] }).isValid()).toBe(false);
  });

  it("should expand every frequency, BYYEARDAY, BYDAY, BYSETPOS and times in the calendar", () => {
    for (const rule of [
      "RSCALE=HEBREW;FREQ=YEARLY;BYYEARDAY=1,-1;COUNT=4",
      "RSCALE=HEBREW;FREQ=YEARLY;BYDAY=1SU;COUNT=3",
      "RSCALE=HEBREW;FREQ=MONTHLY;BYDAY=-1FR;COUNT=5",
      "RSCALE=HEBREW;FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=2;COUNT=5",
      "RSCALE=HEBREW;FREQ=WEEKLY;BYDAY=MO;COUNT=4",
      "RSCALE=HEBREW;FREQ=DAILY;BYMONTH=7;BYMONTHDAY=1,15;COUNT=4",
      "RSCALE=CHINESE;FREQ=HOURLY;BYMONTHDAY=1;COUNT=5",
      "RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=1;BYHOUR=8,20;COUNT=4",
    ]) {
      const list = ours(rule);

      expect(list.length).toBeGreaterThan(0);
      expect(list).toEqual([...list].toSorted());
      // NOTE: A copy that reads the rule from its options expands the same.
      expect(isoDays(yuga.recurrence(`${start}${rule}`).with({ interval: 1 }).all())).toEqual(list);
    }
    expect(ours("RSCALE=HEBREW;FREQ=YEARLY;BYYEARDAY=1;COUNT=2")).toEqual(
      oracle("RSCALE=HEBREW;FREQ=YEARLY;BYYEARDAY=1;COUNT=2")
    );
    expect(ours("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=1;COUNT=3")).toEqual([
      "2024-04-09",
      "2025-03-30",
      "2026-03-19",
    ]);
  });

  it("should give conflicts and contains on RSCALE rules what all() gives", () => {
    const a = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=MONTHLY;BYMONTHDAY=1;SKIP=FORWARD`);
    const b = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=1,15`);
    const dates = a.between("2024-01-01", "2026-01-01");

    expect(dates.length).toBeGreaterThan(20);
    for (const date of dates.slice(0, 6)) expect(a.contains(date)).toBe(true);
    expect(a.contains("2024-04-10T09:00:00Z")).toBe(false);
    expect(a.contains("2024-04-10", "month")).toBe(true);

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
      capped.conflicts(yuga.recurrence(`${start}FREQ=DAILY`).with({ maximumIterations: 20 }))
        .decided
    ).toBe(false);
  });

  describe("a custom calendar through the public API", () => {
    it("should recur in it", () => {
      const list = customRule("FLAT-360", "FREQ=MONTHLY;COUNT=14").all();

      expect(list.length).toBe(14);
      // NOTE: Every 30 days from the start's day of the month.
      expect(new Set(list.slice(1).map((date, at) => date.diff(list[at]!, "day"))).size).toBe(1);
    });

    it("should be invalid when a month length is 0, negative, NaN or huge", () => {
      for (const id of ["FLAT-ZERO", "FLAT-NEGATIVE", "FLAT-NAN", "FLAT-HUGE"]) {
        const broken = customRule(id);

        expect(broken.isValid()).toBe(false);
        expect(broken.all()).toEqual([]);
        expect(broken.toString()).toBe("Invalid Recurrence");
      }
    });

    it("should end at the first year it can't read, never throw", () => {
      for (const frequency of ["YEARLY", "MONTHLY"]) {
        const counted = customRule("FLAT-LATE", `FREQ=${frequency};COUNT=2000`);
        const open = customRule("FLAT-LATE", `FREQ=${frequency}`);

        expect(counted.all().length).toBeGreaterThan(0);
        expect(counted.all().length).toBeLessThan(2000);
        expect(open.next("2050-01-01")).toBe(null);
        expect(open.next("2050-01-01")).toBe(null);
        expect(open.previous("2050-01-01")?.isValid()).toBe(true);
        expect(open.contains("2050-01-01")).toBe(false);
      }
    });

    it.each(["WEEKLY", "DAILY", "HOURLY", "MINUTELY"])(
      "should stop at the first year it can't read for a %s rule, never throw",
      (freq) => {
        const open = customRule("FLAT-LATE", `FREQ=${freq}`);

        expect(open.contains("2050-01-01T09:00:00Z")).toBe(false);
        expect(open.next("2050-01-01")).toBe(null);
        expect(open.previous("2050-01-01")?.isValid()).toBe(true);
        expect(open.between("2050-01-01", "2050-02-01")).toEqual([]);
      }
    );

    it.each(["WEEKLY", "DAILY", "HOURLY"])(
      "should not keep reading years it can't read for a %s rule",
      (freq) => {
        const open = customRule("FLAT-LATE-COUNTED", `FREQ=${freq}`);

        reads = 0;
        open.next("2050-01-01");
        open.between("2050-01-01", "2050-02-01");
        expect(reads).toBeLessThan(20);
      }
    );

    it("should start where it can read when the period before the start can't be", () => {
      for (const frequency of ["MONTHLY", "YEARLY"]) {
        const rule = customRule(
          "FLAT-EARLY",
          `FREQ=${frequency};SKIP=FORWARD;BYMONTHDAY=30;COUNT=3`
        );

        expect(rule.isValid()).toBe(true);
        expect(rule.all().length).toBe(3);
      }
    });

    it.each(["MO", "WE", "FR", "SU"])(
      "should start a weekly rule whose first week starts in a year it can't read, WKST=%s",
      (wkst) => {
        const rule = yuga.recurrence(
          `DTSTART;TZID=UTC:20240319T090000\nRRULE:RSCALE=FLAT-EARLY;FREQ=WEEKLY;WKST=${wkst};COUNT=3`
        );

        expect(rule.all().map((date) => date.format("YYYY-MM-DD"))).toEqual([
          "2024-03-19",
          "2024-03-26",
          "2024-04-02",
        ]);
      }
    );

    it("should read a leap month a calendar has once in a long while, whatever the clock says", () => {
      try {
        // NOTE: The same calendar under another id, each read under its own clock.
        expect(rareRule("flat-rare-a", "2024-03-21").isValid()).toBe(true);
        vi.useFakeTimers();
        vi.setSystemTime(Date.UTC(2200, 0, 1));
        expect(rareRule("flat-rare-b", "2024-03-21").isValid()).toBe(true);
        vi.setSystemTime(Date.UTC(2900, 0, 1));
        expect(rareRule("flat-rare-b", "2024-03-21").isValid()).toBe(true);
        // NOTE: One in 600 years (year 599) is out of the years read around the start 2024, in those of 2569 (year 600).
        expect(rareRule("flat-sparse", "2024-03-21").isValid()).toBe(false);
        vi.setSystemTime(Date.UTC(2569, 0, 1));
        expect(rareRule("flat-sparse", "2024-03-21").isValid()).toBe(false);
        vi.useRealTimers();
        expect(rareRule("flat-sparse", "2024-03-21").isValid()).toBe(false);
        expect(rareRule("flat-sparse", "2569-06-01").isValid()).toBe(true);
        expect(customRule("FLAT-SPARSE", "FREQ=YEARLY;BYMONTH=12L").isValid()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it("should not have a month in years it can't read", () => {
      expect(customRule("FLAT-LATE", "FREQ=YEARLY;BYMONTH=13").isValid()).toBe(false);
    });

    it("should keep what it read of a calendar for the rules made after", () => {
      const made = yuga.recurrence({
        frequency: "yearly",
        start: "2024-03-21",
        calendar: "flat-rare-a",
        byMonth: { month: 12, leap: true },
        count: 2,
      });

      expect(made.with({ interval: 2 }).isValid()).toBe(true);
      expect(made.tz("Asia/Tokyo").isValid()).toBe(true);
      expect(made.all().length).toBe(2);
    });

    it("should have the months and leap months the calendar has", () => {
      expect(customRule("FLAT-13", "FREQ=YEARLY;BYMONTH=13").isValid()).toBe(true);
      expect(customRule("FLAT-13", "FREQ=YEARLY;BYMONTH=13L").isValid()).toBe(false);
      expect(customRule("FLAT-13", "FREQ=YEARLY;BYMONTH=12L").isValid()).toBe(false);
      expect(customRule("FLAT-LEAP", "FREQ=YEARLY;BYMONTH=12L").isValid()).toBe(true);
      expect(customRule("FLAT-LEAP", "FREQ=YEARLY;BYMONTH=11L").isValid()).toBe(false);
      expect(customRule("FLAT-LEAP", "FREQ=YEARLY;BYMONTH=13").isValid()).toBe(false);
    });
  });

  it("should read a thousand years of a calendar", () => {
    const rule = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=YEARLY;COUNT=1100`);
    const list = rule.all();

    expect(list.length).toBe(1100);
    expect(list.at(-1)!.y).toBeGreaterThan(3100);
    expect(rule.contains(list.at(-1)!)).toBe(true);
  });

  it("should number the months by month code, as the calendar has them", () => {
    // NOTE: Hebrew is 1 to 12 and 5L, 13 and any other leap month never exist.
    expect(["1", "12", "5L"].map((month) => validMonth("HEBREW", month))).toEqual([
      true,
      true,
      true,
    ]);
    expect(["13", "6L", "1L", "12L", "13L"].map((month) => validMonth("HEBREW", month))).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    // NOTE: Chinese and Dangi have a leap month after any of 1 to 12, and no 13th.
    for (const scale of ["CHINESE", "DANGI"]) {
      expect(["1L", "6L", "12L"].map((month) => validMonth(scale, month))).toEqual([
        true,
        true,
        true,
      ]);
      expect(["13", "13L", "0L"].map((month) => validMonth(scale, month))).toEqual([
        false,
        false,
        false,
      ]);
    }
    // NOTE: A 13th month where Temporal's calendar has it, never a 13th leap month.
    for (const scale of ["ETHIOPIC", "COPTIC", "ETHIOAA"]) {
      expect(validMonth(scale, "13")).toBe(true);
      expect(validMonth(scale, "13L")).toBe(false);
      expect(validMonth(scale, "5L")).toBe(false);
    }
    // NOTE: No leap months, no 13th month.
    for (const scale of ["GREGORIAN", "ISLAMIC-CIVIL", "PERSIAN", "INDIAN", "ROC", "BUDDHIST"]) {
      expect(["12", "1"].map((month) => validMonth(scale, month))).toEqual([true, true]);
      expect(["13", "5L", "12L"].map((month) => validMonth(scale, month))).toEqual([
        false,
        false,
        false,
      ]);
    }
    // NOTE: Objects are the same as the text, `leap: false` is the plain month.

    expect(objectMonth({ month: 5, leap: true })).toBe(true);
    expect(objectMonth({ month: 13, leap: true }, "ethiopic")).toBe(false);
    expect(objectMonth({ month: 13 }, "ethiopic")).toBe(true);
    expect(objectMonth({ month: 13, leap: false }, "hebrew")).toBe(false);
    expect(objectMonth({ month: 5, leap: true }, "gregorian")).toBe(false);
    expect(objectMonth({ month: 5, leap: false }, "gregorian")).toBe(true);
    expect(objectMonth({ month: 5, leap: "yes" as never })).toBe(false);
    expect(objectMonth({ month: 5, leap: 1 as never })).toBe(false);
    expect(objectMonth({ month: 5, leap: null as never })).toBe(false);
    expect(objectMonth({ month: 5, leap: undefined })).toBe(true);
    expect(objectMonth({ month: 5, leap: false })).toBe(true);
    expect(objectMonth({ month: 5.5 })).toBe(false);
  });

  it("should give a start on the first of a month the day SKIP carried to it", () => {
    // NOTE: The oracle: every day of a window, whether the calendar's date is the day (or the day
    // `skip` moved to it), by Temporal.

    expect(hebrewOf("2025-09-23").day).toBe(1);
    for (const [scale, from] of [
      ["hebrew", "2025-09-23"],
      ["hebrew", "2025-03-30"],
      ["gregory", "2025-05-01"],
      ["islamic-civil", "2025-10-23"],
      ["persian", "2025-04-21"],
      ["chinese", "2025-02-28"],
    ] as const) {
      for (const skip of ["omit", "backward", "forward"] as const) {
        const text = `DTSTART:${from.replaceAll("-", "")}T000000Z\nRRULE:RSCALE=${scale === "gregory" ? "GREGORIAN" : scale.toUpperCase()};FREQ=MONTHLY;BYMONTHDAY=30;SKIP=${skip.toUpperCase()}`;
        const rule = yuga.recurrence(text);
        const listed = listedDays(scale, from, 501, 30, skip);
        const last = Temporal.PlainDate.from(from).add({ days: 500 });

        expect(
          isoDays(
            rule.between(
              `${Temporal.PlainDate.from(from).subtract({ days: 1 })}T12:00:00Z`,
              `${last}T23:59:59Z`
            )
          )
        ).toEqual(listed.filter((value) => value <= last.toString()));
        expect(rule.contains(`${from}T00:00:00Z`)).toBe(listed[0] === from);
        expect(
          rule
            .next(`${Temporal.PlainDate.from(from).subtract({ days: 1 })}T12:00:00Z`)
            ?.format("YYYY-MM-DD")
        ).toBe(listed[0]);
        expect(isoDays(yuga.recurrence(`${text};COUNT=3`).all())).toEqual(listed.slice(0, 3));
      }
    }

    // NOTE: Yearly, with an interval, and with a day counted from the end: the day moved to the first of
    // the next year is the start.
    const everyYear = yuga.recurrence(
      "DTSTART:20250923T000000Z\nRRULE:RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=30;SKIP=FORWARD;COUNT=2"
    );

    expect(isoDays(everyYear.all())[0]).toBe("2025-09-23");
    expect(everyYear.contains("2025-09-23T00:00:00Z")).toBe(true);
    expect(
      yuga
        .recurrence(
          "DTSTART:20250923T000000Z\nRRULE:RSCALE=HEBREW;FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=30;SKIP=FORWARD;COUNT=2"
        )
        .all().length
    ).toBe(2);
  });

  it("should list a 31st moved forward onto the start from the month before it", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=UTC:20231113T090000\nRRULE:RSCALE=CHINESE;FREQ=MONTHLY;SKIP=FORWARD;UNTIL=20251231T235959Z;BYMONTHDAY=31"
    );
    const days = isoDays(rule.all());

    // NOTE: The 13th of November 2023 is the 1st of Chinese month 10, where the 29-day month 9's
    // missing 31st lands.
    expect(days.slice(0, 4)).toEqual(["2023-11-13", "2023-12-13", "2024-01-11", "2024-02-10"]);
    expect(new Set(days).size).toBe(days.length);
  });

  it("should count BYYEARDAY in the calendar's year, up to its longest", () => {
    for (const [scale, years] of [
      ["hebrew", [367, 383, 385, -385, -354]],
      ["chinese", [384, 385, -383]],
      ["islamic-civil", [355, -355]],
    ] as const) {
      const rule = yuga.recurrence(
        `DTSTART:20240101T000000Z\nRRULE:RSCALE=${scale.toUpperCase()};FREQ=YEARLY;BYYEARDAY=${years.join(",")}`
      );
      const found: string[] = [];

      expect(rule.isValid()).toBe(true);

      for (let at = 0; at < 365 * 14; at++) {
        const date = Temporal.PlainDate.from("2024-01-01").add({ days: at });
        const own = date.withCalendar(scale);

        if (years.some((day) => (day > 0 ? day : own.daysInYear + day + 1) === own.dayOfYear)) {
          found.push(date.toString());
        }
      }

      expect(isoDays(rule.between("2024-01-01", "2038-01-01"))).toEqual(found);
      expect(found.length).toBeGreaterThan(0);
    }
    for (const day of ["0", "391", "-391", "1.5"]) {
      expect(
        yuga
          .recurrence({
            frequency: "yearly",
            start: "2024-01-01",
            calendar: "hebrew",
            byYearDay: Number(day),
          })
          .isValid()
      ).toBe(false);
    }
    expect(yuga.recurrence(`${start}RSCALE=GREGORIAN;FREQ=YEARLY;BYYEARDAY=367`).isValid()).toBe(
      false
    );
    expect(yuga.recurrence(`${start}FREQ=YEARLY;BYYEARDAY=367`).isValid()).toBe(false);
  });

  const calendars = <const>["CHINESE", "HEBREW", "INDIAN"];
  const rules = fc
    .record({
      scale: fc.constantFrom(...calendars),
      frequency: fc.constantFrom("YEARLY", "MONTHLY"),
      skip: fc.constantFrom("OMIT", "BACKWARD", "FORWARD"),
      months: fc.uniqueArray(
        fc.constantFrom("1", "2", "3", "5", "6", "7", "9", "11", "12", "5L", "6L"),
        { maxLength: 3 }
      ),
      days: fc.uniqueArray(fc.constantFrom(1, 2, 15, 28, 29, 30, 31, -1, -2), { maxLength: 3 }),
      interval: fc.constantFrom(1, 2, 3),
      day: fc.integer({ min: 1, max: 28 }),
      month: fc.integer({ min: 1, max: 12 }),
    })
    .map(({ scale, frequency, skip, months: chosen, days, interval, day, month }) => {
      // NOTE: rrule-temporal reads a yearly rule's days in the start's month, not in every month.
      // NOTE: Hebrew's only leap month is 5L, the Indian calendar has none.
      const usable = chosen
        .map((m) => (scale === "HEBREW" && m.endsWith("L") ? "5L" : m))
        .filter((m) => scale !== "INDIAN" || !m.endsWith("L"));
      const months = frequency === "YEARLY" && days.length && !usable.length ? ["3"] : usable;

      return {
        text: [
          `RSCALE=${scale}`,
          `FREQ=${frequency}`,
          `SKIP=${skip}`,
          `INTERVAL=${interval}`,
          "UNTIL=20251231T235959Z",
          months.length ? `BYMONTH=${months.join(",")}` : "",
          days.length ? `BYMONTHDAY=${days.join(",")}` : "",
        ]
          .filter((piece) => piece && !piece.endsWith("="))
          .join(";"),
        date: `2023${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`,
      };
    });

  test.prop([rules], { numRuns: 200 })(
    "should list the same dates as rrule-temporal in the Chinese, Hebrew and Indian calendars",
    ({ text, date }) => {
      const rule = `DTSTART;TZID=UTC:${date}T090000\nRRULE:${text}`;
      let listed: string[];

      try {
        listed = new RRuleTemporal({ rruleString: rule, maxIterations: 20000 })
          .all()
          .map((value) => value.toString().slice(0, 10));
      } catch {
        return;
      }

      let own = isoDays(yuga.recurrence(rule).all());
      const first = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
      const scale = /RSCALE=(\w+)/.exec(text)?.[1]?.toLowerCase() ?? "";

      // NOTE: rrule-temporal walks the months from the start's, so it never reads the month before
      // it: a 29th, 30th or 31st that month lacks, moved forward to the 1st of the start's month, is an occurrence
      // (RFC 7529: the start is one when it is the rule's date) it leaves out.
      if (
        text.includes("SKIP=FORWARD") &&
        /BYMONTHDAY=[^;]*\b(?:29|30|31)\b/.test(text) &&
        own[0] === first &&
        !listed.includes(first) &&
        Temporal.PlainDate.from(first).withCalendar(scale).day === 1
      )
        own = own.slice(1);

      // NOTE: rrule-temporal lists the start whether or not it matches.
      expect(own).toEqual(
        listed.filter(
          (value, at) =>
            at ||
            own[0] === value ||
            value !== `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`
        )
      );
    }
  );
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
const readRule = (text: string, start?: core.Yuga) => {
  const rule = yuga.recurrence(text, start);

  return rule.isValid() ? rule.all().map((date) => date.format("MM-DD HH:mm Z")) : null;
};
const windowOf = (time: string, duration: string, count: number, zone = "UTC") =>
  yuga.recurrence(
    { frequency: "daily", count, duration, maximumOccurrences: 5000 },
    yuga.tz(`2024-01-01 ${time}`, zone)
  );
const withDuration = (duration: unknown) =>
  yuga.recurrence(
    <core.RecurrenceOptions>{ frequency: "daily", count: 2, duration },
    yuga.utc("2024-01-01T09:00:00")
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
      const filters: Record<string, unknown> = {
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
      }[frequency]!;

      return {
        options: <core.RecurrenceOptions>{
          frequency: <never>frequency,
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

describe("Reading iCalendar lines", () => {
  const base = "DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=3";
  const days = ["01-01 09:00 +00:00", "01-02 09:00 +00:00", "01-03 09:00 +00:00"];

  it.each([
    "@X:1",
    "[X:1",
    "{X:1",
    "X_Y:1",
    "X|Y:1",
    "~X:1",
    "`X:1",
    "1:2",
    ":x",
    "FOO",
    "DTSTART;:20240101T090000Z",
    "DTSTART;;TZID=UTC:20240101T090000",
    "DTSTART_:20240101T090000Z",
    "DTSTART;TZID=UTC;:20240101T090000",
  ])("should read the line %j as a part of a rule, which it isn't", (line) => {
    expect(readRule(`${base}\n${line}`)).toBeNull();
  });

  it("should read a line of a name in any case, and any experimental line, as what it is", () => {
    expect(readRule(`${base}\nx-name:anything\nX-Y;Z=1:2`)).toEqual(days);
    expect(readRule(`${base}\nexdate:20240102T090000Z`)).toEqual([days[0], days[2]]);
  });

  it("should skip a blank line, and read the line after a leading one", () => {
    expect(readRule(`\n${base}`)).toEqual(days);
    expect(readRule(`${base}\n\u00a0\n\v\n`)).toEqual(days);
    expect(readRule(`${base}\r\n\u00a0\r\n\r\n`)).toEqual(days);
  });

  it("should skip an alarm, its lines whatever their spaces and case", () => {
    expect(
      readRule(`${base}\nBEGIN:VALARM \nRRULE:X\nEND:VALARM  \nEXDATE:20240102T090000Z`)
    ).toEqual([days[0], days[2]]);
    expect(readRule(`${base}\n begin: valarm\nRRULE:X`)).toBeNull();
    expect(
      readRule(`${base}\nBEGIN: VALARM\nRRULE:X\nEND: VALARM\nEXDATE: 20240102T090000Z`)
    ).toEqual([days[0], days[2]]);
    expect(readRule(`${base}\nBEGIN:VALARM\nRRULE:X\nEND:VALARM\nRRULE:FREQ=DAILY`)).toBeNull();
    expect(readRule(`${base}\nbegin:valarm\nRRULE:X\nend:valarm`)).toEqual(days);
  });

  it("should trim the names of the parts of a rule", () => {
    expect(readRule("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY; COUNT=3;INTERVAL=2")).toEqual([
      days[0],
      days[2],
      "01-05 09:00 +00:00",
    ]);
  });

  it("should read the dates of a line without a time zone in the one of the start", () => {
    const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");

    expect(readRule("RRULE:FREQ=DAILY;COUNT=3\nEXDATE:20240102T090000", start)).toEqual([
      "01-01 09:00 +01:00",
      "01-03 09:00 +01:00",
    ]);
    // NOTE: With their own `TZID`: 17:00 in Tokyo is 09:00 in Paris.
    expect(
      readRule("RRULE:FREQ=DAILY;COUNT=3\nEXDATE;TZID=Asia/Tokyo:20240102T170000", start)
    ).toEqual(["01-01 09:00 +01:00", "01-03 09:00 +01:00"]);
  });

  it("should read an until in the time zone of the start argument, not of the DTSTART line", () => {
    const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");

    expect(
      readRule(
        "DTSTART;TZID=Asia/Tokyo:20240101T090000\nRRULE:FREQ=DAILY;UNTIL=20240103T090000",
        start
      )
    ).toEqual(["01-01 09:00 +01:00", "01-02 09:00 +01:00", "01-03 09:00 +01:00"]);
    expect(
      readRule("DTSTART;TZID=Asia/Tokyo:20240101T090000\nRRULE:FREQ=DAILY;UNTIL=20240103T090000")
    ).toEqual(["01-01 09:00 +09:00", "01-02 09:00 +09:00", "01-03 09:00 +09:00"]);
  });

  it("should read a floating until in UTC when the start ends with a Z, spaces after it too", () => {
    for (const space of ["", " ", "\t "]) {
      expect(
        readRule(`DTSTART:20240101T090000Z${space}\nRRULE:FREQ=DAILY;UNTIL=20240103T040000`)
      ).toEqual(days.slice(0, 2));
    }
  });

  it("should read the first DTSTART of the lines, and a date of another line as it is", () => {
    expect(readRule(`RDATE:20240105T100000Z\n${base}`)).toEqual([...days, "01-05 10:00 +00:00"]);
    expect(readRule(`${base}\nRDATE:20240105`)).toEqual([...days, "01-05 00:00 +00:00"]);
  });

  it("should not read a date with a character that isn't a digit", () => {
    for (const date of [
      "20240101T09:000Z",
      "2024:101T090000Z",
      "20240101T0900:0Z",
      "2024010:T090000Z",
    ]) {
      expect(readRule(`DTSTART:${date}\nRRULE:FREQ=DAILY;COUNT=3`)).toBeNull();
    }
  });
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
        const b = windowOf(time, duration, count);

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

describe("Durations of other objects", () => {
  it("should read the parts of a plain object, or of one without a prototype", () => {
    expect(withDuration({ h: 2 }).options.duration).toBe("PT2H");
    expect(withDuration(Object.assign(Object.create(null), { h: 2 })).options.duration).toBe(
      "PT2H"
    );
  });

  it.each([
    [
      "an instance of a class",
      new (class {
        h = 2;
      })(),
    ],
    ["an object that inherits its parts", Object.create({ h: 2 })],
    ["an array", [2]],
    ["a date", new Date(5)],
    ["a boolean", true],
    ["a part that isn't a number", { h: 1, m: "3" }],
    ["an empty object", {}],
  ])("should not read %s as a duration", (_, duration) => {
    expect(withDuration(duration).isValid()).toBe(false);
  });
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

describe("recurrence isolation between factories", () => {
  it("keeps what is added to the rules of one factory from another", () => {
    const first = core.with(recurrence);
    const second = core.with(recurrence);
    const withInterval = first.with(intervalAddon);

    expect("intervals" in withInterval.recurrence("FREQ=DAILY")).toBe(true);
    expect("intervals" in second.recurrence("FREQ=DAILY")).toBe(false);
    expect("intervals" in first.recurrence("FREQ=DAILY")).toBe(false);
    expect(second.isRecurrence(withInterval.recurrence("FREQ=DAILY"))).toBe(true);
  });
});

describe("recurrence with instances of another factory", () => {
  const first = core.with(recurrence);
  const second = core.with(recurrence);

  it("returns every date in the factory of the rule when its start is from another factory", () => {
    const start = second("2024-05-01T10:00Z");
    const rule = first.recurrence({ frequency: "daily", start, count: 3 });
    const dates = rule.all();

    expect(dates.map((date) => date.toISOString())).toEqual([
      "2024-05-01T10:00:00.000Z",
      "2024-05-02T10:00:00.000Z",
      "2024-05-03T10:00:00.000Z",
    ]);
    expect(dates.every((date) => date.constructor === first().constructor)).toBe(true);
    expect(start.constructor).toBe(second().constructor);
  });

  it("answers with its own instances when asked with instances of another factory", () => {
    const rule = first.recurrence({ frequency: "daily", start: first("2024-05-01T10:00Z") });
    const from = second("2024-05-02T00:00Z");
    const to = second("2024-05-04T23:00Z");
    const own = first().constructor;
    const dates = rule.between(from, to);

    expect(dates.map((date) => date.toISOString())).toEqual([
      "2024-05-02T10:00:00.000Z",
      "2024-05-03T10:00:00.000Z",
      "2024-05-04T10:00:00.000Z",
    ]);
    expect(dates.every((date) => date.constructor === own)).toBe(true);
    expect(rule.next(from)!.constructor).toBe(own);
    expect(rule.previous(to)!.constructor).toBe(own);
    expect(rule.contains(from.add(10, "hour"))).toBe(true);
    expect(from.constructor).toBe(second().constructor);
    expect(core().constructor).not.toBe(own);
  });

  it("keeps the dates of a rule in its factory when it conflicts with one of another", () => {
    const own = first.recurrence({ frequency: "daily", start: second("2024-01-03T09:00Z") });
    const other = second.recurrence({
      frequency: "weekly",
      byDay: ["monday"],
      start: first("2024-01-01T09:00Z"),
    });
    const result = own.conflicts(other);

    expect(result.at!.toISOString()).toBe("2024-01-08T09:00:00.000Z");
    expect(result.at!.constructor).toBe(first().constructor);
  });

  it("finds the pairs that conflict between rules of different factories", () => {
    const rules = [
      first.recurrence({ frequency: "daily", start: first("2024-01-03T09:00Z") }),
      second.recurrence({
        frequency: "weekly",
        byDay: ["monday"],
        start: second("2024-01-01T09:00Z"),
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

describe("isRecurrence across factories", () => {
  it("should be true for a rule of any factory, false for anything else", () => {
    const other = core.with(recurrence);

    expect(other.isRecurrence(yuga.recurrence("FREQ=DAILY"))).toBe(true);
    expect(yuga.isRecurrence(other.recurrence("FREQ=DAILY"))).toBe(true);
    expect(other.isRecurrence(other.recurrence("FREQ=DAILY"))).toBe(true);
    expect(other.isRecurrence(other("2024-05-15"))).toBe(false);
    expect(other.isRecurrence({ $s: 1, $u: 1 })).toBe(false);
    expect(other.isRecurrence(null)).toBe(false);
  });
});
