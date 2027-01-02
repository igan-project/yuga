import { yuga as olderCore } from "@/index.js";
import { recurrence as olderRecurrence } from "@/addons/recurrence/index.js";
import { inOlder, parentPack, isNode } from "./helpers.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
// cspell:ignore ALLDAYEVENT ومايو BYEASTER VEVENT VTODO VALARM valarm nrrule lundi Dezember Dienstag Monate dimanche jeudi vendredi février juillet août avril décembre novembre octobre septembre mois semaine semaines chaque tous toutes fois partir jusqu totext مارس شهران ديسمبر الثلاثاء März مايو juin dans WEEKNO SETPOS APPT BUSYSTATUS CALNAME CALSCALE PARTSTAT PRODID SUMM TZOFFSETFROM TZOFFSETTO avec déplacée
import { chronology } from "@/addons/chronology/index.js";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
} from "@/addons/custom-chronology/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { chainOf } from "@/shared/locale-chain.js";
import { inputs } from "@/addons/inputs/index.js";
import { duration as durations } from "@/addons/duration/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { plain as plainAddon } from "@/addons/plain/index.js";
import { recurrenceConflicts } from "@/addons/recurrence-conflicts/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales as registry } from "@/addons/locales/registry.js";
import { interval as intervalAddon } from "@/addons/interval/index.js";
import { fc, test } from "@fast-check/vitest";
import { toText } from "rrule-temporal/totext";
import { RRuleTemporal } from "rrule-temporal";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import {
  checkRatio,
  inspect,
  stubSystemZone,
  useDateBackedZone,
  useSystemZone,
} from "./helpers.js";
import { read as asValid, valid as typedFactory } from "../shared/valid.js";

declare global {
  interface ImportMeta {
    // NOTE: Vitest's `env` (`MUTATION` is set by `vitest.mutation.config.ts`), the tests have no Vite
    // types.
    readonly env: Record<string, string | undefined>;
    // NOTE: Vite's `glob`, for the files of a directory a browser can't list.
    glob<T>(pattern: string): Record<string, () => Promise<T>>;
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

const yuga = typedFactory(
  core.with(recurrence, durations, chronology, inputs, get, zoneNames).with(customChronology)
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
    // NOTE: The same, counting its reads.
    "flat-late-counted": {
      ...flat(12, 30, (year) => (year > 70 ? NaN : 30)),
      daysInMonth: (year, month) => {
        reads++;

        return flat(12, 30, (y) => (y > 70 ? NaN : 30)).daysInMonth(year, month);
      },
    },
  },
});

// NOTE: The types of this factory's rules, the plain ones are another factory's.
type Rule = Extract<
  Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  { readonly kind: "zoned" }
>;

// NOTE: A rule without a zone gives plain values, which are no moments: their clock in UTC.
type Value = { toString(): string };
const inUtc = (date: Value) =>
  <core.Yuga<"format">>("toISOString" in date ? date : yuga.utc(String(date)));
const fmt = (date: Value, pattern: string) => inUtc(date).format(pattern);
const paris = (input: string) => yuga.tz(input, "Europe/Paris");
const iso = (list: readonly core.Yuga<"format">[]) =>
  list.map((date) => fmt(date, "YYYY-MM-DDTHH:mm:ssZ"));
// NOTE: A copy with the same date parts.
const copy = (rule: Rule) => rule.with({ interval: 2 });
const local = (list: readonly Value[]) => list.map((date) => fmt(date, "YYYY-MM-DD HH:mm"));

/**
 * The work of a query on `rule`, counted rather than timed (a timed ratio of two different
 * workloads differs by engine). It counts the steps of the expansion and of the search back (each
 * reads the rule's `until` or `maximumIterations`), the reads of a month's length (`matches` reads
 * two per day it doesn't rule out by `byMonth`), and the wall clocks converted to epochs
 * (`yuga.$`). Past `budget`, the next one throws, so a query past its caps ends there rather than
 * at the end of the range of dates.
 */
const workOf = (rule: Rule, query: (rule: Rule) => void, budget = Infinity): number => {
  const { daysInMonth, fromWall } = yuga.$;
  const compiled = (<Rule & { $r?: Record<"until" | "maximumIterations", number> }>rule).$r;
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
    .map((date) => fmt(date, "YYYY-MM-DD"));

const nth = (options: Partial<core.RecurrenceOptions>) =>
  yuga
    .recurrence({ frequency: "yearly", count: 2, ...options }, yuga.utc("2024-01-01"))
    .all()
    .map((date) => fmt(date, "YYYY-MM-DD"));

const allDay = (text: string, count = 4) =>
  yuga
    .recurrence(text)
    .all(count)
    .map((date) => fmt(date, "YYYY-MM-DD HH:mm"));

const yearly = (start: string, rule: string) =>
  yuga
    .recurrence(`DTSTART:${start}\nRRULE:FREQ=YEARLY;${rule};COUNT=3`)
    .all()
    .map((date) => fmt(date, "YYYY-MM-DD"));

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
  expect(rule.count).toBe(0);
  expect(rule.localeName).toBeNull();
  expect(rule.locale("fr")).toBe(rule);
  expect(rule.tz("Europe/Paris")).toBe(rule);
  expect(rule.utc()).toBe(rule);
  expect(rule.local(true)).toBe(rule);
  expect(rule.timeZoneId).toBe(yuga("x").timeZoneId);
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
    expect(rule.options.start.timeZoneId).toBe("Europe/Paris");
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
        exclude: [yuga.utc("2024-06-01")],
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
    expect(options.start.millisecond).toBe(0);
    expect(options.until!.timeZoneId).toBe("Europe/Paris");
    expect(options.dates).toHaveLength(2);
    expect((<yugaType.Yuga[]>(<object>options.exclude))[0]!.timeZoneId).toBe("Europe/Paris");
    expect(options.includeStart).toBe(false);
    expect(options.allDay).toBe(false);
    expect(options.maximumIterations).toBe(2e5);
    expect(options.maximumCandidates).toBe(2e6);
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
    expect(asValid(rule.with({ count: null })).options.count).toBeNull();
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
      expect(rule.toString()).toBe(`${systemStart("20240101T090000")}\nRRULE:FREQ=YEARLY;COUNT=2`);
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
    ]).toEqual([2e5, 2e6, 1e5]);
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

type Weekday = number | string | { weekday: number | string; nth?: number; n?: number };

const dayOptions = (byDay: Weekday | Weekday[]) =>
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

    expect(zoned.options.start.timeZoneId).toBe("Asia/Tokyo");
    expect(zoned.all()[0]!.toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(utc.options.start.timeZoneId).toBe("UTC");
    expect(utc.all()[0]!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
    // NOTE: A floating time has no time zone.
    expect(floating.kind).toBe("date-time");
    expect(floating.all().map(String)).toEqual(["2024-01-01T09:00:00"]);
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

  it("should read VALUE=DATE as a date", () => {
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

    expect(zoned.all().map(String)).toEqual(["2024-01-01"]);
    expect(zoned.toString()).toBe("DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=1");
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
      "RDATE;VALUE=PERIOD:20240101T090000Z/P1Y\nRRULE:FREQ=DAILY",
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
    expect(withParams(';tzid="Asia/Tokyo"').options.start.timeZoneId).toBe("Asia/Tokyo");
    expect(withParams(";TzId=Asia/Tokyo;X-A=b").options.start.timeZoneId).toBe("Asia/Tokyo");
    expect(withParams(";TZID=Europe/Paris;TZID=Asia/Tokyo").options.start.timeZoneId).toBe(
      "Asia/Tokyo"
    );
    // NOTE: A second `=` ends a value, and so does the end of the quotes.
    expect(withParams(";TZID=Asia/Tokyo=Paris").options.start.timeZoneId).toBe("Asia/Tokyo");
    expect(withParams(';X-NOTE="a;b";TZID=Asia/Tokyo').options.start.timeZoneId).toBe("Asia/Tokyo");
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

  it.each(["+03:00", "-03:30", "+05:45", "-00:01", "-12:00", "+14:00"])(
    "should read back the text of a rule in the fixed offset %s",
    (offset) => {
      const start = yuga.tz("2024-01-05T10:00:00", offset);
      const rules = [
        yuga.recurrence({
          frequency: "daily",
          start,
          count: 4,
          dates: ["2024-02-01T12:00:00"],
          exclude: ["2024-01-06T10:00:00"],
          duration: "PT1H",
        }),
        yuga.recurrence({ frequency: "weekly", start, until: "2024-02-05T10:00:00" }),
        yuga.recurrence({ frequency: "daily", start, count: 2, allDay: true }),
      ];
      const state = (rule: (typeof rules)[number]) => [
        rule.isValid(),
        rule.isValid() && rule.timeZoneId,
        rule.all().map(String),
        rule.toString(),
      ];
      const read = rules.flatMap((rule) => [
        yuga.recurrence(rule.toString()),
        yuga.recurrence(rule.toJSON()),
        yuga.recurrence(rule.toString(), undefined, true),
      ]);

      expect(read.map(state)).toEqual(rules.flatMap((rule) => [1, 2, 3].map(() => state(rule))));
      expect(rules.map((rule) => rule.timeZoneId)).toEqual([offset, offset, null]);
    }
  );

  it("should read an offset time zone quoted, and without its colon", () => {
    expect(
      [';TZID="+03:00"', ";TZID=+0300", ";X-A=b;tzid=+03:00;VALUE=DATE-TIME"].map(
        (params) => withParams(params).options.start.timeZoneId
      )
    ).toEqual(["+03:00", "+03:00", "+03:00"]);
    expect(withParams(";TZID=+03:00x").isValid()).toBe(false);
  });

  it("should ignore the time parts of an all-day rule, as RFC 5545 does", () => {
    const start = yuga.utc("2024-03-15T08:15");
    const plain = yuga.recurrence({ frequency: "daily", start, count: 3, allDay: true });
    const timed = { byHour: 9, byMinute: [30], bySecond: [10, 20] };
    const text = "DTSTART;VALUE=DATE:20240315\nRRULE:FREQ=DAILY;COUNT=3;BYHOUR=9;BYMINUTE=30";
    const rules = [
      yuga.recurrence({ frequency: "daily", start, count: 3, allDay: true, ...timed }),
      yuga.recurrence({ frequency: "daily", start, count: 3, allDay: true, ...timed }, start, true),
      yuga.recurrence({ frequency: "daily", start, count: 3, ...timed }).with({ allDay: true }),
      yuga.recurrence(`${text}\nX-YUGA-TZID:UTC`),
      yuga.recurrence(`${text};BYSECOND=5\nX-YUGA-TZID:UTC`, undefined, true),
    ];
    const state = (rule: Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>) => [
      rule.all().map(String),
      rule.toString(),
      [rule.options.byHour, rule.options.byMinute, rule.options.bySecond],
    ];

    expect(rules.map((rule) => state(asValid(rule)))).toEqual(rules.map(() => state(plain)));
  });

  it.each(["hourly", "minutely", "secondly"] as const)(
    "should be invalid with all-day dates and the frequency %s",
    (frequency) => {
      const start = yuga.utc("2024-03-15");
      const timed = yuga.recurrence({ frequency, start, count: 2 });
      const rules = [
        yuga.recurrence({ frequency, start, count: 2, allDay: true }),
        timed.with({ allDay: true }),
        yuga.recurrence(`DTSTART;VALUE=DATE:20240315\nRRULE:FREQ=${frequency.toUpperCase()}`),
      ];

      expect(rules.map((rule) => rule.isValid())).toEqual([false, false, false]);
      expect(timed.isValid()).toBe(true);
    }
  );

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
    expect(dtstartAt("20240101T090000z").options.start.timeZoneId).toBe("UTC");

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
        exclude: [yuga.tz("2024-03-01 09:30:15", "America/New_York")],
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
    expect(until(yuga("2024-01-01 09:00"))).toBe(
      `RRULE:FREQ=DAILY;UNTIL=${yuga("2024-01-03 09:00").utc().format("YYYYMMDD[T]HHmmss[Z]")}`
    );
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
      exclude: ["2024-01-08 09:00"],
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
      seen.push(fmt(date, "YYYY-MM-DD"));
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
    expect(asValid(rule.with({ count: 1 })).contains("2030-01-01")).toBe(false);
  });

  it("should list the first `maximumOccurrences` of a rule without an end", () => {
    expect(local(asValid(rule.with({ maximumOccurrences: 3 })).all())).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(asValid(rule.with({ maximumOccurrences: 3 })).all(2)).toHaveLength(2);
    expect(rule.count).toBe(Infinity);
    expect(asValid(rule.with({ maximumOccurrences: 3 })).count).toBe(Infinity);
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
    expect(asValid(rule.with({ count: 5 })).count).toBe(5);
    // NOTE: The excluded date counts toward `count`, a date added doesn't.
    expect(asValid(rule.with({ count: 3 })).count).toBe(3);
    expect(local(asValid(rule.with({ count: 3 })).all())).toEqual([
      "2024-01-01 09:00",
      "2024-01-03 12:00",
      "2024-01-05 09:00",
    ]);
    expect(asValid(rule.with({ until: "2024-01-12 09:00" })).count).toBe(4);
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
    expect(asValid(included.with({ count: 2 })).all()).toHaveLength(2);
    // NOTE: A start that matches is there once.
    expect(asValid(included.with({ byDay: "monday", count: 2 })).all()).toHaveLength(2);
    expect(asValid(included.with({ byDay: "monday" })).all(2)).toHaveLength(2);
    expect(included.next("2023-12-01")!.toISOString()).toBe("2024-01-01T09:00:00.000Z");
  });

  it("should add a start on the weekday of an nth one that isn't the nth with includeStart", () => {
    // NOTE: 2014-04-26 is a Saturday, not the last one of its year (2014-12-27 is).
    const lastSaturday = yuga.recurrence(
      "DTSTART:20140426T000000Z\nRRULE:FREQ=YEARLY;BYDAY=-1SA;COUNT=3"
    );

    expect(iso(asValid(lastSaturday.with({ includeStart: true })).all())).toEqual([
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

    expect(fmt(subject.previous("2024-02-10")!, "YYYY-MM-DD")).toBe("2024-02-05");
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
      // NOTE: A cap given is used on a Gregorian rule too, its default is the guard of the cycles.
      expect(
        prev(
          { frequency: "daily", byDay: ["sunday"], maximumIterations: 3, maximumCandidates: 3 },
          "2024-02-10"
        )
      ).toBe(null);
      expect(prev({ frequency: "daily", byDay: ["sunday"] }, "2024-02-10")).toBe(
        "2024-02-04 09:30"
      );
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
      ).toBe("2025-01-01 03:30");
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
      asValid(
        rule.with({
          count: undefined,
          until: yuga.tz("2024-01-03 09:00", "America/New_York"),
        })
      ).all()
    ).toHaveLength(3);
    expect(
      asValid(rule.with({ frequency: "weekly" }))
        .all()[1]!
        .format("YYYY-MM-DD")
    ).toBe("2024-01-08");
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
    const moved = asValid(
      rule.with({
        count: undefined,
        until: "2024-01-02 09:00",
        dates: ["2024-02-01"],
        exclude: ["2024-01-02 09:00"],
      })
    ).tz("Asia/Tokyo");

    expect(moved.options.until!.timeZoneId).toBe("Asia/Tokyo");
    expect(moved.options.dates[0]!.timeZoneId).toBe("Asia/Tokyo");
    expect((<yugaType.Yuga[]>(<object>moved.options.exclude))[0]!.timeZoneId).toBe("Asia/Tokyo");
  });

  it("should change the locale of the occurrences", () => {
    expect(rule.localeName).toBe("en");
    expect(rule.locale("fr").localeName).toBe("fr");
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
        .map((date) => fmt(date, "YYYY-MM-DD dd"))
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
        .map((date) => fmt(date, "DD HH:mm:ss"))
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
        .map((date) => fmt(date, "DD HH:mm"))
    ).toEqual(["01 11:00", "01 11:05", "01 11:10"]);
    expect(
      yuga
        .recurrence({ frequency: "hourly", byMinute: [0, 30], byPosition: -1, count: 2 }, start)
        .all()
        .map((date) => fmt(date, "HH:mm"))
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
    expect(asValid(capped).previous("+200000-01-01")).toBeNull();
    expect(asValid(asValid(capped).with({ count: 3 })).all()).toEqual([]);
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
      expect(asValid(rule.with({ count: 3, byPosition: 1 })).all()).toEqual([]);
      expect(rule.count).toBe(0);
      expect(asValid(rule.with({ includeStart: true })).count).toBe(1);
      // NOTE: The rule is read when it's made, its queries do no work (see `workOf`, the reads of
      // its caps), rather than a million days or more each.
      expect(
        workOf(yuga.recurrence({ frequency: "secondly", ...options }, start), (of) => {
          of.next();
          of.previous("9999-01-01");
          of.between("2024-01-01", "9999-01-01");
          String(of.count);
        })
      ).toBeLessThanOrEqual(6);
      // NOTE: The start of `includeStart` and `dates` are still occurrences.
      expect(
        iso(
          asValid(
            rule.with({
              includeStart: true,
              dates: [yuga.utc("2024-03-01")],
              count: 2,
            })
          ).all()
        )
      ).toEqual(["2024-01-01T00:00:00+00:00", "2024-03-01T00:00:00+00:00"]);
      expect(
        asValid(rule.with({ includeStart: true }))
          .previous("2025-01-01")
          ?.isSame(start)
      ).toBe(true);
    }

    expect(yuga.recurrence("FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30", start).count).toBe(0);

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
    expect(iso(asValid(endlessRule.with({ byMonthDay: 1, count: 2 })).all())).toEqual([
      "2024-01-01T00:00:00+00:00",
      "2024-01-01T00:00:01+00:00",
    ]);
    expect(
      asValid(endlessRule.tz("Asia/Tokyo").with({ byYearDay: 62 }))
        .next(start)
        ?.toISOString()
    ).toBe("2024-03-01T15:00:00.000Z");

    // NOTE: The last 100 are kept: past them, the oldest is read again (these are read up to
    // `until`, a few weeks).
    const bounded = (n: number) =>
      yuga.recurrence({ ...impossible, until: asValid(asValid(start.add(40 + n, "day"))) }, start);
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
    expect(rule.previous("+010001-01-01")!.year).toBe(9999);
    expect(rule.all()).toHaveLength(2);
    expect(rule.count).toBe(Infinity);
    expectInvalid(yuga.recurrence({ frequency: "monthly" }, yuga.utc("+275760-09-01T00:00")));
    expectInvalid(yuga.recurrence({ frequency: "monthly" }, yuga.utc("-000001-01-01")));
    expectInvalid(yuga.recurrence({ frequency: "monthly", until: "+010000-01-01" }, "2024-01-01"));
  });

  it("should stop at the same place each time a cap stops it", () => {
    const rule = yuga.recurrence(
      {
        frequency: "yearly",
        calendar: "flat-rare-a",
        byMonth: { month: 12, leap: true },
        count: 5,
        maximumIterations: 2,
      },
      "2024-01-01"
    );
    const first = local(rule.all());

    expect(first).toEqual([]);
    expect(local(rule.all())).toEqual(first);
    expect(rule.count).toBe(0);
    expect(rule.next("2024-03-01")).toBeNull();
    expect(local(asValid(rule.with({ maximumIterations: 400 })).all())).toHaveLength(5);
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
    expect(rule.count).toBe(5);
    expect(rule.count).toBe(rule.all().length);
    expect(rule.between(start, start.add(10, "second"))).toHaveLength(5);

    const huge = yuga.recurrence({ frequency: "secondly", count: 999_999_999 }, start);

    expect(huge.count).toBe(1e5);
    expect(huge.count).toBe(huge.all().length);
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
      expect(open.next(counted[at], true)!.valueOf()).toBe(counted[at]!.valueOf());
      expect(open.previous(counted[at])!.valueOf()).toBe(before.valueOf());
    }
  });
});

describe("Time zones and all-day rules", () => {
  it("should keep the days a time zone starts after midnight", () => {
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Santiago:20240906\nRRULE:FREQ=DAILY;COUNT=4")
    ).toEqual(["2024-09-06 00:00", "2024-09-07 00:00", "2024-09-08 00:00", "2024-09-09 00:00"]);
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=Asia/Beirut:20240330\nRRULE:FREQ=DAILY;COUNT=3")
    ).toEqual(["2024-03-30 00:00", "2024-03-31 00:00", "2024-04-01 00:00"]);
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Sao_Paulo:20181103\nRRULE:FREQ=DAILY;COUNT=3")
    ).toEqual(["2018-11-03 00:00", "2018-11-04 00:00", "2018-11-05 00:00"]);
    // NOTE: A start on such a day, the next ones are at midnight.
    expect(
      allDay("DTSTART;VALUE=DATE;TZID=America/Santiago:20240908\nRRULE:FREQ=YEARLY;COUNT=3", 3)
    ).toEqual(["2024-09-08 00:00", "2025-09-08 00:00", "2026-09-08 00:00"]);
  });

  it("should give the dates of an all-day rule as written", () => {
    const rule = yuga.recurrence(
      {
        frequency: "daily",
        count: 2,
        allDay: true,
        dates: [paris("2024-01-10 10:30")],
        exclude: [paris("2024-01-02 23:00")],
      },
      paris("2024-01-01 10:30")
    );

    expect(local(rule.all())).toEqual(["2024-01-01 00:00", "2024-01-10 00:00"]);
    expect(rule.toString()).toBe(
      "DTSTART;VALUE=DATE:20240101\n" +
        "RRULE:FREQ=DAILY;COUNT=2\n" +
        "RDATE;VALUE=DATE:20240110\n" +
        "EXDATE;VALUE=DATE:20240102"
    );
  });

  it("should keep the dates of an all-day rule in another time zone", () => {
    const rule = yuga
      .recurrence("DTSTART;VALUE=DATE;TZID=Europe/Paris:20240101\nRRULE:FREQ=DAILY;COUNT=2")
      .tz("America/New_York");

    expect(local(rule.all())).toEqual(["2024-01-01 00:00", "2024-01-02 00:00"]);
    expect(rule.toString()).toBe("DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=2");
  });

  it("should read the days of a UTC all-day rule back in UTC in any system time zone", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", count: 3, allDay: true },
      yuga.tz("2020-01-01 00:00", "UTC")
    );
    const text = rule.toString();

    // NOTE: A date has no time zone.
    expect(text).toBe("DTSTART;VALUE=DATE:20200101\nRRULE:FREQ=DAILY;COUNT=3");

    for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
      expect(
        yuga.tz
          .default(zone)
          .recurrence(text)
          .all()
          .map((date) => inUtc(date).toISOString())
      ).toEqual([
        "2020-01-01T00:00:00.000Z",
        "2020-01-02T00:00:00.000Z",
        "2020-01-03T00:00:00.000Z",
      ]);
    }
  });

  it("should keep includeStart in the text, in any system time zone", () => {
    const starts = [
      yuga.tz("2020-01-01 09:00", "UTC"),
      yuga.tz("2020-01-01", "UTC"),
      yuga.tz("2024-03-10", "Pacific/Chatham"),
      yuga.tz("2024-03-13 09:30", "Europe/Paris"),
    ];

    for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
      const zoned = yuga.tz.default(zone);

      for (const start of starts) {
        for (const count of [undefined, 4]) {
          const rule = zoned.recurrence(
            {
              frequency: "daily",
              byDay: ["monday"],
              count,
              includeStart: true,
              allDay: start.hour === 0,
            },
            start
          );
          const text = rule.toString();
          const back = zoned.recurrence(text);

          expect(text.endsWith("\nX-YUGA-INCLUDE-START:TRUE")).toBe(true);
          expect(back.options.includeStart).toBe(true);
          expect(back.all(10).map(String)).toEqual(rule.all(10).map(String));
          expect(back.toString()).toBe(text);
        }
      }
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
        .map((date) => fmt(date, "YYYY-MM-DD"))
    ).toEqual(["1995-12-31", "2000-01-02", "2000-12-31", "2006-12-31", "2011-01-02"]);
  });
});

const epochIn = (text: string, zone = "UTC") =>
  Number(Temporal.ZonedDateTime.from(`${text}[${zone}]`).epochMilliseconds);

const rdateRule = (options: Partial<core.RecurrenceOptions>, start: core.Yuga) =>
  yuga.recurrence({ frequency: "yearly", count: 1, ...options }, start);
const epochList = (list: readonly core.Yuga[]) => list.map(Number);

/**
 * A rule across New York's clock change.
 */
const newYorkRule = () =>
  yuga.recurrence(
    {
      frequency: "daily",
      until: yuga.tz("2024-03-12 09:00", "America/New_York"),
      dates: [yuga.tz("2024-03-20 09:00", "America/New_York")],
      exclude: [yuga.tz("2024-03-10 09:00", "America/New_York")],
    },
    yuga.tz("2024-03-08 09:00", "America/New_York")
  );

const zoneWalls = (value: ReturnType<typeof newYorkRule>) =>
  value.all().map((date) => fmt(date, "YYYY-MM-DD HH:mm"));

describe("utc, local and timeZoneId", () => {
  it("should move a rule to UTC, the same moments, as an interval does", () => {
    const moved = newYorkRule().utc();

    expect(moved.timeZoneId).toBe("UTC");
    expect(moved.options.start.valueOf()).toBe(newYorkRule().options.start.valueOf());
    // A 14:00 UTC rule, which doesn't follow New York's clock change. The excluded occurrence
    // stays excluded.
    expect(zoneWalls(moved).slice(0, 3)).toEqual([
      "2024-03-08 14:00",
      "2024-03-09 14:00",
      "2024-03-11 14:00",
    ]);
    expect(moved.toString()).toBe(newYorkRule().tz("UTC").toString());
  });

  it("should keep the wall clocks in UTC with keepLocalTime", () => {
    const moved = newYorkRule().utc(true);

    expect(moved.timeZoneId).toBe("UTC");
    expect(zoneWalls(moved)).toEqual(zoneWalls(newYorkRule()));
  });

  it("should move a rule to the system's time zone", () => {
    const tokyo = newYorkRule().tz("Asia/Tokyo");
    const moved = tokyo.local();

    expect(moved.timeZoneId).toBe(yuga().timeZoneId);
    expect(moved.options.start.valueOf()).toBe(tokyo.options.start.valueOf());
    expect(moved.options.start.format()).toBe(tokyo.options.start.local().format());
    expect(moved.toString()).toBe(tokyo.tz(systemZone).toString());
    expect(zoneWalls(tokyo.local(true))).toEqual(zoneWalls(tokyo));
  });

  it("should keep the dates of an all-day rule", () => {
    const days = yuga.recurrence(
      { frequency: "daily", count: 2, allDay: true },
      yuga.tz("2024-05-15", "Pacific/Auckland")
    );

    for (const moved of [days.utc(), days.local()]) {
      expect(moved.all().map((date) => fmt(date, "YYYY-MM-DD"))).toEqual([
        "2024-05-15",
        "2024-05-16",
      ]);
    }
  });

  it.runIf(isNode)(
    "should read date strings of the other season in a system zone without a name",
    () => {
      useDateBackedZone("Europe/Paris");
      vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z") });
      onTestFinished(() => void vi.useRealTimers());

      const rule = yuga.recurrence(
        { frequency: "daily", exclude: ["2026-07-11 09:00"] },
        yuga("2026-07-10 09:00")
      );

      expect(rule.all(2).map((date) => fmt(date, "MM-DD HH:mm"))).toEqual([
        "07-10 09:00",
        "07-12 09:00",
      ]);
      expect(rule.contains("2026-07-12 09:00")).toBe(true);
    }
  );

  it("should give the id tz() gives on the start", () => {
    expect(newYorkRule().timeZoneId).toBe("America/New_York");
    expect(newYorkRule().tz("+03:00").timeZoneId).toBe(yuga.tz("2024-01-01", "+03:00").timeZoneId);
    expect(yuga.recurrence({ frequency: "daily" }, "2024-05-15").timeZoneId).toBe(
      yuga().timeZoneId
    );
    expect(newYorkRule().tz("Nowhere/City").timeZoneId).toBe(yuga("x").timeZoneId);
  });
});

const mayDaily = (options: Partial<yugaType.RecurrenceOptions> = {}) =>
  yuga.recurrence({ frequency: "daily", count: 4, ...options }, "2024-05-15 09:00");
const dayTimes = (value: { all(): Value[] }) => value.all().map((date) => fmt(date, "MM-DD HH:mm"));
const bothLists = ({ options }: ReturnType<typeof mayDaily>) => [
  iso(options.dates),
  iso(<yugaType.Yuga<"format">[]>(<object>options.exclude)),
];

describe("cancel and move", () => {
  const original = ["05-15 09:00", "05-16 09:00", "05-17 09:00", "05-18 09:00"];

  it("should move an occurrence away and back, the issue's example", () => {
    const rule = mayDaily();
    const moved = rule.move("2024-05-16 09:00", "2024-05-16 14:00");
    const back = asValid(moved).move("2024-05-16 14:00", "2024-05-16 09:00");

    expect(dayTimes(asValid(moved))).toEqual([
      "05-15 09:00",
      "05-16 14:00",
      "05-17 09:00",
      "05-18 09:00",
    ]);
    expect(dayTimes(asValid(back))).toEqual(original);
    expect(bothLists(asValid(back))).toEqual(bothLists(rule));
    expect(dayTimes(rule)).toEqual(original);
    expect(bothLists(rule)).toEqual([[], []]);
  });

  it("should leave no trace of the place in between when moved again", () => {
    const moved = asValid(mayDaily().move("2024-05-16 09:00", "2024-05-16 14:00")).move(
      "2024-05-16 14:00",
      "2024-06-01 09:00"
    );

    expect(bothLists(asValid(moved))).toEqual(
      bothLists(asValid(mayDaily().move("2024-05-16 09:00", "2024-06-01 09:00")))
    );
  });

  it("should make one of two occurrences moved together", () => {
    const moved = mayDaily().move("2024-05-16 09:00", "2024-05-17 09:00");

    expect(dayTimes(asValid(moved))).toEqual(["05-15 09:00", "05-17 09:00", "05-18 09:00"]);
    expect(bothLists(asValid(moved))[0]).toEqual([]);
  });

  it("should move onto a cancelled occurrence", () => {
    const cancelled = mayDaily().cancel("2024-05-17 09:00");
    const moved = asValid(cancelled).move("2024-05-16 09:00", "2024-05-17 09:00");

    expect(dayTimes(asValid(moved))).toEqual(["05-15 09:00", "05-17 09:00", "05-18 09:00"]);
    expect(bothLists(asValid(asValid(moved).move("2024-05-17 09:00", "2024-05-16 09:00")))).toEqual(
      bothLists(asValid(cancelled))
    );
  });

  it("should cancel an occurrence of the pattern, once", () => {
    const cancelled = mayDaily().cancel("2024-05-17 09:00");

    expect(dayTimes(asValid(cancelled))).toEqual(["05-15 09:00", "05-16 09:00", "05-18 09:00"]);
    expect(bothLists(asValid(asValid(cancelled).cancel("2024-05-17 09:00")))).toEqual(
      bothLists(asValid(cancelled))
    );
    expect(asValid(cancelled).options.exclude).toHaveLength(1);
  });

  it("should remove an extra date without excluding it", () => {
    const rule = mayDaily({ dates: ["2024-05-20 09:00"] });

    expect(bothLists(asValid(rule.cancel("2024-05-20 09:00")))).toEqual([[], []]);
  });

  it("should cancel a date in both dates and the pattern", () => {
    const rule = mayDaily({ dates: ["2024-05-16 09:00"] });
    const cancelled = rule.cancel("2024-05-16 09:00");

    expect(dayTimes(asValid(cancelled))).toEqual(["05-15 09:00", "05-17 09:00", "05-18 09:00"]);
    expect(asValid(cancelled).options.dates).toEqual([]);
    expect(asValid(cancelled).options.exclude).toHaveLength(1);
    // Moved back, the rule is as it was.
    const back = asValid(rule.move("2024-05-16 09:00", "2024-05-16 14:00")).move(
      "2024-05-16 14:00",
      "2024-05-16 09:00"
    );

    expect(dayTimes(asValid(back))).toEqual(original);
    expect(bothLists(asValid(back))).toEqual(bothLists(rule));
    expect(asValid(back).options.overrides).toEqual([]);
  });

  it("should change nothing for a date that isn't an occurrence", () => {
    const rule = mayDaily({ dates: ["2024-05-17 09:00"], exclude: ["2024-05-17 09:00"] });

    for (const date of ["2024-05-17 09:00", "2024-05-16 10:00", "2024-05-16", "2024-05-25 09:00"]) {
      expect(bothLists(asValid(rule.cancel(date)))).toEqual(bothLists(rule));
    }

    expect(bothLists(asValid(rule.move("2024-05-16 09:00", "2024-05-16 09:00")))).toEqual(
      bothLists(rule)
    );
    expect(rule.cancel("2024-05-16 09:00")).not.toBe(rule);
  });

  it("should keep the lists sorted and without duplicates", () => {
    const moved = asValid(
      asValid(
        asValid(mayDaily({ count: 2 }).move("2024-05-16 09:00", "2024-07-01 09:00")).move(
          "2024-05-15 09:00",
          "2024-06-01 09:00"
        )
      ).move("2024-06-01 09:00", "2024-07-01 09:00")
    );

    expect(dayTimes(moved)).toEqual(["07-01 09:00"]);
    // The two are one: one override, and the other occurrence is skipped.
    expect(moved.options.overrides).toHaveLength(1);
    expect(moved.options.exclude).toHaveLength(1);
    expect(dayTimes(asValid(mayDaily().move("2024-05-17 09:00", "2024-05-01 09:00")))[0]).toBe(
      "05-01 09:00"
    );
  });

  it("should give an invalid rule for what can't be done, and never throw", () => {
    const rule = mayDaily();
    const invalid = [
      rule.move("2024-05-16 10:00", "2024-05-16 14:00"),
      rule.move("2024-05-16 10:00", "2024-05-16 10:00"),
      rule.cancel("nope"),
      rule.move("nope", "2024-05-16 14:00"),
      rule.move("2024-05-16 09:00", "nope"),
      rule.move("2024-05-16 09:00", Number.NaN),
      rule.cancel(8.64e15),
      yuga.recurrence("nope").cancel("2024-05-16"),
      yuga.recurrence("nope").move("2024-05-16", "2024-05-17"),
    ];

    for (const result of invalid) {
      expect(result.isValid()).toBe(false);
      expect(result.toString()).toBe("Invalid Recurrence");
      expect(asValid(result).all()).toEqual([]);
    }

    expect(rule.isValid()).toBe(true);
  });

  it("should count a cancelled occurrence, and move past count and until", () => {
    expect(asValid(mayDaily().cancel("2024-05-18 09:00")).count).toBe(3);

    const ending = mayDaily({ count: undefined, until: "2024-05-16 09:00" });

    expect(dayTimes(asValid(ending.move("2024-05-15 09:00", "2024-05-30 09:00")))).toEqual([
      "05-16 09:00",
      "05-30 09:00",
    ]);
    expect(dayTimes(asValid(ending.move("2024-05-15 09:00", "2024-05-01 09:00")))).toEqual([
      "05-01 09:00",
      "05-16 09:00",
    ]);
  });

  it("should move and cancel the start of includeStart", () => {
    const rule = yuga.recurrence(
      { frequency: "weekly", byDay: ["friday"], count: 3, includeStart: true },
      "2024-05-15 09:00"
    );

    expect(dayTimes(asValid(rule.cancel("2024-05-15 09:00")))).toEqual([
      "05-17 09:00",
      "05-24 09:00",
    ]);

    const moved = rule.move("2024-05-15 09:00", "2024-05-16 09:00");

    expect(dayTimes(asValid(moved))).toEqual(["05-16 09:00", "05-17 09:00", "05-24 09:00"]);
    expect(bothLists(asValid(asValid(moved).move("2024-05-16 09:00", "2024-05-15 09:00")))).toEqual(
      bothLists(rule)
    );
    // Without it, the start isn't an occurrence.
    const without = rule.with({ includeStart: false });

    expect(bothLists(asValid(asValid(without).cancel("2024-05-15 09:00")))).toEqual([[], []]);
    expect(asValid(without).move("2024-05-15 09:00", "2024-05-16 09:00").isValid()).toBe(false);
  });

  it("should read days for an all-day rule", () => {
    const rule = yuga.recurrence({ frequency: "daily", count: 3, allDay: true }, "2024-05-15");
    const moved = rule.move("2024-05-16 17:00", "2024-05-20 08:00");

    expect(dayTimes(asValid(moved))).toEqual(["05-15 00:00", "05-17 00:00", "05-20 00:00"]);
    expect(String(asValid(asValid(moved).move("2024-05-20", "2024-05-16")))).toBe(String(rule));
  });

  it("should read dates in the rule's zone, across a DST change", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", count: 3 },
      yuga.tz("2024-03-09 02:30", "America/New_York")
    );
    // 02:30 doesn't exist on March 10, it reads as 03:30, the occurrence.
    const moved = rule.move("2024-03-10 02:30", "2024-03-10 12:00");

    expect(iso(asValid(moved).all())).toEqual([
      "2024-03-09T02:30:00-05:00",
      "2024-03-10T12:00:00-04:00",
      "2024-03-11T02:30:00-04:00",
    ]);

    const byMoment = rule.cancel(yuga.utc("2024-03-11 06:30"));

    expect(iso(<yugaType.Yuga<"format">[]>(<object>asValid(byMoment).options.exclude))).toEqual([
      "2024-03-11T02:30:00-04:00",
    ]);
  });

  it("should write moved rules and read them back", () => {
    for (const rule of [
      asValid(mayDaily().move("2024-05-16 09:00", "2024-05-16 14:00")).cancel("2024-05-18 09:00"),
      mayDaily({ allDay: true }).move("2024-05-16", "2024-06-01"),
    ]) {
      const read = yuga.recurrence(rule.toString());

      expect(read.toString()).toBe(rule.toString());
      expect(dayTimes(read)).toEqual(dayTimes(asValid(rule)));
    }
  });

  it("should humanize a moved occurrence as moved", () => {
    const moved = mayDaily().move("2024-05-16 09:00", "2024-05-16 14:00");

    expect(asValid(moved).humanize()).toBe(`${mayDaily().humanize()} with 1 moved date`);
  });

  it("should find the pattern's dates far from the start", () => {
    const rule = yuga.recurrence({ frequency: "minutely" }, "2000-01-01 00:00");
    const cancelled = rule.cancel("2030-01-01 00:00");

    expect(asValid(cancelled).options.exclude).toHaveLength(1);
    expect(asValid(cancelled).contains("2030-01-01 00:00")).toBe(false);
  });

  it("should edit as a plain list is edited", () => {
    let seed = 1;
    const random = (size: number) => (seed = (seed * 48271) % 2147483647) % size;
    const start = yuga.tz("2024-03-28 09:00", "Europe/Paris");
    const at = () =>
      asValid(asValid(asValid(start.add(random(12), "day"))).add(random(2) * 5, "hour"));

    for (let run = 0; run < 100; run++) {
      let rule = yuga.recurrence(
        {
          frequency: "daily",
          interval: 1 + random(2),
          count: 5,
          dates: [at(), at()],
          exclude: [at()],
        },
        start
      );
      let list = rule.all().map((date) => date.valueOf());

      for (let step = 0; step < 8; step++) {
        const from = list.length && random(4) ? list[random(list.length)]! : at().valueOf();
        const to = at().valueOf();

        const cancel = !!random(2);
        const possible = cancel || list.includes(from);
        const next = cancel ? rule.cancel(from) : rule.move(from, to);

        expect(next.isValid()).toBe(possible);

        if (possible) {
          rule = asValid(next);
          list = [
            ...new Set([...list.filter((date) => date !== from), ...(cancel ? [] : [to])]),
          ].toSorted((a, b) => a - b);
        }

        expect(rule.all().map((date) => date.valueOf())).toEqual(list);
      }
    }
  });
});

type Edited = ReturnType<typeof mayDaily>;
const lengths = (rule: Edited) =>
  rule
    .all()
    .map((date) => [fmt(date, "MM-DD HH:mm"), String(rule.duration(date) ?? null)] as const);
const half = (overrides: yugaType.RecurrenceOptions["overrides"]) =>
  mayDaily({ duration: "PT30M", overrides });

const stamps = (value: Edited) => value.all().map((date) => fmt(date, "MM-DD HH:mm"));
const manyOverrides = (size: number) => {
  const start = yuga.utc("2024-01-01 09:00");
  const overrides = Array.from({ length: size }, (_, at) => ({
    date: asValid(asValid(start.add(at, "day"))),
    start: asValid(asValid(start.add(at, "day"))).add(1, "hour"),
    duration: "PT1H" as const,
  }));

  return () => {
    for (const count of [null, size]) {
      const rule = yuga.recurrence({ frequency: "daily", count, overrides }, start);

      rule.all();
      rule.previous(asValid(asValid(start.add(size, "day"))));
      rule.contains(asValid(asValid(start.add(size, "day"))));
      rule.toString();
    }
  };
};

const seen = (rule: Edited, size: number, unit: "day" | "hour") =>
  rule.all(size).map((date) => {
    const text = String(rule.duration(date));
    const length = yuga.duration(text);

    return [inUtc(date).valueOf(), unit === "day" ? length.asDays() : length.asHours()];
  });

describe("overrides", () => {
  it("should move and resize occurrences, the issue's example", () => {
    const rule = yuga.recurrence(
      {
        frequency: "weekly",
        duration: "PT30M",
        count: 4,
        overrides: [
          { date: "2024-05-22 09:00", duration: "PT1H" },
          { date: "2024-05-29 09:00", start: "2024-05-30 14:00" },
        ],
      },
      "2024-05-15 09:00"
    );

    expect(lengths(rule)).toEqual([
      ["05-15 09:00", "PT30M"],
      ["05-22 09:00", "PT1H"],
      ["05-30 14:00", "PT30M"],
      ["06-05 09:00", "PT30M"],
    ]);
    expect(String(rule.duration())).toBe("PT30M");
    expect(rule.duration("2024-05-29 09:00")).toBeNull();
    expect(rule.duration("nope")).toBeNull();
    expect(yuga.recurrence("nope").duration("2024-05-29")).toBeNull();
    expect(rule.options.overrides.map(({ duration }) => duration)).toEqual(["PT1H", null]);
    expect(rule.options.overrides[1]!.start.format("MM-DD HH:mm")).toBe("05-30 14:00");
    expect(rule.options.overrides[0]!.start.valueOf()).toBe(
      rule.options.overrides[0]!.date.valueOf()
    );
  });

  it("should apply all of them to the rule as written, in any order", () => {
    const swapped = [
      { date: "2024-05-15 09:00", start: "2024-05-16 09:00", duration: "PT1H" },
      { date: "2024-05-16 09:00", start: "2024-05-15 09:00" },
    ] as const;
    const chain = [
      { date: "2024-05-16 09:00", start: "2024-05-17 09:00" },
      { date: "2024-05-17 09:00", start: "2024-05-20 09:00" },
    ];

    for (const list of [swapped, swapped.toReversed()]) {
      expect(lengths(half(list)).slice(0, 2)).toEqual([
        ["05-15 09:00", "PT30M"],
        ["05-16 09:00", "PT1H"],
      ]);
    }
    for (const list of [chain, chain.toReversed()]) {
      expect(lengths(half(list)).map(([start]) => start)).toEqual([
        "05-15 09:00",
        "05-17 09:00",
        "05-18 09:00",
        "05-20 09:00",
      ]);
    }
  });

  it("should make one of two on one start, with the override's length", () => {
    const onto = half([{ date: "2024-05-15 09:00", start: "2024-05-16 09:00", duration: "PT2H" }]);

    expect(lengths(onto)).toEqual([
      ["05-16 09:00", "PT2H"],
      ["05-17 09:00", "PT30M"],
      ["05-18 09:00", "PT30M"],
    ]);

    // NOTE: A moved one wins over one in place, then the later date.
    const inPlace = half([
      { date: "2024-05-17 09:00", duration: "PT4H" },
      { date: "2024-05-15 09:00", start: "2024-05-17 09:00", duration: "PT2H" },
      { date: "2024-05-16 09:00", start: "2024-05-17 09:00", duration: "PT3H" },
    ]);

    expect(lengths(inPlace)).toEqual([
      ["05-17 09:00", "PT3H"],
      ["05-18 09:00", "PT30M"],
    ]);
  });

  it("should count an overridden occurrence, past count and until too", () => {
    const rule = half([{ date: "2024-05-18 09:00", start: "2024-07-01 09:00" }]);

    expect(rule.count).toBe(4);
    expect(lengths(rule).at(-1)![0]).toBe("07-01 09:00");
    expect(rule.next("2024-05-17 09:00")!.format("MM-DD")).toBe("07-01");
    expect(rule.previous("2024-08-01")!.format("MM-DD")).toBe("07-01");
    expect(rule.between("2024-06-01", "2024-08-01")).toHaveLength(1);
  });

  it("should apply to dates, the start of includeStart and excluded dates", () => {
    const rule = mayDaily({
      duration: "PT30M",
      dates: ["2024-06-01 09:00"],
      exclude: ["2024-05-16 09:00"],
      overrides: [
        { date: "2024-06-01 09:00", duration: "PT1H" },
        { date: "2024-05-16 09:00", start: "2024-05-16 10:00" },
      ],
    });

    expect(lengths(rule).map(([start]) => start)).toEqual([
      "05-15 09:00",
      "05-16 10:00",
      "05-17 09:00",
      "05-18 09:00",
      "06-01 09:00",
    ]);

    const included = yuga.recurrence(
      {
        frequency: "weekly",
        byDay: ["monday"],
        count: 2,
        includeStart: true,
        overrides: [{ date: "2024-05-15 09:00", start: "2024-05-14 09:00" }],
      },
      "2024-05-15 09:00"
    );

    expect(included.all().map((date) => fmt(date, "MM-DD"))).toEqual(["05-14", "05-20"]);
    // NOTE: An entry with neither changes nothing, an excluded date stays excluded.
    expect(
      mayDaily({ exclude: ["2024-05-16 09:00"], overrides: [{ date: "2024-05-16 09:00" }] }).count
    ).toBe(3);
  });

  it("should be invalid for a date that isn't an occurrence, one twice and what can't be read", () => {
    const date = "2024-05-16 09:00";

    for (const overrides of [
      [{ date: "2024-05-16 10:00", duration: "PT1H" }],
      [{ date: "2024-05-20 09:00" }],
      [{ date }, { date, duration: "PT1H" }],
      [{ date: "nope" }],
      [{ date, start: "nope" }],
      [{ date, duration: "P1Y" }],
      [{ date, duration: -1 }],
    ] as const) {
      expect(half(overrides).isValid()).toBe(false);
    }

    expect(mayDaily({ overrides: <never>[null] }).isValid()).toBe(false);
    expect(mayDaily({ overrides: <never>{} }).isValid()).toBe(false);
    expect(mayDaily({ overrides: <never>null }).isValid()).toBe(true);
  });

  it("should add an override in move, and change the length", () => {
    const rule = half([]);
    const moved = rule.move("2024-05-16 09:00", "2024-05-16 14:00");
    const resized = asValid(moved).move("2024-05-16 14:00", "2024-05-16 14:00", {
      duration: "PT1H",
    });
    const again = asValid(asValid(resized).move("2024-05-16 14:00", "2024-05-19 14:00"));

    expect(asValid(moved).options.overrides).toHaveLength(1);
    expect(asValid(moved).options.exclude).toEqual([]);
    expect(String(asValid(resized).duration("2024-05-16 14:00"))).toBe("PT1H");
    expect(String(again.duration("2024-05-19 14:00"))).toBe("PT1H");
    expect(again.options.overrides).toHaveLength(1);
    expect(fmt(again.options.overrides[0]!.date, "DD HH")).toBe("16 09");

    // NOTE: Back to its start with the rule's length, the override goes.
    const kept = asValid(again.move("2024-05-19 14:00", "2024-05-16 09:00"));
    const back = asValid(
      kept.move("2024-05-16 09:00", "2024-05-16 09:00", { duration: { minutes: 30 } })
    );

    expect(lengths(kept)[1]).toEqual(["05-16 09:00", "PT1H"]);
    expect(back.options.overrides).toEqual([]);
    expect(lengths(back)).toEqual(lengths(rule));
    expect(
      asValid(rule.move("2024-05-16 09:00", "2024-05-16 09:00", {})).options.overrides
    ).toEqual([]);
    expect(
      rule.move("2024-05-16 09:00", "2024-05-17 09:00", { duration: "nope" as never }).isValid()
    ).toBe(false);
    expect(asValid(resized).move("2024-05-16 09:00", "2024-05-17 09:00").isValid()).toBe(false);
  });

  it("should cancel and move by the date an occurrence is at now", () => {
    const moved = half([]).move("2024-05-16 09:00", "2024-05-17 09:00", { duration: "PT1H" });
    const cancelled = asValid(moved).cancel("2024-05-17 09:00");

    expect(lengths(asValid(cancelled)).map(([start]) => start)).toEqual([
      "05-15 09:00",
      "05-18 09:00",
    ]);
    expect(asValid(cancelled).options.overrides).toEqual([]);
    expect(asValid(asValid(moved).cancel("2024-05-16 09:00")).all()).toEqual(asValid(moved).all());
  });

  it("should use an occurrence's own length in contains", () => {
    const rule = half([
      { date: "2024-05-15 09:00", duration: "P2DT2H" },
      { date: "2024-05-18 09:00", duration: "PT0S" },
    ]);

    expect(rule.contains("2024-05-17 10:59")).toBe(true);
    expect(rule.contains("2024-05-17 11:00")).toBe(false);
    expect(rule.contains("2024-05-18 09:00")).toBe(true);
    expect(rule.contains("2024-05-18 09:15")).toBe(false);
    expect(rule.contains("2024-05-17", "day")).toBe(true);

    const instants = mayDaily({ overrides: [{ date: "2024-05-16 09:00", duration: "PT1H" }] });

    expect(instants.contains("2024-05-16 09:30")).toBe(true);
    expect(instants.contains("2024-05-15 09:30")).toBe(false);
    expect(instants.duration()).toBeNull();
    expect(instants.duration("2024-05-15 09:00")).toBeNull();
  });

  it("should carry over to tz, utc, local, with, locale and JSON", () => {
    const rule = half([{ date: "2024-05-16 09:00", start: "2024-05-16 14:00", duration: "PT1H" }]);

    for (const [other, hours] of [
      [rule.tz("Asia/Tokyo", true), "14:00"],
      [rule.utc(true), "14:00"],
      [rule.local(true), "14:00"],
      [rule.with({ interval: 1 }), "14:00"],
      [rule.locale("en"), "14:00"],
      [yuga.recurrence(JSON.parse(JSON.stringify(rule))), "14:00"],
    ] as const) {
      expect(stamps(asValid(other))[1]).toBe(`05-16 ${hours}`);
      expect(String(asValid(other).duration(`2024-05-16 ${hours}`))).toBe("PT1H");
    }

    // NOTE: An override whose occurrence a change leaves out is dropped.
    expect(asValid(rule.with({ count: 1 })).options.overrides).toEqual([]);
  });

  it("should write them as dates, periods and excluded dates", () => {
    const rule = yuga.recurrence(
      {
        frequency: "daily",
        count: 5,
        duration: "PT30M",
        overrides: [
          { date: "2024-05-16 09:00", duration: "PT1H" },
          { date: "2024-05-17 09:00", start: "2024-05-17 14:00" },
          { date: "2024-05-18 09:00", start: "2024-05-21 09:00", duration: "PT2H" },
        ],
      },
      yuga.utc("2024-05-15 09:00")
    );

    expect(rule.toString()).toBe(
      [
        "DTSTART:20240515T090000Z",
        "RRULE:FREQ=DAILY;COUNT=5",
        "RDATE:20240517T140000Z",
        "RDATE;VALUE=PERIOD:20240516T090000Z/PT1H,20240521T090000Z/PT2H",
        "EXDATE:20240517T090000Z,20240518T090000Z",
        "DURATION:PT30M",
      ].join("\n")
    );

    for (const strict of [false, true]) {
      const read = yuga.recurrence(rule.toString(), undefined, strict);

      expect(read.all()).toEqual(rule.all());
      expect(read.all().map((date) => String(read.duration(date)))).toEqual(
        rule.all().map((date) => String(rule.duration(date)))
      );
      expect(read.toString()).toBe(rule.toString());
    }
  });

  it("should read periods, in place or as dates of their own", () => {
    const read = (...lines: string[]) =>
      yuga.recurrence(
        ["DTSTART:20240515T090000Z", "RRULE:FREQ=DAILY;COUNT=2", "DURATION:PT30M", ...lines].join(
          "\n"
        )
      );
    const rule = read(
      "RDATE;VALUE=PERIOD:20240516T090000Z/20240516T100000Z,20240520T090000Z/P1D",
      "RDATE;VALUE=PERIOD:20240521T090000Z/PT30M",
      "RDATE;TZID=Europe/Paris;VALUE=PERIOD:20240522T110000/20240522T120000",
      "EXDATE:20240523T090000Z",
      "RDATE;VALUE=PERIOD:20240523T090000Z/PT5H"
    );

    expect(lengths(rule)).toEqual([
      ["05-15 09:00", "PT30M"],
      ["05-16 09:00", "PT1H"],
      ["05-20 09:00", "P1D"],
      ["05-21 09:00", "PT30M"],
      ["05-22 09:00", "PT1H"],
    ]);
    expect(rule.options.overrides).toHaveLength(3);
    expect(rule.options.dates).toHaveLength(3);
    expect(read("RDATE;VALUE=PERIOD:20240516T090000Z/PT30M").options.overrides).toEqual([]);
    expect(read("RDATE;VALUE=PERIOD:20240516T090000Z/PT1H,20240516T090000Z/PT1H").isValid()).toBe(
      true
    );

    for (const value of [
      "20240516T090000Z",
      "20240516T090000Z/",
      "20240516T090000Z/PT1H/PT1H",
      "20240516T090000Z/20240516T080000Z",
      "20240516/P1D",
      "20240516T090000Z/20240517",
      "20240516T090000Z/P1Y",
      "20240516T090000Z/PT1H,20240516T090000Z/PT2H",
    ]) {
      expect(read(`RDATE;VALUE=PERIOD:${value}`).isValid()).toBe(false);
    }

    for (const value of [
      "20240230T090000Z/PT1H",
      "20240516T090000Z/20240230T090000Z",
      "20240516T090000Z/PT1M1H",
      "20240516T090000Z/-PT1H",
    ]) {
      expect(
        yuga
          .recurrence(
            `DTSTART:20240515T090000Z\nRRULE:FREQ=DAILY\nRDATE;VALUE=PERIOD:${value}`,
            undefined,
            true
          )
          .isValid()
      ).toBe(false);
    }

    expect(
      yuga.recurrence("RRULE:FREQ=DAILY\nEXDATE;VALUE=PERIOD:20240516T090000Z/PT1H").isValid()
    ).toBe(false);
  });

  it("should read a changed event with another length as an override", () => {
    const rule = yuga.recurrence(
      `BEGIN:VEVENT
UID:a
DTSTART:20240515T090000Z
DTEND:20240515T093000Z
RRULE:FREQ=DAILY;COUNT=3
RDATE;VALUE=PERIOD:20240516T090000Z/PT3H
END:VEVENT
BEGIN:VEVENT
UID:a
RECURRENCE-ID:20240516T090000Z
DTSTART:20240516T090000Z
DTEND:20240516T100000Z
END:VEVENT
BEGIN:VEVENT
UID:a
RECURRENCE-ID:20240517T090000Z
DTSTART:20240520T090000Z
DURATION:PT2H
END:VEVENT`
    );

    expect(lengths(rule)).toEqual([
      ["05-15 09:00", "PT30M"],
      ["05-16 09:00", "PT1H"],
      ["05-20 09:00", "PT2H"],
    ]);
  });

  it("should say nothing of lengths in humanize", () => {
    const resized = half([{ date: "2024-05-16 09:00", duration: "PT1H" }]);

    expect(resized.humanize()).toBe(half([]).humanize());
  });

  it("should not take quadratic time for thousands", () => {
    // NOTE: Ten times as many are about ten times as slow, a hundred times when quadratic.
    checkRatio(manyOverrides(10_000), manyOverrides(1000), 30);
  });

  // NOTE: The model is a list of starts with their lengths in minutes, changed one by one.
  const zones = ["UTC", "America/New_York", "Australia/Lord_Howe", "Europe/Paris"];
  const rules = fc.record({
    zone: fc.constantFrom(...zones),
    allDay: fc.boolean(),
    calendar: fc.constantFrom(undefined, "hebrew"),
    counted: fc.boolean(),
    from: fc.constantFrom("2024-03-08", "2024-03-29", "2024-10-30"),
  });
  const steps = fc.array(
    fc.record({
      kind: fc.constantFrom("cancel", "move", "resize"),
      at: fc.nat(20),
      day: fc.integer({ min: 0, max: 14 }),
      hour: fc.integer({ min: 8, max: 17 }),
      length: fc.integer({ min: 1, max: 40 }),
    }),
    { maxLength: 8 }
  );
  const built = (
    { zone, allDay: days, calendar, counted, from }: Parameters<Parameters<typeof rules.map>[0]>[0],
    changes: Parameters<Parameters<typeof steps.map>[0]>[0]
  ) => {
    const start = yuga.tz(`${from} ${days ? "00:00" : "09:00"}`, zone);
    // NOTE: A date rule's moments are days, read as the clock of a date in UTC.
    const given = (at: number) => (days ? yuga.utc(at) : at);
    const unit: "day" | "hour" = days ? "day" : "hour";
    const standard = days ? 1 : 2;
    let rule = yuga.recurrence(
      {
        frequency: "daily",
        allDay: days,
        calendar,
        count: counted ? 10 : null,
        duration: days ? { days: standard } : { hours: standard },
      },
      start
    );
    let list = new Map(
      (counted ? rule.all() : rule.all(10)).map((date) => [inUtc(date).valueOf(), standard])
    );

    for (const change of changes) {
      const known = [...list.keys()];

      if (!known.length) break;

      const at = known[change.at % known.length]!;
      const day = asValid(asValid(start.add(change.day, "day")));
      const to = days
        ? yuga.utc(day.format("YYYY-MM-DD")).valueOf()
        : asValid(day.set("hour", change.hour)).valueOf();

      if (change.kind === "cancel") {
        rule = asValid(rule.cancel(given(at)));
        list.delete(at);
      } else {
        const length = change.kind === "resize" ? change.length : list.get(at)!;
        const target = change.kind === "resize" ? at : to;

        rule = asValid(
          rule.move(
            given(at),
            given(target),
            change.kind === "resize"
              ? { duration: days ? { days: length } : { hours: length } }
              : undefined
          )
        );
        list.delete(at);
        list.set(target, length);
      }
    }

    list = new Map([...list].toSorted(([a], [b]) => a - b));

    return { rule, list, unit, start };
  };
  test.prop([rules, steps], { numRuns: 60 })(
    "should edit as a list of starts and lengths is edited",
    (options, changes) => {
      const { rule, list, unit, start } = built(options, changes);

      expect(rule.isValid()).toBe(true);

      // NOTE: A rule without a `count` goes on, the model has its first ten.
      const ninth = start.add(9, "day");
      const horizon = (
        options.allDay ? yuga.utc(ninth.format("YYYY-MM-DD")) : asValid(ninth)
      ).valueOf();
      const all = seen(rule, 40, unit).filter(([at]) => options.counted || at! <= horizon);
      const expected = [...list].filter(([at]) => options.counted || at <= horizon);

      expect(all).toEqual(expected);

      // NOTE: Text and JSON give the same occurrences and lengths.
      for (const read of [
        yuga.recurrence(rule.toString()),
        yuga.recurrence(rule.toString(), undefined, true),
        yuga.recurrence(<string>JSON.parse(JSON.stringify(rule))),
      ]) {
        expect(seen(read, 40, unit)).toEqual(seen(rule, 40, unit));
      }

      for (let hour = 0; hour < 24 * 16; hour += 7) {
        const moment = asValid(asValid(start.add(hour, "hour")));
        // NOTE: The same clock, in UTC for dates.
        const clock = options.allDay ? yuga.utc(moment.format("YYYY-MM-DD HH:mm")) : moment;
        const inside = seen(rule, 60, unit).some(([at, length]) => {
          const begin = options.allDay ? yuga.utc(at) : yuga.tz(at, start.timeZoneId);

          return (
            !clock.isBefore(begin) && clock.isBefore(asValid(asValid(begin.add(length!, unit))))
          );
        });

        expect(rule.contains(moment)).toBe(inside);
      }
    },
    import.meta.env["MUTATION"] ? 120_000 : 30_000
  );
});

describe("Dates and exceptions in the rule's time zone (RFC 5545 RDATE and EXDATE)", () => {
  it("should read a string in a UTC rule's zone, whatever the system's", () => {
    for (const system of ["Pacific/Chatham", "Europe/Berlin", "America/New_York"]) {
      stubSystemZone(system);

      const rule = rdateRule(
        { dates: ["2024-02-03 12:00"], exclude: ["2024-02-04 09:00"] },
        yuga.tz("2024-01-02 09:00", "UTC")
      );

      expect(iso(rule.options.dates)).toEqual(["2024-02-03T12:00:00+00:00"]);
      expect(rule.options.dates.map(Number)).toEqual([epochIn("2024-02-03T12:00:00")]);
      expect(rule.options.exclude.map(Number)).toEqual([epochIn("2024-02-04T09:00:00")]);
      expect(epochList(rule.all())).toEqual([
        epochIn("2024-01-02T09:00:00"),
        epochIn("2024-02-03T12:00:00"),
      ]);
    }
  });

  it("should read an excluded string in the zone too", () => {
    stubSystemZone("Pacific/Chatham");

    const rule = yuga.recurrence(
      { frequency: "daily", count: 3, exclude: ["2024-01-03 09:00"] },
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

    expect(rule.options.dates.map(String)).toEqual(["2024-02-03"]);
  });

  it("should make the rule invalid for a string it can't read", () => {
    expect(rdateRule({ dates: ["nope"] }, yuga.tz("2024-01-02 09:00", "UTC")).isValid()).toBe(
      false
    );
    expect(rdateRule({ exclude: ["nope"] }, yuga.tz("2024-01-02 09:00", "UTC")).isValid()).toBe(
      false
    );
  });

  it("should read the dates the same in with(), keep their moment in tz(), and round-trip", () => {
    stubSystemZone("Pacific/Chatham");

    const zone = "America/New_York";
    const rule = rdateRule({ dates: ["2024-02-03 12:00"] }, yuga.tz("2024-01-02 09:00", zone));
    const moment = epochIn("2024-02-03T12:00:00", zone);

    expect(epochList(asValid(rule.with({ interval: 2 })).options.dates)).toEqual([moment]);
    expect(epochList(asValid(rule.with({ dates: ["2024-02-04 12:00"] })).options.dates)).toEqual([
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
          const rule = rdateRule(wall ? { dates: [text] } : { exclude: [text] }, start);

          expect((wall ? rule.options.dates : rule.options.exclude).map(Number)).toEqual([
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

    expect(String(rule.options.until)).toBe("2024-01-04");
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
    expect(Number(asValid(rule.with({ interval: 2 })).options.until)).toBe(moment);
    expect(Number(asValid(rule.with({ until: "2024-01-05 09:00" })).options.until)).toBe(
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

/**
 * The `DTSTART` line of a rule in the system's zone.
 */
const systemStart = (wall: string): string =>
  systemZone === "UTC" ? `DTSTART:${wall}Z` : `DTSTART;TZID=${systemZone}:${wall}`;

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
  const horizon = asValid(
    asValid(first.add(horizons[rule.frequency], periodUnits[rule.frequency]))
  ).valueOf();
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
  const days = Date.UTC(date.year, date.month - 1, date.day) / 864e5;

  return frequency === "yearly"
    ? date.year
    : frequency === "monthly"
      ? date.year * 12 + (date.month - 1)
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
      ? `${first.year}-01-01`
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
      fmt(date, wallFormat) === first.format(wallFormat)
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
      // clocks, or parts that rule out every day) would scan its whole cycle of 400 years. The
      // horizon as its `until` ends the scan there (a `count` of it is the list's first ones): it
      // changes nothing the oracle lists.
      const occurrences = yuga
        .recurrence({ ...options, count: undefined, until: end }, first)
        .all()
        .slice(0, rule.count ?? undefined);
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
          const { options, first, end } = setPosOptions(rule);
          const id = rule.zone === "system" ? systemZone : rule.zone;
          const occurrences = yuga
            .recurrence({ ...options, count: undefined, until: end }, first)
            .all()
            .slice(0, rule.count ?? undefined);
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
    expect(yuga.recurrence({ frequency: "isoWeek" }, "2024-01-01").options.frequency).toBe(
      "weekly"
    );
    expect(yuga.recurrence({ frequency: "day" }, "2024-01-01").options.frequency).toBe("daily");

    for (const frequency of ["fortnightly", ""]) {
      expectInvalid(yuga.recurrence({ frequency: <never>frequency }, "2024-01-01"));
    }

    expectInvalid(yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=FORTNIGHTLY"));
  });

  it("should make an invalid rule from options it can't be made from", () => {
    const input = { frequency: "daily", interval: 0 };

    expectInvalid(yuga.recurrence(<never>input));
    // NOTE: About as fast as reading a valid rule and its occurrences, nothing is expanded.
    checkRatio(
      () => yuga.recurrence(<never>input),
      () => yuga.recurrence({ frequency: "daily", count: 5 }, "2024-01-01").all(),
      10
    );

    const rule = yuga.recurrence({ frequency: "daily" }, "2024-01-01");

    expect(rule.isValid()).toBe(true);
    expectInvalid(rule.tz("Nowhere/Never"));
  });

  // NOTE: One test per rule, each in the default timeout. A rule no day matches ends at once (see
  // `compile`), one with times it never lands on (`FREQ=HOURLY;INTERVAL=2;BYHOUR=1`, at even hours)
  // runs to `maximumIterations`, the others find occurrences or end with their range.
  // NOTE: These and the next test are skipped by mutation testing (`vitest.mutation.config.ts`),
  // Stryker's instrumentation makes a run to the caps slower than the timeout. Its own timeout still
  // catches a mutant that hangs.
  const starts = [undefined, "2024-01-01", 8.64e15 - 5000, -8.64e15, "9999-12-31"];
  const args: string[][] = [[], ["+200000-01-01"], ["2024-01-01", "9999-01-01"]];

  it.skipIf(import.meta.env["MUTATION"]).each(<
    [string, { starts: typeof starts; args: typeof args }][]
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
    const queries = ["next", "previous", "between", "all", "contains"] as const;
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
      let rule = yuga.recurrence(text, start);

      for (const list of sweep.args) {
        for (const query of queries) {
          const run = (of: Rule) => (<(...args: string[]) => void>of[query]).apply(of, list);

          if (workOf(rule, run, budget) > budget) {
            over.push(`${String(start)}: ${query}(${list.map(String).join(", ")})`);
            // NOTE: A query stopped over budget leaves the rule's expansion half done, the next
            // ones get a new rule.
            rule = yuga.recurrence(text, start);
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
      maximumIterations: 2e5,
      maximumCandidates: 2e6,
      maximumOccurrences: 2e5,
    });
    // NOTE: About 150 ms each, not timed: coverage makes them up to 8 times slower in CI.
    expect(rule.all()).toHaveLength(2e5);
    expect(rule.between("2024-01-01", "2025-01-01")).toHaveLength(2e5);
    expect(evenHours.next()).toBeNull();
    expect(never.next()).toBeNull();
    expect(daily.all(1)).toHaveLength(1);
  });
});

/**
 * Monthly and yearly rules from an ISO start, built by a factory (with another chronology or not).
 */
const monthlyFrom = (from: typeof yuga = yuga) =>
  from.recurrence({ frequency: "monthly", count: 4 }, from.utc("2024-01-31T10:00:00"));
const yearlyFrom = (from: typeof yuga = yuga) =>
  from.recurrence({ frequency: "yearly" }, from.utc("2024-01-31T10:00:00"));

describe("recurrence in another chronology", () => {
  // NOTE: RFC 5545's calendar is the ISO one: a factory with another chronology
  // (`yugajs/addons/chronology`) read the periods of a rule in Persian years and months against its
  // ISO start.
  it.each([async () => yuga.chronology("persian"), () => yuga.locale("fa-u-ca-persian")])(
    "should expand the ISO periods with another factory chronology (%#)",
    async (make) => {
      const expected = monthlyFrom().all().map(String);
      const between = monthlyFrom()
        .between(yuga.utc("2024-03-01"), yuga.utc("2024-12-31"))
        .map(String);
      const after = String(monthlyFrom().next(yuga.utc("2024-04-01")));
      const other = typedFactory(await make());

      expect(monthlyFrom(other).all().map(String)).toEqual(expected);
      expect(
        monthlyFrom(other)
          .between(asValid(other.utc("2024-03-01")), asValid(other.utc("2024-12-31")))
          .map(String)
      ).toEqual(between);
      expect(String(monthlyFrom(other).next(asValid(other.utc("2024-04-01"))))).toBe(after);
      expect(
        monthlyFrom(other)
          .all()
          .map((date) => date.calendarId)
      ).toEqual(Array(4).fill("iso8601"));

      // NOTE: A period far from the start is found from its index (the ISO year and month).
      expect(
        yearlyFrom(other)
          .next(asValid(other.utc("2090-06-01")))
          ?.toISOString()
      ).toBe("2091-01-31T10:00:00.000Z");
      expect(
        yearlyFrom(other)
          .between(asValid(other.utc("2090-01-01")), asValid(other.utc("2092-12-31")))
          .map(String)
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
    expect(rule.all().map((date) => fmt(date, "HH:mm"))).toEqual(["09:00", "09:00", "09:00"]);
  });
});

// NOTE: The days and milliseconds the interval addon reads.
const units = (rule: Rule) => (<Rule & { $u: [number, number] | null }>rule).$u;
// NOTE: Text is any string, these tests also pass the ones the types don't take.
const make = (duration: Parameters<typeof yuga.recurrence>[0]["duration"] | string) =>
  yuga.recurrence(
    {
      frequency: "weekly",
      byDay: ["monday"],
      duration: <core.RecurrenceDurationInput>duration,
    },
    "2024-01-01 09:00"
  );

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
      expect(rule.duration()).toBeNull();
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
      const duration = make(input).duration();

      expect(yuga.isDuration(duration)).toBe(true);
      expect((<core.Duration>duration).toISOString()).toBe(text);
    }

    expect((<core.Duration>make("P1D").duration()).asDays()).toBe(1);
    // NOTE: A week count is days in a duration.
    expect((<core.Duration>make("P2W").duration()).toISOString()).toBe("P14D");
    expect(make("P2W").options.duration).toBe("P2W");
    expect(
      asValid(make("P1D").with({ duration: make("P1DT2H").duration() })).options.duration
    ).toBe("P1DT2H");
    expect(asValid(make("P1D").with({ duration: "PT2H" })).options.duration).toBe("PT2H");
  });

  it("should read `duration` as text without the duration addon", () => {
    const fresh = typedFactory(core.with(recurrence));

    const rule = fresh.recurrence({ frequency: "weekly", duration: "P1DT2H" }, "2024-01-01 09:00");

    expect(rule.duration()).toBe("P1DT2H");
    expect(fresh.recurrence({ frequency: "weekly" }, "2024-01-01 09:00").duration()).toBeNull();
    expect(
      fresh.recurrence({ frequency: "weekly", duration: <"P1D">"bogus" }, "2024-01-01").duration()
    ).toBeNull();

    // NOTE: A factory with the duration addon reads it as a duration.
    const withDuration = fresh.with(durations);
    const read = withDuration.recurrence({ frequency: "weekly", duration: "P1DT2H" }, "2024-01-01");

    expect(withDuration.isDuration(read.duration())).toBe(true);
    expect((<core.Duration>read.duration()).toISOString()).toBe("P1DT2H");
  });

  it("should read `duration()` as a method, like an interval's, null when invalid (#495)", () => {
    const rule = typedFactory(core.with(recurrence, durations)).recurrence(
      { frequency: "weekly", duration: "PT1H" },
      "2024-01-01 09:00"
    );
    const invalid = typedFactory(core.with(recurrence, durations)).recurrence("bogus");

    expect(typeof rule.duration).toBe("function");
    expect(rule.duration()!.asHours()).toBe(1);
    // NOTE: A new duration at each read, the rule's `options.duration` is the part.
    expect(rule.duration()).not.toBe(rule.duration());
    expect(rule.options.duration).toBe("PT1H");
    expect(invalid.isValid()).toBe(false);
    expect(invalid.duration()).toBeNull();
  });

  it("should be an invalid rule for an invalid duration option (#495)", () => {
    const fresh = typedFactory(core.with(recurrence, durations));

    expect(
      fresh
        .recurrence({ frequency: "weekly", duration: fresh.duration("x") }, "2024-01-01")
        .isValid()
    ).toBe(false);
    expect(
      fresh
        .recurrence({ frequency: "weekly", duration: fresh.duration("PT1H") }, "2024-01-01")
        .isValid()
    ).toBe(true);
  });

  it("should have no duration unless it is set", () => {
    const rule = yuga.recurrence(weekly, start);

    expect(rule.duration()).toBeNull();
    expect(rule.options.duration).toBeNull();
    expect(yuga.recurrence({ ...weekly, duration: null }, start).duration()).toBeNull();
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
    expect(
      make(asValid(asValid(yuga.duration(36e5).add(yuga.duration(36e5))))).options.duration
    ).toBe("PT2H");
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
    expect(make(asValid(yuga.duration(48 * 36e5).add("P1D"))).options.duration).toBe("P1DT48H");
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
      expect(rule.duration()).toBeNull();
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
      const rule = make(duration);

      expect(rule.isValid()).toBe(false);
      expect(rule.duration()).toBeNull();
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
    expect(rule.duration()).toBeNull();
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
    expect(yuga.recurrence(make(8.64e15).toString()).duration()).not.toBeNull();
    expect(yuga.recurrence(make("P100000000D").toString()).duration()).not.toBeNull();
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
      { valueOf: () => 5e3 },
      { valueOf: () => NaN },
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
      expect(rule.duration()).toBeNull();
      expect(rule.all()).toEqual([]);
    }

    expect(yuga.recurrence("FREQ=DAILY\nDURATION:soon", start).isValid()).toBe(false);
    expect(yuga.recurrence("FREQ=DAILY\nDURATION:PT1H\nDURATION:PT2H", start).isValid()).toBe(
      false
    );
  });

  it("should change the duration with `with`", () => {
    const rule = yuga.recurrence({ ...weekly, duration: "PT1H" }, start);

    expect(asValid(rule.with({ duration: "PT2H" })).options.duration).toBe("PT2H");
    expect(asValid(rule.with({ duration: 1e3 })).options.duration).toBe("PT1S");
    expect(asValid(rule.with({ duration: null })).duration()).toBeNull();
    expect(asValid(rule.with({ duration: undefined })).duration()).toBeNull();
    expect(asValid(rule.with({ interval: 2 })).options.duration).toBe("PT1H");
    expect(units(asValid(rule.with({ interval: 2 })))).toEqual([0, 36e5]);
    expect(rule.with({ duration: <"P1D">"bogus" }).isValid()).toBe(false);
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
    expect(yuga.recurrence(`FREQ=DAILY\n${alarm("DURATION:PT15M")}`, start).duration()).toBeNull();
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

      expect(
        asValid(rule.with({ duration: rule.duration() }))
          .duration()
          ?.toString()
      ).toBe(rule.duration()?.toString());
      expect(asValid(rule.with({ duration: rule.duration() })).options.duration).toBe(text);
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
    expect(yuga.recurrence({ ...weekly, duration: <"P1D">"bogus" }, start).toJSON()).toBeNull();
  });

  it("should not change the occurrences", () => {
    const a = yuga.recurrence({ ...weekly, count: 3 }, start);
    const b = a.with({ duration: "PT3H" });

    expect(iso(asValid(b).all())).toEqual(iso(a.all()));
    // NOTE: A date inside a window is in the rule, the occurrences are the same.
    expect(asValid(b).contains("2024-01-01 11:00")).toBe(true);
    expect(asValid(b).contains("2024-01-01 13:00")).toBe(false);
    expect(asValid(b).between("2023-12-31", "2024-01-08")).toHaveLength(1);
  });

  describe("without the duration addon", () => {
    it("should read the same inputs as the same ISO text", () => {
      const fresh = typedFactory(core.with(recurrence));

      const text = (duration: Record<string, number>) =>
        fresh.recurrence({ ...weekly, duration: duration }, start).options.duration;

      expect(text({ hours: 1, minutes: 30 })).toBe("PT1H30M");
      expect(text({ hours: 0.1 })).toBe("PT6M");
      expect(text({ weeks: 2 })).toBe("P2W");
      expect(text({ days: 1, hours: 2 })).toBe("P1DT2H");

      for (const input of <core.RecurrenceIsoDuration[]>["P1D", "PT24H", "P2W", "P1DT2H"]) {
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
      const fresh = typedFactory(core.with(recurrence));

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
        ? typedFactory(core.with(recurrence, intervalAddon))
        : typedFactory(core.with(intervalAddon, recurrence));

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

    it("should have them chained and in derived factories, not in the factory before", () => {
      const [before, both] = order.startsWith("recurrence")
        ? [core.with(recurrence), core.with(recurrence).with(intervalAddon)]
        : [core.with(intervalAddon), core.with(intervalAddon).with(recurrence)];

      for (const factory of [both, both.tz.default("Asia/Tokyo")]) {
        const rule = asValid(
          (<yugaType.Factory<"recurrence" | "interval">>factory).recurrence(
            weekly,
            "2024-01-01T09:00"
          )
        );

        expect(rule.intervals("2024-01-01", "2024-01-31")).toEqual([]);
        expect("intervals" in rule).toBe(true);
      }

      expect("recurrence" in before && "interval" in before).toBe(false);
    });
  });
});

// NOTE: rrule-temporal's `toText` writes "9 AM" for a time on the hour where yuga's `LT` is
// "9:00 AM" (it has no minutes only when all of them are 0), "9:30:00 AM" in a list with a time on
// the hour, and its spaces are narrow no-break ones. It has no "the" before a numbered weekday
// ("on last Friday"). All are normalized before comparing.
const same = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/\bthe (?=(?:\d+\p{L}{2}(?: to last)?|last) \p{Lu}\p{L}*day)/gu, "")
    .replace(/(?<![:\d])(\d{1,2}) (AM|PM)/g, "$1:00 $2")
    .replace(/(\d:\d\d):00 /g, "$1 ");
const spaced = (value: string) => value.replace(/\s/g, " ");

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

  it("should be the same for all-day rules, dates and excluded dates", () => {
    for (const text of [
      "DTSTART;VALUE=DATE;TZID=America/New_York:20250106\nRRULE:FREQ=DAILY",
      "DTSTART;VALUE=DATE;TZID=America/New_York:20250106\nRRULE:FREQ=WEEKLY;BYDAY=MO,FR;COUNT=4",
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY\nRDATE;TZID=Europe/Paris:20250107T093000",
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY\nEXDATE;TZID=Europe/Paris:20250108T093000,20250109T093000",
    ]) {
      expect(same(yuga.recurrence(text).humanize())).toBe(same(toText(text, "en")));
    }
  });

  it.each<[string, Parameters<typeof yuga.recurrence>[0]]>([
    [
      "every month on the last Friday",
      { frequency: "monthly", byDay: { weekday: "friday", nth: -1 } },
    ],
    [
      "every month on the 1st Friday",
      { frequency: "monthly", byDay: { weekday: "friday", nth: 1 } },
    ],
    [
      "every month on the 2nd to last Friday",
      { frequency: "monthly", byDay: { weekday: "friday", nth: -2 } },
    ],
    [
      "every year on the 2nd Monday and the last Friday in March",
      {
        frequency: "yearly",
        byMonth: 3,
        byDay: [
          { weekday: "monday", nth: 2 },
          { weekday: "friday", nth: -1 },
        ],
      },
    ],
  ])('should write "the" before a numbered weekday: %s', (text, rule) => {
    expect(yuga.recurrence(rule, yuga.utc("2024-01-01")).humanize({ zone: false })).toBe(text);
  });

  it("should differ from toText only where documented", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=America/New_York:20250106T093000\nRRULE:FREQ=MONTHLY;BYDAY=-2FR,-1MO;BYMONTHDAY=-3,2"
    );

    // NOTE: toText writes "last" for any negative position ({ weekday: "friday", nth: -2 } is "last Friday"), yuga says "2nd
    // to last". Both put the positions from the start of the period first, in the order given, yuga's
    // sorted: positive ones, then negative ones.
    expect(rule.humanize()).toBe(
      "every month on the 2nd to last Friday and the last Monday on the 2nd and 3rd to last day of the month at 9:30 AM EST"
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
      yuga.recurrence({ frequency: "weekly", byHour: 23 + 2 }),
    ]) {
      expect(rule.isValid()).toBe(false);
      expect(rule.humanize()).toBe("Invalid Recurrence");
      expect(rule.humanize({ start: true, zone: false })).toBe("Invalid Recurrence");
      expect(rule.humanize()).toBe(rule.toString());
    }
  });

  it("should use the names, ordinals, units, times and dates of the rule's locale", async () => {
    const text =
      "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=MONTHLY;INTERVAL=2;BYDAY=2TU;BYMONTH=3,5;UNTIL=20271231T000000Z";
    const rule = yuga.recurrence(text);

    // NOTE: Locales `Intl` builds have no phrases of their own (a pack gives them): English's are the
    // ones of the English locales, any other writes the names, units, times and dates of the locale
    // alone.
    expect(spaced(rule.locale("en-gb").humanize({ start: true }))).toBe(
      "every 2 months on the 2nd Tuesday in March and May at 09:30 GMT+1 starting from 6 January 2025 until 31 December 2027"
    );
    expect(spaced(rule.locale("fr").humanize({ start: true, zone: false }))).toBe(
      "2 mois · 2 mardi · mars et mai · 09:30 · ≥ 6 janvier 2025 · ≤ 31 décembre 2027"
    );
    expect(spaced(rule.locale("de").humanize({ zone: false }))).toBe(
      "2 Monate · 2 Dienstag · März und Mai · 09:30 · ≤ 31. Dezember 2027"
    );
    // NOTE: The word packs have CLDR's text where an engine's data differs (Safari's Japanese
    // spacing, Arabic's comma in a date).
    const ja = await withWords(yuga, "ja");
    const ar = await withWords(yuga, "ar");

    expect(spaced(ja.recurrence(text).locale("ja").humanize({ zone: false }))).toBe(
      "2 か月 · 2 火曜日 · 3月、5月 · 9:30 · ≤ 2027年12月31日"
    );
    expect(spaced(ar.recurrence(text).locale("ar").humanize({ zone: false, start: false }))).toBe(
      "شهران · 2 الثلاثاء · مارس ومايو · 9:30 ص · ≤ 31 ديسمبر 2027"
    );
    expect(spaced(rule.locale("en").humanize({ zone: false }))).toBe(
      "every 2 months on the 2nd Tuesday in March and May at 9:30 AM until December 31, 2027"
    );

    // NOTE: No comma after the Arabic month, as in Chromium and Firefox (WebKit has one in `Intl`).
    const arSa = await withWords(yuga, "ar-sa");

    expect(
      spaced(arSa.recurrence(text).locale("ar-sa").humanize({ zone: false, start: true }))
    ).not.toContain("،");
  });

  it("should use the phrases and the unit words a locale supplies", () => {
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
        every: {
          w: { one: "chaque {unit}", other: "toutes les {unit}" },
          one: "chaque {unit}",
          other: "tous les {unit}",
        },
        on: "le {days}",
        and: "et",
        at: "à {times}",
        until: "jusqu'au {date}",
        count: "pendant {n} fois",
        from: "à partir du {date}",
        weekday: "chaque jour de semaine",
      },
    };
    yuga.define({ locales: { "x-fr": fr } });

    const at = (rule: string) =>
      yuga.recurrence(`DTSTART;TZID=UTC:20250106T093000\nRRULE:${rule}`).locale("x-fr");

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
    // NOTE: A tag of its own, the registry is shared and the others find "fr" built from Intl.
    yuga.define({
      locales: { "fr-be": <never>{ recurrence: { every: "chaque {unit}", and: "et" } } },
    });

    const rule = yuga
      .recurrence("DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE")
      .locale("fr-be");

    expect(rule.humanize({ zone: false })).toBe("chaque semaine on lundi et mercredi at 09:30");
  });

  it("should fall back to English for each word a locale doesn't have", () => {
    const text = "DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,-2FR";
    const english = "every week on Monday and the 2nd to last Friday at 9:30 AM";
    const cases: [object, string][] = [
      [{ recurrence: { on: undefined, at: undefined } }, english],
      [{ recurrence: undefined }, english],
    ];

    cases.forEach(([custom, words], at) => {
      // NOTE: A full locale under a name of its own, so no case sees another's.
      const name = `en-x-humanize-${at}`;
      const full = Object.defineProperties(
        { ...yuga.en, name },
        Object.getOwnPropertyDescriptors(custom)
      );

      yuga.define({ locales: { [name]: <never>full } });
      expect(yuga.recurrence(text).locale(name).humanize({ zone: false })).toBe(words);
    });
  });

  it("should give a locale with empty or missing names, or an empty every, English's one at a time", () => {
    const text = "DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=YEARLY;BYMONTH=3,5;BYDAY=MO,TU";
    const blank = { ...yuga.en, name: "en-x-humanize-blank" };
    const short = { ...yuga.en, name: "en-x-humanize-short" };

    blank.weekdays = ["", "", "Dienstag", "", "", "", ""];
    blank.months = ["", "", "", "", "Mai", "", "", "", "", "", "", ""];
    short.weekdays = [];
    short.months = ["Jan"];
    for (const locale of [blank, short]) yuga.define({ locales: { [locale.name]: <never>locale } });

    const words = (name: string) => yuga.recurrence(text).locale(name).humanize({ zone: false });

    expect(words("en-x-humanize-blank")).toBe(
      "every year on Monday and Dienstag in March and Mai at 9:30 AM"
    );
    expect(words("en-x-humanize-short")).toBe(
      "every year on Monday and Tuesday in March and May at 9:30 AM"
    );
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

  it("should choose the every of a locale by the unit's letter: m for minutes, s for seconds", () => {
    const named = {
      ...yuga.en,
      name: "en-x-humanize-every",
      recurrence: {
        every: Object.fromEntries(
          ["s", "m", "h", "d", "M"].map((unit) => [unit, `${unit}:{n} {unit}`])
        ),
      },
    };

    yuga.define({ locales: { [named.name]: <never>named } });

    {
      for (const [freq, words] of [
        ["SECONDLY", "s:5 5 seconds"],
        ["MINUTELY", "m:5 5 minutes"],
        ["HOURLY", "h:5 5 hours"],
        ["DAILY", "d:5 5 days"],
        ["MONTHLY", "M:5 5 months"],
      ] as const) {
        const text = `DTSTART;TZID=UTC:20250106T000000\nRRULE:FREQ=${freq};INTERVAL=5`;

        expect(yuga.recurrence(text).locale("en-x-humanize-every").humanize({ zone: false })).toBe(
          words
        );
      }
    }
  });

  it("should fill the phrases of a locale: tables, the order, inflected names, ordinals and Intl lists", () => {
    const named = {
      ...yuga.en,
      name: "en-x-humanize-phrases",
      recurrence: {
        and: "",
        order: "{at} {every} {in} {on} {monthDay} {count} {extra} {exclude}",
        every: { d: { one: "daily", other: "each {n} days ({unit})" }, other: "{unit}" },
        on: "@{days}",
        in: "#{months}",
        onDays: ["su", "mo", "tu", "we", "th", "fr", "sa"],
        inMonths: ["jan", "feb", "mar"],
        ordinal: { "5": { one: "{n}-f", other: "{n}-F" }, D: { one: "{n}st", other: "{n}th" } },
        nth: "{day}({ordinal})",
        last: { "5": "lastF", D: "last" },
        toLast: { "2": "{ordinal}>last", D: "{n} from the end", other: "{n}!" },
        monthDay: "days {days}",
        count: { one: "once", other: "{n} times" },
        extraDates: { one: "+{n}", other: "+{n}s" },
        excludeDates: { other: "-{n}" },
      },
    };

    yuga.define({ locales: { [named.name]: <never>named } });

    {
      const text = (rule: string) =>
        yuga
          .recurrence(`DTSTART;TZID=UTC:20250106T093000\n${rule}`)
          .locale(named.name)
          .humanize({ zone: false });

      expect(text("RRULE:FREQ=DAILY;COUNT=1")).toBe("at 9:30 AM daily once");
      expect(text("RRULE:FREQ=DAILY;INTERVAL=3;COUNT=5")).toBe(
        "at 9:30 AM each 3 days (3 days) 5 times"
      );
      expect(
        text("RRULE:FREQ=MONTHLY;BYDAY=1FR,-1FR,-2FR,-1MO;BYMONTH=1,3;BYMONTHDAY=1,2,-1,-2,-3")
      ).toBe(
        "at 9:30 AM month #jan and mar @fr(1-f), fr(lastF), fr(2-F>last), and mo() days 1st, 2th, 3 from the end, 2th>last, and last"
      );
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

  it("should write English for a start in a locale name nothing registered", () => {
    const start = (<yugaType.YugaClass<"recurrence">>yuga("2024-05-15").constructor).create(
      0,
      "UTC",
      "zz-unregistered"
    );

    expect(yuga.recurrence({ frequency: "weekly", start }).humanize()).toBe(
      "every week on Thursday"
    );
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

    expect(sunday.localeName).not.toBe("fr");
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
    expect(asValid(rule.with({ duration: "PT0S" })).contains(york("2024-01-08 15:00"))).toBe(false);
    expect(asValid(rule.with({ duration: "P2D" })).contains(york("2024-01-09 15:00"))).toBe(true);
  });

  it("should read the day of an all-day rule on a daylight saving change", () => {
    const rule = weekly({ allDay: true }, "2024-03-10 00:00");

    // NOTE: A day has no time zone, a date's clock says which it is in.
    expect(rule.contains("2024-03-09 23:59:59")).toBe(false);
    expect(rule.contains("2024-03-10 00:00")).toBe(true);
    expect(rule.contains("2024-03-10 23:59:59")).toBe(true);
    expect(rule.contains("2024-03-11 00:00")).toBe(false);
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
    expect(asValid(small.with({ exclude: [start.add(9, "d")] })).contains(start.add(9, "d"))).toBe(
      false
    );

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
        .contains(start.add(1e5, "s"))
    ).toBe(true);
  });

  it("should read a count past maximumOccurrences exactly and have no conflicts without recurrenceConflicts", () => {
    const start = york("2024-01-01 00:00");
    const rule = yuga.recurrence({ frequency: "secondly", count: 999999999 }, start);

    expect(rule.contains(start.add(199999, "s"))).toBe(true);
    expect(rule.contains(start.add(1e6, "s"))).toBe(true);
    expect("conflicts" in rule).toBe(false);
    expect("conflicts" in yuga.recurrence).toBe(false);
  });

  it("should leave out the excluded dates and add the dates", () => {
    const rule = yuga.recurrence(
      {
        frequency: "daily",
        count: 10,
        exclude: [york("2024-01-02 09:00")],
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
    expect(rule.contains(york("2024-01-05 09:00"), "fortnight" as never)).toBe(false);
    expect(rule.contains(york("2024-01-05 09:00"), "" as never)).toBe(false);
    expect(rule.contains(NaN, "day")).toBe(false);
    expect(rule.contains(8.64e15, "year")).toBe(false);
    expect(rule.contains(-8.64e15, "year")).toBe(false);
    expect(yuga.recurrence("garbage").contains(york("2024-01-05 09:00"), "day")).toBe(false);
    // NOTE: No unit is the exact match.
    expect(rule.contains(york("2024-01-05 09:00"), undefined)).toBe(true);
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
    expect(asValid(rule.with({ duration: null })).contains(york("2024-03-05 00:30"))).toBe(false);
    expect(asValid(rule.with({ duration: "PT0S" })).contains(york("2024-03-04 23:00"), "day")).toBe(
      true
    );
    expect(asValid(rule.with({ duration: "PT0S" })).contains(york("2024-03-05 00:30"))).toBe(false);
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
    const exclude = nightly({ exclude: [york("2024-03-05 23:00")] });

    expect(exclude.contains(york("2024-03-06 00:30"), "hour")).toBe(false);
    expect(exclude.contains(york("2024-03-06 00:30"))).toBe(false);
    expect(exclude.contains(york("2024-03-05 00:30"))).toBe(true);
    expect(exclude.contains(york("2024-03-07 00:30"), "hour")).toBe(true);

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
      // NOTE: Every minute, and for seconds each occurrence, the seconds on both sides of it and
      // every 61st second (a pass over every second costs seconds).
      const grid = Array.from({ length: Math.ceil((hi - lo) / 6e4) }, (_, n) => lo + n * 6e4);
      const probes =
        rule.frequency === "secondly"
          ? [
              ...new Set([
                ...wanted.flatMap((epoch) => [epoch - 1e3, epoch, epoch + 1e3]),
                ...Array.from({ length: Math.ceil((hi - lo) / 61e3) }, (_, n) => lo + n * 61e3),
              ]),
            ].filter((epoch) => epoch >= lo && epoch < hi)
          : grid;

      for (const epoch of probes) {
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
      { frequency: "daily", allDay: true, count: 6, exclude: ["2018-11-05"] },
      yuga.tz("2018-11-01", zone)
    );
    expect(rule.contains("2018-11-04T23:59:59.999")).toBe(true);
    expect(rule.contains("2018-11-05T00:00")).toBe(false);
    expect(rule.contains("2018-11-04")).toBe(true);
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
    expect(hourly.contains(new Date(Date.UTC(2024, 0, 1, 10)))).toBe(true);
    expect(hourly.contains(Date.UTC(2024, 0, 1, 10))).toBe(true);
    expect(hourly.contains("2024-01-01T10:00:00Z")).toBe(true);
    expect(hourly.contains("2024-01-01T23:00:00+13:00")).toBe(true);
    expect(hourly.contains("2024-01-01T09:59:59Z")).toBe(false);
    expect(hourly.contains(yuga.utc("2024-01-01T10:00:00"))).toBe(true);
    // NOTE: A day has no time zone: a date is the day its own clock shows, a `Date` or a number
    // that of the default zone, as text with a `Z` is.
    expect(mondays.contains(yuga.utc("2024-01-08T23:00:00"))).toBe(true);
    expect(mondays.contains(yuga.utc("2024-01-07T11:00:00"), "day")).toBe(false);
    expect(mondays.contains(new Date(2024, 0, 7, 12), "day")).toBe(false);
    expect(mondays.contains(new Date(2024, 0, 8, 12))).toBe(true);
    expect(mondays.contains("2024-01-08T11:00:00Z")).toBe(
      mondays.contains(Date.UTC(2024, 0, 8, 11))
    );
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
    [
      "date UNTIL, date-time DTSTART",
      `${start}\nRRULE:FREQ=DAILY;UNTIL=20240110`,
      true,
      true,
      true,
    ],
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
      true,
      true,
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
    const rule = yuga.recurrence(`${start}\nRRULE:FREQ=DAILY;UNTIL=2024011`, undefined, true);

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

  it("reads a date UNTIL with a date-time start argument as the end of the day, strictly too", () => {
    const text = "FREQ=DAILY;UNTIL=20240103";

    expect(yuga.recurrence(text, "2024-01-01 09:00").all()).toHaveLength(3);
    expect(yuga.recurrence(text, "2024-01-01 09:00", true).all()).toHaveLength(3);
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
  it("reads a date rule with no time zone, and the old TZID on a date only leniently", () => {
    const text = `${day}\nRRULE:FREQ=DAILY;COUNT=2\nX-YUGA-TZID:Asia/Tokyo`;
    const old = "DTSTART;VALUE=DATE;TZID=Asia/Tokyo:20240101\nRRULE:FREQ=DAILY;COUNT=2";

    for (const strict of [true, false]) {
      expect(String(yuga.recurrence(text, undefined, strict).all()[0])).toBe("2024-01-01");
    }

    expect(String(yuga.recurrence(old).all()[0])).toBe("2024-01-01");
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

    expect(String(yuga.recurrence(text).all()[0])).toBe("2024-01-01");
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
      expect(again.all(5).map(String)).toEqual(rule.all(5).map(String));
    }

    // NOTE: Also in the system time zone of the days read back (a day has no `Z`).
    for (const zone of ["UTC", "America/New_York", "Pacific/Chatham"]) {
      expect(
        yuga.tz
          .default(zone)
          .recurrence(`${day}\nRRULE:FREQ=DAILY;COUNT=3\nX-YUGA-TZID:UTC`, undefined, true)
          .all()
          .map((date) => inUtc(date).toISOString())
      ).toEqual([
        "2024-01-01T00:00:00.000Z",
        "2024-01-02T00:00:00.000Z",
        "2024-01-03T00:00:00.000Z",
      ]);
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
  list.map((date) => fmt(date, "YYYY-MM-DD"));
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

// NOTE: The name `Intl` gives a month code of a calendar, from a date of a year that has it.
const intlMonth = (calendar: string, locale: string, code: string, from = 5780) => {
  for (let year = from; year < 5900; year++) {
    const date = (() => {
      try {
        return Temporal.PlainDate.from(
          { year: calendar === "hebrew" ? year : year - 3760, monthCode: code, day: 1, calendar },
          { overflow: "reject" }
        );
      } catch {
        return undefined;
      }
    })();

    if (date) {
      const day = date.withCalendar("iso8601");

      return new Intl.DateTimeFormat(locale, { calendar, month: "long", timeZone: "UTC" })
        .formatToParts(Date.UTC(day.year, day.month - 1, day.day, 12))
        .filter((item) => item.type === "month")
        .map((item) => item.value)
        .join("");
    }
  }

  return "";
};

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
      .map((date) => calendar.fieldsOf({ year: date.year, month: date.month, day: date.day }))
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
    expect(asValid(rule.with({ interval: 2 })).options.byMonth).toEqual(rule.options.byMonth);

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
    const bare = typedFactory(core.with(recurrence));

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

  it("should name the months of a Hebrew rule in the calendar, leap or not", () => {
    const adarI = intlMonth("hebrew", "en", "M05L");

    expect(adarI).not.toBe("");
    expect(spoken("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L,6;BYMONTHDAY=1")).toContain(
      // NOTE: The rule starts in 5784, a leap year, where month 6 is Adar II.
      `in ${adarI} and ${intlMonth("hebrew", "en", "M06", 5784)}`
    );
    expect(spoken("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=1")).toContain(
      `every year in ${intlMonth("hebrew", "en", "M01")}`
    );
    expect(spoken("RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L,6;BYMONTHDAY=1")).not.toContain("5L");
  });

  it("should name the months of Islamic and Chinese rules, a leap month too", () => {
    expect(spoken("RSCALE=ISLAMIC-UMALQURA;FREQ=YEARLY;BYMONTH=9")).toContain(
      `in ${intlMonth("islamic-umalqura", "en", "M09")}`
    );

    const leap = intlMonth("chinese", "en", "M04L");

    expect(leap).not.toBe("");
    expect(spoken("RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=4L")).toContain(`in ${leap}`);
  });

  it("should name the months of a rule in another calendar in the rule's locale", () => {
    const rule = yuga.recurrence(`${rscaleStart}RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L,1`);

    expect(rule.locale("fr").humanize({ zone: false })).toContain(
      `${intlMonth("hebrew", "fr", "M01")} et ${intlMonth("hebrew", "fr", "M05L")}`
    );
    expect(rule.locale("he").humanize({ zone: false })).toContain(
      intlMonth("hebrew", "he", "M05L")
    );
  });

  it("should write the Gregorian months in the locale and a month no year has as its number", () => {
    expect(spoken("RSCALE=GREGORIAN;FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1")).toContain("March");
    expect(spoken("FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=1")).toContain("March");
    expect(rareRule("flat-rare-a", "2024-01-01").humanize()).toBe("every year in 12L");
  });

  it("should describe SKIP of a rule", () => {
    const text = (skip: string) => spoken(`RSCALE=HEBREW;FREQ=YEARLY;BYMONTH=5L;SKIP=${skip}`);

    expect(text("BACKWARD")).toBe(
      `every year in ${intlMonth("hebrew", "en", "M05L")} or the previous valid date if it doesn't exist at 9:00 AM UTC`
    );
    expect(text("FORWARD")).toContain("or the next valid date if it doesn't exist");
    expect(text("OMIT")).not.toContain("valid date");
    expect(spoken("RSCALE=HEBREW;FREQ=WEEKLY;SKIP=FORWARD")).not.toContain("valid date");

    const named = {
      ...yuga.en,
      name: "en-x-humanize-skip",
      recurrence: { skipBackward: "before" },
    };

    yuga.define({ locales: { [named.name]: <never>named } });
    expect(
      yuga
        .recurrence(`${rscaleStart}RSCALE=HEBREW;FREQ=MONTHLY;SKIP=BACKWARD`)
        .locale("en-x-humanize-skip")
        .humanize({ zone: false })
    ).toContain("before");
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
      expect(
        isoDays(asValid(yuga.recurrence(`${start}${rule}`).with({ interval: 1 })).all())
      ).toEqual(list);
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

  it("should give contains on RSCALE rules what all() gives", () => {
    const a = yuga.recurrence(`${start}RSCALE=HEBREW;FREQ=MONTHLY;BYMONTHDAY=1;SKIP=FORWARD`);
    const dates = a.between("2024-01-01", "2026-01-01");

    expect(dates.length).toBeGreaterThan(20);
    for (const date of dates.slice(0, 6)) expect(a.contains(date)).toBe(true);
    expect(a.contains("2024-04-10T09:00:00Z")).toBe(false);
    expect(a.contains("2024-04-10", "month")).toBe(true);
  });

  describe("a custom calendar through the public API", () => {
    it("should recur in it", () => {
      const list = customRule("FLAT-360", "FREQ=MONTHLY;COUNT=14").all();

      expect(list.length).toBe(14);
      // NOTE: Every 30 days from the start's day of the month.
      expect(new Set(list.slice(1).map((date, at) => date.diff(list[at], "day"))).size).toBe(1);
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

        expect(rule.all().map((date) => fmt(date, "YYYY-MM-DD"))).toEqual([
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
    expect(list.at(-1)!.year).toBeGreaterThan(3100);
    expect(rule.contains(list.at(-1))).toBe(true);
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

const readRule = (text: string, start?: core.Yuga) => {
  const rule = yuga.recurrence(text, start);

  return rule.isValid() ? rule.all().map((date) => fmt(date, "MM-DD HH:mm Z")) : null;
};
const withDuration = (duration: Record<string, number | string> | number[] | Date | boolean) =>
  yuga.recurrence(
    <core.RecurrenceOptions>{ frequency: "daily", count: 2, duration },
    yuga.utc("2024-01-01T09:00:00")
  );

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

describe("recurrence isolation between factories", () => {
  it("keeps what is added to the rules of one factory from another", () => {
    const first = typedFactory(core.with(recurrence));
    const second = typedFactory(core.with([recurrence, <never>undefined]));
    const withInterval = first.with(intervalAddon);

    expect("intervals" in withInterval.recurrence("FREQ=DAILY")).toBe(true);
    expect("intervals" in second.recurrence("FREQ=DAILY")).toBe(false);
    expect("intervals" in first.recurrence("FREQ=DAILY")).toBe(false);
    expect(second.isRecurrence(withInterval.recurrence("FREQ=DAILY"))).toBe(true);
  });
});

describe("recurrence with instances of another factory", () => {
  const first = typedFactory(core.with(recurrence));
  const second = typedFactory(core.with([recurrence, <never>undefined]));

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
});

describe("isRecurrence across factories", () => {
  it("should be true for a rule of any factory, false for anything else", () => {
    const other = typedFactory(core.with([recurrence, <never>undefined]));

    expect(other.isRecurrence(yuga.recurrence("FREQ=DAILY"))).toBe(true);
    expect(yuga.isRecurrence(other.recurrence("FREQ=DAILY"))).toBe(true);
    expect(other.isRecurrence(other.recurrence("FREQ=DAILY"))).toBe(true);
    expect(other.isRecurrence(other("2024-05-15"))).toBe(false);
    expect(other.isRecurrence({ $s: 1, $u: 1 })).toBe(false);
    expect(other.isRecurrence(null)).toBe(false);
  });
});

// NOTE: `contains` reads a rule by its `count`, not by the occurrences `all()` lists (at most
// `maximumOccurrences`): recurrence alone calculates the last one, without `recurrenceConflicts`.
const hooks = (<typeof yuga.recurrence & { $x: { cap: number } }>yuga.recurrence).$x;
const utcRule = (options: core.RecurrenceOptions, start: string) =>
  yuga.recurrence(options, yuga.tz(start, "UTC"));
const zoneRule = (zone: string, options: core.RecurrenceOptions, start: string) =>
  yuga.recurrence(options, yuga.tz(start, zone));
const countedDaily = (count: number) => utcRule({ frequency: "daily", count }, "2024-01-01 00:00");
const countedHourly = (count: number) =>
  utcRule({ frequency: "hourly", count }, "2024-01-01 00:00");

describe("contains on a counted rule without the conflicts addon", () => {
  afterEach(() => {
    hooks.cap = 1.5e6;
  });

  it("should find the occurrences of a count past the safety cap, whichever the frequency", () => {
    const daily = utcRule({ frequency: "daily", count: 250000 }, "2024-01-01 09:00");

    expect(daily.contains("2600-01-01 09:00")).toBe(true);
    expect(daily.contains("2708-06-23 09:00")).toBe(true);
    expect(daily.contains("2708-06-24 09:00")).toBe(false);
    expect(
      utcRule({ frequency: "daily", count: 999999999 }, "2024-01-01 09:00").contains(
        "2050-01-01 09:00"
      )
    ).toBe(true);
    expect(countedHourly(999999999).contains("2300-01-01 05:00")).toBe(true);
    expect(countedHourly(999999999).contains("2300-01-01 05:30")).toBe(false);
    expect(
      utcRule({ frequency: "minutely", count: 999999999 }, "2024-01-01 00:00").contains(
        "2300-01-01 05:07"
      )
    ).toBe(true);
    expect(
      utcRule({ frequency: "minutely", count: 999999999 }, "2024-01-01 00:00").contains(
        "2300-01-01 05:07:30"
      )
    ).toBe(false);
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

      // NOTE: Its last occurrence is past 9999: the rule ends there.
      expect(bounded.contains(probe)).toBe(true);
      expect(bounded.contains(last)).toBe(false);
      expect(bounded.contains(Date.UTC(9999, 11, 31))).toBe(true);
      expect(bounded.contains(Date.UTC(10000, 0, 1))).toBe(false);
    }

    // NOTE: An occurrence far past 2030 is one as well.
    expect(
      utcRule({ frequency: "daily", count: 999999999 }, "2024-01-01 00:00").contains(
        "2500-06-01T00:00:00Z"
      )
    ).toBe(true);
  }, 2000);

  it("should end a count whose last occurrence is past the range in 9999", () => {
    for (const rule of [
      countedDaily(99980278),
      countedDaily(99980279),
      countedHourly(2399526649),
      countedHourly(2399526650),
    ]) {
      expect(rule.contains(Date.UTC(9999, 11, 31, 0, 0))).toBe(true);
      expect(rule.contains(8.64e15)).toBe(false);
      expect(rule.contains(8639999913600000)).toBe(false);
    }

    for (const count of [99980278, 99980279]) {
      const rule = zoneRule("Pacific/Chatham", { frequency: "daily", count }, "2024-01-01 00:00");

      expect(rule.contains("2029-12-31T10:15:00Z")).toBe(true);
      expect(rule.contains(8639999954100000)).toBe(false);
    }
  }, 2000);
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
      expect(rule.contains(all.at(-1))).toBe(true);
      expect(rule.contains(all[120000])).toBe(true);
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

// cspell:disable
describe("humanize lists of Tibetan and Rwandan", () => {
  it.each(["bo", "rw"])(
    "should join the weekdays of %s with English's and as Node.js does",
    (tag) => {
      const rule = yuga.recurrence("DTSTART:20250106T093000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE");

      expect(rule.locale(tag).humanize({ zone: false })).toContain(
        new Intl.ListFormat("en").format([
          new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(
            Date.UTC(2025, 0, 6)
          ),
          new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(
            Date.UTC(2025, 0, 8)
          ),
        ])
      );
    }
  );
});

describe("humanize digits the same in every engine", () => {
  it.each([
    ["bn", "২ দিন · 9:30 AM EST · ≥ 6 জানুয়ারি, 2025 · ১২×"],
    ["mr", "२ दिवस · 9:30 AM EST · ≥ 6 जानेवारी, 2025 · १२×"],
    ["ur-IN", "۲ دن · 9:30 AM EST · ≥ 6 جنوری، 2025 · ۱۲×"],
  ])("should write the interval of %s in its own digits", async (name, expected) => {
    // NOTE: The word packs have CLDR's text where an engine's data differs (Apple's day periods,
    // older data's Bengali January).
    const own = await withWords(yuga, name);
    const rule = own.recurrence(
      "DTSTART;TZID=America/New_York:20250106T093000\nRRULE:FREQ=DAILY;INTERVAL=2;COUNT=12"
    );

    expect(rule.locale(name).humanize({ start: true })).toBe(expected);
  });
});

const packOf = async (tag: string) =>
  (
    await import.meta.glob<{ default: core.RecurrencePack }>("../../src/locale/recurrence/*.ts")[
      `../../src/locale/recurrence/${tag}.ts`
    ]!()
  ).default;

const wordFiles = import.meta.glob<{ default: core.WordsPack }>("../../src/locale/words/*.ts");

// NOTE: The factory with the word pack of a tag (the first of its chain that has one), CLDR's text
// where an engine's data differs: the packs of the other addons stay the engine's phrases.
const withWords = async <F extends { locale: (tag: string, packs: readonly core.Pack[]) => F }>(
  factory: F,
  tag: string
): Promise<F> => {
  const load = chainOf(tag)
    .map((name) => wordFiles[`../../src/locale/words/${name}.ts`])
    .find((found) => found !== undefined);

  return factory.locale(tag, load ? [(await load()).default] : []);
};

const weekdayIn = (tag: string, date: number) =>
  new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(
    Date.UTC(2025, 0, date)
  );
// NOTE: The factory the packs are registered in, and the one that reads the locales built from
// `Intl` (the registry is shared by every factory of a module).
const packed = typedFactory(core.with(recurrence));
const bare = packed;
type Fresh = typeof packed;

// NOTE: An all-day rule has no frequency below a day.
const dtstartFor = (rule: string) =>
  /FREQ=(HOUR|MINUTE|SECOND)LY/.test(rule)
    ? "DTSTART:20250106T000000Z"
    : "DTSTART;VALUE=DATE:20250106";

const readPackRule = (rule: string, tag: string, from: Fresh = packed) =>
  spaced(from.recurrence(rule).locale(tag).humanize({ zone: false }));

// NOTE: Plain `ar` is written in Latin digits, as CLDR 42+ (and the date text) does, in an engine with
// older data (Linux WebKit's Arabic-Indic) too. Bengali, Marathi and Urdu (India) are written in their
// own digits (CLDR's), Apple's data (Safari on macOS) has Latin ones.
const digitsOf: Record<string, string> = { ar: "latn", bn: "beng", mr: "deva", "ur-IN": "arabext" };
const numbers = (tag: string) => new Intl.NumberFormat(tag, { numberingSystem: digitsOf[tag] });

// NOTE: Before the tests that register packs (see `packed`).
describe("pairs of weekdays in locales whose engine data differs (#444)", () => {
  it.each([["th", "สัปดาห์ · วันจันทร์และวันพุธ · 09:30 · 10×"]])(
    "should write the weekdays of %s as %s",
    (tag, text) => {
      expect(
        yuga
          .recurrence("DTSTART:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=10")
          .locale(tag)
          .humanize({ zone: false, start: false })
      ).toBe(text);
    }
  );
});

describe("humanize in the language packs (#491)", () => {
  const rules = [
    "FREQ=DAILY",
    "FREQ=WEEKLY;BYDAY=MO,WE",
    "FREQ=MONTHLY;BYMONTHDAY=15",
    "FREQ=MONTHLY;BYDAY=2MO",
    "FREQ=MONTHLY;BYDAY=-1FR",
    "FREQ=YEARLY;BYMONTH=3",
    "FREQ=WEEKLY;INTERVAL=2",
    "FREQ=DAILY;COUNT=10",
    "FREQ=DAILY;UNTIL=20250228",
  ];
  // NOTE: The rule is read as English in `en`, built in, and the others register their pack.
  const expected: Record<string, string[]> = {
    en: [
      "every day",
      "every week on Monday and Wednesday",
      "every month on the 15th day of the month",
      "every month on the 2nd Monday",
      "every month on the last Friday",
      "every year in March",
      "every 2 weeks on Monday",
      "every day for 10 times",
      "every day until February 28, 2025",
    ],
    de: [
      "jeden Tag",
      "jede Woche am Montag und Mittwoch",
      "jeden Monat am 15. Tag des Monats",
      "jeden Monat am 2. Montag",
      "jeden Monat am letzten Freitag",
      "jedes Jahr im März",
      "alle 2 Wochen am Montag",
      "jeden Tag insgesamt 10 Mal",
      "jeden Tag bis zum 28. Februar 2025",
    ],
    fr: [
      "chaque jour",
      "chaque semaine le lundi et mercredi",
      "chaque mois le 15e jour du mois",
      "chaque mois le 2e lundi",
      "chaque mois le dernier vendredi",
      "chaque année en mars",
      "toutes les 2 semaines le lundi",
      "chaque jour 10 fois",
      "chaque jour jusqu’au 28 février 2025",
    ],
    es: [
      "cada día",
      "cada semana el lunes y miércoles",
      "cada mes el día 15 del mes",
      "cada mes el 2.º lunes",
      "cada mes el último viernes",
      "cada año en marzo",
      "cada 2 semanas el lunes",
      "cada día 10 veces",
      "cada día hasta el 28 de febrero de 2025",
    ],
    ru: [
      "каждый день",
      "каждую неделю по понедельникам и средам",
      "каждый месяц в 15-й день месяца",
      "каждый месяц по 2-м понедельникам",
      "каждый месяц по последним пятницам",
      "каждый год в марте",
      "каждые 2 недели по понедельникам",
      "каждый день всего 10 раз",
      "каждый день до 28 февраля 2025 г.",
    ],
    he: [
      "כל יום",
      "כל שבוע ביום שני ויום רביעי",
      "כל חודש ביום 15 בחודש",
      "כל חודש ביום שני ה-2",
      "כל חודש ביום שישי האחרון",
      "כל שנה במרץ",
      "כל שבועיים ביום שני",
      "כל יום 10 פעמים",
      "כל יום עד 28 בפברואר 2025",
    ],
    ar: [
      "كل يوم",
      "كل أسبوع يوم الاثنين والأربعاء",
      "كل شهر في اليوم 15 من الشهر",
      "كل شهر يوم الاثنين رقم 2",
      "كل شهر يوم الجمعة الأخيرة",
      "كل سنة في مارس",
      "كل أسبوعين يوم الاثنين",
      "كل يوم 10 مرات",
      "كل يوم حتى 28 فبراير 2025",
    ],
    ja: [
      "毎日",
      "毎週 月曜日、水曜日",
      "毎月 15日",
      "毎月 第2月曜日",
      "毎月 最終金曜日",
      "毎年 3月",
      "2週間ごと 月曜日",
      "毎日 10回",
      "毎日 2025年2月28日まで",
    ],
    zh: [
      "每天",
      "每周 星期一和星期三",
      "每个月 第15天",
      "每个月 第2个星期一",
      "每个月 最后一个星期五",
      "每年 三月",
      "每2周 星期一",
      "每天 共10次",
      "每天 直到2025年2月28日",
    ],
    hi: [
      "हर दिन",
      "हर हफ़्ते सोमवार और बुधवार को",
      "हर महीने 15वें दिन",
      "हर महीने 2रे सोमवार को",
      "हर महीने अंतिम शुक्रवार को",
      "हर साल मार्च में",
      "हर 2 हफ़्ते सोमवार को",
      "हर दिन 10 बार",
      "हर दिन 28 फ़रवरी 2025 तक",
    ],
    pl: [
      "codziennie",
      "co tydzień w poniedziałek i w środę",
      "co miesiąc w 15. dzień miesiąca",
      "co miesiąc w 2. poniedziałek",
      "co miesiąc w ostatni piątek",
      "co rok w marcu",
      "co 2 tygodnie w poniedziałek",
      "codziennie łącznie 10 razy",
      "codziennie do 28 lutego 2025",
    ],
  };

  const textsOf = (tag: string, from: Fresh = packed) =>
    rules.map((rule) =>
      from
        .recurrence(`${dtstartFor(rule)}\nRRULE:${rule}`)
        .locale(tag)
        .humanize({ zone: false })
    );
  // NOTE: CLDR's coverage levels, every language of "modern" but English (built in).
  const tags =
    "af ak am ar as az be bg bn bs ca chr cs cv cy da de dsb el es et eu fa fi fil fr ga gd gl gu ha he hi hi-Latn hr hsb hu hy id ig is it ja jv ka kk kk-Arab km kn ko kok ky lo lt lv mk ml mn mr ms my ne nl nn no or pa pcm pl ps pt qu ro ru sd si sk sl so sq sr sr-Latn sv sw ta te th tk tr uk ur uz vi yo yue yue-Hans zh zh-Hant zu".split(
      " "
    );
  const required = [
    "every weekday on in monthDay yearDay weekNumber position skipBackward skipForward",
    "at atMinute atSecond from until count nth last toLast weekStart extraDates excludeDates movedDates and",
  ].flatMap((line) => line.split(" "));

  describe("without a pack", () => {
    const rule = "DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=3";
    // NOTE: Every modern CLDR locale but English, with the ones of other scripts and `no` (Bokmal).
    const named = [...tags, "pt-br", "es-mx", "fr-ca", "de-at", "ar-sa", "zh-tw"];

    // NOTE: The registry of locales is shared by every factory of the module: the tests that
    // register packs are cleaned up after them (the registry's own, a factory's view can't delete).
    beforeAll(() => {
      for (const tag of tags) delete registry[tag.toLowerCase()];
    });

    afterAll(() => {
      for (const tag of named) delete registry[tag.toLowerCase()];
    });

    // NOTE: CLDR's pairs of Malayalam, Tajik and Yoruba aren't the older engines' (`Intl.ListFormat`).
    for (const tag of named.filter((name) => !/^(ml|tg|yo)\b/.test(name))) {
      it(`should describe a rule in ${tag} with what Intl gives and no English word`, () => {
        // NOTE: A browser without the locale's data (a headless Chromium) writes English.
        if (!Intl.DateTimeFormat.supportedLocalesOf(tag).length) return;

        const text = bare.recurrence(rule).locale(tag).humanize({ zone: false });
        const list = new Intl.ListFormat(tag).format([weekdayIn(tag, 6), weekdayIn(tag, 8)]);
        const count = `${numbers(tag).format(3)}×`;

        expect(text).not.toBe("");
        expect(text).not.toMatch(/\b(every|until|times|weekday)\b|[{}]/i);
        // NOTE: The unit of the interval (a count of weeks) is the first part, the weekdays the second
        // (a list of `Intl`), the count the last.
        const parts = text.split(" · ");

        expect(parts).toHaveLength(3);
        expect(spaced(parts[1]!)).toBe(spaced(list));
        expect(parts[2]).toBe(count);
        expect(parts[0]).toMatch(/\p{Nd}|\p{L}/u);
      });
    }

    // NOTE: `Intl` has no unit words for these scripts (CLDR's root "w", "min", "d" in every engine),
    // the words of their language are written.
    for (const tag of ["az-Cyrl", "pa-Arab"]) {
      for (const [frequency, unit] of Object.entries({
        YEARLY: "year",
        MONTHLY: "month",
        WEEKLY: "week",
        DAILY: "day",
        HOURLY: "hour",
        MINUTELY: "minute",
        SECONDLY: "second",
      })) {
        it(`should write the words of a unit in ${tag} for FREQ=${frequency}, not CLDR's symbols`, () => {
          const first = readPackRule(
            `${dtstartFor(`FREQ=${frequency}`)}\nRRULE:FREQ=${frequency};INTERVAL=2`,
            tag,
            bare
          ).split(" · ")[0]!;
          const word = new Intl.NumberFormat(tag.split("-")[0], {
            style: "unit",
            unit,
            unitDisplay: "long",
          })
            .formatToParts(2)
            .find(({ type }) => type === "unit")!.value;

          expect(first).toContain(word);
        });
      }
    }

    // NOTE: A browser without the locale's data (a headless Chromium) writes English.
    for (const tag of ["ar", "he", "fa"]) {
      it.skipIf(!Intl.DateTimeFormat.supportedLocalesOf(tag).length)(
        `should write a position from the end in ${tag} as Intl writes the number, with its sign mark`,
        () => {
          const text = bare
            .recurrence("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-2")
            .locale(tag)
            .humanize({ zone: false });

          // NOTE: WebKit isolates the element of a list, the text is the same without it.
          expect(text.split(" · ")[1]!.replace(/[\u2068\u2069]/g, "")).toBe(
            numbers(tag).format(-2)
          );
        }
      );
    }

    it.skipIf(!Intl.DateTimeFormat.supportedLocalesOf("he").length)(
      "should space Hebrew's conjunction that ends with a hyphen from a negative number",
      () => {
        const negative = new Intl.NumberFormat("he").format(-3);
        const [first, and, last] = new Intl.ListFormat("he")
          .formatToParts(["1", negative])
          .map(({ value }) => value.replace(/[\u2068\u2069]/g, ""));
        const text = bare
          .recurrence("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1,-3")
          .locale("he")
          .humanize({ zone: false });

        // NOTE: Intl's own "ו-" and the number with its mark, a space between them.
        expect(and).toMatch(/-$/);
        expect(text.split(" · ")[1]!.replace(/[\u2068\u2069]/g, "")).toBe(`${first}${and} ${last}`);
        expect(text).not.toContain("--");
      }
    );

    for (const tag of ["ko", "vi", "ja"]) {
      it(`should write the start of a rule in ${tag} the way Intl writes a long date`, () => {
        const text = bare
          .recurrence("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=MONTHLY;BYMONTHDAY=1")
          .locale(tag)
          .humanize({ zone: false, start: true });
        // NOTE: Apple's data (Safari on macOS) has "ngày" before Vietnamese's day, CLDR's has none.
        const date = new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone: "UTC" })
          .format(Date.UTC(2025, 0, 6))
          .replace(/^ngày /, "");

        expect(text).toContain(date);
      });
    }

    it("should give the pack of a language to a tag of the factory locale makes", async () => {
      expect(readPackRule(rule, "fr-CA")).toContain(" · ");

      const own = packed.locale("fr-CA", [await packOf("fr")]);
      const read = (tag: string) => readPackRule(rule, tag, own);

      expect(read("fr-CA")).toBe("toutes les 2 semaines le lundi et mercredi 3 fois");
      expect(read("fr")).toBe(read("fr-CA"));
      // NOTE: The packs belong to the factory, the plain one still writes the engine's text.
      expect(readPackRule(rule, "fr-CA")).toContain(" · ");
    });

    it("should give the pack of Traditional Chinese to a tag of Taiwan", async () => {
      const own = packed.locale("zh-TW", [await packOf("zh-Hant")]);
      const read = (tag: string) => readPackRule(rule, tag, own);

      expect(read("zh-TW")).not.toContain(" · ");
      expect(read("zh-TW")).toBe(read("zh-Hant"));
    });

    it("should change only the locale of a pack that is loaded", async () => {
      const own = packed;
      const read = (tag: string) => readPackRule(rule, tag, own);
      const before = { de: read("de"), es: read("es"), en: read("en") };

      own.define({ locales: { fr: <never>await packOf("fr") } });

      try {
        expect(read("fr")).toBe("toutes les 2 semaines le lundi et mercredi 3 fois");
        expect(read("fr")).not.toContain(" · ");
        expect({ de: read("de"), es: read("es"), en: read("en") }).toEqual(before);
        expect(before.de).toContain(" · ");
        expect(before.en).toBe("every 2 weeks on Monday and Wednesday for 3 times");
      } finally {
        delete registry["fr"];
      }
    });
  });

  afterAll(() => {
    for (const tag of tags) delete registry[tag.toLowerCase()];
  });

  it("should keep English's words as they were, built in", () => {
    expect(textsOf("en")).toEqual(expected["en"]);
  });

  for (const tag of Object.keys(expected).filter((key) => key !== "en")) {
    it(`should write the fixed rules in ${tag}`, async () => {
      packed.define({ locales: { [tag]: <never>await packOf(tag) } });
      // NOTE: With the word pack too, CLDR's dates (Arabic's has no comma after the month).
      expect(textsOf(tag, await withWords(packed, tag))).toEqual(expected[tag]);
    });
  }

  // NOTE: The plural category "one" of Russian, Ukrainian, Lithuanian and others is for 21, 31 and 101
  // too, a phrase of 1 ("every week") must not be written for them.
  describe("an interval of 21, 31 or 101", () => {
    const tagsOf = "be bs dsb fil gd hr hsb is lt lv mk ru sl sr sr-Latn uk".split(" ");
    const frequencies = ["YEARLY", "MONTHLY", "WEEKLY", "DAILY", "HOURLY", "MINUTELY", "SECONDLY"];
    const cases = tagsOf.flatMap((tag) =>
      frequencies.flatMap((frequency) =>
        [21, 31, 101].map((interval) => ({ tag, frequency, interval }))
      )
    );

    it.each(cases)(
      "should write the count of $interval in $tag for FREQ=$frequency",
      async ({ tag, frequency, interval }) => {
        packed.define({ locales: { [tag]: <never>await packOf(tag) } });

        const text = readPackRule(
          `${dtstartFor(`FREQ=${frequency}`)}\nRRULE:FREQ=${frequency};INTERVAL=${interval}`,
          tag
        );

        expect(text).toContain(String(interval));
        expect(text).toMatch(/\p{L}/u);
      }
    );

    // NOTE: Icelandic is the genitive singular after 21, 31 and 101 ("á 21 árs fresti") and the genitive
    // plural after 11 and the other numbers ("á 11 ára fresti").
    const icelandic = [
      ["YEARLY", 21, "á 21 árs fresti"],
      ["YEARLY", 101, "á 101 árs fresti"],
      ["YEARLY", 11, "á 11 ára fresti"],
      ["YEARLY", 2, "á 2 ára fresti"],
      ["MONTHLY", 31, "á 31 mánaðar fresti"],
      ["MONTHLY", 12, "á 12 mánaða fresti"],
      ["WEEKLY", 21, "á 21 viku fresti á mánudegi"],
      ["WEEKLY", 3, "á 3 vikna fresti á mánudegi"],
      ["DAILY", 21, "á 21 dags fresti"],
      ["DAILY", 2, "á 2 daga fresti"],
      ["HOURLY", 31, "á 31 klukkustundar fresti"],
      ["HOURLY", 5, "á 5 klukkustunda fresti"],
      ["MINUTELY", 101, "á 101 mínútu fresti"],
      ["MINUTELY", 11, "á 11 mínútna fresti"],
      ["SECONDLY", 21, "á 21 sekúndu fresti"],
      ["SECONDLY", 4, "á 4 sekúndna fresti"],
    ] as const;

    // NOTE: Some engines (headless Chromium) have no Icelandic data, and the pack is then not registered.
    it.skipIf(!Intl.DateTimeFormat.supportedLocalesOf("is").length).each(icelandic)(
      "should write FREQ=%s;INTERVAL=%i in is as %s",
      async (frequency, interval, phrase) => {
        packed.define({ locales: { is: <never>await packOf("is") } });

        const text = readPackRule(
          `${dtstartFor(`FREQ=${frequency}`)}\nRRULE:FREQ=${frequency};INTERVAL=${interval}`,
          "is"
        );

        expect(text).toBe(phrase);
      }
    );

    it("should still write the phrase of a single unit for an interval of 1", async () => {
      packed.define({ locales: { ru: <never>await packOf("ru") } });
      expect(readPackRule("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=WEEKLY", "ru")).toBe(
        "каждую неделю по понедельникам"
      );
      expect(readPackRule("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=WEEKLY;INTERVAL=21", "ru")).toBe(
        "интервал — 21 неделя по понедельникам"
      );
      expect(readPackRule("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=DAILY;INTERVAL=21", "ru")).toBe(
        "каждый 21 день"
      );
      expect(readPackRule("DTSTART;VALUE=DATE:20250106\nRRULE:FREQ=DAILY;INTERVAL=22", "ru")).toBe(
        "каждые 22 дня"
      );
    });
  });

  // NOTE: Spanish "a la 1:00" and "a las 2:00", the same in Catalan, Galician, Portuguese ("à 1:00",
  // "às 2:00") and Italian ("all'1:00", "alle 2:00").
  describe("the word before a time", () => {
    const hours = [
      ["es", 1, /(^| )a la 1:00$/],
      ["es", 2, /(^| )a las 2:00$/],
      ["es", 13, /(^| )a las 13:00$/],
      ["ca", 1, /(^| )a la 1:00$/],
      ["ca", 2, /(^| )a les 2:00$/],
      ["pt", 1, /(^| )à 0?1:00$/],
      ["pt", 2, /(^| )às 0?2:00$/],
      ["pt", 12, /(^| )às 12:00$/],
      ["it", 1, /(^| )all'0?1:00$/],
      ["it", 2, /(^| )alle 0?2:00$/],
      ["it", 11, /(^| )alle 11:00$/],
      ["fr", 1, /(^| )à 0?1:00$/],
      ["fr", 2, /(^| )à 0?2:00$/],
      ["ro", 1, /(^| )la 0?1:00$/],
      ["ro", 2, /(^| )la 0?2:00$/],
    ] as const;

    it.each(hours)("should write the time at %s %i:00 with its own word", async (tag, hour, re) => {
      packed.define({ locales: { [tag]: <never>await packOf(tag) } });

      const text = readPackRule(
        `DTSTART;TZID=UTC:20250106T${String(hour).padStart(2, "0")}0000\nRRULE:FREQ=DAILY`,
        tag
      );

      expect(text).toMatch(re);
    });

    it("should take the word of the first of several times", async () => {
      packed.define({ locales: { es: <never>await packOf("es") } });
      expect(
        readPackRule("DTSTART;TZID=UTC:20250106T010000\nRRULE:FREQ=DAILY;BYHOUR=1,2", "es")
      ).toMatch(/ a la 1:00 y 2:00$/);
      expect(
        readPackRule("DTSTART;TZID=UTC:20250106T010000\nRRULE:FREQ=DAILY;BYHOUR=2,13", "es")
      ).toMatch(/ a las 2:00 y 13:00$/);
    });

    it("should write no word before a time without a pack", () => {
      const text = readPackRule(
        "DTSTART;TZID=UTC:20250106T010000\nRRULE:FREQ=DAILY",
        "es-mx",
        bare
      );

      expect(text).toMatch(/ · 1:00/);
      expect(text).not.toMatch(/(^| )(a|la|las) /);
    });
  });

  it("should have a pack for every modern CLDR language but English, by canonical tag", () => {
    expect(tags).toHaveLength(99);
    for (const tag of tags) expect(new Intl.Locale(tag).baseName).toBe(tag);
  });

  for (const tag of tags) {
    it(`should load the ${tag} pack, with every phrase and no English`, async () => {
      // NOTE: A browser without the locale's data (a headless Chromium) writes English.
      if (!Intl.DateTimeFormat.supportedLocalesOf(tag).length) return;

      const pack = await packOf(tag);

      for (const key of required) expect(pack.recurrence, `${tag}.${key}`).toHaveProperty(key);

      packed.define({ locales: { [tag]: <never>pack } });

      const text = [
        ...textsOf(tag),
        yuga
          .recurrence(
            "DTSTART;TZID=UTC:20250106T093000\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-2,-3;COUNT=2"
          )
          .locale(tag)
          .humanize({ zone: false, start: true }),
      ].join(" ");

      expect(text).not.toMatch(
        /\b(every|until|times?|weekday|starting|excluding|instance|last)\b/i
      );
    });
  }
});
// cspell:enable

// cspell:disable
// cspell:enable

// NOTE: A rule in a calendar with a leap month every 300 years: the caps stop its search.
const calendarRule = (caps: Partial<core.RecurrenceOptions> = {}) =>
  yuga.recurrence(
    {
      frequency: "yearly",
      calendar: "flat-rare-a",
      byMonth: { month: 12, leap: true },
      ...caps,
    },
    "2024-01-01T08:00Z"
  );

describe("next, previous and between with `decided` say whether a search was cut (#516)", () => {
  const live = [
    "DTSTART:20240101T080000Z",
    "RRULE:FREQ=SECONDLY;INTERVAL=86399;BYHOUR=9;BYMINUTE=0;BYSECOND=0",
  ].join("\n");
  it("should decide a rule that has ended", () => {
    const ended = yuga.recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=DAILY;COUNT=1");

    expect(ended.next("2024-06-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(ended.previous("2023-06-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(ended.between("2024-06-01", "2024-07-01", undefined, { decided: true })).toEqual({
      dates: [],
      decided: true,
    });
  });

  it("should not decide a search that stopped at maximumIterations, and decide one that found a date", () => {
    const early = calendarRule({ maximumIterations: 5 }).next("2024-06-01", undefined, {
      decided: true,
    });
    const late = calendarRule().next("2024-06-01", undefined, { decided: true });

    expect(early).toEqual({ date: null, decided: false });
    expect(late.date).not.toBeNull();
    expect(late.decided).toBe(true);
    expect(calendarRule({ maximumIterations: 5 }).next("2024-06-01")).toBe(null);
  });

  it("should not decide a rule on the Gregorian calendar that stopped at a cap it was given", () => {
    const rule = yuga.recurrence(live);

    expect(
      asValid(rule.with({ maximumIterations: 1, maximumCandidates: 1 })).next(
        "2024-06-01",
        undefined,
        {
          decided: true,
        }
      )
    ).toEqual({ date: null, decided: false });
    expect(rule.next("2024-06-01", undefined, { decided: true })).toEqual({
      date: yuga.utc("2250-09-12T09:00:00Z"),
      decided: true,
    });
  });

  it("should not decide a list cut at maximumOccurrences", () => {
    const minutely = yuga.recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=MINUTELY");
    const year = minutely.between("2024-01-01T08:00Z", "2025-01-01T08:00Z", undefined, {
      decided: true,
    });

    expect(year.dates).toHaveLength(100000);
    expect(year.decided).toBe(false);
    expect(minutely.between("2024-01-01T08:00Z", "2025-01-01T08:00Z")).toHaveLength(100000);
  });

  it("should decide a list that ends exactly at maximumOccurrences", () => {
    const capped = yuga
      .recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=MINUTELY")
      .with({ maximumOccurrences: 60 });
    const exact = asValid(capped).between("2024-01-01T08:00Z", "2024-01-01T08:59Z", true, {
      decided: true,
    });
    const more = asValid(capped).between("2024-01-01T08:00Z", "2024-01-01T09:00Z", true, {
      decided: true,
    });

    expect(exact.dates).toHaveLength(60);
    expect(exact.decided).toBe(true);
    expect(more.dates).toHaveLength(60);
    expect(more.decided).toBe(false);
  });

  it("should not decide a search that stopped at a lowered maximumIterations", () => {
    const rule = calendarRule({ maximumIterations: 5 });

    expect(rule.next("2024-06-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: false,
    });
    expect(rule.between("2024-06-01", "2024-07-01", undefined, { decided: true })).toEqual({
      dates: [],
      decided: false,
    });
  });

  it("should not decide a search that stopped at a lowered maximumCandidates", () => {
    const rule = calendarRule({ maximumCandidates: 3 });

    expect(rule.next("2024-06-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: false,
    });
    expect(rule.next("2024-06-01")).toBe(null);
  });

  it("should not decide a previous that stopped at a cap", () => {
    const rule = calendarRule({ maximumIterations: 3, maximumCandidates: 3 });

    expect(rule.previous("2900-01-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: false,
    });
    expect(rule.previous("2900-01-01")).toBe(null);
  });

  it("should decide a previous that found an occurrence or reached the start", () => {
    const rule = yuga.recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=DAILY");

    expect(
      rule.previous("2024-01-05T08:00Z", undefined, { decided: true }).date?.toISOString()
    ).toBe("2024-01-04T08:00:00.000Z");
    expect(rule.previous("2024-01-05T08:00Z", undefined, { decided: true }).decided).toBe(true);
    expect(rule.previous("2023-01-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
  });

  it("should decide a count past maximumOccurrences by its last occurrence", () => {
    const rule = yuga.recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=DAILY;COUNT=10");
    const capped = rule.with({ maximumOccurrences: 3 });
    const last = Date.UTC(2024, 0, 10, 8);

    expect(asValid(capped).next("2024-01-03T08:00Z", undefined, { decided: true })).toEqual({
      date: yuga.utc("2024-01-04T08:00"),
      decided: true,
    });
    expect(asValid(capped).next("2024-01-10T08:00Z", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(asValid(capped).previous("2024-02-10T08:00Z", undefined, { decided: true })).toEqual({
      date: yuga.utc(last),
      decided: true,
    });
  });

  it("should decide an invalid date and an invalid rule", () => {
    const rule = yuga.recurrence(live);
    const invalid = yuga.recurrence("not a rule");

    expect(rule.next("nope", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(rule.previous("nope", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(rule.between("nope", "2024-01-01", undefined, { decided: true })).toEqual({
      dates: [],
      decided: true,
    });
    expect(invalid.next("2024-01-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(invalid.between("2024-01-01", "2024-02-01", undefined, { decided: true })).toEqual({
      dates: [],
      decided: true,
    });
  });

  it("should decide an invalid end of a range on a rule with a low cap", () => {
    const rule = yuga.recurrence(
      { frequency: "hourly", byDay: ["sunday"], maximumIterations: 3, maximumCandidates: 3 },
      "2024-01-01T08:00Z"
    );

    expect(rule.between("2024-01-01", "nope", undefined, { decided: true })).toEqual({
      dates: [],
      decided: true,
    });
  });

  it("should clear a cut search for the next one", () => {
    const rule = calendarRule({ maximumIterations: 5 });

    expect(rule.next("2024-06-01", undefined, { decided: true }).decided).toBe(false);
    expect(rule.next("nope", undefined, { decided: true }).decided).toBe(true);
  });

  it("should cut a between of a count past maximumOccurrences, whose dates it counts", () => {
    const rule = yuga
      .recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=DAILY;COUNT=10")
      .with({ maximumOccurrences: 3 });

    expect(
      asValid(rule).between("2024-01-01T00:00Z", "2024-02-01T00:00Z", undefined, { decided: true })
    ).toMatchObject({
      decided: false,
    });
    expect(
      asValid(rule).between("2024-01-08T00:00Z", "2024-02-01T00:00Z", undefined, { decided: true })
    ).toMatchObject({
      dates: [
        yuga.utc("2024-01-08T08:00"),
        yuga.utc("2024-01-09T08:00"),
        yuga.utc("2024-01-10T08:00"),
      ],
      decided: true,
    });
  });

  it("should decide a rule no day matches", () => {
    const never = yuga.recurrence(
      "DTSTART:20240101T080000Z\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30"
    );

    expect(never.next("2024-01-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
    expect(never.previous("2030-01-01", undefined, { decided: true })).toEqual({
      date: null,
      decided: true,
    });
  });

  it("should count an occurrence at the date itself only when inclusive", () => {
    const rule = yuga.recurrence("DTSTART:20240101T080000Z\nRRULE:FREQ=DAILY");
    const at = "2024-01-03T08:00Z";

    expect(rule.next(at, undefined, { decided: true }).date?.toISOString()).toBe(
      "2024-01-04T08:00:00.000Z"
    );
    expect(rule.next(at, true, { decided: true }).date?.toISOString()).toBe(
      "2024-01-03T08:00:00.000Z"
    );
    expect(rule.previous(at, undefined, { decided: true }).date?.toISOString()).toBe(
      "2024-01-02T08:00:00.000Z"
    );
    expect(rule.previous(at, true, { decided: true }).date?.toISOString()).toBe(
      "2024-01-03T08:00:00.000Z"
    );
    expect(rule.between(at, "2024-01-05T08:00Z", undefined, { decided: true }).dates).toHaveLength(
      1
    );
    expect(rule.between(at, "2024-01-05T08:00Z", true, { decided: true }).dates).toHaveLength(3);
  });
});

const stamp = (epoch: number) => new Date(epoch).toISOString().replace(/[-:]|\.000/g, "");
const textRule = (text: string, start = "20240101T080000Z") =>
  yuga.recurrence(`DTSTART:${start}\nRRULE:${text}`);
const isFridayThe31st = (date: Date) =>
  date.getUTCMonth() === 9 && date.getUTCDate() === 31 && date.getUTCDay() === 5;
const isMondayFebruary29 = (date: Date) =>
  date.getUTCMonth() === 1 && date.getUTCDate() === 29 && date.getUTCDay() === 1;

describe("searches calculate far occurrences instead of stopping at a cap (#520)", () => {
  const day = 864e5;
  const decide = { decided: true } as const;
  // NOTE: The oracle: the dates of February 29 (or the like) found by walking the calendar's days.
  const firstDay = (from: number, matches: (date: Date) => boolean): string => {
    for (let at = from; ; at += day) {
      if (matches(new Date(at))) return new Date(at).toISOString();
    }
  };

  it("should find the SECONDLY occurrence 82,800 periods away, calculated by the modular equation", () => {
    const start = Date.UTC(2024, 0, 1, 8);
    // NOTE: 08:00 minus one second a period is 09:00 after 82,800 periods (mod 86,400).
    const expected = new Date(start + 86399 * 82800 * 1e3).toISOString();
    const live = textRule("FREQ=SECONDLY;INTERVAL=86399;BYHOUR=9;BYMINUTE=0;BYSECOND=0");
    const found = live.next("2024-06-01", false, decide);

    expect(found.date?.toISOString()).toBe(expected);
    expect(found.decided).toBe(true);
    expect(live.previous("2300-01-01", false, decide).date?.toISOString()).toBe(expected);
    expect(live.between("2024-06-01", "2250-09-13", false, decide)).toEqual({
      dates: [found.date],
      decided: true,
    });
    expect(live.between("2024-06-01", "2250-09-11", false, decide)).toEqual({
      dates: [],
      decided: true,
    });
  });

  it("should end a rule no period of its interval can match, decided", () => {
    const never = textRule("FREQ=DAILY;INTERVAL=7;BYDAY=TU", "20240101T080000Z");

    expect(never.next("2024-06-01", false, decide)).toEqual({
      date: null,
      decided: true,
    });
    expect(never.previous("2030-06-01", false, decide)).toEqual({
      date: null,
      decided: true,
    });
    expect(never.between("2024-01-01", "2090-01-01", false, decide)).toEqual({
      dates: [],
      decided: true,
    });
  });

  it("should end a secondly rule whose steps never reach its time of day", () => {
    const never = textRule("FREQ=SECONDLY;INTERVAL=86400;BYHOUR=9");

    expect(never.next("2024-06-01", false, decide)).toEqual({
      date: null,
      decided: true,
    });
  });

  it("should find February 29 on a Monday, and the sparse monthly rule", () => {
    const leapMonday = textRule("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO");
    const fifth = textRule("FREQ=MONTHLY;BYMONTHDAY=31;BYDAY=FR;BYMONTH=10");

    expect(leapMonday.next("2024-03-01", false, decide)).toEqual({
      date: yuga.utc(firstDay(Date.UTC(2024, 2, 1, 8), isMondayFebruary29)),
      decided: true,
    });
    expect(leapMonday.previous("2400-03-01", false, decide).date?.toISOString()).toBe(
      new Date(
        (() => {
          let last = 0;

          for (let year = 2024; year < 2400; year += 4) {
            const date = new Date(Date.UTC(year, 1, 29));

            if (date.getUTCMonth() === 1 && date.getUTCDay() === 1) last = Date.UTC(year, 1, 29, 8);
          }

          return last;
        })()
      ).toISOString()
    );
    expect(fifth.next("2024-11-01", false, decide).date?.toISOString()).toBe(
      firstDay(Date.UTC(2024, 10, 1, 8), isFridayThe31st)
    );
  });

  it("should cut a range at the caps given, and at maximumOccurrences", () => {
    const rule = textRule("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29;BYDAY=MO");
    const sparse = rule.with({ maximumIterations: 1, maximumCandidates: 1 });

    expect(asValid(sparse).between("2024-01-01", "2300-01-01", false, decide).decided).toBe(false);

    const found = rule.between("2024-01-01", "2300-01-01", false, decide);

    expect(found.dates.map((date) => date.toISOString().slice(0, 10))).toEqual(
      Array.from({ length: 276 / 4 }, (_, at) => 2024 + at * 4)
        .filter((year) => {
          const date = new Date(Date.UTC(year, 1, 29));

          return date.getUTCMonth() === 1 && date.getUTCDay() === 1;
        })
        .map((year) => `${year}-02-29`)
    );
    expect(found.decided).toBe(true);
    expect(
      asValid(rule.with({ maximumOccurrences: 2 })).between(
        "2024-01-01",
        "2300-01-01",
        false,
        decide
      )
    ).toMatchObject({ decided: false });
  });

  it("should decide a COUNT of a million days, far past maximumOccurrences", () => {
    const counted = textRule("FREQ=DAILY;COUNT=1000000");
    const last = Date.UTC(2024, 0, 1, 8) + 999999 * day;

    expect(counted.next("2024-06-01", false, decide).decided).toBe(true);
    expect(counted.next("2400-01-01T00:00Z", false, decide)).toEqual({
      date: yuga.utc("2400-01-01T08:00"),
      decided: true,
    });
    expect(counted.next(Date.UTC(2400, 0, 1, 8), false, decide).date?.$e).toBe(
      Date.UTC(2400, 0, 2, 8)
    );
    expect(counted.next(last - day, false, decide).date?.$e).toBe(last);
    expect(counted.next(last, false, decide)).toEqual({ date: null, decided: true });
    expect(counted.next("9000-01-01", false, decide)).toEqual({ date: null, decided: true });
    expect(counted.previous("9000-01-01", false, decide).date?.$e).toBe(last);
    expect(counted.previous(last, false, decide).date?.$e).toBe(last - day);
    expect(counted.previous(last, true, decide).date?.$e).toBe(last);
    expect(counted.previous(Date.UTC(2400, 0, 1, 8), false, decide).date?.$e).toBe(
      Date.UTC(2399, 11, 31, 8)
    );
  });

  it("should count whole cycles of a COUNT, with its dates and exclude", () => {
    // NOTE: Every second Monday at 08:00 from 2024-01-01 (a Monday), 150,000 of them.
    const counted = yuga.recurrence(
      "DTSTART:20240101T080000Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;COUNT=150000\n" +
        "RDATE:20240102T080000Z,99990101T000000Z\nEXDATE:20240115T080000Z"
    );
    const last = Date.UTC(2024, 0, 1, 8) + 149999 * 14 * day;

    expect(counted.next("2024-01-01T08:00Z", false, decide).date?.$e).toBe(Date.UTC(2024, 0, 2, 8));
    expect(counted.next("2024-01-02T08:00Z", false, decide).date?.$e).toBe(
      Date.UTC(2024, 0, 29, 8)
    );
    expect(counted.previous(last + day, false, decide).date?.$e).toBe(last);
    expect(counted.next(last, false, decide).date?.$e).toBe(Date.UTC(9999, 0, 1));
    const range = counted.between(last - 14 * day, "9999-06-01", true, decide);

    expect(range.dates.map((date) => date.$e)).toEqual([
      last - 14 * day,
      last,
      Date.UTC(9999, 0, 1),
    ]);
    expect(range.decided).toBe(true);
  });

  it("should stop a search in another calendar at the caps", () => {
    const chinese = yuga.recurrence(
      {
        frequency: "yearly",
        calendar: "flat-rare-a",
        byMonth: { month: 12, leap: true },
        maximumIterations: 20,
      },
      "2024-01-01T08:00Z"
    );

    expect(chinese.next("2024-06-01", false, decide)).toEqual({
      date: null,
      decided: false,
    });
    expect(chinese.previous("2900-06-01", false, decide)).toEqual({
      date: null,
      decided: false,
    });
  });

  test.prop(
    [
      fc.constantFrom("hourly", "minutely", "secondly"),
      fc.integer({ min: 1, max: 61 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 23 }), { maxLength: 3 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 59 }), { maxLength: 3 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 59 }), { maxLength: 3 }),
      fc.integer({ min: 0, max: 5e5 }),
    ],
    { numRuns: 150 }
  )(
    "should find the same first period as stepping through them one by one",
    (frequency, interval, hours, minutes, seconds, shift) => {
      const unit = { hourly: 3600, minutely: 60, secondly: 1 }[frequency];
      const start = Date.UTC(2024, 0, 1, 8);
      const options = {
        frequency,
        interval,
        // NOTE: A part the frequency fixes can't be a filter (RFC 5545), and an empty list is none.
        ...(hours.length ? { byHour: hours } : {}),
        ...(frequency !== "hourly" && minutes.length ? { byMinute: minutes } : {}),
        ...(frequency === "secondly" && seconds.length ? { bySecond: seconds } : {}),
      } as core.RecurrenceOptions;
      const from = start + shift * 1e3;
      const found = yuga.recurrence(options, yuga.utc(start)).next(from, false, decide);
      // NOTE: The oracle steps each period from the first at or after `from`, for as many as the times
      // of day repeat in (86,400 seconds), and a day of them on top.
      let expected: number | null = null;

      const first = Math.max(0, Math.floor((from - start) / (interval * unit * 1e3)));

      for (let at = first; at <= first + 86400 && expected === null; at++) {
        const time = start + at * interval * unit * 1e3;
        // NOTE: The parts of the UTC time by arithmetic: millions of `Date`s take seconds under the
        // pinned now's clock (the nightly run's).
        const timePart = (length: number, count: number): number =>
          Math.floor(time / length) % count;

        if (
          time > from &&
          (!options.byHour || (<number[]>options.byHour).includes(timePart(36e5, 24))) &&
          (frequency === "hourly" ||
            !options.byMinute ||
            (<number[]>options.byMinute).includes(timePart(6e4, 60))) &&
          (frequency !== "secondly" ||
            !options.bySecond ||
            (<number[]>options.bySecond).includes(timePart(1e3, 60)))
        )
          expected = time;
      }

      expect(found.date?.valueOf() ?? null).toBe(expected);
      expect(found.decided).toBe(true);
    }
  );

  test.prop(
    [
      fc.integer({ min: 1, max: 40 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 1, max: 31 }), { maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 1, max: 12 }), { maxLength: 2 }),
      fc.integer({ min: 0, max: 4e4 }),
    ],
    { numRuns: 100 }
  )(
    "should find the same day as stepping through every period of a daily rule",
    (interval, weekdays, monthDays, months, shift) => {
      const start = Date.UTC(2024, 0, 1, 8);
      const from = start + shift * day;
      const options = {
        frequency: "daily",
        interval,
        ...(weekdays.length ? { byDay: weekdays.map((at) => weekdayNames[at]!) } : {}),
        ...(monthDays.length ? { byMonthDay: monthDays } : {}),
        ...(months.length ? { byMonth: months } : {}),
      } as core.RecurrenceOptions;
      const found = yuga.recurrence(options, yuga.utc(start)).next(from, false, decide);
      let expected: number | null = null;

      // NOTE: The oracle steps every period of the 400 years (146,097 days) and one more.
      for (let at = 0; at <= 146097 + 1 && expected === null; at++) {
        const time = start + at * interval * day;
        const date = new Date(time);

        if (
          time > from &&
          (!weekdays.length || weekdays.includes(date.getUTCDay())) &&
          (!monthDays.length || monthDays.includes(date.getUTCDate())) &&
          (!months.length || months.includes(date.getUTCMonth() + 1))
        )
          expected = time;
      }

      expect(found.date?.valueOf() ?? null).toBe(expected);
      expect(found.decided).toBe(true);
    }
  );

  it("should default the caps to the guard on the Gregorian calendar and to 10,000 in another", () => {
    const calendar = calendarRule().options;
    const gregorian = textRule("FREQ=DAILY").options;

    expect([calendar.maximumIterations, calendar.maximumCandidates]).toEqual([1e4, 1e6]);
    expect([gregorian.maximumIterations, gregorian.maximumCandidates]).toEqual([2e5, 2e6]);
    expect(calendarRule({ maximumIterations: 1e9 }).options.maximumIterations).toBe(2e5);
    expect(
      asValid(textRule("FREQ=DAILY").with({ maximumCandidates: 1e9 })).options.maximumCandidates
    ).toBe(2e6);
  });

  it("should decide that a time of day no step lands on never occurs, in any direction", () => {
    for (const text of [
      "FREQ=SECONDLY;INTERVAL=1200;BYHOUR=2;BYMINUTE=30;BYSECOND=1",
      "FREQ=SECONDLY;INTERVAL=2;BYHOUR=2;BYMINUTE=30;BYSECOND=1",
      "FREQ=MINUTELY;INTERVAL=7;BYDAY=FR;BYMONTHDAY=13;BYHOUR=2;BYMINUTE=30",
      "FREQ=SECONDLY;INTERVAL=7;BYDAY=SA;BYMONTHDAY=15,31;BYHOUR=2;BYMINUTE=30;BYSECOND=59",
      "FREQ=SECONDLY;INTERVAL=86399;BYMONTH=2;BYMONTHDAY=29;BYHOUR=9;BYMINUTE=0;BYSECOND=0",
    ]) {
      const rule = textRule(text);
      const nothing = { date: null, decided: true };

      expect(rule.next("2024-06-01", false, decide)).toEqual(nothing);
      expect(rule.previous("2900-06-01", false, decide)).toEqual(nothing);
      expect(rule.between("2024-01-01", "2900-01-01", false, decide)).toEqual({
        dates: [],
        decided: true,
      });
    }
  });

  it("should keep the start of a rule no time of day lands on, as its only occurrence", () => {
    const rule = yuga.recurrence(
      {
        frequency: "secondly",
        interval: 2,
        byHour: 2,
        byMinute: 30,
        bySecond: 1,
        includeStart: true,
      },
      yuga.utc("2024-01-01T08:00:00")
    );
    const start = Date.UTC(2024, 0, 1, 8);

    const last = rule.previous("2900-01-01", false, decide);

    expect(last.date?.$e).toBe(start);
    expect(last.decided).toBe(true);
    expect(rule.previous(start, false, decide)).toEqual({ date: null, decided: true });
  });

  it("should go back to a rare day without trying each time of day on every day between", () => {
    const rule = yuga.recurrence(
      {
        frequency: "secondly",
        byHour: Array.from({ length: 12 }, (_, at) => at),
        byMonth: 2,
        byMonthDay: 29,
        byDay: "monday",
      },
      yuga.utc("2024-03-01T00:00:00")
    );

    expect(rule.previous("2400-01-01", false, decide)).toEqual({
      date: yuga.utc("2388-02-29T11:59:59"),
      decided: true,
    });
  });

  it("should not go back to a day before the start of a rule", () => {
    const rule = yuga.recurrence(
      { frequency: "hourly", byHour: 2, byMonth: 2, byMonthDay: 29, byDay: "monday" },
      yuga.utc("2024-03-01T00:00:00")
    );

    // NOTE: The last such day, 2016-02-29, is before the start; the next is 2044-02-29.
    expect(rule.previous("2040-01-01", false, decide)).toEqual({ date: null, decided: true });
    expect(rule.next("2040-01-01", false, decide).date?.$e).toBe(Date.UTC(2044, 1, 29, 2));
  });

  it("should find the first occurrences of a COUNT past maximumOccurrences without calculating its last", () => {
    const rule = textRule(
      "FREQ=SECONDLY;INTERVAL=86399;BYSECOND=18,20,25,30,39,47,48;COUNT=100001",
      "20240101T000000Z"
    );

    // NOTE: 86,399 seconds a period: 00:00:18 on the second day after the start, ...
    expect(rule.next("2024-01-01", false, decide).date?.$e).toBe(Date.UTC(2024, 0, 12, 23, 59, 48));
  });

  it("should read many occurrences of a sparse rule with many times of day and a step of an hour", () => {
    const rule = yuga.recurrence(
      "DTSTART:19700702T140319Z\nRRULE:FREQ=SECONDLY;INTERVAL=4179;BYHOUR=3,6,9,13;BYDAY=FR"
    );
    const found = rule.between("1970-01-01", "2040-01-01", false, decide);

    expect(found.decided).toBe(true);
    expect(found.dates.length).toBe(12485);
    expect(new Date(found.dates[0]!.$e).getUTCDay()).toBe(5);
  });

  it("should end a secondly rule at once whose BYSETPOS is past the one moment of a period", () => {
    const rule = textRule("FREQ=SECONDLY;BYSECOND=5;BYSETPOS=2");
    const nothing = { date: null, decided: true };

    expect(rule.next("2024-08-23T04:18:00Z", false, decide)).toEqual(nothing);
    expect(rule.previous("2400-02-21T06:25:00Z", false, decide)).toEqual(nothing);
    // NOTE: A minutely rule has a set of its seconds: the second is the 20th second of each minute.
    const minutely = textRule("FREQ=MINUTELY;BYSECOND=10,20;BYSETPOS=2");

    expect(minutely.next("2024-08-23T04:18:00Z", false, decide).date?.$e).toBe(
      Date.UTC(2024, 7, 23, 4, 18, 20)
    );
  });

  it("should find the day and the time together on a long joint cycle", () => {
    const rule = textRule(
      "FREQ=SECONDLY;INTERVAL=61;BYDAY=SA,SU;BYMONTHDAY=15,31;BYSETPOS=1;BYHOUR=2;BYMINUTE=30;BYSECOND=59,30"
    );
    const found = rule.next("2024-06-01", false, decide);
    const epoch = found.date!.$e;
    const date = new Date(epoch);

    expect(found.decided).toBe(true);
    expect(epoch).toBeGreaterThan(Date.UTC(2024, 5, 1));
    expect([6, 0]).toContain(date.getUTCDay());
    expect([15, 31]).toContain(date.getUTCDate());
    expect((epoch / 1e3 - Date.UTC(2024, 0, 1, 8) / 1e3) % 61).toBe(0);
    expect(rule.previous(epoch + 1, false, decide).date?.$e).toBe(epoch);
  });

  test.prop(
    [
      fc.constantFrom("hourly", "minutely", "secondly"),
      fc.integer({ min: 300, max: 100000 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 1, max: 31 }), { maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 23 }), { minLength: 1, maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 59 }), { maxLength: 2 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 59 }), { maxLength: 2 }),
    ],
    { numRuns: 120 }
  )(
    "should find the same period as stepping through a year, with day and time parts together",
    (frequency, step, weekdays, monthDays, hours, minutes, seconds) => {
      const unit = { hourly: 3600, minutely: 60, secondly: 1 }[frequency];
      const interval = Math.ceil(step / unit);
      const start = Date.UTC(2024, 0, 1, 8);
      const options = {
        frequency,
        interval,
        byHour: hours,
        ...(weekdays.length ? { byDay: weekdays.map((at) => weekdayNames[at]!) } : {}),
        ...(monthDays.length ? { byMonthDay: monthDays } : {}),
        ...(frequency !== "hourly" && minutes.length ? { byMinute: minutes } : {}),
        ...(frequency === "secondly" && seconds.length ? { bySecond: seconds } : {}),
      } as core.RecurrenceOptions;
      const rule = yuga.recurrence(options, yuga.utc(start));
      const found = rule.next(start, false, decide);
      const stop = start + 366 * day;
      let expected: number | null = null;

      for (let time = start + interval * unit * 1e3; time < stop && expected === null;) {
        const date = new Date(time);

        if (
          hours.includes(date.getUTCHours()) &&
          (!weekdays.length || weekdays.includes(date.getUTCDay())) &&
          (!monthDays.length || monthDays.includes(date.getUTCDate())) &&
          (frequency === "hourly" || !minutes.length || minutes.includes(date.getUTCMinutes())) &&
          (frequency !== "secondly" || !seconds.length || seconds.includes(date.getUTCSeconds()))
        )
          expected = time;
        time += interval * unit * 1e3;
      }

      expect(found.decided).toBe(true);
      // NOTE: Nothing in the year is an occurrence later than it, or none at all.
      if (expected === null) expect(found.date === null || found.date.$e >= stop).toBe(true);
      else expect(found.date?.$e).toBe(expected);
      expect(rule.previous(found.date?.$e ?? stop, false, decide).decided).toBe(true);
    }
  );

  test.prop(
    [
      fc.constantFrom("DAILY", "WEEKLY"),
      fc.integer({ min: 1, max: 5 }),
      fc.integer({ min: 5, max: 60 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 90 }), { maxLength: 3 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 90 }), { maxLength: 3 }),
      fc.integer({ min: 0, max: 400 }),
    ],
    { numRuns: 150 }
  )(
    "should find a COUNT past maximumOccurrences as its own list does, with dates and exclude",
    (frequency, interval, count, dateDays, exceptDays, from) => {
      const step = interval * (frequency === "DAILY" ? 1 : 7) * day;
      const start = Date.UTC(2024, 0, 1, 8);
      const text =
        `DTSTART:20240101T080000Z\nRRULE:FREQ=${frequency};INTERVAL=${interval};COUNT=${count}\n` +
        (dateDays.length
          ? `RDATE:${dateDays.map((at) => stamp(start + at * day + 36e5)).join()}\n`
          : "") +
        (exceptDays.length
          ? `EXDATE:${exceptDays.map((at) => stamp(start + at * step)).join()}\n`
          : "");
      // NOTE: The oracle: the dates of the rule by arithmetic, those excluded out, those added in.
      const expected = [
        ...Array.from({ length: count }, (_, at) => start + at * step).filter(
          (epoch) => !exceptDays.some((at) => start + at * step === epoch)
        ),
        ...dateDays.map((at) => start + at * day + 36e5),
      ].toSorted((a, b) => a - b);
      const capped = yuga.recurrence(text.trim()).with({ maximumOccurrences: 3 });
      const query = start + from * day;
      const after = expected.find((epoch) => epoch > query) ?? null;
      const before = expected.findLast((epoch) => epoch < query) ?? null;

      expect(asValid(capped).next(query, false, decide)).toMatchObject({ decided: true });
      expect(asValid(capped).next(query)?.$e ?? null).toBe(after);
      expect(asValid(capped).previous(query)?.$e ?? null).toBe(before);
      expect(asValid(capped).previous(query, false, decide).decided).toBe(true);
    }
  );
});

describe("Far from the start", () => {
  it("should find the occurrence next to a date 100 years after the start of a weekly rule", () => {
    const rule = yuga.recurrence(
      "DTSTART;TZID=America/New_York:20240101T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR"
    );
    const date = new Date("2124-01-01T00:00:00Z");

    expect(rule.next(date)?.format("YYYY-MM-DD HH:mm Z")).toBe("2124-01-03 09:00 -05:00");
    expect(rule.previous(date)?.format("YYYY-MM-DD HH:mm Z")).toBe("2123-12-31 09:00 -05:00");
  });
});

describe("A COUNT rule ends in 9999 (#567)", () => {
  const rules = {
    yearly: "FREQ=YEARLY;COUNT=200000",
    monthly: "FREQ=MONTHLY;INTERVAL=12;COUNT=200000",
    weekly: "FREQ=WEEKLY;INTERVAL=3;COUNT=200000",
  };

  for (const [name, rrule] of Object.entries(rules)) {
    it(`should agree on the end of ${name}`, () => {
      const rule = yuga.recurrence(`DTSTART:20000101T000000Z\nRRULE:${rrule}`);
      const last = rule.previous(yuga("+200000-01-01T00:00:00Z"))!;

      expect(last.format("YYYY")).toBe("9999");
      expect(rule.next(last)).toBeNull();
      expect(rule.contains(yuga("+010010-01-01T00:00:00Z"))).toBe(false);
      expect(rule.contains(last)).toBe(true);
      expect(rule.between(last, yuga("+200000-01-01T00:00:00Z"), true)).toHaveLength(1);
      expect(rule.count).toBeGreaterThan(0);
      expect(rule.all().at(-1)?.$e).toBeLessThanOrEqual(253402300799999);
    });
  }
});

describe("a pack's parent in an older ICU", () => {
  it("should write a rule's days as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = typedFactory(olderCore.with(olderRecurrence)).locale("es-BZ", [
        parentPack("ja-JP", "es-BZ"),
      ]);
      const rule = factory.recurrence(
        { frequency: "weekly", byDay: ["monday", "wednesday"], count: 3 },
        factory.utc("2024-03-04")
      );

      expect(rule.humanize()).toContain("月曜日、水曜日");
    });
  });
});

const tokyo = () =>
  yuga.recurrence("DTSTART;TZID=Asia/Tokyo:20240101T090000\nRRULE:FREQ=DAILY;COUNT=8");
const at = (day: number) => epochIn(`2024-01-0${day}T09:00:00`, "Asia/Tokyo");
const time = (date: core.Yuga | null) => date && Number(date);

// The same moment, 09:00 of 3 January in Tokyo, written every way, and a second before it.
const third = at(3);

describe("Dates given to a query, in the rule's time zone", () => {
  // 09:00 in Tokyo, on a computer in Paris: a string read in the wrong one is 8 hours off.
  beforeEach(() => stubSystemZone("Europe/Paris"));

  const forms: [string, () => core.Parsable, () => core.Parsable][] = [
    ["a string without an offset", () => "2024-01-03T09:00:00", () => "2024-01-03T08:59:59"],
    [
      "a string with an offset",
      () => "2024-01-03T01:00:00+01:00",
      () => "2024-01-03T08:59:59+09:00",
    ],
    ["an instance", () => yuga.tz(third, "Europe/Paris"), () => yuga.tz(third - 1000, "UTC")],
    ["a Date", () => new Date(third), () => new Date(third - 1000)],
    ["a number", () => third, () => third - 1000],
  ];

  it.each(forms)("should read %s", (_, exact, before) => {
    const rule = tokyo();

    expect(rule.contains(exact())).toBe(true);
    expect(rule.contains(before())).toBe(false);
    expect(time(rule.next(before()))).toBe(at(3));
    expect(time(rule.next(exact()))).toBe(at(4));
    expect(time(rule.next(exact(), true))).toBe(at(3));
    expect(time(rule.previous(exact()))).toBe(at(2));
    expect(time(rule.previous(exact(), true))).toBe(at(3));
    expect(epochList(rule.between(exact(), at(5)))).toEqual([at(4)]);
    expect(epochList(rule.between(at(1), before(), true))).toEqual([at(1), at(2)]);
    expect(epochList([...rule.iterate(before())].slice(0, 2))).toEqual([at(3), at(4)]);
  });

  it("should give occurrences in the rule's zone, whatever the date's", () => {
    const next = tokyo().next(yuga.tz("2024-01-03 00:00", "America/New_York"))!;

    expect(next.format("YYYY-MM-DD HH:mm Z")).toBe("2024-01-04 09:00 +09:00");
  });

  it("should read a date without a time as its midnight in the rule's zone", () => {
    const rule = tokyo();
    const midnight = epochIn("2024-01-03T00:00:00", "Asia/Tokyo");

    expect(time(rule.next("2024-01-03"))).toBe(at(3));
    expect(time(rule.previous("2024-01-03"))).toBe(at(2));
    expect(epochList(rule.between("2024-01-03", "2024-01-04"))).toEqual([at(3)]);
    expect(rule.contains("2024-01-03")).toBe(false);
    expect(rule.contains("2024-01-03", "day")).toBe(true);
    expect(rule.contains(midnight)).toBe(false);
  });

  it("should read the range of an all-day rule's queries as days", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", count: 5, allDay: true },
      yuga.tz("2024-01-01", "Asia/Tokyo")
    );

    expect(String(rule.next("2024-01-03"))).toBe("2024-01-04");
    expect(String(rule.previous("2024-01-03"))).toBe("2024-01-02");
    expect(rule.between("2024-01-03", "2024-01-04", true).map(String)).toEqual([
      "2024-01-03",
      "2024-01-04",
    ]);
    expect(String([...rule.iterate("2024-01-03")][0])).toBe("2024-01-03");
    expect(rule.contains("2024-01-03 23:59")).toBe(true);
  });

  it("should read a time in a gap or a fold of the rule's zone as Temporal does", () => {
    const rule = yuga.recurrence(
      { frequency: "minutely", interval: 30 },
      yuga.tz("2024-03-01 00:00", "America/New_York")
    );
    // 02:30 is skipped on 10 March, 01:30 happens twice on 3 November: Temporal's `compatible`
    // moves the first forward and takes the earlier of the second.
    for (const text of ["2024-03-10T02:30:00", "2024-11-03T01:30:00"]) {
      const moment = epochIn(text, "America/New_York");

      expect(time(rule.next(text, true))).toBe(time(rule.next(moment, true)));
      expect(time(rule.next(text, true))).toBe(moment);
      expect(time(rule.previous(text, true))).toBe(moment);
      expect(epochList(rule.between(text, text, true))).toEqual([moment]);
      expect(time(rule.iterate(text).next().value!)).toBe(moment);
      expect(rule.contains(text)).toBe(true);
    }
  });

  it("should read the range of intervals in the rule's zone", () => {
    const rule = yuga
      .with(intervalAddon)
      .recurrence(
        { frequency: "daily", count: 8, duration: "PT1H" },
        yuga.tz("2024-01-01 09:00", "Asia/Tokyo")
      );
    const starts = (from: string, to: string) =>
      rule.intervals(from, to).map(({ start }) => Number(start));

    expect(starts("2024-01-03 09:30", "2024-01-05 09:00")).toEqual([at(3), at(4)]);
    expect(starts("2024-01-03 10:00", "2024-01-04 09:00:01")).toEqual([at(4)]);
  });

  it("should read an added date and the start of a text with its own zone in that zone", () => {
    const rule = yuga.recurrence(
      { frequency: "yearly", count: 1, dates: ["2024-02-03 09:00"] },
      yuga.tz("2024-01-01 09:00", "Asia/Tokyo")
    );

    expect(time(rule.next("2024-02-03 08:00"))).toBe(epochIn("2024-02-03T09:00:00", "Asia/Tokyo"));
    expect(time(rule.previous("2024-02-03 10:00"))).toBe(
      epochIn("2024-02-03T09:00:00", "Asia/Tokyo")
    );
  });
});

// NOTE: Node only, `vi.resetModules` loads no second copy in browser mode.
describe.runIf(isNode)("rules of another copy of yugajs", () => {
  const here = typedFactory(core.with(recurrence));
  let there: typeof here;

  beforeAll(async () => {
    vi.resetModules();
    const [{ yuga: otherCore }, { recurrence: otherRecurrence }] = await Promise.all([
      import("@/index.js"),
      import("@/addons/recurrence/index.js"),
    ]);

    there = typedFactory(otherCore.with(otherRecurrence));
    vi.resetModules();
  });

  it("should recognize a rule of another copy, not a lookalike or a hostile object", () => {
    const options = <const>{ frequency: "daily", start: "2024-01-01T00:00Z", count: 2 };
    const revoked = Proxy.revocable({}, {});

    revoked.revoke();

    expect(here.isRecurrence(there.recurrence(options))).toBe(true);

    for (const value of [{ options }, Object.create(null), revoked.proxy, null])
      expect(here.isRecurrence(value)).toBe(false);
  });
});

const dailyFrom2024 = (count: number) =>
  yuga.recurrence({ frequency: "daily", count }, "2024-01-01");

describe("frozen and compared rules", () => {
  it("should query a frozen rule", () => {
    expect(Object.freeze(dailyFrom2024(3)).all()).toHaveLength(3);
    expect(
      Object.freeze(dailyFrom2024(200_000)).between("2024-01-01", "2024-01-03")
    ).not.toHaveLength(0);
  });

  it("should keep equal rules equal whichever was queried", () => {
    const queried = dailyFrom2024(3);
    const fresh = dailyFrom2024(3);

    expect(queried.all()).toHaveLength(3);
    // NOTE: The properties, as `isDeepStrictEqual` compares them: a rule is iterable, so
    // `toStrictEqual` would compare its occurrences.
    expect({ ...queried }).toStrictEqual({ ...fresh });
    expect({ ...queried }).not.toStrictEqual({ ...dailyFrom2024(4) });
  });
});

describe("a duration option of another realm", () => {
  it("should be read", () => {
    // NOTE: The prototype of a plain object of another realm is that realm's `Object.prototype`.
    const duration = Object.assign(Object.create(Object.create(null)), { hours: 1 });

    expect(yuga.recurrence({ frequency: "daily", count: 2, duration }, "2024-01-01").all()).toEqual(
      yuga.recurrence({ frequency: "daily", count: 2, duration: { hours: 1 } }, "2024-01-01").all()
    );
    expect(
      yuga.recurrence({ frequency: "daily", count: 2, duration }, "2024-01-01").all()
    ).toHaveLength(2);
  });
});

const lasting = (duration: object) =>
  yuga.recurrence({ frequency: "daily", start: "2024-01-01", duration });

describe("a duration part that is undefined", () => {
  it("should count as absent", () => {
    expect(lasting({ h: 1, m: undefined }).duration()!.asMinutes()).toBe(60);
  });

  it("should leave an object of only undefined parts invalid, the same as an empty one", () => {
    expect(lasting({ h: undefined }).isValid()).toBe(false);
    expect(lasting({}).isValid()).toBe(false);
  });
});

const localesOf = (dates: readonly { localeName: string | null }[]): (string | null)[] =>
  dates.map((date) => date.localeName);

describe("the locale of a rule's dates (#723)", () => {
  const plain = typedFactory(core.with(recurrence, localesAddon, formatAddon));
  const french = plain("2024-05-15").locale("fr");
  it("should be the chosen locale of the factory, whatever date it is given", () => {
    const hebrew = plain.locale("he");
    const rule = hebrew.recurrence({
      frequency: "daily",
      count: 2,
      start: french,
      until: null,
      dates: [french.add(9, "day")],
      exclude: [french.add(1, "day")],
    });

    expect(localesOf(<core.Yuga[]>asValid(rule).all())).toEqual(["he", "he"]);
    expect(asValid(rule).all()[0]!.format("MMMM")).toBe("מאי");
    expect(asValid(rule).localeName).toBe("he");
    expect(localesOf(<core.Yuga[]>asValid(asValid(rule).with({ start: french })).all())).toEqual([
      "he",
      "he",
    ]);
    expect(asValid(rule).humanize()).toBe(
      asValid(hebrew.recurrence({ ...asValid(rule).options })).humanize()
    );
  });

  it("should keep the locale chosen for the rule itself", () => {
    const rule = plain.locale("he").recurrence({ frequency: "daily", count: 1, start: french });

    expect(asValid(asValid(rule).locale("de").with({ count: 2 })).localeName).toBe("de");
  });

  it("should be the start's for a factory whose locale was never chosen", () => {
    const rule = plain.recurrence({ frequency: "daily", count: 2, start: french });

    expect(localesOf(rule.all())).toEqual(["fr", "fr"]);
  });
});

// NOTE: An event of iCalendar text, its lines and the components around it.
const vevent = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\n");
const vcalendar = (...parts: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...parts, "END:VCALENDAR"].join("\r\n");
const startsOf = (text: string) => {
  const rule = yuga.recurrence(text);

  return rule.isValid() ? iso(rule.all()) : null;
};

// NOTE: 09:00 UTC of days of May 2024, as `iso` writes them.
const mayTimes = (...days: number[]) => days.map((day) => `2024-05-${day}T09:00:00+00:00`);
// NOTE: `text` repeated to `length` characters.
const fill = (text: string, length = 1e6) => text.repeat(Math.ceil(length / text.length));
// NOTE: An iCalendar date-time, minutes after 2024.
const minuteStamp = (minute: number) =>
  asValid(asValid(yuga.utc("2024-01-01").add(minute, "minute"))).format("YYYYMMDD[T]HHmmss[Z]");

// NOTE: Hostile texts of `size` characters, some after an ordinary event.
const series =
  "BEGIN:VEVENT\nUID:a\nDTSTART:20240515T090000Z\nRRULE:FREQ=DAILY;COUNT=4\nEND:VEVENT";
const change =
  "BEGIN:VEVENT\nUID:a\nRECURRENCE-ID:20240516T090000Z\nDTSTART:20240517T090000Z\nEND:VEVENT";
const hostile = (size: number) => [
  fill("BEGIN:X\n", size),
  fill("BEGIN:VEVENT\nEND:VEVENT\n", size),
  fill("A:\n ", size),
  fill("A".repeat(100), size),
  `${series}\nX-A;${fill(";TZID=+00", size)}`,
  `${series}\nSUMMARY:${fill(":;=\u2028", size)}`,
  `${series}\nDTEND;${fill('TZID="', size)}:1`,
  `${series}\nDTEND:${fill(" ", size)}x`,
  `${series}\n${fill("RECURRENCE-ID:1\n", size)}`,
  fill(`${change}\n`, size),
  `DTSTART:20240515T090000Z\nRRULE:FREQ=DAILY;COUNT=4;${fill("BYDAY=MO,", size)}`,
];
const london = (day: number) => `TZID=Europe/London:202403${day}T100000`;
const googleEvent = (...lines: string[]) =>
  vevent(
    ...lines,
    "DTSTAMP:20240301T120000Z",
    "UID:4k2j9example@google.com",
    "CREATED:20240227T090000Z",
    "LAST-MODIFIED:20240301T110000Z",
    "SEQUENCE:0",
    "SUMMARY:Team sync",
    "TRANSP:OPAQUE",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:This is an event reminder",
    "TRIGGER:-P0DT0H10M0S",
    "END:VALARM"
  );

describe("reading an iCalendar event", () => {
  const start = "DTSTART:20240515T090000Z";
  const daily = "RRULE:FREQ=DAILY;COUNT=4";
  const master = vevent("UID:a", start, daily, "DURATION:PT1H");
  const changed = (id: number, ...lines: string[]) =>
    vevent("UID:a", `RECURRENCE-ID:202405${id}T090000Z`, ...lines);
  const moved = (id: number, to: number, ...lines: string[]) =>
    changed(id, `DTSTART:202405${to}T090000Z`, ...lines);
  const cancelled = (id: number, ...lines: string[]) => changed(id, "STATUS:CANCELLED", ...lines);
  const orders = <T>(list: T[]): T[][] =>
    list.length < 2
      ? [list]
      : list.flatMap((item, index) =>
          orders(list.toSpliced(index, 1)).map((rest) => [item].concat(rest))
        );

  it("reads an event with or without its components, its other properties left out", () => {
    const lines = [
      "UID:a@example.com",
      "DTSTAMP:20240101T000000Z",
      "SUMMARY:Standup: daily\u2028notes",
      'ORGANIZER;CN="Dana: Lee;;":mailto:dana@example.com',
      "X-SOMETHING;A=1:2",
      start,
      daily,
      "DTEND:20240515T093000Z",
    ];

    for (const text of [
      lines.join("\n"),
      vevent(...lines),
      vcalendar("PRODID:-//x", vevent(...lines)),
      vevent(...lines)
        .replaceAll("\n", "\r\n")
        .toLowerCase(),
    ]) {
      expect(startsOf(text)).toEqual(mayTimes(15, 16, 17, 18));
      expect(yuga.recurrence(text).options.duration).toBe("PT30M");
    }

    expect(
      startsOf(vevent("SUMM", " ARY:folded", "DTSTART:2024", "\t0515T090000Z", daily))
    ).toEqual(mayTimes(15, 16, 17, 18));
  });

  it("leaves out other components, with their lines", () => {
    const reminder = "BEGIN:VALARM\nBEGIN:X-A\nDURATION:PT9H\nRRULE:x\nEND:X-A\nEND:VALARM";
    const zone =
      "BEGIN:VTIMEZONE\nTZID:Europe/Paris\nBEGIN:STANDARD\nDTSTART:19701025T030000\nRRULE:FREQ=YEARLY;BYMONTH=10\nEND:STANDARD\nEND:VTIMEZONE";
    const todo = "BEGIN:VTODO\nRRULE:FREQ=WEEKLY\nEND:VTODO";
    const event = vevent(start, daily, reminder, todo);

    for (const text of [event, vcalendar(zone, todo, event), `${todo}\n${event}\n${zone}`]) {
      expect(startsOf(text)).toEqual(mayTimes(15, 16, 17, 18));
      expect(yuga.recurrence(text).options.duration).toBeNull();
    }

    // NOTE: Without an event, only an alarm is left out.
    expect(startsOf(`${start}\n${daily}\n${todo}`)).toBeNull();
    expect(startsOf(`${start}\n${daily}\n${zone}`)).toBeNull();
    expect(startsOf(`${start}\n${daily}\n${reminder}`)).toEqual(mayTimes(15, 16, 17, 18));
  });

  it("takes the length from DTEND, the exact time, or whole days for dates", () => {
    const length = (...lines: string[]) =>
      yuga.recurrence(vevent("RRULE:FREQ=DAILY;COUNT=2", ...lines)).options.duration;

    expect(length(start, "DTEND:20240517T100000Z")).toBe("PT49H");
    expect(length(start, "DTEND:20240515T090000Z")).toBe("PT0S");
    expect(
      length("DTSTART;TZID=Europe/Paris:20240515T090000", "DTEND;TZID=Asia/Tokyo:20240515T180000")
    ).toBe("PT2H");
    // NOTE: A day with a DST change is 23 hours.
    expect(
      length(
        "DTSTART;TZID=America/New_York:20240309T120000",
        "DTEND;TZID=America/New_York:20240310T120000"
      )
    ).toBe("PT23H");
    expect(length("DTSTART;VALUE=DATE:20240515", "DTEND;VALUE=DATE:20240516")).toBe("P1D");
    expect(length("DTSTART;VALUE=DATE:20240310", "DTEND;VALUE=DATE:20240317")).toBe("P1W");
    // NOTE: A `start` in place of the text's keeps the length.
    const other = yuga.recurrence(
      vevent(daily, start, "DTEND:20240515T100000Z"),
      yuga.utc("2024-06-01 12:00")
    );

    expect([iso(other.all())[0], other.options.duration]).toEqual([
      "2024-06-01T12:00:00+00:00",
      "PT1H",
    ]);
  });

  it("reads an all-day event that ends on its start's day as one day", () => {
    const event = (...lines: string[]) =>
      vevent("DTSTART;VALUE=DATE:20240515", "RRULE:FREQ=DAILY;COUNT=2", ...lines);
    const sameDay = yuga.recurrence(event("DTEND;VALUE=DATE:20240515"));

    expect(sameDay.toString()).toBe(yuga.recurrence(event()).toString());
    expect(sameDay.contains("2024-05-15 12:00")).toBe(true);

    // NOTE: A changed one too, it has the master's length.
    const later = vevent(
      "RECURRENCE-ID;VALUE=DATE:20240516",
      "DTSTART;VALUE=DATE:20240520",
      "DTEND;VALUE=DATE:20240520"
    );
    const two = event("DTEND;VALUE=DATE:20240517");

    expect(yuga.recurrence(`${event()}\n${later}`).all()).toHaveLength(2);
    expect(yuga.recurrence(`${two}\n${later}`).all()).toHaveLength(2);
  });

  it("is invalid for an event it can't read", () => {
    const rule = [start, daily];

    for (const text of [
      vevent(...rule, "DTEND:20240515T100000Z", "DURATION:PT1H"),
      vevent(...rule, "DTEND:20240515T080000Z"),
      vevent(...rule, "DTEND;VALUE=DATE:20240516"),
      vevent(...rule, "DTEND:nope"),
      vevent(...rule, "DTEND;;:20240515T100000Z"),
      vevent(...rule, "DTEND;VALUE=PERIOD:20240515T100000Z"),
      vevent(...rule, "DTEND;TZID=Nope/Nope:20240515T100000"),
      vevent(...rule, "DTEND:20240515T100000Z", "DTEND:20240515T100000Z"),
      vevent(daily, "DTEND:20240515T100000Z"),
      vevent(...rule, "EXRULE:FREQ=WEEKLY"),
      vevent(...rule, daily),
      vevent(...rule, "EXDATE:nope"),
      vevent(...rule, "STATUS:CANCELLED"),
      vevent(...rule, "not a line"),
      vevent("DTSTART;TZID=Nope/Nope:20240515T090000", daily),
      vevent(start),
      "BEGIN:VCALENDAR\nEND:VCALENDAR",
      vcalendar(...rule),
      vcalendar(vevent(...rule), start),
      `${vcalendar(vevent(...rule))}\nUID:a`,
      vcalendar(vcalendar(vevent(...rule))),
      `${start}\n${vevent(daily)}`,
      `${daily}\n${vevent(...rule)}`,
      vevent(...rule, vevent(...rule)),
      vevent(...rule, "BEGIN:VALARM", "END:VTODO"),
      `BEGIN:VCALENDAR\n${vevent(...rule)}`,
      `${vevent(...rule)}\nEND:VCALENDAR`,
    ]) {
      expect([text, startsOf(text)]).toEqual([text, null]);
    }
  });

  it("applies the events that change occurrences, in any order", () => {
    for (const events of [
      [moved(16, 17), moved(17, 18)],
      // NOTE: Two that swap.
      [moved(16, 17), moved(17, 16)],
    ]) {
      for (const order of orders([master, ...events])) {
        expect(startsOf(vcalendar(...order))).toEqual(
          events[1] === moved(17, 18) ? mayTimes(15, 17, 18) : mayTimes(15, 16, 17, 18)
        );
      }
    }

    for (const order of orders([master, moved(16, 17), cancelled(17)])) {
      expect(startsOf(order.join("\n"))).toEqual(mayTimes(15, 17, 18));
    }

    expect(startsOf(`${master}\n${cancelled(16)}\n${moved(18, 25)}`)).toEqual(mayTimes(15, 17, 25));
    expect(startsOf(`${master}\n${moved(16, 16)}`)).toEqual(mayTimes(15, 16, 17, 18));
    // NOTE: The lines of a master without components, then its changes: no component is theirs.
    expect(startsOf(`${start}\n${daily}\n${cancelled(16)}`)).toBeNull();
  });

  it("asks for an occurrence of the master without its EXDATE", () => {
    const excluding = vevent("UID:a", start, daily, "DURATION:PT1H", "EXDATE:20240516T090000Z");

    expect(startsOf(`${excluding}\n${moved(16, 20)}`)).toEqual(mayTimes(15, 17, 18, 20));
    expect(startsOf(`${excluding}\n${cancelled(16)}`)).toEqual(mayTimes(15, 17, 18));
    expect(startsOf(`${excluding}\n${moved(16, 16)}`)).toEqual(mayTimes(15, 16, 17, 18));
    expect(startsOf(`${excluding}\n${moved(17, 16)}`)).toEqual(mayTimes(15, 16, 18));

    const extra = vevent("UID:a", start, daily, "DURATION:PT1H", "RDATE:20240525T090000Z");

    expect(startsOf(`${extra}\n${moved(25, 26)}`)).toEqual(mayTimes(15, 16, 17, 18, 26));
    expect(startsOf(`${extra}\n${cancelled(25)}`)).toEqual(mayTimes(15, 16, 17, 18));
  });

  it("counts the change with the higher SEQUENCE", () => {
    for (const order of orders([
      moved(16, 20),
      moved(16, 21, "SEQUENCE:2"),
      cancelled(16, "SEQUENCE:1"),
    ])) {
      expect(startsOf([master, ...order].join("\n"))).toEqual(mayTimes(15, 17, 18, 21));
    }

    expect(startsOf([master, moved(16, 20), moved(16, 20, "DURATION:PT1H")].join("\n"))).toEqual(
      mayTimes(15, 17, 18, 20)
    );
    expect(startsOf([master, cancelled(16), cancelled(16)].join("\n"))).toEqual(
      mayTimes(15, 17, 18)
    );
    // NOTE: A higher `SEQUENCE` settles two lower ones that differ.
    expect(
      startsOf([master, moved(16, 20), moved(16, 21), moved(16, 22, "SEQUENCE:1")].join("\n"))
    ).toEqual(mayTimes(15, 17, 18, 22));

    for (const other of [
      moved(16, 21),
      cancelled(16),
      moved(16, 20, "DURATION:PT2H"),
      moved(16, 20, "SEQUENCE:x"),
    ]) {
      expect(startsOf([master, moved(16, 20), other].join("\n"))).toBeNull();
    }
  });

  it("asks a changed event for the master's length, however it is written", () => {
    for (const lines of [
      [],
      ["DURATION:PT1H"],
      ["DURATION:PT60M"],
      ["DTEND:20240520T100000Z"],
      ["DTEND;TZID=Europe/Paris:20240520T120000"],
    ]) {
      expect(startsOf(`${master}\n${moved(16, 20, ...lines)}`)).toEqual(mayTimes(15, 17, 18, 20));
    }

    for (const [lines, length] of [
      [["DURATION:PT2H"], "PT2H"],
      [["DTEND:20240520T090000Z"], "P0D"],
    ] as const) {
      const rule = yuga.recurrence(`${master}\n${moved(16, 20, ...lines)}`);

      expect(startsOf(`${master}\n${moved(16, 20, ...lines)}`)).toEqual(mayTimes(15, 17, 18, 20));
      expect(rule.options.overrides).toHaveLength(1);
      expect(String(rule.duration("2024-05-20T09:00Z"))).toBe(length);
    }

    const days = vevent("DTSTART;VALUE=DATE:20240515", daily);
    const day = (...lines: string[]) =>
      vevent("RECURRENCE-ID;VALUE=DATE:20240516", "DTSTART;VALUE=DATE:20240520", ...lines);

    for (const lines of [[], ["DURATION:P1D"], ["DTEND;VALUE=DATE:20240521"]]) {
      expect(yuga.recurrence(`${days}\n${day(...lines)}`).all()).toHaveLength(4);
    }

    const longer = yuga.recurrence(`${days}\n${day("DTEND;VALUE=DATE:20240522")}`);

    expect(String(longer.duration("2024-05-20"))).toBe("P2D");

    // NOTE: A day of the master's is 23 hours over a DST change.
    const nominal = vevent(
      "DTSTART;TZID=America/New_York:20240308T120000",
      "RRULE:FREQ=DAILY;COUNT=2",
      "DURATION:P1D"
    );
    const across = (end: string) =>
      vevent(
        "RECURRENCE-ID;TZID=America/New_York:20240308T120000",
        "DTSTART;TZID=America/New_York:20240309T120000",
        `DTEND;TZID=America/New_York:${end}`
      );

    const overrides = (end: string) =>
      yuga.recurrence(`${nominal}\n${across(end)}`).options.overrides;

    expect(overrides("20240310T120000")[0]!.duration).toBeNull();
    expect(overrides("20240310T130000")[0]!.duration).toBe("PT24H");
  });

  it("is invalid for changes it can't apply", () => {
    for (const text of [
      moved(16, 17),
      `${master}\n${master}`,
      `${master}\n${moved(16, 17).replace("UID:a", "UID:b")}`,
      `${master}\n${moved(19, 20)}`,
      `${master}\n${moved(16, 17).replace("RECURRENCE-ID", "RECURRENCE-ID;RANGE=THISANDFUTURE")}`,
      `${master}\n${changed(16)}`,
      `${master}\n${changed(16, "DTSTART:nope")}`,
      `${master}\n${changed(16, "DTSTART;VALUE=DATE:20240520")}`,
      `${master}\n${moved(16, 17, "RRULE:FREQ=DAILY")}`,
      `${master}\n${moved(16, 17, "EXDATE:20240517T090000Z")}`,
      `${master}\n${moved(16, 17, "DTEND:20240517T100000Z", "DURATION:PT1H")}`,
      `${master}\n${moved(16, 17, "RECURRENCE-ID:20240517T090000Z")}`,
      `${master}\n${cancelled(16, "DTEND:20240517T100000Z")}`,
      `${master}\n${vevent("UID:a", "RECURRENCE-ID:nope", "STATUS:CANCELLED")}`,
    ]) {
      expect([text, startsOf(text)]).toEqual([text, null]);
    }
  });

  it("finds the occurrences many changes name, far apart and with a count", () => {
    const cancel = (minute: number) =>
      vevent(`RECURRENCE-ID:${minuteStamp(minute)}`, "STATUS:CANCELLED");

    for (const rrule of ["FREQ=MINUTELY", "FREQ=MINUTELY;COUNT=600000"]) {
      const rule = yuga.recurrence(
        [vevent(`DTSTART:${minuteStamp(0)}`, `RRULE:${rrule}`), cancel(3), cancel(500_000)].join(
          "\n"
        )
      );

      expect(
        (<yugaType.Yuga<"diff">[]>(<object>rule.options.exclude)).map((date) =>
          date.diff(rule.options.start, "minute")
        )
      ).toEqual([3, 500_000]);
    }

    const many = [vevent(`DTSTART:${minuteStamp(0)}`, "RRULE:FREQ=MINUTELY;COUNT=20000")];

    for (let minute = 0; minute < 20_000; minute += 2) many.push(cancel(minute));

    expect(yuga.recurrence(many.join("\n")).all()).toHaveLength(10_000);
  });

  it("is not read strictly", () => {
    for (const text of [
      vevent(start, daily),
      `${start}\n${daily}\nUID:a`,
      `${start}\n${daily}\nDTEND:20240515T100000Z`,
    ]) {
      expect(yuga.recurrence(text).isValid()).toBe(true);
      expect(yuga.recurrence(text, undefined, true).isValid()).toBe(false);
    }
  });

  it("reads 1 MB of hostile text in linear time, and never throws", { timeout: 60_000 }, () => {
    const large = hostile(1e6);
    const small = hostile(1e5);

    for (const [index, text] of large.entries()) {
      expect(typeof yuga.recurrence(text).isValid()).toBe("boolean");
      // NOTE: Ten times the text takes about ten times as long, not a hundred.
      checkRatio(
        () => yuga.recurrence(text),
        () => yuga.recurrence(small[index]!),
        40
      );
    }
  });

  const fragments = [
    "BEGIN:VCALENDAR",
    "END:VCALENDAR",
    "BEGIN:VEVENT",
    "END:VEVENT",
    "BEGIN:VALARM",
    "END:VALARM",
    "BEGIN:VTODO",
    "END:VTODO",
    "DTSTART:20240515T090000Z",
    "DTSTART;VALUE=DATE:20240515",
    "DTEND:20240515T100000Z",
    "DTEND;VALUE=DATE:20240516",
    "DURATION:PT1H",
    "RRULE:FREQ=DAILY;COUNT=4",
    "RDATE:20240520T090000Z",
    "EXDATE:20240516T090000Z",
    "RECURRENCE-ID:20240516T090000Z",
    "RECURRENCE-ID;VALUE=DATE:20240516",
    "STATUS:CANCELLED",
    "SEQUENCE:1",
    "UID:a",
    "X-YUGA-TZID:Asia/Tokyo",
    " folded",
  ];

  test.prop([fc.array(fc.oneof(fc.constantFrom(...fragments), fc.string()), { maxLength: 30 })], {
    numRuns: 500,
  })("never throws on any lines", (lines) => {
    const rule = yuga.recurrence(lines.join("\n"));

    expect(rule.all(10).every((date) => date.isValid())).toBe(true);
    expect(typeof rule.toString()).toBe("string");
    expect(rule.options).toBeTypeOf("object");
  });

  // NOTE: Real exports' shapes, the names made up.
  it("reads an export of Google Calendar", () => {
    const rule = yuga.recurrence(
      vcalendar(
        "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:dana@example.com",
        "X-WR-TIMEZONE:Europe/London",
        "BEGIN:VTIMEZONE",
        "TZID:Europe/London",
        "BEGIN:DAYLIGHT",
        "DTSTART:19700329T010000",
        "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
        "END:DAYLIGHT",
        "END:VTIMEZONE",
        googleEvent(
          `DTSTART;${london(11)}`,
          "DTEND;TZID=Europe/London:20240311T103000",
          "RRULE:FREQ=WEEKLY;WKST=SU;COUNT=5;BYDAY=MO",
          `EXDATE;${london(18)}`,
          "STATUS:CONFIRMED"
        ),
        googleEvent(
          "DTSTART;TZID=Europe/London:20240326T140000",
          "DTEND;TZID=Europe/London:20240326T143000",
          `RECURRENCE-ID;${london(25)}`,
          "STATUS:CONFIRMED"
        ),
        googleEvent(
          `DTSTART;TZID=Europe/London:20240401T100000`,
          "DTEND;TZID=Europe/London:20240401T103000",
          "RECURRENCE-ID;TZID=Europe/London:20240401T100000",
          "STATUS:CANCELLED"
        )
      )
    );

    expect(rule.all().map((date) => fmt(date, "MM-DD HH:mm"))).toEqual([
      "03-11 10:00",
      "03-26 14:00",
      "04-08 10:00",
    ]);
    expect([rule.timeZoneId, rule.options.duration]).toEqual(["Europe/London", "PT30M"]);
  });

  it("reads an export of Outlook", () => {
    const rule = yuga.recurrence(
      vcalendar(
        "METHOD:REQUEST",
        "PRODID:Microsoft Exchange Server 2010",
        "BEGIN:VTIMEZONE",
        "TZID:America/New_York",
        "BEGIN:STANDARD",
        "DTSTART:16010101T020000",
        "TZOFFSETFROM:-0400",
        "TZOFFSETTO:-0500",
        "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11",
        "END:STANDARD",
        "END:VTIMEZONE",
        vevent(
          "ORGANIZER;CN=Sam Rivera:mailto:sam@example.com",
          "ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=Jo Park:mail\r\n to:jo@example.com",
          "DESCRIPTION;LANGUAGE=en-US:Agenda:\\n1. Status\\n",
          "RRULE:FREQ=MONTHLY;UNTIL=20240930T130000Z;INTERVAL=1;BYDAY=2TU",
          "EXDATE;TZID=America/New_York:20240611T090000",
          "UID:040000008200E00074C5B7101A82E008000000000000000000000000000000000000",
          "SUMMARY;LANGUAGE=en-US:Planning",
          'DTSTART;TZID="America/New_York":20240514T090000',
          "DTEND;TZID=America/New_York:20240514T100000",
          "CLASS:PUBLIC",
          "PRIORITY:5",
          "DTSTAMP:20240501T120000Z",
          "TRANSP:OPAQUE",
          "STATUS:CONFIRMED",
          "SEQUENCE:0",
          "LOCATION;LANGUAGE=en-US:Room 4",
          "X-MICROSOFT-CDO-APPT-SEQUENCE:0",
          "X-MICROSOFT-CDO-BUSYSTATUS:TENTATIVE",
          "BEGIN:VALARM",
          "DESCRIPTION:REMINDER",
          "TRIGGER;RELATED=START:-PT15M",
          "ACTION:DISPLAY",
          "END:VALARM"
        )
      )
    );

    expect(rule.all().map((date) => fmt(date, "MM-DD HH:mm"))).toEqual([
      "05-14 09:00",
      "07-09 09:00",
      "08-13 09:00",
      "09-10 09:00",
    ]);
    expect([rule.timeZoneId, rule.options.duration]).toEqual(["America/New_York", "PT1H"]);
  });

  it("reads an export of Apple Calendar", () => {
    const rule = yuga.recurrence(
      vcalendar(
        "CALSCALE:GREGORIAN",
        "PRODID:-//Apple Inc.//macOS 14.4//EN",
        vevent(
          "CREATED:20240301T101500Z",
          "DTEND;VALUE=DATE:20240403",
          "DTSTAMP:20240301T101500Z",
          "DTSTART;VALUE=DATE:20240402",
          "LAST-MODIFIED:20240301T101500Z",
          "RRULE:FREQ=WEEKLY;COUNT=3",
          "SEQUENCE:0",
          "SUMMARY:Bins",
          "TRANSP:TRANSPARENT",
          "UID:9B1F0C52-1111-2222-3333-EXAMPLE",
          "X-APPLE-TRAVEL-ADVISORY-BEHAVIOR:AUTOMATIC"
        ),
        vevent(
          "DTEND;VALUE=DATE:20240411",
          "DTSTART;VALUE=DATE:20240410",
          "RECURRENCE-ID;VALUE=DATE:20240409",
          "SEQUENCE:1",
          "UID:9B1F0C52-1111-2222-3333-EXAMPLE"
        )
      )
    );

    expect(rule.all().map((date) => fmt(date, "MM-DD"))).toEqual(["04-02", "04-10", "04-16"]);
    expect([rule.options.allDay, rule.options.duration]).toEqual([true, "P1D"]);
  });

  test.prop(
    [
      fc.constantFrom("UTC", "America/New_York", "Australia/Lord_Howe", "Pacific/Apia"),
      fc.boolean(),
      fc.uniqueArray(
        fc.record({
          nth: fc.nat(11),
          to: fc.option(fc.integer({ min: -5, max: 30 })),
        }),
        { selector: (edit) => edit.nth, maxLength: 8 }
      ),
      fc.boolean(),
    ],
    { numRuns: 200 }
  )(
    "reads back a rule's cancels and moves written as events",
    (zone, wholeDays, edits, reversed) => {
      const rule = yuga.recurrence(
        { frequency: "daily", count: 12, allDay: wholeDays },
        yuga.tz("2011-12-24 02:15", zone)
      );
      const dates = rule.all();
      const written = (date: (typeof dates)[number]) =>
        wholeDays
          ? `;VALUE=DATE:${fmt(date, "YYYYMMDD")}`
          : `;TZID=${zone}:${fmt(date, "YYYYMMDD[T]HHmmss")}`;
      // NOTE: A day skipped (Apia, 2011-12-30) leaves two occurrences at one moment, listed once.
      const applied = edits.filter((edit) => edit.nth < dates.length);
      const events = applied.map((edit) =>
        vevent(
          `RECURRENCE-ID${written(dates[edit.nth]!)}`,
          ...(edit.to === null
            ? ["STATUS:CANCELLED"]
            : [`DTSTART${written(asValid(asValid(dates[0]!.add(edit.to, "day"))))}`])
        )
      );
      const whole = vevent(`DTSTART${written(dates[0]!)}`, "RRULE:FREQ=DAILY;COUNT=12").replace(
        "\nEND",
        wholeDays ? `\nX-YUGA-TZID:${zone}\nEND` : "\nEND"
      );
      const text = [whole, ...(reversed ? events.toReversed() : events)].join("\n");
      const gone = new Set<number>();
      const added: number[] = [];

      for (const edit of applied) {
        const from = inUtc(dates[edit.nth]!).valueOf();
        const target =
          edit.to === null
            ? null
            : inUtc(asValid(asValid(dates[0]!.add(edit.to, "day")))).valueOf();

        if (target !== from) gone.add(from);
        if (target !== null && target !== from) added.push(target);
      }

      const kept = dates.map((date) => inUtc(date).valueOf()).filter((value) => !gone.has(value));
      const expected = new Set(kept.concat(added));

      expect(
        yuga
          .recurrence(text)
          .all()
          .map((date) => inUtc(date).valueOf())
      ).toEqual([...expected].toSorted((a, b) => a - b));
    }
  );
});

const monthDays = (dates: readonly { day: number }[]) => dates.map((date) => date.day);

describe("a moment with microseconds or nanoseconds", () => {
  const daily = typedFactory(core.with(recurrence)).recurrence(
    "FREQ=DAILY;COUNT=3",
    asValid(core.utc("2024-05-15T10:00:00Z"))
  );
  const after = "2024-05-15T10:00:00.000000500Z";
  const before = "2024-05-15T09:59:59.999999500Z";

  it("should be told apart from the occurrence in its millisecond", () => {
    expect(daily.contains(after)).toBe(false);
    expect(daily.contains(before)).toBe(false);
    expect(daily.contains(after, "ms")).toBe(true);
    expect(daily.contains(after, "us")).toBe(true);
    expect(daily.contains(after, "ns")).toBe(false);
    expect(daily.previous(after)!.day).toBe(15);
    expect(daily.previous(after, true)!.day).toBe(15);
    expect(daily.previous(before, true)).toBe(null);
    expect(daily.next(before)!.day).toBe(15);
    expect(daily.next(after, true)!.day).toBe(16);
    expect(monthDays(daily.between(after, "2024-05-16T10:00:00.000000500Z"))).toEqual([16]);
    expect(monthDays(daily.between(before, after))).toEqual([15]);
    expect(monthDays([...daily.iterate(after)])).toEqual([16, 17]);
  });

  it("should be dropped from a start, as milliseconds are", () => {
    const rule = typedFactory(core.with(recurrence)).recurrence(
      "FREQ=DAILY;COUNT=1",
      asValid(core.utc(after))
    );

    expect(rule.all()[0]!.toISOString()).toBe("2024-05-15T10:00:00.000Z");
  });
});

// NOTE: A week can have days in two calendar years (2024-12-30 is in week 1 of 2025), a rule with
// `BYWEEKNO` finds them in both.
const dayStamps = (list: readonly core.Yuga[]) =>
  list.map((date) => date.toISOString().slice(0, 10));
const queries = (
  rule: Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  limit: number
) => {
  const all = rule.all(limit);

  return all.map((date, index) => [
    rule.contains(date),
    rule.next(date, true)?.valueOf(),
    rule.previous(date, true)?.valueOf(),
    rule.between(date, date, true).length,
    index + 1 < all.length ? rule.next(date)?.valueOf() : null,
    index ? rule.previous(date)?.valueOf() : null,
  ]);
};
const listed = (
  rule: Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  limit: number
) => {
  const all = rule.all(limit);

  return all.map((date, index) => [
    true,
    date.valueOf(),
    date.valueOf(),
    1,
    all[index + 1]?.valueOf() ?? null,
    all[index - 1]?.valueOf() ?? null,
  ]);
};

describe("BYWEEKNO at the turn of the year", () => {
  it("should find the days of a week in the year before or after its own", () => {
    const rule = yuga.recurrence(
      "DTSTART:20240401T042200Z\nRRULE:FREQ=YEARLY;BYWEEKNO=1,53;BYDAY=MO"
    );

    expect(dayStamps(rule.all(3))).toEqual(["2024-12-30", "2025-12-29", "2026-12-28"]);
    expect(queries(rule, 12)).toEqual(listed(rule, 12));
  });

  // NOTE: Singapore skipped the last half hour of 1981 and Kiritimati all of 1994-12-31: a date there
  // is the time past the gap, on January 1.
  it.each([
    ["Asia/Singapore:19761230T234500", "BYWEEKNO=53;BYDAY=TH", "1981-12-31T16:15:00.000Z"],
    ["Asia/Singapore:19761231T234500", "BYYEARDAY=-1", "1981-12-31T16:15:00.000Z"],
    ["Asia/Singapore:19761231T234500", "BYMONTH=12;BYMONTHDAY=31", "1981-12-31T16:15:00.000Z"],
    ["Pacific/Kiritimati:19860104T090000", "BYWEEKNO=-1,1;WKST=MO", "1994-12-31T19:00:00.000Z"],
  ])("should find a date that a gap moves to the next year (%s, %s)", (start, parts, moved) => {
    const rule = yuga.recurrence(`DTSTART;TZID=${start}\nRRULE:FREQ=YEARLY;${parts}`);

    expect(rule.all(40).map((date) => date.toISOString())).toContain(moved);
    expect(rule.contains(moved)).toBe(true);
    expect(queries(rule, 40)).toEqual(listed(rule, 40));
  });

  it.each(["MONTHLY;BYMONTHDAY=-1", "WEEKLY;WKST=FR;BYDAY=TH", "DAILY", "DAILY;INTERVAL=61"])(
    "should find a date that a gap moves to the next month, week or day (%s)",
    (parts) => {
      const rule = yuga.recurrence(
        `DTSTART;TZID=Asia/Singapore:19811031T234500\nRRULE:FREQ=${parts};COUNT=70`
      );

      expect(rule.contains("1981-12-31T16:15:00.000Z")).toBe(true);
      expect(queries(rule, 70)).toEqual(listed(rule, 70));
    }
  );

  test.prop(
    [
      fc.uniqueArray(fc.constantFrom(1, 2, 52, 53, -1, -2, -53), { minLength: 1, maxLength: 3 }),
      fc.constantFrom("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"),
      fc.subarray(["monday", "wednesday", "thursday", "sunday"] as const, { minLength: 1 }),
      fc.integer({ min: 1, max: 3 }),
      fc.integer({ min: 0, max: 9000 }),
    ],
    { numRuns: 100 }
  )("should answer as all() lists", (byWeekNumber, weekStart, byDay, interval, after) => {
    const rule = yuga.recurrence(
      { frequency: "yearly", byWeekNumber, byDay, interval, weekStart },
      asValid(asValid(yuga.utc("2015-01-01 09:00").add(after, "day")))
    );
    const all = rule.all(10);

    expect(queries(rule, 10)).toEqual(listed(rule, 10));

    if (all.length) {
      expect(dayStamps(rule.between(all[0], all.at(-1), true))).toEqual(dayStamps(all));
    }
  });
});

const capStart = () => yuga.utc("2024-01-01T09:00:00Z");
const utcHour = (date: yugaType.Yuga | null) => (date ? yuga.utc(date).format("DD HH") : null);

describe("overrides past the cap of maximumOccurrences", () => {
  const options: yugaType.RecurrenceOptions = {
    frequency: "daily",
    count: 10,
    maximumOccurrences: 5,
    overrides: [{ date: "2024-01-08 09:00", start: "2024-01-08 15:00" }],
  };

  it("counts them in every search", () => {
    for (const rule of [
      yuga.recurrence(options, capStart()),
      yuga
        .recurrence({ ...options, overrides: [] }, capStart())
        .move("2024-01-08 09:00", "2024-01-08 15:00"),
    ]) {
      expect(asValid(rule).contains("2024-01-08T09:00:00Z")).toBe(false);
      expect(asValid(rule).contains("2024-01-08T15:00:00Z")).toBe(true);
      expect(utcHour(asValid(rule).next("2024-01-07T10:00:00Z"))).toBe("08 15");
      expect(utcHour(asValid(rule).previous("2024-01-08T16:00:00Z"))).toBe("08 15");
      expect(
        asValid(rule).between("2024-01-08T00:00:00Z", "2024-01-08T23:00:00Z").map(utcHour)
      ).toEqual(["08 15"]);
    }
  });
});

const epoch = (date: yugaType.Yuga) => date.valueOf();
const inOrder = (dates: number[]) => dates.toSorted((a, b) => a - b);

describe("overrides and exclude in another time zone", () => {
  it("should keep an excluded occurrence with its own length that the new zone's pattern loses", () => {
    const rule = yuga
      .recurrence(
        {
          frequency: "daily",
          byMonthDay: [1],
          count: 6,
          exclude: ["2024-04-01 00:30"],
          overrides: [{ date: "2024-04-01 00:30", duration: "PT2H" }],
        },
        yuga.tz("2024-01-01 00:30", "Europe/London")
      )
      .tz("America/Havana");
    const day = yuga.tz("2024-04-01 00:30", "Europe/London");

    expect(rule.contains(day)).toBe(true);
    expect(rule.duration(day)?.toISOString()).toBe("PT2H");
  });

  const zones = ["America/New_York", "UTC", "Asia/Tokyo", "Pacific/Auckland", "Europe/London"];
  const everyWeek = Array.from({ length: 52 }, (_, week) => week);

  // NOTE: The model: the occurrences of the plain rule in the new zone, the one at the index of the
  // edited occurrence cancelled, moved or with its own length.
  describe.each(<const>["weekly", "daily", "monthly"])("%s", (frequency) => {
    it.each(["09:00", "15:00", "23:30"])(
      "keeps the edited occurrences, starting %s",
      (wallClock) => {
        for (const week of everyWeek) {
          const start = asValid(
            asValid(yuga.tz(`2024-01-03 ${wallClock}`, "Europe/Paris").add(week, "week"))
          );

          // NOTE: A day a month doesn't have would change the pattern with the day.
          if (frequency === "monthly" && (start.day < 2 || start.day > 27)) continue;

          const rule = yuga.recurrence({ frequency, count: 12, duration: "PT30M" }, start);
          const own = rule.all();
          const [cancelled, excluded, moved, longer] = [2, 4, 6, 8];
          const later = own[moved]!.add(1, "hour");
          const edited = asValid(
            asValid(
              asValid(rule.cancel(own[cancelled])).with({
                exclude: [own[cancelled]!, own[excluded]!],
              })
            ).move(own[moved], later)
          ).move(own[longer], own[longer], { duration: "PT2H" });

          for (const zone of zones) {
            const there = asValid(asValid(edited).tz(zone));
            const plain = asValid(rule.tz(zone)).all();
            const expected = plain.map(epoch);

            expected[moved] = epoch(later);

            expect(there.isValid(), `${zone} ${week}`).toBe(true);
            expect(there.all().map(epoch), `${zone} ${week}`).toEqual(
              inOrder(expected.filter((_, index) => index !== cancelled && index !== excluded))
            );
            expect(there.duration(plain[longer])?.toString()).toBe("PT2H");
            expect(there.duration(later)?.toString()).toBe("PT30M");
          }
        }
      }
    );
  });

  it("works for utc, local and keepLocalTime", () => {
    for (const week of everyWeek) {
      const start = asValid(asValid(yuga.tz("2024-01-03 15:00", "Europe/Paris").add(week, "week")));
      const rule = yuga.recurrence({ frequency: "weekly", count: 30 }, start);
      const own = rule.all();
      const edited = asValid(rule.cancel(own[3])).move(own[20], own[20]!.add(1, "hour"));

      for (const there of [
        asValid(edited).utc(),
        asValid(edited).local(),
        asValid(edited).tz("Asia/Tokyo", true),
      ]) {
        expect(there.isValid(), `${week}`).toBe(true);
        expect(there.count, `${week}`).toBe(29);
      }
    }
  });

  it("keeps an occurrence that a gap moves", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", count: 5 },
      yuga.tz("2024-03-29 02:30", "Europe/Paris")
    );
    const own = rule.all();
    const there = asValid(rule.cancel(own[2])).tz("Europe/Paris", true);

    expect(there.all().map(epoch)).toEqual([own[0]!, own[1]!, own[3]!, own[4]!].map(epoch));
    expect(asValid(rule.move(own[2], own[2]!.add(1, "hour"))).tz("Asia/Tokyo").count).toBe(5);
  });

  it("keeps a moved occurrence whose pattern occurrence the zone doesn't have", () => {
    // NOTE: The 31st at 00:30 in Paris is the 30th in New York, whose months with a 30th are others.
    const start = yuga.tz("2024-01-31 00:30", "Europe/Paris");
    const rule = yuga.recurrence({ frequency: "monthly", count: 7, duration: "PT30M" }, start);
    const own = rule.all();

    for (let index = 0; index < own.length; index++) {
      const date = own[index]!;
      const later = date.add(1, "hour");
      const moved = asValid(rule.move(date, later, { duration: "PT2H" })).tz("America/New_York");
      const cancelled = asValid(rule.cancel(date)).tz("America/New_York");

      expect(moved.isValid()).toBe(true);
      expect(moved.contains(later.add(90, "minute"))).toBe(true);
      expect(moved.duration(later)?.toString()).toBe("PT2H");
      expect(moved.contains(date)).toBe(false);
      expect(cancelled.isValid()).toBe(true);
      expect(cancelled.contains(date)).toBe(false);
    }
  });
});

const twoOverridden = () =>
  mayDaily({
    count: 10,
    overrides: [
      { date: "2024-05-16 09:00", duration: "PT1H" },
      { date: "2024-05-20 09:00", start: "2024-05-30 09:00" },
    ],
  });
const overridden = (value: ReturnType<typeof twoOverridden>) =>
  value.options.overrides.map(({ date }) => date.day);

describe("overrides a changed rule carries along", () => {
  it("drops those whose occurrence is gone", () => {
    for (const changed of [
      twoOverridden().with({ count: 3 }),
      twoOverridden().with({ count: null, until: "2024-05-17 09:00" }),
    ]) {
      expect(changed.isValid()).toBe(true);
      expect(
        asValid(changed)
          .all()
          .map((date) => date.day)
      ).toEqual([15, 16, 17]);
      expect(overridden(asValid(changed))).toEqual([16]);
    }

    expect(overridden(asValid(twoOverridden().with({ byHour: 10 })))).toEqual([]);
    expect(asValid(twoOverridden().with({ byHour: 10 })).count).toBe(10);
    expect(overridden(asValid(twoOverridden().with({ duration: "PT5M" })))).toEqual([16, 20]);
    expect(
      asValid(asValid(twoOverridden().with({ count: 1 })).with({ count: 10 })).options.overrides
    ).toEqual([]);
  });

  it("keeps one of two that come onto one date", () => {
    const hourly = yuga.recurrence(
      {
        frequency: "hourly",
        count: 5,
        overrides: [
          { date: "2024-05-15 10:00", duration: "PT1H" },
          { date: "2024-05-15 11:00", duration: "PT2H" },
        ],
      },
      "2024-05-15 09:00"
    );
    const days = hourly.with({ frequency: "daily", allDay: true });

    expect(days.isValid()).toBe(true);
    expect(asValid(days).options.overrides.map(({ duration }) => duration)).toEqual(["PT2H"]);
  });

  it("checks the overrides given in the call", () => {
    const given = [{ date: "2024-05-20 09:00" }];

    expect(twoOverridden().with({ count: 3, overrides: given }).isValid()).toBe(false);
    expect(mayDaily({ count: 3, overrides: given }).isValid()).toBe(false);
  });
});

const changedEvent = (lines: string) =>
  `BEGIN:VEVENT\nUID:a\nRECURRENCE-ID:20240102T090000Z\nDTSTART:20240102T090000Z\n${lines}\nEND:VEVENT`;
const lengthAt = (
  rule: Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  date: yugaType.Parsable
) => rule.duration(date)?.toString() ?? null;

describe("periods and lengths in iCalendar text", () => {
  const allDayText =
    "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=5\nEXDATE;VALUE=DATE:20240103";

  it("reads a period of an all-day rule as of its day", () => {
    const back = yuga.recurrence(`${allDayText}\nRDATE;VALUE=PERIOD:20240103T100000/P2D`);

    expect(back.isValid()).toBe(true);
    expect(back.all()).toHaveLength(4);
    expect(back.duration("2024-01-03")).toBeNull();

    const twice = yuga.recurrence(
      "DTSTART;VALUE=DATE:20240101\nRRULE:FREQ=DAILY;COUNT=5\nRDATE;VALUE=PERIOD:20240103T100000/P2D,20240103T000000/P2D"
    );

    expect(String(twice.duration("2024-01-03"))).toBe("P2D");
  });

  it("takes changed events that end at the same moment as one", () => {
    const master =
      "BEGIN:VEVENT\nUID:a\nDTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=3\nEND:VEVENT";
    const read = (end: string) =>
      yuga.recurrence(
        [
          "BEGIN:VCALENDAR",
          master,
          changedEvent("DURATION:P1D"),
          changedEvent(end),
          "END:VCALENDAR",
        ].join("\n")
      );

    expect(read("DTEND:20240103T090000Z").isValid()).toBe(true);
    expect(read("DTEND:20240103T100000Z").isValid()).toBe(false);
  });

  describe("a length of no time", () => {
    it("is none for a timed rule without a duration, however it is given", () => {
      const start = yuga.utc("2024-05-15T09:00:00Z");
      const rule = yuga.recurrence({ frequency: "daily", count: 3 }, start);

      for (const zero of [
        yuga.recurrence(
          { frequency: "daily", count: 3, overrides: [{ date: start, duration: "PT0S" }] },
          start
        ),
        rule.move(start, start, { duration: "PT0S" }),
        yuga.recurrence(
          "DTSTART:20240515T090000Z\nRRULE:FREQ=DAILY;COUNT=3\nRDATE;VALUE=PERIOD:20240515T090000Z/PT0S"
        ),
      ]) {
        expect(zero.isValid()).toBe(true);
        expect(lengthAt(asValid(zero), start)).toBeNull();
        expect(zero.toString()).toBe(rule.toString());
      }
    });

    it("stays on a rule with a duration and an all-day one, through text", () => {
      for (const [options, start] of [
        [{ frequency: "daily", count: 3, duration: "PT1H" }, "2024-05-15T09:00:00Z"],
        [{ frequency: "daily", count: 3, allDay: true }, "2024-05-15"],
      ] as const) {
        const zero = yuga.recurrence(options, start).move(start, start, { duration: "PT0S" });

        for (const own of [
          zero,
          yuga.recurrence(zero.toString()),
          yuga.recurrence(zero.toString(), undefined, true),
        ]) {
          expect(lengthAt(asValid(own), start)).toBe("P0D");
        }
      }
    });

    it("leaves a day of an all-day rule without a duration as a length of its own", () => {
      const rule = yuga.recurrence({ frequency: "daily", count: 3, allDay: true }, "2024-05-15");
      const own = rule.move("2024-05-15", "2024-05-15", { duration: "P1D" });

      expect(lengthAt(asValid(own), "2024-05-15")).toBe("P1D");
      expect(lengthAt(yuga.recurrence(own.toString()), "2024-05-15")).toBe("P1D");
    });
  });
});

const muchLater = (date: yugaType.Yuga) => date.add(3, "hour").add(10, "minute");

describe("overrides and exclude of a dense rule in another zone", () => {
  // NOTE: Every few days of a year, the weeks where one zone has changed its clocks among them.
  const days = Array.from({ length: 73 }, (_, step) => step * 5);

  describe.each(<const>[
    ["hourly", 1, undefined],
    ["minutely", 30, undefined],
    ["hourly", 1, [9, 10, 11, 12, 13, 14, 15]],
    ["minutely", 30, [9, 10, 11, 12, 13, 14, 15]],
  ])("%s every %i with byHour %j", (frequency, interval, byHour) => {
    it.each(["UTC", "Europe/Paris", "Australia/Lord_Howe"])("keeps their moments in %s", (zone) => {
      const rule = yuga.recurrence(
        { frequency, interval, byHour },
        yuga.tz("2024-01-02 09:00", "America/New_York")
      );
      const dates = days.map((day) =>
        asValid(asValid(yuga.tz("2024-01-03 10:00", "America/New_York").add(day, "d")))
      );
      const there = asValid(
        rule.with({
          exclude: dates,
          overrides: dates.map((date) => ({
            date: date.add(1, "hour"),
            start: muchLater(date),
          })),
        })
      ).tz(zone);
      const plain = rule.tz(zone);

      expect(there.isValid()).toBe(true);

      for (const date of dates) {
        // NOTE: An hour the new zone's pattern doesn't have (`byHour`, half an hour) has nothing
        // to keep.
        if (!asValid(plain).contains(date) || !asValid(plain).contains(date.add(1, "hour")))
          continue;

        expect(asValid(there).contains(date), `${date.toISOString()}`).toBe(false);
        expect(asValid(there).contains(date.add(1, "hour")), `${date.toISOString()}`).toBe(false);
        expect(asValid(there).contains(muchLater(date)), `${date.toISOString()}`).toBe(true);
      }
    });
  });

  // NOTE: The model: a chain of zones back to the start's gives the same occurrences.
  describe.each(<const>[
    ["hourly", 24 * 7],
    ["minutely", 7 * 24 * 60],
    ["daily", 7],
    ["weekly", 1],
    ["monthly", 1],
  ])("%s", (frequency, interval) => {
    const chains = [
      ["Europe/Paris", "America/Havana"],
      ["UTC", "America/Havana"],
      ["Europe/Paris", "Europe/London", "America/Havana"],
      ["Europe/London", "Europe/Paris", "America/Havana"],
    ];

    it.each([-1, 1])("gives a move of %i hours back after a round trip", (hours) => {
      const count = frequency === "monthly" ? 12 : 53;
      const rule = yuga.recurrence(
        { frequency, interval: frequency === "monthly" ? 1 : interval, count },
        yuga.tz("2024-01-04 09:00", "America/Havana")
      );
      const own = rule.all();
      let edited = rule;

      for (let index = 1; index < own.length; index += 2) {
        edited = asValid(edited.move(own[index], asValid(asValid(own[index]!.add(hours, "hour")))));
      }

      // NOTE: A moved one that `exclude` lists too, the override wins.
      edited = asValid(edited.with({ exclude: [own[1]!, own[2]!] }));

      for (const chain of chains) {
        let there = edited;

        for (const zone of chain) {
          there = asValid(there.tz(zone));
          expect(there.count, `${zone}`).toBe(count - 1);

          for (let index = 1; index < own.length; index += 2) {
            expect(
              there.contains(asValid(asValid(own[index]!.add(hours, "hour")))),
              `${zone} ${index}`
            ).toBe(true);
          }
        }

        expect(there.all().map(epoch), `${chain.join()}`).toEqual(edited.all().map(epoch));
      }
    });
  });

  it("keeps a moved occurrence that stays when its length changes", () => {
    const rule = yuga.recurrence(
      { frequency: "weekly", count: 12, duration: "PT30M" },
      yuga.tz("2024-03-28 09:00", "America/Havana")
    );
    const date = yuga.tz("2024-06-06 09:00", "America/Havana");
    const moved = asValid(rule.move(date, date.subtract(1, "hour"))).tz("Europe/Paris");
    const longer = moved.move(date.subtract(1, "hour"), date.subtract(1, "hour"), {
      duration: "PT1H",
    });
    const back = asValid(longer).tz("America/Havana");

    expect(back.contains(date.subtract(1, "hour"))).toBe(true);
    expect(String(back.duration(date.subtract(1, "hour")))).toBe("PT1H");
    expect(back.count).toBe(12);
  });

  it("drops an override that changes nothing, its date stays excluded", () => {
    const date = yuga.tz("2024-04-30 18:30", "America/New_York");

    for (const own of [{ date }, { date, start: date }, { date, duration: <const>"PT30M" }]) {
      const there = yuga
        .recurrence(
          { frequency: "monthly", count: 5, duration: "PT30M", exclude: [date], overrides: [own] },
          yuga.tz("2024-01-30 18:30", "America/New_York")
        )
        .tz("Europe/Paris");

      expect(there.isValid()).toBe(true);
      expect(there.contains(date)).toBe(false);
    }
  });
});

const excludedPeriod = (frequency: string) =>
  `DTSTART:20240101T090000Z\nRRULE:FREQ=${frequency}\nRDATE;VALUE=PERIOD:20240105T090000Z/PT1H\nEXDATE:20240105T090000Z`;
const changedPeriod = (lines: string) =>
  yuga.recurrence(
    [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT\nUID:a\nDTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;COUNT=2\nRDATE;VALUE=PERIOD:20240105T090000Z/PT1H\nEXDATE:20240105T090000Z\nEND:VEVENT",
      `BEGIN:VEVENT\nUID:a\nRECURRENCE-ID:20240105T090000Z\n${lines}\nEND:VEVENT`,
      "END:VCALENDAR",
    ].join("\n")
  );

describe("iCalendar text whose periods are excluded", () => {
  // NOTE: A walk of a minutely rule to its end would take minutes.
  it("is read at once", { timeout: 30000 }, () => {
    const rule = yuga.recurrence(excludedPeriod("MINUTELY"));

    expect(rule.isValid()).toBe(true);
    expect(rule.contains("2024-01-05T09:00:00Z")).toBe(false);
  });

  it("has the changed event of one", () => {
    for (const [lines, date] of [
      ["DTSTART:20240106T090000Z", "2024-01-06T09:00:00Z"],
      ["DTSTART:20240105T090000Z", "2024-01-05T09:00:00Z"],
    ] as const) {
      expect(changedPeriod(lines).count).toBe(3);
      expect(changedPeriod(lines).contains(date)).toBe(true);
    }

    expect(changedPeriod("DTSTART:20240105T090000Z\nSTATUS:CANCELLED").count).toBe(2);
  });
});

const excludedEvent = (master: string, event: string, day = false) => {
  const on = (date: number) => (day ? `;VALUE=DATE:202401${date}` : `:202401${date}T090000Z`);

  return yuga.recurrence(
    [
      "BEGIN:VCALENDAR",
      `BEGIN:VEVENT\nUID:a\nDTSTART${on(10)}\nRRULE:FREQ=DAILY;COUNT=3\nEXDATE${on(11)}${master}\nEND:VEVENT`,
      `BEGIN:VEVENT\nUID:a\nRECURRENCE-ID${on(11)}\nDTSTART${on(11)}${event}\nSUMMARY:b\nEND:VEVENT`,
      "END:VCALENDAR",
    ].join("\n")
  );
};

describe("events at excluded dates", () => {
  it("takes place at the same time and length, unless cancelled", () => {
    for (const [master, event, day] of [
      ["\nDTEND:20240110T100000Z", "\nDTEND:20240111T100000Z", false],
      ["\nDURATION:PT1H", "\nDURATION:PT1H", false],
      ["\nDTEND:20240110T100000Z", "\nDURATION:PT1H", false],
      ["", "", false],
      ["\nDTEND;VALUE=DATE:20240111", "\nDTEND;VALUE=DATE:20240112", true],
      ["\nDURATION:P1D", "\nDURATION:P1D", true],
      ["", "", true],
    ] as const) {
      expect(excludedEvent(master, event, day).count, `${master}${event}`).toBe(3);
      expect(excludedEvent(master, `${event}\nSTATUS:CANCELLED`, day).count, `${event}`).toBe(2);
    }
  });
});

const everyTwoHours = () =>
  yuga.recurrence(
    { frequency: "hourly", interval: 2, until: "2024-12-01T00:00:00Z" },
    yuga.tz("2024-01-10 09:00", "Australia/Adelaide")
  );
const gapPair = () =>
  ["2024-10-06 01:00", "2024-10-06 03:00"].map((date) => yuga.tz(date, "Australia/Adelaide"));

describe("overrides and exclude of a rule with an interval in another zone", () => {
  it.each(["America/New_York", "Europe/Paris", "Europe/London"])("merges none in %s", (zone) => {
    const [first, second] = gapPair();
    const resized = asValid(
      everyTwoHours().with({
        overrides: [
          { date: first!, duration: "PT5M" },
          { date: second!, duration: "PT9M" },
        ],
      })
    ).tz(zone);

    expect(
      asValid(resized)
        .options.overrides.map(({ duration }) => duration)
        .toSorted()
    ).toEqual(["PT5M", "PT9M"]);
    expect(
      asValid(asValid(everyTwoHours().with({ exclude: [first!, second!] })).tz(zone)).options
        .exclude
    ).toHaveLength(2);
  });

  it.each(<const>[
    ["hourly", 2, undefined],
    ["hourly", 5, undefined],
    ["minutely", 45, undefined],
    ["hourly", 2, [1, 2, 3, 4]],
    ["minutely", 90, [1, 2, 3, 4]],
  ])("keeps their number, %s every %i with byHour %j", (frequency, interval, byHour) => {
    for (const byMinute of [undefined, [0, 30]]) {
      const own = yuga.recurrence(
        { frequency, interval, byHour, byMinute, count: 1500 },
        yuga.tz("2024-01-10 01:00", "Australia/Adelaide")
      );
      const all = own.all();
      // NOTE: Dates next to each other all year, the ones around the clock changes among them.
      const dates = all.filter((_, index) => index % 7 < 2);
      const edited = own.with({
        exclude: all.filter((_, index) => index % 7 === 4),
        overrides: dates.map((date) => ({ date, duration: <const>"PT5M" })),
      });

      for (const zone of ["America/New_York", "Europe/London", "Australia/Lord_Howe", "UTC"]) {
        const there = asValid(edited).tz(zone);

        expect(there.isValid(), `${zone}`).toBe(true);
        expect(asValid(there).options.overrides.length, `${zone}`).toBe(
          asValid(edited).options.overrides.length
        );
        expect(
          new Set(asValid(there).options.exclude.map((date) => date.valueOf())).size,
          `${zone}`
        ).toBe(asValid(edited).options.exclude.length);
      }
    }
  });
});

// NOTE: Small random rules with every kind of change, moved through chains of zones.
const changedRules = (cases: number) => {
  const zones = ["America/Havana", "Europe/London", "UTC", "Australia/Lord_Howe", "Asia/Tokyo"];
  const frequencies = [
    "yearly",
    "monthly",
    "weekly",
    "daily",
    "hourly",
    "minutely",
    "secondly",
  ] as const;
  const failures: string[] = [];
  let seed = 1;
  const below = (limit: number) => {
    seed = (seed * 48271) % 2147483647;

    return seed % limit;
  };

  for (let index = 0; index < cases; index++) {
    const frequency = frequencies[below(7)]!;
    const options: yugaType.RecurrenceOptions = {
      frequency,
      interval: 1 + below(3),
      count: 8 + below(12),
      byHour: below(3) ? undefined : [1, 2, 3, 9],
      byMinute: below(3) ? undefined : [0, 30],
    };
    const from = zones[below(zones.length)]!;
    const start = asValid(asValid(yuga.tz("2024-01-01 01:00", from).add(below(360), "day")));
    const plain = yuga.recurrence(options, start);
    const own = plain.all();
    const there = asValid(yuga.recurrence(options, start).tz(zones[below(zones.length)]!)).all();
    const excluded: yugaType.Yuga[] = [];
    const overrides: { date: yugaType.Yuga; start?: yugaType.Yuga; duration: `PT${number}S` }[] =
      [];
    const starts: yugaType.Yuga[] = [];

    for (let slot = 0; slot < own.length; slot++) {
      const date = own[slot]!;
      const choice = below(6);

      if (choice === 0) excluded.push(date);
      else if (choice === 1) overrides.push({ date, duration: `PT${slot + 1}S` });
      else if (choice === 2) {
        const to = below(2)
          ? own[below(own.length)]!
          : asValid(asValid(date.add(below(5) - 2, "hour")));

        if (epoch(to) !== epoch(date) && starts.every((other) => epoch(other) !== epoch(to))) {
          starts.push(to);
          overrides.push({ date, start: to, duration: `PT${slot + 1}S` });
        }
      }
    }

    const dates = [
      there[below(there.length)]!,
      asValid(asValid(own[0]!.add(1000 + below(3), "day"))),
    ].filter((date) => own.every((other) => epoch(other) !== epoch(date)));
    let rule = plain.with({ exclude: excluded, overrides, dates });

    if (!rule.isValid()) continue;

    for (let step = 1 + below(3); step > 0; step--) {
      const zone = zones[below(zones.length)]!;
      const before = rule;

      rule = rule.tz(zone);

      const fail = (what: string) => failures.push(`${index} ${frequency} ${zone}: ${what}`);

      if (!rule.isValid()) {
        fail("invalid");
        break;
      }

      for (const date of [...dates, ...starts]) {
        if (!rule.contains(date)) fail(`gone ${date.toISOString()}`);
      }

      const seconds = new Set(rule.options.overrides.map(({ duration }) => duration));
      // NOTE: A length alone whose occurrence the pattern lost falls when its moment is another's.
      const claimed = new Set(
        [
          ...(<yugaType.Yuga[]>(<object>rule.options.exclude)),
          ...rule.options.dates,
          ...rule.options.overrides.flatMap(({ date, start: to }) => [date, to]),
        ].map(epoch)
      );

      for (const { date, start: to, duration } of before.options.overrides) {
        if (seconds.has(duration) || (epoch(date) === epoch(to) && claimed.has(epoch(date)))) {
          continue;
        }

        fail(`lost ${duration} of ${date.toISOString()}`);
      }

      const out = new Set((<yugaType.Yuga[]>(<object>rule.options.exclude)).map(epoch));

      for (const { date, start: to } of rule.options.overrides) {
        if (epoch(date) === epoch(to) && out.has(epoch(date))) {
          fail(`excluded ${date.toISOString()}`);
        }
      }
    }
  }

  return failures;
};

describe("changed occurrences through chains of zones", () => {
  it("neither merge nor disappear nor come back", () => {
    expect(changedRules(600)).toEqual([]);
  });
});

type AnyRule = Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>;

const daysIn = (rule: AnyRule) => rule.all().map(({ day }) => day);
const instantsOf = (rule: AnyRule) => rule.all().map((date) => inUtc(date).toISOString());

// NOTE: The global is gone, as without a polyfill: a stub of `undefined` would give a `TypeError`.
const withoutTemporal = () => {
  const { Temporal: temporal } = globalThis;

  Reflect.deleteProperty(globalThis, "Temporal");
  onTestFinished(() => {
    globalThis.Temporal = temporal;
  });
};

const on15 = (moved: Rule) =>
  moved
    .all()
    .filter((date) => date.month === 3 && date.day === 15)
    .map((date) => [date.toISOString(), moved.duration(date)?.toISOString()]);

describe("text dates of a rule in the system's zone, with a default zone", () => {
  const east = yuga.tz.default("Pacific/Kiritimati");

  it("should read them in the rule's zone", () => {
    stubSystemZone("America/New_York");

    const dates = east
      .recurrence({ frequency: "daily", allDay: true, count: 4 }, "2024-05-14")
      .local();

    expect(daysIn(dates)).toEqual([14, 15, 16, 17]);
    expect(daysIn(asValid(dates.cancel("2024-05-16")))).toEqual([14, 15, 17]);
    expect(daysIn(asValid(dates.move("2024-05-16", "2024-05-20")))).toEqual([14, 15, 17, 20]);
    expect(daysIn(asValid(dates.with({ exclude: ["2024-05-16"] })))).toEqual([14, 15, 17]);
    expect(daysIn(asValid(dates.with({ until: "2024-05-16", count: null })))).toEqual([14, 15, 16]);
    expect(dates.contains("2024-05-17")).toBe(true);
    expect(dates.contains("2024-05-13")).toBe(false);

    const start = east("2024-05-14T09:00:00-04:00").local();
    const timed = east.recurrence({ frequency: "daily", count: 4 }, start);

    expect(timed.contains("2024-05-15 09:00")).toBe(true);
    expect(timed.next("2024-05-15 08:00")!.day).toBe(15);
    expect(timed.between("2024-05-15 08:00", "2024-05-16 10:00").map(({ day }) => day)).toEqual([
      15, 16,
    ]);
    // NOTE: Text with an offset keeps its moment.
    expect(timed.contains("2024-05-15T13:00:00Z")).toBe(true);
    // NOTE: To the nanosecond.
    expect(timed.contains("2024-05-15T09:00:00.000000001")).toBe(false);
    expect(timed.next("2024-05-15T09:00:00.000000001", true)!.day).toBe(16);
    expect(timed.previous("2024-05-15T09:00:00.000000001")!.day).toBe(15);
  });
});

describe("toString of a rule in the system's zone, with a default zone", () => {
  const east = yuga.tz.default("Pacific/Kiritimati");

  it("should read back as the same rule", () => {
    stubSystemZone("America/New_York");

    const start = east("2024-05-14T09:00:00-04:00").local();

    for (const options of [
      { frequency: "daily", count: 3 },
      { frequency: "daily", allDay: true, count: 3 },
      { frequency: "daily", until: "2024-05-18 09:00", exclude: ["2024-05-15 09:00"] },
    ] as const) {
      const rule = east.recurrence(options, start);
      const text = rule.toString();

      for (const back of [east.recurrence(text), east.recurrence(text, undefined, true)]) {
        expect(instantsOf(back)).toEqual(instantsOf(rule));
        expect(back.options.start.day).toBe(rule.options.start.day);
        expect(back.toString()).toBe(text);
      }
    }
  });

  it("should give the same moments on another computer", () => {
    stubSystemZone("America/New_York");

    // NOTE: The second 01:30 of the fall back, as the `until` and as an added date.
    const again = yuga("2024-11-03T01:30:00-05:00");
    const rules = [
      yuga.recurrence({ frequency: "daily", count: 3 }, "2024-05-14 09:00"),
      east.recurrence({ frequency: "daily", count: 3 }, east("2024-05-14T09:00:00-04:00").local()),
      yuga.recurrence({ frequency: "daily", until: again }, "2024-11-01 01:30"),
      yuga.recurrence(
        {
          frequency: "daily",
          count: 5,
          dates: [again, "2024-12-01 09:00"],
          exclude: ["2024-11-02 09:00"],
        },
        "2024-11-01 09:00"
      ),
      yuga.recurrence(
        {
          frequency: "daily",
          count: 4,
          overrides: [
            { date: "2024-05-15 09:00", start: "2024-05-15 11:00" },
            { date: "2024-05-16 09:00", duration: "PT2H" },
          ],
        },
        "2024-05-14 09:00"
      ),
    ];
    const written = rules.map((rule) => ({
      text: rule.toString(),
      json: JSON.stringify(rule),
      moments: instantsOf(rule),
    }));

    expect(written[0]!.text).toBe(
      "DTSTART;TZID=America/New_York:20240514T090000\nRRULE:FREQ=DAILY;COUNT=3"
    );
    expect(written[1]!.text).toBe(written[0]!.text);
    expect(written[2]!.text).toContain("UNTIL=20241103T063000Z");
    expect(written[3]!.text).toContain("\nRDATE:20241103T063000Z");
    expect(written[3]!.text).toContain("\nEXDATE;TZID=America/New_York:20241102T090000");
    expect(written[4]!.text).toContain("\nRDATE;TZID=America/New_York;VALUE=PERIOD:");

    stubSystemZone("Asia/Tokyo");

    for (const { text, json, moments } of written) {
      for (const back of [
        yuga.recurrence(text),
        yuga.recurrence(text, undefined, true),
        east.recurrence(structuredClone(JSON.parse(json) as string)),
      ]) {
        expect(back.timeZoneId).toBe("America/New_York");
        expect(instantsOf(back)).toEqual(moments);
        expect(back.toString()).toBe(text);
      }
    }
  });

  it("should write a rule in a UTC system zone as a UTC rule", () => {
    stubSystemZone("UTC");

    const rule = yuga.recurrence(
      { frequency: "daily", until: "2024-05-16 09:00", exclude: ["2024-05-15 09:00"] },
      "2024-05-14 09:00"
    );

    expect(rule.toString()).toBe(
      "DTSTART:20240514T090000Z\nRRULE:FREQ=DAILY;UNTIL=20240516T090000Z\nEXDATE:20240515T090000Z"
    );
  });
});

const keepsItsText = (rule: AnyRule) => {
  const text = rule.toString();

  for (const back of [yuga.recurrence(text), yuga.recurrence(text, undefined, true)]) {
    expect(instantsOf(back)).toEqual(instantsOf(rule));
    expect(back.toString()).toBe(text);
  }
};

describe("toString of the second time of a repeated hour", () => {
  // NOTE: London repeats 01:00 to 02:00 on 2024-10-27, 01:30Z is the second 01:30.
  const zone = "Europe/London";
  const second = "2024-10-27T01:30:00.000Z";

  it("should keep the moment of an added date, an excluded one and an override's start", () => {
    const start = yuga.tz("2024-10-26T12:00", zone);
    const added = yuga.recurrence({ frequency: "daily", count: 1, dates: [second] }, start);

    expect(instantsOf(added)[1]).toBe(second);
    keepsItsText(added);

    const hourly = yuga.recurrence(
      { frequency: "secondly", interval: 1800, count: 8 },
      yuga.tz("2024-10-27T00:00", zone)
    );
    // NOTE: It excludes nothing the pattern makes, the first 01:30 (00:30Z) stays.
    const excluded = hourly.with({ exclude: [second] });

    expect(instantsOf(asValid(excluded))).toContain("2024-10-27T00:30:00.000Z");
    keepsItsText(asValid(excluded));

    const daily = yuga.recurrence({ frequency: "daily", count: 3 }, start);
    const moved = daily.move("2024-10-27 12:00", second);
    const resized = daily.move("2024-10-27 12:00", second, { duration: "PT2H" });

    for (const rule of [moved, resized]) {
      expect(instantsOf(asValid(rule))).toContain(second);
      keepsItsText(asValid(rule));
    }
  });
});

describe("humanize of moved occurrences", () => {
  const rule = yuga.recurrence({ frequency: "weekly", count: 4 }, "2024-05-15 09:00");
  const moved = rule.move("2024-05-22 09:00", "2024-05-23 14:00");

  it("should say that an occurrence moved, not that a date was added and one excluded", () => {
    expect(asValid(moved).humanize()).toBe(
      "every week on Wednesday at 9:00 AM for 4 times with 1 moved date"
    );
    expect(asValid(asValid(moved).move("2024-05-29 09:00", "2024-05-30 09:00")).humanize()).toBe(
      "every week on Wednesday at 9:00 AM for 4 times with 2 moved dates"
    );
    expect(asValid(asValid(moved).cancel("2024-05-29 09:00")).humanize()).toBe(
      "every week on Wednesday at 9:00 AM for 4 times excluding 1 date with 1 moved date"
    );
  });

  it("should say it in a locale's words", async () => {
    const { default: pack } = await import("@/locale/recurrence/fr.js");
    const french = typedFactory(core.with(recurrence)).locale("fr", [pack]);

    expect(french.recurrence(asValid(moved).options).humanize()).toContain("avec 1 date déplacée");
  });
});

describe("without Temporal", () => {
  it("should throw core's ReferenceError for a rule that needs it", () => {
    const calendars = typedFactory(core.with(recurrence, chronology));
    // NOTE: A year no other test reads, the calendar keeps the ones it has read.
    const start = calendars.utc("2387-05-15 09:00");

    withoutTemporal();

    // NOTE: A casing no other test uses, core keeps the time zones it has read by their text.
    expect(() =>
      yuga.recurrence("DTSTART;TZID=aNtArCtIcA/tRoLl:20240515T090000\nRRULE:FREQ=DAILY;COUNT=2")
    ).toThrow(ReferenceError);
    expect(() =>
      calendars.recurrence({ frequency: "monthly", count: 2, calendar: "persian" }, start)
    ).toThrow(ReferenceError);
  });
});

describe("a date in both dates and exclude that the pattern makes", () => {
  it("should stay excluded in another zone, across a clock change", () => {
    const day = "2024-03-15 09:00";
    const rule = yuga.recurrence(
      { frequency: "daily", count: 90, dates: [day], exclude: [day] },
      yuga.tz("2024-01-01 09:00", "Europe/London")
    );
    const moved = rule.tz("America/Havana");

    expect(rule.all().filter((date) => date.month === 3 && date.day === 15)).toEqual([]);
    expect(moved.all().filter((date) => date.month === 3 && date.day === 15)).toEqual([]);
    expect(moved.count).toBe(rule.count);
  });
});

describe("changed occurrences that land on another moment in a new zone", () => {
  // NOTE: London daily at 09:00, New York's pattern is at 04:00: 08:00Z on 15 March, between their
  // clock changes, and London's own offset is 0 then.
  const rule = yuga.recurrence(
    { frequency: "daily", count: 20 },
    yuga.tz("2024-03-01 09:00", "Europe/London")
  );
  it("should keep a changed occurrence off an excluded moment that is no occurrence", () => {
    const changed = asValid(
      rule.move("2024-03-15 09:00", "2024-03-15 09:00", { duration: "PT2H" })
    ).with({ exclude: ["2024-03-15 08:00"] });

    expect(on15(asValid(changed).tz("America/New_York"))).toEqual([
      ["2024-03-15T09:00:00.000Z", "PT2H"],
    ]);
  });

  it("should keep a length of its own where a moved start lands on the new occurrence", () => {
    const changed = asValid(
      rule.move("2024-03-15 09:00", "2024-03-15 09:00", { duration: "PT2H" })
    ).move("2024-03-13 09:00", "2024-03-15 08:00");

    expect(on15(asValid(changed).tz("America/New_York"))).toContainEqual([
      "2024-03-15T09:00:00.000Z",
      "PT2H",
    ]);
  });
});

describe("humanize of moved occurrences with a pack that has no phrase for them", () => {
  it("should write what Intl gives, not English", async () => {
    const { default: pack } = await import("@/locale/recurrence/fr.js");
    const { movedDates: _, ...words } = pack.recurrence;
    const french = typedFactory(core.with(recurrence)).locale("fr-x-x2", [
      <typeof pack>{ ...pack, tag: "fr-x-x2", recurrence: words },
    ]);
    const rule = french
      .recurrence({ frequency: "weekly", count: 4 }, "2024-05-15 09:00")
      .move("2024-05-22 09:00", "2024-05-23 14:00");

    expect(asValid(rule).humanize()).toContain("↔1");
    expect(asValid(rule).humanize()).not.toContain("moved");
  });
});

describe("recurrence contains with microseconds and lengths of their own", () => {
  const rule = (duration: "PT30M" | null, own: "PT1H" | "PT0S") =>
    yuga.recurrence({
      start: yuga.utc("2024-05-13 09:00"),
      frequency: "daily",
      count: 3,
      ...(duration && { duration }),
      overrides: [{ date: yuga.utc("2024-05-14 09:00"), duration: own }],
    });
  const after = yuga.utc("2024-05-14 09:00").add(1, "us");

  it("should be in an occurrence with a length that starts just before", () => {
    expect(rule(null, "PT1H").contains(after)).toBe(true);
    expect(rule("PT30M", "PT1H").contains(after)).toBe(true);
  });

  it("should be past an occurrence of no length", () => {
    expect(rule(null, "PT0S").contains(after)).toBe(false);
    expect(rule("PT30M", "PT0S").contains(after)).toBe(false);
    expect(rule("PT30M", "PT0S").contains(yuga.utc("2024-05-14 09:00"))).toBe(true);
  });
});

describe("recurrence intervals of a range reversed by nanoseconds", () => {
  const rule = typedFactory(core.with(recurrence, durations, intervalAddon)).recurrence(
    "DTSTART:20240513T090000Z\nDURATION:PT1H\nRRULE:FREQ=DAILY;COUNT=3"
  );
  const moment = core.utc("2024-05-14 09:30");

  it("should have none", () => {
    expect(rule.intervals(asValid(moment).add(2, "ns"), asValid(moment).add(1, "ns"))).toEqual([]);
    expect(rule.intervals(asValid(moment).add(1, "ns"), asValid(moment).add(2, "ns"))).toHaveLength(
      1
    );
  });
});

describe("an invalid rule", () => {
  const made = core.with(recurrence);

  it("should say why it is invalid, and keep it through its methods", () => {
    const rule = made.recurrence("nope");

    expect((<yugaType.Recurrence.Invalid>rule).reason).toBe("unreadable");
    expect(
      (<yugaType.Recurrence.Invalid>(<object>(<yugaType.Recurrence>(<object>rule)).locale("fr")))
        .reason
    ).toBe("unreadable");
  });

  it("should have no reason when valid", () => {
    expect((<{ reason?: null }>made.recurrence("FREQ=DAILY")).reason).toBeNull();
  });

  it("should give the fallback of `or` only when invalid", () => {
    const valid = made.recurrence("FREQ=DAILY", "2024-01-01").or(null)!;
    const invalid = made.recurrence("nope");

    expect(valid.or(null)).toBe(valid);
    expect(invalid.or(valid)).toBe(valid);
    expect(invalid.or(null)).toBeNull();
  });
});

const why = (rule: yugaType.Recurrence | yugaType.Recurrence.Invalid) =>
  (<yugaType.Recurrence.Invalid>rule).reason;

describe("why a rule is invalid", () => {
  const made = core.with(recurrence);
  // NOTE: A meeting as Outlook on the desktop writes it, with Windows' name of the time zone.
  const outlook = (start: string, ...lines: string[]) =>
    vcalendar(
      "METHOD:REQUEST",
      "PRODID:Microsoft Exchange Server 2010",
      "BEGIN:VTIMEZONE",
      "TZID:Pacific Standard Time",
      "BEGIN:STANDARD",
      "DTSTART:16010101T020000",
      "TZOFFSETFROM:-0700",
      "TZOFFSETTO:-0800",
      "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11",
      "END:STANDARD",
      "END:VTIMEZONE",
      vevent(
        "RRULE:FREQ=WEEKLY;UNTIL=20240930T130000Z;INTERVAL=1;BYDAY=TU",
        "UID:040000008200E00074C5B7101A82E008000000000000000000000000000000000000",
        "SUMMARY;LANGUAGE=en-US:Planning",
        start,
        ...lines
      )
    );
  const known = 'DTSTART;TZID="America/Los_Angeles":20240514T090000';

  it.each([
    ["DTSTART", outlook('DTSTART;TZID="Pacific Standard Time":20240514T090000')],
    ["EXDATE", outlook(known, "EXDATE;TZID=Pacific Standard Time:20240521T090000")],
    ["RDATE", outlook(known, "RDATE;TZID=Pacific Standard Time:20240522T090000")],
    [
      "RECURRENCE-ID",
      vcalendar(
        vevent("RRULE:FREQ=WEEKLY;COUNT=3", known),
        vevent("RECURRENCE-ID;TZID=Pacific Standard Time:20240521T090000", known)
      ),
    ],
  ])("should name the unknown time zone of a %s", (_, text) => {
    expect(why(made.recurrence(text))).toBe("unknown-zone");
  });

  it("should read the same event with an IANA time zone", () => {
    expect(made.recurrence(outlook(known)).isValid()).toBe(true);
  });

  it.each<[string, () => yugaType.Recurrence | yugaType.Recurrence.Invalid, string]>([
    [
      "a time zone it moves to",
      () => made.recurrence(outlook(known)).or(null)!.tz("Pacific Standard Time"),
      "unknown-zone",
    ],
    [
      "a start in an unknown time zone",
      () => made.recurrence("FREQ=DAILY", <never>made.tz("2024-05-14", "Nowhere/City")),
      "unknown-zone",
    ],
    [
      "a start past the years",
      () => made.recurrence("FREQ=DAILY", "+020000-01-01"),
      "out-of-range",
    ],
    ["a start past the dates", () => made.recurrence("FREQ=DAILY", 9e15), "out-of-range"],
    [
      "an until past the years",
      () => made.recurrence({ frequency: "daily", start: "2024-01-01", until: "+020000-01-01" }),
      "out-of-range",
    ],
    ["a start it can't read", () => made.recurrence("FREQ=DAILY", "soon"), "unreadable"],
    [
      "a move of no occurrence",
      () =>
        made
          .recurrence("FREQ=DAILY;COUNT=2", "2024-05-14")
          .or(null)!
          .move("2025-01-01", "2025-01-02"),
      "unreadable",
    ],
  ])("should say why: %s", (_, build, reason) => {
    expect(why(build())).toBe(reason);
  });
});

// NOTE: Typed as text is, its values are read as text here.
const readRuleOf = (given: string | Parameters<typeof yuga.recurrence>[0], start?: core.Yuga) =>
  asValid(yuga.recurrence(<string>given, start));
const texts = (rule: { all: () => readonly { toString(): string }[] }) => rule.all().map(String);
const contentLines = (...own: string[]) => own.join("\r\n");
// NOTE: One event of a calendar file that repeats, and the events that change it.
const calendarOfEvents = (...events: string[][]) =>
  contentLines(
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...events.flatMap((event) => ["BEGIN:VEVENT", "UID:sample"].concat(event, "END:VEVENT")),
    "END:VCALENDAR"
  );

const readsBack = (rule: ReturnType<typeof readRuleOf>) => {
  const again = readRuleOf(rule.toString());

  expect(again.isValid()).toBe(true);
  expect(again.kind).toBe(rule.kind);
  expect(texts(again)).toEqual(texts(rule));
  expect(again.toString()).toBe(rule.toString());
};

describe("Rules without a time zone, their kinds", () => {
  // NOTE: The rules this block makes are valid, of the kind a test says.

  it("takes the kind from the start and allDay", () => {
    const daily = { frequency: "daily", count: 2 } as const;
    const moment = yuga.tz("2024-05-10 23:30", "Pacific/Kiritimati");

    expect(readRuleOf(daily, moment).kind).toBe("zoned");
    expect(readRuleOf(daily, <core.Yuga>(<object>yuga.plainDate("2024-05-10"))).kind).toBe("date");
    expect(
      readRuleOf(daily, <core.Yuga>(<object>yuga.plainDateTime("2024-05-10 23:30"))).kind
    ).toBe("date-time");
    // NOTE: The date the start shows in its own zone, not the one of the moment elsewhere.
    expect(texts(readRuleOf({ ...daily, allDay: true }, moment))).toEqual([
      "2024-05-10",
      "2024-05-11",
    ]);
    expect(
      readRuleOf(
        { ...daily, allDay: true },
        <core.Yuga>(<object>yuga.plainDateTime("2024-05-10 23:30"))
      ).kind
    ).toBe("date");
  });

  it.each([
    [
      "Google Calendar, an all-day series with a moved and a cancelled day",
      calendarOfEvents(
        [
          "DTSTART;VALUE=DATE:20240510",
          "DTEND;VALUE=DATE:20240511",
          "RRULE:FREQ=WEEKLY;COUNT=4;BYDAY=FR",
          "EXDATE;VALUE=DATE:20240517",
          "DTSTAMP:20240501T000000Z",
          "STATUS:CONFIRMED",
          "TRANSP:TRANSPARENT",
        ],
        [
          "DTSTART;VALUE=DATE:20240525",
          "DTEND;VALUE=DATE:20240526",
          "RECURRENCE-ID;VALUE=DATE:20240524",
          "STATUS:CONFIRMED",
        ]
      ),
      "date",
      ["2024-05-10", "2024-05-25", "2024-05-31"],
    ],
    [
      "Apple Calendar, a birthday",
      calendarOfEvents([
        "DTSTART;VALUE=DATE:20240229",
        "DTEND;VALUE=DATE:20240301",
        "RRULE:FREQ=YEARLY;UNTIL=20320229",
        "SUMMARY:Birthday",
        "SEQUENCE:0",
      ]),
      "date",
      ["2024-02-29", "2028-02-29", "2032-02-29"],
    ],
    [
      "Apple Calendar, a floating reminder with a moved time",
      calendarOfEvents(
        [
          "DTSTART:20240510T073000",
          "DTEND:20240510T080000",
          "RRULE:FREQ=DAILY;COUNT=3",
          "SEQUENCE:0",
        ],
        ["DTSTART:20240511T090000", "DTEND:20240511T093000", "RECURRENCE-ID:20240511T073000"]
      ),
      "date-time",
      ["2024-05-10T07:30:00", "2024-05-11T09:00:00", "2024-05-12T07:30:00"],
    ],
    [
      "Outlook, an all-day series",
      calendarOfEvents([
        "DTSTART;VALUE=DATE:20240506",
        "DTEND;VALUE=DATE:20240508",
        "RRULE:FREQ=MONTHLY;UNTIL=20240806;BYDAY=MO;BYSETPOS=1;WKST=SU",
        "X-MICROSOFT-CDO-ALLDAYEVENT:TRUE",
        "X-MICROSOFT-CDO-BUSYSTATUS:FREE",
        "PRIORITY:5",
      ]),
      "date",
      ["2024-05-06", "2024-06-03", "2024-07-01", "2024-08-05"],
    ],
  ])("reads and writes back %s", (_name, text, type, expected) => {
    const rule = readRuleOf(text);

    expect(rule.isValid()).toBe(true);
    expect(rule.kind).toBe(type);
    expect(texts(rule)).toEqual(expected);
    expect(rule.toString()).not.toMatch(/TZID|\dZ|X-YUGA/);
    readsBack(rule);
  });

  it.each([
    contentLines(
      "DTSTART;VALUE=DATE:20240510",
      "RRULE:FREQ=DAILY;UNTIL=20240512",
      "RDATE;VALUE=DATE:20240601",
      "EXDATE;VALUE=DATE:20240511"
    ),
    contentLines(
      "DTSTART:20240510T093000",
      "RRULE:FREQ=DAILY;UNTIL=20240512T093000",
      "RDATE:20240601T100000",
      "EXDATE:20240511T093000"
    ),
  ])("writes floating text as it was read (case %#)", (text) => {
    expect(readRuleOf(text).toString()).toBe(text.replaceAll("\r\n", "\n"));
  });

  it.each([yuga.plainDate("2024-05-10"), yuga.plainDateTime("2024-05-10 09:30")])(
    "keeps overrides with their own start and length in the text, from %s",
    (start) => {
      const rule = readRuleOf(
        {
          frequency: "daily",
          count: 5,
          dates: ["2024-05-20 09:30"],
          exclude: ["2024-05-11 09:30"],
          overrides: [
            { date: "2024-05-12 09:30", start: "2024-05-18 09:30", duration: { days: 2 } },
          ],
        },
        <core.Yuga>(<object>start)
      );

      expect(texts(rule).map((date) => date.slice(0, 10))).toEqual([
        "2024-05-10",
        "2024-05-13",
        "2024-05-14",
        "2024-05-18",
        "2024-05-20",
      ]);
      readsBack(rule);
      expect(String(readRuleOf(rule.toString()).duration("2024-05-18 09:30"))).toBe("P2D");
      expect(rule.count).toBe(5);
    }
  );

  // NOTE: Zones at both ends of the offsets, and a day Samoa skipped (2011-12-30).
  it.each(["Pacific/Kiritimati", "Etc/GMT+12", "Pacific/Apia", "Asia/Kathmandu"])(
    "gives the same dates with %s as the default zone",
    (zone) => {
      const own = yuga.tz.default(zone);
      const rule = asValid(
        own.recurrence(
          { frequency: "daily", count: 4 },
          <core.Yuga>(<object>own.plainDate("2011-12-28"))
        )
      );
      const from = Temporal.PlainDate.from("2011-12-28");
      const expected = [0, 1, 2, 3].map((days) => from.add({ days }).toString());

      expect(texts(rule)).toEqual(expected);
      expect(rule.toString()).toBe("DTSTART;VALUE=DATE:20111228\nRRULE:FREQ=DAILY;COUNT=4");
      expect(String(rule.next("2011-12-29"))).toBe("2011-12-30");
      expect(rule.contains(Temporal.PlainDate.from("2011-12-30"))).toBe(true);
    }
  );

  it.each(["Pacific/Apia", "Pacific/Kiritimati", "America/Havana", "Australia/Lord_Howe"])(
    "moves a floating rule to %s at its clock times",
    (zone) => {
      for (const start of ["2011-12-28T09:30", "2024-03-09T00:30", "2024-10-05T02:15"]) {
        const floating = readRuleOf(
          { frequency: "daily", count: 4 },
          <core.Yuga>(<object>yuga.plainDateTime(start))
        );
        const moved = floating.tz(zone);
        const direct = readRuleOf({ frequency: "daily", count: 4 }, yuga.tz(start, zone));
        const list = (rule: typeof moved) =>
          rule.isValid() && rule.kind === "zoned" ? rule.all().map(String) : null;

        expect(moved.kind).toBe("zoned");
        expect(list(moved)).toEqual(list(direct));
      }
    }
  );

  it("agrees with rrule-temporal on the clock times of floating text", () => {
    for (const rrule of [
      "FREQ=DAILY;COUNT=40",
      "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;COUNT=20",
      "FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=14",
      "FREQ=HOURLY;INTERVAL=7;COUNT=30",
    ]) {
      const oracle = new RRuleTemporal({
        rruleString: `DTSTART;TZID=UTC:20240229T233000\nRRULE:${rrule}`,
      });

      expect(texts(readRuleOf(`DTSTART:20240229T233000\nRRULE:${rrule}`))).toEqual(
        oracle.all().map((date) => date.toPlainDateTime().toString())
      );
    }
  });
});

const excludedNine = () =>
  readRuleOf(
    { frequency: "daily", count: 5, exclude: ["2024-01-03 09:00"] },
    <core.Yuga>(<object>yuga.plainDateTime("2024-01-01T09:00"))
  );

describe("a new start of a rule without a zone", () => {
  it.each([
    ["text", () => "2024-01-01 09:00"],
    ["a plain value", () => yuga.plainDateTime("2024-01-01T09:00")],
    ["an ordinary date of a zone", () => yuga.tz("2024-01-01 09:00", "Asia/Tokyo")],
  ])("given as %s keeps the kind and what is excluded", (_name, start) => {
    const moved = asValid(excludedNine().with({ start: <string>start() }));

    expect(moved.kind).toBe("date-time");
    expect(texts(moved)).toEqual(texts(excludedNine()));
    expect(texts(moved)).toHaveLength(4);
  });
});

const marchDays = () =>
  readRuleOf(
    { frequency: "daily", count: 10, allDay: true },
    <core.Yuga>(<object>yuga.plainDate("2024-03-01"))
  );

describe("a moment given to a rule without a zone", () => {
  it.each([
    ["an Instant", () => Temporal.Instant.from("2024-03-05T12:00:00Z")],
    ["text with a Z", () => "2024-03-05T12:00:00Z"],
    ["a number", () => Date.UTC(2024, 2, 5, 12)],
  ])("reads %s by the clock yuga() shows", (_name, moment) => {
    const day = yuga(<string>moment());

    expect(String(marchDays().next(<string>moment(), true))).toBe(
      String(marchDays().next(day.format("YYYY-MM-DDTHH:mm"), true))
    );
    expect(marchDays().contains(<string>moment(), "day")).toBe(true);
    expect(marchDays().previous(<string>moment())).not.toBeNull();
  });
});

describe("iCalendar text of a rule without a zone", () => {
  it.each(["Asia/Tokyo", "America/Los_Angeles"])(
    "reads the changed events of an all-day one with a start in %s",
    (zone) => {
      const text = calendarOfEvents(
        ["UID:a", "DTSTART;VALUE=DATE:20240101", "RRULE:FREQ=DAILY;UNTIL=20240104"],
        ["UID:a", "RECURRENCE-ID;VALUE=DATE:20240102", "DTSTART;VALUE=DATE:20240110"]
      );

      expect(texts(readRuleOf(text, yuga.tz("2024-01-01", zone)))).toEqual(texts(readRuleOf(text)));
    }
  );

  it("counts a floating DTEND by the clock", () => {
    const rule = readRuleOf(
      "DTSTART:20240309T120000\nDTEND:20240310T120000\nRRULE:FREQ=YEARLY;COUNT=2"
    );
    const event = readRuleOf(
      calendarOfEvents([
        "UID:a",
        "DTSTART:20240309T120000",
        "DTEND:20240310T120000",
        "RRULE:FREQ=YEARLY;COUNT=2",
      ])
    );

    expect(String(event.duration())).toBe("PT24H");
    expect(String(rule.duration())).toBe("PT24H");
  });
});

describe("kind", () => {
  it("is undefined for an invalid rule", () => {
    expect(yuga.recurrence("bad").kind).toBeUndefined();
  });
});

const compact = (date: Temporal.PlainDate) => date.toString().replaceAll("-", "");
const textsOf = (parts: object[]) => parts.map(String);
type RuleOf<Kind> = Extract<
  yugaType.Recurrence<"recurrence" | "interval" | "plain">,
  { kind: Kind }
>;

describe("plain intervals of a rule without a time zone (#619)", () => {
  const factory = core.with(recurrence, intervalAddon);
  const systems = ["America/New_York", "UTC", "Pacific/Apia", "Pacific/Kiritimati"];
  const event = (start: Temporal.PlainDate, days: number, rule: string) =>
    factory.recurrence(
      `BEGIN:VEVENT\nDTSTART;VALUE=DATE:${compact(start)}\nDTEND;VALUE=DATE:${compact(
        start.add({ days })
      )}\nRRULE:${rule}\nEND:VEVENT`
    );
  test.prop([
    fc.integer({ min: 0, max: 20_000 }),
    fc.integer({ min: 1, max: 12 }),
    fc.integer({ min: 0, max: 60 }),
    fc.integer({ min: 0, max: 60 }),
    fc.constantFrom(...systems),
  ])(
    "should give the days of an all-day event of a calendar file",
    (skip, days, from, length, system) => {
      // NOTE: A browser stays in its own zone, a page can't set it.
      if (isNode) useSystemZone(system);

      const start = Temporal.PlainDate.from("2000-01-01").add({ days: skip });
      const rule = <RuleOf<"date">>event(start, days, "FREQ=WEEKLY;COUNT=8");
      const first = start.add({ days: from - 10 });
      const last = first.add({ days: length });
      const expected = Array.from({ length: 8 }, (_, week) => start.add({ days: week * 7 }))
        .filter(
          (of) =>
            Temporal.PlainDate.compare(of.add({ days }), first) > 0 &&
            Temporal.PlainDate.compare(of, last) < 0
        )
        .map((of) => `${of}/${of.add({ days })}`);

      expect(textsOf(rule.intervals(first.toString(), last.toString()))).toEqual(expected);

      const range = factory.plainDate.interval(first.toString(), last.toString()).or(null)!;

      expect(textsOf(rule.intervals(range))).toEqual(expected);
      expect(textsOf(rule.between(range))).toEqual(
        Array.from({ length: 8 }, (_, week) => start.add({ days: week * 7 }))
          .filter(
            (of) =>
              Temporal.PlainDate.compare(of, first) >= 0 && Temporal.PlainDate.compare(of, last) < 0
          )
          .map(String)
      );
    }
  );

  it("should give date and time intervals of a floating rule", () => {
    const rule = <RuleOf<"date-time">>(
      factory.recurrence("DTSTART:20240329T100000\nDURATION:PT90M\nRRULE:FREQ=DAILY;COUNT=3")
    );

    for (const system of systems) {
      // NOTE: A browser stays in its own zone, a page can't set it.
      if (isNode) useSystemZone(system);
      expect(textsOf(rule.intervals("2024-03-29T11:00", "2024-03-30T10:00"))).toEqual([
        "2024-03-29T10:00:00/2024-03-29T11:30:00",
      ]);
      expect(textsOf(rule.intervals("2024-03-29T11:00", "2024-03-30T10:00", true))).toHaveLength(2);
    }
    expect(rule.intervals(factory.plainDate.interval("2024-03-29/2024-03-30") as never)).toEqual(
      []
    );
  });

  it("should take moved, excluded and longer occurrences, up to maximumOccurrences", () => {
    const options = <RuleOf<"date">>factory.recurrence({
      frequency: "daily",
      count: 4,
      start: factory.plainDate("2024-05-01"),
      exclude: ["2024-05-02"],
      overrides: [
        { date: "2024-05-03", start: "2024-05-10" },
        { date: "2024-05-04", duration: "P20D" },
      ],
    });

    expect(textsOf(options.intervals("2024-05-01", "2024-05-31"))).toEqual([
      "2024-05-01/2024-05-02",
      "2024-05-04/2024-05-24",
      "2024-05-10/2024-05-11",
    ]);
    // NOTE: A longer one from before the range is in it.
    expect(textsOf(options.intervals("2024-05-20", "2024-05-21"))).toEqual([
      "2024-05-04/2024-05-24",
    ]);

    const capped = <RuleOf<"date">>factory.recurrence({
      frequency: "daily",
      maximumOccurrences: 2,
      start: factory.plainDate("2024-05-01"),
    });

    expect(capped.intervals("2024-05-01", "2024-06-01")).toHaveLength(2);
  });

  it("should have none for a floating rule without a duration, or for another kind of range", () => {
    const floating = <RuleOf<"date-time">>(
      factory.recurrence("DTSTART:20240329T100000\nRRULE:FREQ=DAILY;COUNT=3")
    );
    const dates = <RuleOf<"date">>(
      factory.recurrence("DTSTART;VALUE=DATE:20240329\nRRULE:FREQ=DAILY;COUNT=3")
    );
    const zoned = <RuleOf<"zoned">>(
      factory.recurrence(
        "DTSTART;TZID=Europe/Paris:20240329T100000\nDURATION:PT1H\nRRULE:FREQ=DAILY;COUNT=3"
      )
    );
    const days = factory.plainDate.interval("2024-03-29/2024-04-05").or(null)!;
    const clocks = factory.plainDateTime.interval("2024-03-29/2024-04-05").or(null)!;

    expect(floating.intervals("2024-03-01", "2024-05-01")).toEqual([]);
    expect(floating.between(days as never)).toEqual([]);
    expect(dates.between(clocks as never)).toEqual([]);
    expect(zoned.intervals(days as never)).toEqual([]);
    expect(zoned.between(days as never)).toEqual([]);
    expect(
      zoned
        .intervals("2024-03-29" as never, "2024-04-05" as never)
        .map((of) => (<{ kind: string }>(<object>of)).kind)
    ).toEqual(["zoned", "zoned", "zoned"]);
  });
});

describe("exclusions of whole days and intervals", () => {
  const ranged = core.with(intervalAddon, plainAddon, recurrence);
  const zone = "America/New_York";
  // NOTE: The members these tests read, of rules of every kind.
  type Read = {
    format(form?: string): string;
    valueOf(): number;
  };
  type Skips = {
    all(): Read[];
    between(from: string, to: string): Read[];
    contains(date: string): boolean;
    next(after: string): Read | null;
    previous(before: string): Read | null;
    toString(): string;
    toJSON(): string | null;
    humanize(): string;
    with(options: object): Skips;
    tz(zone: string): Skips;
    cancel(date: string): Skips;
    move(from: string, to: string): Skips;
    options: { exclude: object[] };
  };
  const ruleOf = (input: string | object, from?: string | object, strict?: boolean) =>
    <Skips>(<object>ranged.recurrence(<never>input, <never>from, strict));
  const show = (rule: Skips) => rule.all().map((date) => date.format("MM-DD HH:mm"));
  const zoned = (text: string, tz = zone) => ranged.tz(text, tz);
  const thrice = { frequency: "weekly", count: 3 } as const;
  const start = zoned("2027-03-09 10:00");
  const lines = "DTSTART;TZID=America/New_York:20270309T100000\nRRULE:FREQ=WEEKLY;COUNT=3\n";

  it("should refuse a range that ends before it starts, as text and as an interval", () => {
    const first = ranged.utc("2027-03-14T10:00").or(null)!;
    const reversed = ranged.interval("2027-03-18", "2027-03-16");

    for (const exclude of [["2027-03-18/2027-03-16"], [<never>(<object>reversed)]]) {
      const rule = ranged.recurrence({ frequency: "daily", count: 5, exclude }, first);

      expect(rule.isValid()).toBe(false);
      expect((<yugaType.Recurrence.Invalid>rule).reason).toBe("end-before-start");
    }
  });

  it("a date without a time skips the day", () => {
    for (const day of ["2027-03-16", <never>ranged.plainDate("2027-03-16")]) {
      const rule = ruleOf({ ...thrice, exclude: [day] }, start);

      expect(show(rule)).toStrictEqual(["03-09 10:00", "03-23 10:00"]);
      expect(rule.contains("2027-03-16 10:00")).toBe(false);
      expect(rule.next("2027-03-10")?.format("MM-DD")).toBe("03-23");
      expect(rule.previous("2027-03-20")?.format("MM-DD")).toBe("03-09");
      expect(rule.toString()).toBe(`${lines}EXDATE;TZID=America/New_York:20270316T100000`);
      expect(show(ruleOf(rule.toString()))).toStrictEqual(show(rule));
      expect(show(ruleOf(rule.toJSON()!))).toStrictEqual(show(rule));
      expect(show(rule.with({}))).toStrictEqual(show(rule));
      expect(show(ruleOf(rule.options))).toStrictEqual(show(rule));
      expect(rule.humanize()).toContain("excluding 1 date");
    }
  });

  it("EXDATE;VALUE=DATE skips the day, strict too", () => {
    for (const strict of [false, true]) {
      const rule = ruleOf(`${lines}EXDATE;VALUE=DATE:20270316`, undefined, strict);

      expect(show(rule)).toStrictEqual(["03-09 10:00", "03-23 10:00"]);
    }
  });

  it("a time removes only its moment", () => {
    const daily = { frequency: "daily", count: 3 } as const;

    for (const exclude of [
      "2027-03-10 00:00",
      zoned("2027-03-10"),
      ranged.plainDateTime("2027-03-10T00:00"),
    ]) {
      const rule = ruleOf({ ...daily, exclude: [exclude] }, start);

      expect(rule.all()).toHaveLength(3);
      expect(rule.toString()).toContain("EXDATE;TZID=America/New_York:20270310T000000");
    }
  });

  it("two occurrences on one day, days without one, and count", () => {
    const rule = ruleOf(
      { frequency: "daily", byHour: [9, 17], count: 6, exclude: ["2027-03-10", "2027-04-01"] },
      zoned("2027-03-09 09:00")
    );

    expect(show(rule)).toStrictEqual(["03-09 09:00", "03-09 17:00", "03-11 09:00", "03-11 17:00"]);
    expect(rule.toString()).toContain(
      "EXDATE;TZID=America/New_York:20270310T090000,20270310T170000"
    );
    expect(rule.toString()).not.toContain("202704");
  });

  it("an interval over one, and a day outside an endless rule's", () => {
    const rule = ruleOf(
      { frequency: "daily", interval: 2, exclude: ["2027-03-12", "2027-03-13"] },
      start
    );

    expect(
      rule.between("2027-03-09", "2027-03-16").map((date) => date.format("MM-DD"))
    ).toStrictEqual(["03-09", "03-11", "03-15"]);
    expect(rule.toString()).toContain("EXDATE;TZID=America/New_York:20270313T100000");
  });

  it("days with a DST change and a skipped midnight", () => {
    const hourly = ruleOf(
      { frequency: "hourly", count: 48, exclude: ["2027-03-14"] },
      zoned("2027-03-13 12:00")
    );

    expect(hourly.all()).toHaveLength(48 - 23);
    expect(show(ruleOf(hourly.toString()))).toStrictEqual(show(hourly));

    const back = ruleOf(
      { frequency: "hourly", count: 48, exclude: ["2027-11-07"] },
      zoned("2027-11-06 12:00")
    );

    // NOTE: The repeated hour is one occurrence.
    expect(back.all()).toHaveLength(48 - 24);
    expect(show(ruleOf(back.toString()))).toStrictEqual(show(back));

    // NOTE: Santiago skips midnight of September 6, 2026.
    const santiago = ruleOf(
      { frequency: "hourly", count: 48, exclude: ["2026-09-06"] },
      zoned("2026-09-05 12:00", "America/Santiago")
    );

    expect(santiago.all().filter((date) => date.format("DD") === "06")).toHaveLength(0);
    expect(santiago.all().filter((date) => date.format("DD") === "05")).toHaveLength(12);
    expect(santiago.all().filter((date) => date.format("DD") === "07")).toHaveLength(13);
  });

  it("all-day and floating rules", () => {
    const days = ruleOf(
      {
        frequency: "daily",
        count: 4,
        exclude: [ranged.interval(ranged.plainDate("2027-03-10"), ranged.plainDate("2027-03-12"))],
      },
      ranged.plainDate("2027-03-09")
    );

    expect(days.all().map(String)).toStrictEqual(["2027-03-09", "2027-03-12"]);

    const floating = ruleOf(
      { frequency: "daily", count: 4, exclude: ["2027-03-10"] },
      ranged.plainDateTime("2027-03-09T10:00")
    );

    expect(floating.all().map((date) => date.format("DD"))).toStrictEqual(["09", "11", "12"]);
    expect(floating.toString()).toContain("EXDATE");
    expect(floating.toString()).toContain(":20270310T100000");
    expect(ruleOf(floating.options).all()).toHaveLength(3);
    expect(floating.with({ count: 5 }).all()).toHaveLength(4);
  });

  it("an override stays with its original date", () => {
    const daily = { frequency: "daily", count: 4 } as const;
    const moved = (exclude: string) =>
      ruleOf(
        {
          ...daily,
          exclude: [exclude],
          overrides: [{ date: "2027-03-10 10:00", start: "2027-03-20 10:00" }],
        },
        start
      );

    // NOTE: As an exact exclusion: the override wins, in and out of the day.
    expect(show(moved("2027-03-10"))).toStrictEqual(show(moved("2027-03-10 10:00")));
    expect(show(moved("2027-03-20"))).toStrictEqual(show(moved("2027-03-20 10:00")));
    expect(show(ruleOf(moved("2027-03-10").toString()))).toStrictEqual(show(moved("2027-03-10")));

    const skipped = ruleOf({ ...daily, exclude: ["2027-03-10"] }, start);

    expect(show(skipped.cancel("2027-03-11 10:00"))).toStrictEqual(["03-09 10:00", "03-12 10:00"]);
    expect(show(skipped.move("2027-03-11 10:00", "2027-03-11 12:00"))).toStrictEqual([
      "03-09 10:00",
      "03-11 12:00",
      "03-12 10:00",
    ]);
  });

  it("intervals are skipped by their starts, the end excluded", () => {
    const daily = { frequency: "daily", count: 7 } as const;
    const holiday = ranged.interval(zoned("2027-03-10 10:00"), zoned("2027-03-12 10:00"));
    const plain = ranged.interval(ranged.plainDate("2027-03-13"), ranged.plainDate("2027-03-15"));
    const rule = ruleOf({ ...daily, exclude: [holiday, plain] }, start);

    expect(show(rule)).toStrictEqual(["03-09 10:00", "03-12 10:00", "03-15 10:00"]);
    expect(rule.previous("2027-03-15")?.format("MM-DD")).toBe("03-12");
    expect(rule.options.exclude).toHaveLength(2);
    expect(show(rule.with({}))).toStrictEqual(show(rule));
    expect(show(ruleOf(rule.toString()))).toStrictEqual(show(rule));
    expect(
      rule
        .tz("Europe/Paris")
        .all()
        .map((date) => date.format("DD"))
    ).toStrictEqual(["09", "12", "15"]);
    expect(rule.humanize()).toContain("excluding 4 dates");

    const empty = ranged.interval(zoned("2027-03-10"), zoned("2027-03-10"));

    expect(ruleOf({ ...daily, exclude: [empty] }, start).all()).toHaveLength(7);
  });

  it("an invalid interval makes an invalid rule with a reason", () => {
    for (const bad of [
      ranged.interval("2027-03-12", "2027-03-10"),
      ranged.interval("nope", "2027-03-10"),
      ranged.interval(ranged.plainDate("nope"), ranged.plainDate("2027-03-10")),
    ]) {
      const rule = ruleOf({ frequency: "daily", exclude: [bad] }, start);

      expect(rule).toHaveProperty("reason", (<{ reason: string }>(<object>bad)).reason);
      expect(rule.toString()).toBe("Invalid Recurrence");
    }
  });

  it("a long interval of a fast rule is passed over", () => {
    const rule = ruleOf(
      {
        frequency: "secondly",
        exclude: [ranged.interval(zoned("2027-03-09 10:00:01"), zoned("9000-01-01"))],
      },
      start
    );

    expect(rule.next("2027-03-09 10:00:01")?.format("YYYY")).toBe("9000");
    expect(rule.previous("9000-01-01")?.valueOf()).toBe(start.valueOf());
    expect(rule.toString()).toBe("Invalid Recurrence");
    expect(rule.toJSON()).toBe("Invalid Recurrence");
  }, 60_000);

  it("conflicts follow skipped days", () => {
    const withConflicts = core.with(recurrence, recurrenceConflicts);
    const rule = (exclude: string[]) =>
      withConflicts
        .recurrence(
          { frequency: "weekly", exclude, duration: "PT1H" },
          <never>withConflicts.tz("2027-03-09 10:00", zone)
        )
        .or(null)!;

    expect(rule(["2027-03-09"]).conflicts(<never>rule([]))).toMatchObject({ conflict: true });
    expect(rule(["2027-03-09"]).conflicts(<never>rule([]).with({ count: 1 }))).toMatchObject({
      conflict: false,
    });
  });

  it("a skipped day stays on its occurrence in another zone", () => {
    const late = ranged.recurrence(
      { frequency: "daily", count: 3, exclude: ["2027-03-10"] },
      <never>zoned("2027-03-09 22:00")
    );
    const moved2 = (<Skips>(<object>late)).tz("Asia/Tokyo");

    expect(show(moved2)).toStrictEqual(["03-10 12:00", "03-12 12:00"]);
  });

  it("a calendar event on a skipped day takes place", () => {
    const rule = ruleOf(
      [
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT",
        "UID:a",
        "DTSTART;TZID=America/New_York:20270309T100000",
        "RRULE:FREQ=DAILY;COUNT=4",
        "EXDATE;VALUE=DATE:20270310",
        "EXDATE;VALUE=DATE:20270311",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "UID:a",
        "RECURRENCE-ID;TZID=America/New_York:20270311T100000",
        "DTSTART;TZID=America/New_York:20270311T100000",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\n")
    );

    expect(show(rule)).toStrictEqual(["03-09 10:00", "03-11 10:00", "03-12 10:00"]);
    expect(show(ruleOf(rule.toString()))).toStrictEqual(show(rule));
  });

  it("until as a plain date includes its day", () => {
    const rule = ruleOf({ frequency: "daily", until: ranged.plainDate("2027-03-11") }, start);

    expect(show(rule)).toStrictEqual(["03-09 10:00", "03-10 10:00", "03-11 10:00"]);
    expect(rule.toString()).toContain("UNTIL=20270312T045959Z");
    expect(show(ruleOf(rule.toString()))).toStrictEqual(show(rule));
    expect(show(rule.with({}))).toStrictEqual(show(rule));

    const floating = ruleOf(
      { frequency: "daily", until: ranged.plainDate("2027-03-11") },
      ranged.plainDateTime("2027-03-09T10:00")
    );

    expect(floating.all()).toHaveLength(3);
    expect(ruleOf({ frequency: "daily", until: zoned("2027-03-11") }, start).all()).toHaveLength(2);
  });

  it("development warns about a time that misses its day's occurrence", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const rule = ruleOf(`${lines}EXDATE:20270316T100000Z`);

      expect(rule.all()).toHaveLength(3);
      expect(warn).toHaveBeenCalledTimes(1);
      ruleOf({ frequency: "daily", exclude: ["2027-03-10 11:00"] }, start);
      expect(warn).toHaveBeenCalledTimes(2);
      ruleOf({ frequency: "daily", exclude: ["2027-03-10 10:00", "2027-03-01 11:00"] }, start);
      ruleOf({ frequency: "daily", exclude: ["2027-03-10"] }, start);
      rule.move("2027-03-09 10:00", "2027-03-09 12:00");
      rule.cancel("2027-03-09 10:00");
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
  });

  const daily = { frequency: "daily" } as const;
  const days = (rule: Skips) => rule.all().map((date) => date.format("MM-DD"));

  it("until as text without a time includes its day, strict too", () => {
    for (const end of ["2027-03-11", <never>ranged.plainDate("2027-03-11")]) {
      for (const strict of [false, true]) {
        const rule = ruleOf({ ...daily, until: end }, start, strict);

        expect(days(rule)).toStrictEqual(["03-09", "03-10", "03-11"]);
        expect(days(ruleOf(rule.toString(), undefined, strict))).toStrictEqual(days(rule));
      }
    }

    expect(days(ruleOf({ ...daily, until: "2027-03-11 09:00" }, start))).toStrictEqual([
      "03-09",
      "03-10",
    ]);

    const text = "DTSTART;TZID=America/New_York:20270309T100000\nRRULE:FREQ=DAILY;UNTIL=20270311";

    for (const strict of [false, true]) {
      expect(days(ruleOf(text, undefined, strict))).toStrictEqual(["03-09", "03-10", "03-11"]);
    }
  });

  // NOTE: Samoa went from December 29 to December 31, 2011.
  it("a day the zone skipped is no day to exclude or to end with", () => {
    const from = zoned("2011-12-28 10:00", "Pacific/Apia");

    for (const day of ["2011-12-30", <never>ranged.plainDate("2011-12-30")]) {
      expect(days(ruleOf({ ...daily, count: 3, exclude: [day] }, from))).toStrictEqual([
        "12-28",
        "12-29",
        "12-31",
      ]);
      expect(days(ruleOf({ ...daily, until: day }, from))).toStrictEqual(["12-28", "12-29"]);
    }
  });

  const year = () => ranged.interval(zoned("2027-01-01"), zoned("2028-01-01"));

  it("humanize never throws, and counts the occurrences skipped", () => {
    const all = ranged.interval(ranged.tz(-8.64e15, "UTC"), ranged.tz(8.64e15, "UTC"));
    const ever = ruleOf({ ...daily, exclude: [all] }, start);

    expect(ever.humanize()).toContain("excluding 1000+ dates");
    expect(ever.tz("Asia/Tokyo").humanize()).toContain("excluding");

    const monday = zoned("2027-03-08 10:00");
    const holiday = ranged.interval("2027-05-01", "2027-05-06");

    expect(ruleOf({ frequency: "weekly", exclude: [holiday] }, monday).humanize()).toContain(
      "excluding 1 date"
    );
    expect(
      ruleOf({ ...daily, exclude: ["2027-03-16 10:00", "2027-03-16"] }, start).humanize()
    ).toContain("excluding 1 date");
    // NOTE: Past the end of the rule, nothing is skipped.
    expect(ruleOf({ ...daily, count: 3, exclude: ["2027-05-01"] }, start).humanize()).not.toContain(
      "excluding"
    );
    expect(ruleOf({ ...daily, exclude: [year()] }, start).humanize()).toContain(
      "excluding 298 dates"
    );
  });

  it("options give days back as days, and read back the same through JSON", () => {
    const holiday = ranged.interval("2027-03-12", "2027-03-14");
    const plainly = ranged.plainDate.interval("2027-03-15", "2027-03-16");
    const rule = ruleOf({ ...daily, count: 10, exclude: ["2027-03-10", holiday, plainly] }, start);
    const stored = <object>JSON.parse(JSON.stringify(rule.options));

    expect(rule.options.exclude[0]).toBe("2027-03-10");
    expect(days(ruleOf(stored))).toStrictEqual(days(rule));
    expect(days(ruleOf(rule.options, start))).toStrictEqual(days(rule));

    const moved = rule.tz("Asia/Tokyo");

    expect(days(ruleOf(<object>JSON.parse(JSON.stringify(moved.options))))).toStrictEqual(
      days(moved)
    );
    expect(ruleOf({ ...daily, exclude: ["2027-02-30/2027-03-01"] }, start).toString()).toBe(
      "Invalid Recurrence"
    );
  });

  it("a rule with more exclusions than 100,000 is still written", () => {
    const rule = ruleOf(
      { frequency: "minutely", interval: 5, count: 110_000, exclude: [year()] },
      start
    );
    const text = rule.toJSON()!;

    expect(text).not.toBe("Invalid Recurrence");
    expect(ruleOf(text).next("2027-03-09 10:00")?.format("YYYY")).toBe(
      rule.next("2027-03-09 10:00")?.format("YYYY")
    );
  }, 60_000);

  const moments = (rule: Skips) => rule.all().map((date) => date.valueOf());

  it("tz() keeps the skipped occurrences the same moments", () => {
    const hourly = { frequency: "hourly", count: 72 } as const;

    for (const skipped of [
      "2027-03-10",
      <never>ranged.plainDate.interval("2027-03-10", "2027-03-11"),
    ]) {
      const rule = ruleOf({ ...hourly, exclude: [skipped] }, start);
      const moved = rule.tz("Asia/Tokyo");

      expect(moments(moved)).toStrictEqual(moments(rule));
      expect(moments(moved.tz(zone))).toStrictEqual(moments(rule));
      expect(moments(ruleOf(moved.toString()))).toStrictEqual(moments(rule));
    }
  });

  it("no warning for a time whose day is excluded too", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    ruleOf({ ...daily, count: 5, exclude: ["2027-03-10 09:00", "2027-03-10"] }, start);

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

// NOTE: The calendars of a rule are code of the chronology addon that the recurrence addon reads,
// whatever the order the two come in.
const hebrewMonthsOf = (factory: yugaType.Factory<"recurrence" | "chronology">) =>
  asValid(
    factory.tz
      .default("UTC")
      .recurrence({ frequency: "monthly", calendar: "hebrew", start: "2024-01-11", count: 2 })
  )
    .all()
    .map((date) => asValid(date).toISOString().slice(0, 10));

describe("calendar of a rule with the chronology addon", () => {
  const expected = ["2024-01-11", "2024-02-10"];

  it("should work in every order and way of installing the two", () => {
    for (const factory of [
      core.with(recurrence, chronology),
      core.with(chronology, recurrence),
      core.with(recurrence).with(chronology),
      core.with(chronology).with(recurrence),
    ]) {
      expect(hebrewMonthsOf(factory)).toEqual(expected);
      expect(hebrewMonthsOf(factory.tz.default("Asia/Tokyo"))).toEqual(expected);
    }
  });

  it("should leave a factory without chronology as it was", () => {
    const base = core.with(recurrence);

    expect(hebrewMonthsOf(base.with(chronology))).toEqual(expected);
    expect(
      base
        .recurrence({ frequency: "monthly", calendar: "hebrew", start: "2024-01-11", count: 2 })
        .isValid()
    ).toBe(false);
  });
});
