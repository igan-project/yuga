import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { setters } from "@/addons/setters/index.js";
import { yuga as base } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it } from "vitest";
import { utcOffsetOf } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(setters, weeks, format, locales));

const all = valid(base.with(setters, weeks, dayOfYear, chronology, format, locales));

/**
 * A date as Temporal writes it, `null` for an invalid one.
 */
const written = (date: { $v: boolean; toTemporal: () => Temporal.ZonedDateTime | null }) =>
  date.$v ? date.toTemporal()!.withCalendar("iso8601").toString() : null;

/**
 * What Temporal's `with` gives, `null` where it throws.
 */
const withFields = (
  date: Temporal.ZonedDateTime,
  values: object,
  overflow: "constrain" | "reject"
): string | null => {
  try {
    return date
      .with(values, {
        overflow,
        offset: "prefer",
        disambiguation: "compatible",
      })
      .withCalendar("iso8601")
      .toString();
  } catch {
    return null;
  }
};

// NOTE: The Hebrew calendar by its own rule (Calendrical Calculations), as yuga counts it: WebKit's
// Temporal on Linux has other year lengths (5806's first of Kislev is a day later than V8's).
const newYear = (year: number): number => {
  const months = Math.floor((235 * year - 234) / 19);
  const days = 29 * months + Math.floor((12084 + 13753 * months) / 25920);

  return (3 * (days + 1)) % 7 < 3 ? days + 1 : days;
};

/**
 * The days since 1970-01-01 of the first of Tishrei.
 */
const tishrei = (year: number): number => {
  const [before, at, after] = [newYear(year - 1), newYear(year), newYear(year + 1)];

  return at + (after - at === 356 ? 2 : at - before === 382 ? 1 : 0);
};

/**
 * The month codes of a year and the days of its months.
 */
const hebrewMonths = (year: number): Array<[code: string, days: number]> => {
  const length = tishrei(year + 1) - tishrei(year);
  const lengths = [30, length % 10 === 5 ? 30 : 29, length % 10 === 3 ? 29 : 30, 29, 30];
  const months = lengths
    .concat(29, 30, 29, 30, 29, 30, 29)
    .map((days, i): [string, number] => [`M${String(i + 1).padStart(2, "0")}`, days]);

  if (length > 380) months.splice(5, 0, ["M05L", 30]);

  return months;
};

/**
 * What Temporal's `with` gives in the Hebrew calendar, from a date of those fields.
 */
const withHebrewFields = (
  temporal: Temporal.ZonedDateTime,
  date: { year: number; monthCode: string | null; day: number },
  values: { year?: number; month?: number; monthCode?: string; day?: number },
  overflow: "constrain" | "reject"
): string | null => {
  const { year = date.year, month, day = date.day } = values;
  const months = hebrewMonths(year);
  const reject = overflow === "reject";
  const code = values.monthCode ?? (month === undefined ? date.monthCode! : undefined);
  let index = month === undefined ? months.findIndex(([name]) => name === code) : month - 1;

  // NOTE: A year without the leap month has its Adar instead.
  if (index < 0 && code === "M05L" && !reject) index = 5;

  if (index < 0 || day < 1 || (reject && (index >= months.length || day > months[index]![1])))
    return null;

  index = Math.min(index, months.length - 1);

  // NOTE: 5806 starts on 2045-09-12.
  const at =
    Date.UTC(2045, 8, 12) / 864e5 +
    tishrei(year) -
    tishrei(5806) +
    months.slice(0, index).reduce((sum, [, days]) => sum + days, 0) +
    Math.min(day, months[index]![1]) -
    1;
  const on = new Date(at * 864e5);

  return withFields(
    temporal.withCalendar("iso8601"),
    { year: on.getUTCFullYear(), month: on.getUTCMonth() + 1, day: on.getUTCDate() },
    "reject"
  );
};

/**
 * `with` in a calendar: Temporal's, and the Hebrew one's rule.
 */
const withIn = (
  calendar: string,
  temporal: Temporal.ZonedDateTime,
  date: Parameters<typeof withHebrewFields>[1],
  values: Parameters<typeof withHebrewFields>[2],
  overflow: "constrain" | "reject"
): string | null =>
  calendar === "hebrew"
    ? withHebrewFields(temporal, date, values, overflow)
    : withFields(temporal, values, overflow);

const fieldValues: Record<string, fc.Arbitrary<number>> = {
  year: fc.integer({ min: 1900, max: 2100 }),
  month: fc.integer({ min: -2, max: 15 }),
  day: fc.integer({ min: -2, max: 35 }),
  hour: fc.integer({ min: -3, max: 27 }),
  minute: fc.integer({ min: -3, max: 63 }),
  second: fc.integer({ min: -3, max: 63 }),
  millisecond: fc.integer({ min: -3, max: 1003 }),
  microsecond: fc.integer({ min: -3, max: 1003 }),
  nanosecond: fc.integer({ min: -3, max: 1003 }),
};

/**
 * Some of the fields, in any order of their keys.
 */
const anyFields = fc
  .shuffledSubarray(Object.keys(fieldValues), { minLength: 1 })
  .chain((names) =>
    fc.tuple(...names.map((name) => fc.tuple(fc.constant(name), fieldValues[name]!)))
  )
  .map((entries) => <Record<string, number>>Object.fromEntries(entries));

/**
 * Epochs from 1900 to 2100, to the nanosecond.
 */
const moment = fc.bigInt({ min: -2_208_000_000_000_000_000n, max: 4_102_000_000_000_000_000n });

const zones = [
  "UTC",
  "America/New_York",
  "Europe/London",
  "Australia/Lord_Howe",
  "Asia/Kathmandu",
  "Pacific/Apia",
  "America/Sao_Paulo",
  "-09:30",
];

const to = (value: Temporal.PlainDate | null) => value?.toString() ?? null;

describe("set()", () => {
  test.prop([moment, fc.constantFrom(...zones), anyFields], { numRuns: 1000 })(
    "should set fields the same as Temporal's `with`, constrained and rejected",
    (nanoseconds, zone, fields) => {
      const temporal = Temporal.Instant.fromEpochNanoseconds(nanoseconds).toZonedDateTimeISO(zone);
      const date = all(temporal);

      expect(written(read(date.set(<never>fields)))).toBe(
        withFields(temporal, fields, "constrain")
      );
      expect(written(read(date.set(fields, { overflow: "reject" })))).toBe(
        withFields(temporal, fields, "reject")
      );
    }
  );

  test.prop(
    [
      moment,
      fc.constantFrom(...zones),
      fc
        .constantFrom(...Object.keys(fieldValues))
        .chain((name) => fc.tuple(fc.constant(name), fieldValues[name]!)),
    ],
    { numRuns: 1000 }
  )(
    "should set one field by name the same as an object of it",
    (nanoseconds, zone, [name, value]) => {
      const temporal = Temporal.Instant.fromEpochNanoseconds(nanoseconds).toZonedDateTimeISO(zone);
      const unit = <"hour">name;

      expect(written(read(all(temporal).set(unit, value)))).toBe(
        withFields(temporal, { [name]: value }, "constrain")
      );
      expect(written(read(all(temporal).set(unit, value, { overflow: "reject" })))).toBe(
        withFields(temporal, { [name]: value }, "reject")
      );
    }
  );

  test.prop(
    [
      moment,
      fc.constantFrom(
        "hebrew",
        "chinese",
        "ethiopic",
        "coptic",
        "persian",
        "indian",
        "islamic-umalqura",
        "buddhist",
        "roc"
      ),
      fc.record(
        {
          year: fc.integer({ min: -3, max: 3 }),
          month: fieldValues["month"]!,
          day: fieldValues["day"]!,
        },
        { requiredKeys: [] }
      ),
    ],
    { numRuns: 600 }
  )("should set the date in another calendar", (nanoseconds, calendar, { year, ...rest }) => {
    const temporal = Temporal.Instant.fromEpochNanoseconds(nanoseconds)
      .toZonedDateTimeISO("Europe/London")
      .withCalendar(calendar);
    const date = all(temporal.withCalendar("iso8601")).chronology(calendar);
    const fields = year === undefined ? rest : { ...rest, year: date.year + year };

    if (!Object.keys(fields).length) return;

    expect(written(read(date.set(<never>fields)))).toBe(
      withIn(calendar, temporal, date, fields, "constrain")
    );
    expect(written(read(date.set(fields, { overflow: "reject" })))).toBe(
      withIn(calendar, temporal, date, fields, "reject")
    );
  });

  test.prop(
    [
      moment,
      fc.constantFrom("hebrew", "chinese", "ethiopic", "iso8601"),
      fc.constantFrom("M01", "M02", "M04", "M05L", "M06", "M06L", "M12", "M13", "M20"),
      fc.option(fc.integer({ min: -3, max: 3 }), { nil: undefined }),
    ],
    { numRuns: 400 }
  )("should set the month by its code", (nanoseconds, calendar, monthCode, years) => {
    const temporal = Temporal.Instant.fromEpochNanoseconds(nanoseconds)
      .toZonedDateTimeISO("UTC")
      .withCalendar(calendar);
    const date = all(temporal.withCalendar("iso8601")).chronology(calendar);
    const fields = years === undefined ? { monthCode } : { monthCode, year: date.year + years };

    expect(written(read(date.set(<never>fields)))).toBe(
      withIn(calendar, temporal, date, fields, "constrain")
    );
    expect(written(read(date.set(fields, { overflow: "reject" })))).toBe(
      withIn(calendar, temporal, date, fields, "reject")
    );
  });

  it("should take a month with its own code only", () => {
    const date = all.utc("2024-05-15").chronology("hebrew");

    expect(date.set({ monthCode: "M02", month: 2 }).monthCode).toBe("M02");
    expect(date.set({ monthCode: "M02", month: 3 }).isValid()).toBe(false);
    expect(date.set({ monthCode: "M02", quarter: 1 }).isValid()).toBe(false);
    expect(date.set("monthCode", "M02").monthCode).toBe("M02");
    expect(all.utc("2024-05-15").set("monthCode", "M02").month).toBe(2);
    expect(
      read(
        read(base.with(setters).utc("2024-05-15")).set(
          <"month">"monthCode",
          <number>(<string | number>"M02")
        )
      ).isValid()
    ).toBe(false);
  });

  // NOTE: A Sunday, a Monday and dates around the ends of years with 52 and 53 weeks.
  const days = [
    "2024-03-17",
    "2024-03-18",
    "2020-12-31",
    "2021-01-01",
    "2024-02-29",
    "2024-12-30",
    "2026-06-15",
  ];

  it.each(days)("should set the day of the week, of the year and the week of %s", (text) => {
    const plain = Temporal.PlainDate.from(text);
    const date = all.utc(text);
    const day = (value: ReturnType<typeof all.utc>) =>
      read(value).$v ? read(value).format("YYYY-MM-DD") : null;
    const weeksInYear = Temporal.PlainDate.from({
      year: plain.yearOfWeek!,
      month: 12,
      day: 28,
    }).weekOfYear!;

    for (let value = 1; value <= 9; value++) {
      const monday = plain.add({ days: Math.min(value, 7) - plain.dayOfWeek });

      expect(day(read(date.set("dayOfWeek", value)))).toBe(to(monday));
      expect(day(read(date.set("dayOfWeek", value, { overflow: "reject" })))).toBe(
        value > 7 ? null : to(monday)
      );
    }
    for (const value of [1, 2, 60, 200, 365, 366, 367]) {
      const moved = plain.add({ days: Math.min(value, plain.daysInYear) - plain.dayOfYear });

      expect(day(read(date.set("dayOfYear", value)))).toBe(to(moved));
      expect(day(read(date.set("dayOfYear", value, { overflow: "reject" })))).toBe(
        value > plain.daysInYear ? null : to(moved)
      );
    }
    for (const value of [1, 2, 26, 52, 53, 54, 1000]) {
      const moved = plain.add({ weeks: Math.min(value, weeksInYear) - plain.weekOfYear! });

      expect(day(read(date.set("weekOfYear", value)))).toBe(to(moved));
      expect(day(read(date.set("weekOfYear", value, { overflow: "reject" })))).toBe(
        value > weeksInYear ? null : to(moved)
      );
    }
  });

  it("should set the locale's week and day of it", () => {
    // NOTE: `en` weeks start on Sunday, the first is the one with January 1st. 2024-03-15 is a
    // Friday of the 11th week.
    const date = all.utc("2024-03-15");
    const day = (value: ReturnType<typeof all.utc>) =>
      read(value).$v ? read(value).format("YYYY-MM-DD") : null;

    expect(day(date.set("localeWeek", 2))).toBe("2024-01-12");
    expect(day(date.set({ localeWeek: 2, dayOfWeek: 7 }))).toBe("2024-01-07");
    expect(day(date.set({ dayOfWeek: 1, localeWeek: 2 }))).toBe("2024-01-08");
    expect(day(date.set({ localeWeek: 2, localeDayOfWeek: 7 }))).toBe("2024-01-13");
    expect(day(date.set("localeDayOfWeek", 1))).toBe("2024-03-10");
    expect(day(date.set("localeDayOfWeek", 9))).toBe("2024-03-16");
    expect(day(date.set("localeDayOfWeek", 8, { overflow: "reject" }))).toBeNull();
    expect(day(read(date.set({ localeWeek: 2, dayOfWeek: 8 }, { overflow: "reject" })))).toBeNull();
    expect(day(date.set({ localeWeek: 2, dayOfWeek: 8 }))).toBe("2024-01-07");
  });

  it.each([
    [{ month: 1, quarter: 1 }],
    [{ day: 1, dayOfWeek: 1 }],
    [{ day: 1, localeDayOfWeek: 1 }],
    [{ dayOfWeek: 1, localeDayOfWeek: 1 }],
    [{ weekOfYear: 1, localeWeek: 1 }],
    [{ weekOfYear: 1, localeDayOfWeek: 1 }],
    [{ weekOfYear: 1, month: 1 }],
    [{ weekOfYear: 1, day: 1 }],
    [{ localeWeek: 1, quarter: 1 }],
    [{ dayOfYear: 1, month: 1 }],
    [{ dayOfYear: 1, day: 1 }],
    [{ dayOfYear: 1, dayOfWeek: 1 }],
    [{ dayOfYear: 1, weekOfYear: 1 }],
  ])("should be invalid for fields that disagree (%o)", (fields) => {
    const date = all.utc("2024-05-15");

    expect(read(date.set(fields)).isValid()).toBe(false);
    expect(date.set(Object.fromEntries(Object.entries(fields).toReversed())).isValid()).toBe(false);
  });

  it("should be invalid for a value that isn't a whole number", () => {
    const date = all.utc("2024-05-15");

    for (const value of [1.5, NaN, Infinity, -Infinity, <never>"x", <never>undefined]) {
      for (const unit of ["year", "month", "day", "hour", "nanosecond", "dayOfWeek"] as const) {
        expect(read(date.set(unit, value)).isValid()).toBe(false);
        expect(date.set({ [unit]: value }).isValid()).toBe(false);
      }
    }
  });

  it("should be invalid for an unknown field, or one that only reads", () => {
    const date = all.utc("2024-05-15");

    for (const name of ["bogus", "daysInMonth", "offset", "date", "", "constructor"]) {
      expect(date.set(<"day">name, 1).isValid()).toBe(false);
      expect(date.set({ [name]: 1 }).isValid()).toBe(false);
    }
    expect(date.set({ day: 1, days: 2 }).isValid()).toBe(false);
    expect(all("garbage").set("hour", 5).isValid()).toBe(false);
  });

  it("should give the date itself for no fields", () => {
    const date = all.utc("2024-05-15");

    expect(date.set({})).toBe(date);
  });

  it("should take units in any spelling", () => {
    const date = all.utc("2024-05-15T10:20:30.040");

    for (const [unit, name] of <const>[
      ["ms", "millisecond"],
      ["s", "second"],
      ["m", "minute"],
      ["h", "hour"],
      ["d", "day"],
      ["M", "month"],
      ["q", "quarter"],
      ["y", "year"],
      ["w", "weekOfYear"],
    ]) {
      expect(date.set(unit, 2).valueOf()).toBe(date.set(name, 2).valueOf());
    }
    expect(date.set("Years", 2020).valueOf()).toBe(Date.UTC(2020, 4, 15, 10, 20, 30, 40));
  });

  it("should not exist on a factory without the addon", () => {
    expect("set" in base.utc("2024-05-15T10:20")).toBe(false);
  });

  it("should be installed by the addons that need it", () => {
    const withWeeks = base.with(weeks).utc("2024-05-15T10:20");

    expect(read(withWeeks).set("hour", 5).hour).toBe(5);
  });

  it("should leave the fields read-only", () => {
    const date = all.utc("2024-05-15T10:20");

    for (const name of [
      "year",
      "month",
      "day",
      "hour",
      "dayOfWeek",
      "dayOfYear",
      "weekOfYear",
      "timeZoneId",
      "offset",
      "monthCode",
      "daysInMonth",
    ]) {
      expect(() => Object.assign(date, { [name]: 1 })).toThrow(TypeError);
    }
    expect(date.format("YYYY-MM-DD HH:mm")).toBe("2024-05-15 10:20");
  });
});

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * The system's time zone (`TZ`, `YUGA_TZ` in the nightly run), as `Intl` reads it.
 */
const system = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * `format()` of an instant at a fixed offset in minutes, from Temporal (`Z` for 0).
 */
const offsetFormat = (zoned: Temporal.ZonedDateTime): string =>
  zoned.toString({ timeZoneName: "never", smallestUnit: "second" }).replace(/\+00:00$/, "Z");

/**
 * An offset in minutes as `±HH:mm`, a time zone of Temporal.
 */
const offsetZone = (minutes: number): string => {
  const absolute = Math.abs(minutes);

  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
};

/**
 * Wall clocks and instants around the DST changes of New York.
 */
const moments = [
  "2024-05-15T10:20:30.123Z",
  "2024-01-15T10:20:30Z",
  "2024-03-10T06:59:59Z",
  "2024-03-10T07:00:00Z",
  "2024-11-03T05:59:59Z",
  "2024-11-03T06:00:00Z",
];

describe("quarter(value) from a 13th month", () => {
  const date = read(base.with(setters, bounds, chronology).utc("2026-09-08")).chronology(
    "ethiopic"
  );

  // NOTE: The 13th month is past the third month of its quarter, the other quarters have three.
  it("should set the third month of an earlier quarter", () => {
    const last = date.set("month", 13);

    expect([1, 2, 3].map((quarter) => [read(last.set("quarter", quarter)).month, quarter])).toEqual(
      [
        [3, 1],
        [6, 2],
        [9, 3],
      ]
    );
    expect(last.set("quarter", 4).month).toBe(13);
    expect(last.set("quarter", 2).year).toBe(last.year);
    expect(last.set("quarter", 5).month).toBe(13);
    expect(last.set("quarter", 5, { overflow: "reject" }).isValid()).toBe(false);
  });
});

describe("set() of fields that replace or contradict others", () => {
  it("should not check the month of the year before when the day of the year is set", () => {
    // NOTE: 5784 is a leap year, 5785 has no M05L, which plays no part.
    const date = all.utc("2024-03-01").chronology("hebrew");

    expect(date.monthCode).toBe("M05L");

    for (const overflow of ["constrain", "reject"] as const) {
      const set = read(date.set({ year: 5785, dayOfYear: 10 }, { overflow }));

      expect([read(set).year, read(set).dayOfYear]).toEqual([5785, 10]);
    }
  });

  it("should refuse the weekday twice, with a week too", () => {
    const date = all.utc("2024-03-05");

    for (const values of [
      { dayOfWeek: 1, localeDayOfWeek: 3 },
      { localeWeek: 10, dayOfWeek: 1, localeDayOfWeek: 3 },
      { weekOfYear: 10, dayOfWeek: 1, localeDayOfWeek: 3 },
    ]) {
      expect(read(date.set(values)).isValid()).toBe(false);
    }
  });
});

describe("set() of one field around transitions", () => {
  const zoned = [
    "UTC",
    "America/New_York",
    "America/Havana",
    "Europe/Paris",
    "Australia/Lord_Howe",
    "America/Sao_Paulo",
    "Pacific/Apia",
  ];
  const starts = zoned.flatMap((zone) => {
    const found: Array<[string, number]> = [];
    let at = Temporal.Instant.from("2008-01-01T00:00:00Z").toZonedDateTimeISO(zone);

    for (let i = 0; i < 16; i++) {
      const next = at.getTimeZoneTransition?.("next") ?? at.add({ months: 7, days: 3 });

      at = next;
      found.push([zone, at.epochMilliseconds]);
    }

    return found;
  });
  const ranges: Record<string, [from: number, to: number]> = {
    year: [2005, 2025],
    month: [1, 14],
    day: [1, 33],
    hour: [0, 25],
    minute: [0, 61],
    second: [0, 61],
    millisecond: [0, 1001],
  };
  const units = Object.keys(ranges);

  it("lands where `with` does", () => {
    let seed = 11;
    const random = (size: number) => (seed = (seed * 48271) % 2147483647) % size;

    for (let i = 0; i < 6000; i++) {
      const [zone, transition] = starts[random(starts.length)]!;
      // NOTE: Within a day or so of a transition, or months away, on the hour or anywhere.
      const near = transition + (random(3) - 1) * random(2) * 30 * 864e5;
      const epoch = near + (random(100) - 50) * 18e5 + random(2) * random(18e5);
      const date = all.tz(epoch, zone);
      const unit = units[random(units.length)]!;
      const [min, max] = ranges[unit]!;
      const value = min + random(max - min + 1);
      const overflow = random(5) ? "constrain" : "reject";
      const expected = withFields(
        Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone),
        { [unit]: value },
        overflow
      );

      expect(
        written(read(date.set(<"day">unit, value, { overflow }))),
        `${zone} ${new Date(epoch).toISOString()} ${unit} ${value} ${overflow}`
      ).toBe(expected);
      // NOTE: Without options it constrains, a rejecting set is compared with itself.
      const options = overflow === "reject" ? { overflow: <const>"reject" } : undefined;

      expect(written(read(date.set(<"day">unit, value, options)))).toBe(expected);
    }
  });
});

describe("set of the week", () => {
  it("should be an invalid date without the weeks addon", () => {
    // @ts-expect-error -- the week is a unit of the weeks addon.
    expect(base.with(setters).utc("2024-05-15").set("week", 22).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").set("week", 22).isValid()).toBe(true);
  });
});

describe("utcOffset(offset, keepLocalTime?)", () => {
  // NOTE: Day.js is the reference for how an offset is read (hours below 16, minutes above, strings),
  // Temporal for the moment and the wall clock it gives in the system's time zone, DST changes
  // in between included.
  it.each([
    [-240, -240],
    [-4, -240],
    [330, 330],
    [5.5, 330],
    [16, 960],
    [-16, -960],
    [60, 60],
    [0, 0],
    ["-04:00", -240],
    ["+0530", 330],
    ["-0930", -570],
    ["+00:00", 0],
    ["UTC+02:00", 120],
  ])("should read %j as %d minutes the same as Day.js", (offset, minutes) => {
    for (const value of moments) {
      for (const keep of [undefined, true]) {
        const mine = yuga(value).utcOffset(offset, keep);
        const theirs = dayjs(value).utcOffset(offset as number, keep);
        const zone = offsetZone(minutes);
        const instant = Temporal.Instant.from(value);
        const zoned = keep
          ? instant.toZonedDateTimeISO(system()).toPlainDateTime().toZonedDateTime(zone)
          : instant.toZonedDateTimeISO(zone);

        expect([value, keep, read(mine).format()]).toEqual([value, keep, offsetFormat(zoned)]);
        expect(mine.valueOf()).toBe(zoned.epochMilliseconds);
        expect(utcOffsetOf(read(mine))).toBe(minutes);
        expect(read(mine).isUTC()).toBe(theirs.isUTC());
        expect(utcOffsetOf(read(mine))).toBe(theirs.utcOffset());
      }
    }
  });

  it("should be exact across the DST transitions", () => {
    expect(yuga("2024-03-10T06:59:59Z").utcOffset(330).format()).toBe("2024-03-10T12:29:59+05:30");
    expect(yuga("2024-11-03T06:00:00Z").utcOffset("-0930").format()).toBe(
      "2024-11-02T20:30:00-09:30"
    );
  });

  it("should read hours without minutes, Day.js gives an invalid date for them", () => {
    expect(yuga("2024-05-15T10:20:30Z").utcOffset("+05").format()).toBe(
      "2024-05-15T15:20:30+05:00"
    );
  });

  it("should read 17 as minutes, not hours", () => {
    const mine = yuga("2024-05-15T10:00:00Z").utcOffset(17);
    const theirs = dayjs("2024-05-15T10:00:00Z").utcOffset(17);

    expect(mine.valueOf()).toBe(theirs.valueOf());
    expect(mine.format("HH:mm")).toBe("10:17");
    expect(yuga("2024-05-15T10:00:00Z").utcOffset(-17).format("HH:mm")).toBe("09:43");
  });

  it("should return the same instance for unparsable strings", () => {
    for (const offset of ["", "abc", "5", "+5", "04:00"]) {
      const instance = yuga("2024-05-15T10:20:30Z");

      expect(instance.utcOffset(offset)).toBe(instance);
      expect(dayjs("2024-05-15T10:20:30Z").utcOffset(offset).valueOf()).toBe(instance.valueOf());
    }
  });

  it("should use a fixed offset that DST doesn't change", () => {
    const winter = yuga("2024-01-15T10:00:00Z").utcOffset(-240);

    expect(winter.format()).toBe("2024-01-15T06:00:00-04:00");
    expect(winter.add(6, "month").format()).toBe("2024-07-15T06:00:00-04:00");
    expect(winter.timeZoneId).toBe("-04:00");
  });

  it("should keep the wall clock with keepLocalTime", () => {
    expect(yuga("2024-05-15T10:00:00Z").utc().utcOffset(-240, true).format()).toBe(
      "2024-05-15T10:00:00-04:00"
    );
    expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").utcOffset(0, true).format()).toBe(
      "2024-05-15T06:00:00Z"
    );
    expect(yuga.utc("2024-05-15T10:20").utcOffset(-240, true).toISOString()).toBe(
      "2024-05-15T14:20:00.000Z"
    );
  });

  it("should read the offset it was set to", () => {
    expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").offset).toBe("-04:00");
    expect(yuga("2024-05-15T10:00:00Z").utc().offset).toBe("+00:00");
    expect(yuga("2024-05-15T10:00:00Z").utcOffset(330).offset).toBe("+05:30");
  });

  it("should be invalid when invalid", () => {
    expect(yuga(NaN).utcOffset(-240).isValid()).toBe(false);
    expect(utcOffsetOf(yuga(NaN).utc())).toBeNaN();
  });
  it("should set a fixed offset, from minutes, hours or a string", () => {
    const instance = yuga.utc("2024-05-15T10:20:30.040");

    expect(instance.utcOffset(-240).format()).toBe("2024-05-15T06:20:30-04:00");
    expect(instance.utcOffset(-4).offset).toBe("-04:00");
    expect(instance.utcOffset("+05:30").offset).toBe("+05:30");
    expect(instance.utcOffset("nonsense")).toBe(instance);
  });

  it("should be invalid for an offset of a day or more, or one that isn't a number", () => {
    // @ts-expect-error -- a day or more written in the code.
    expect(yuga.utc("2024-05-15T10:20").utcOffset(1440).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15T10:20").utcOffset(NaN).isValid()).toBe(false);
  });
});

describe("The units below a millisecond", () => {
  it("should be constrained to 0 to 999", () => {
    const date = base.with(setters).utc("2024-05-15T10:20:30.123456789Z");

    expect(read(date).set("microsecond", 1).toISOString()).toBe("2024-05-15T10:20:30.123001789Z");
    expect(read(date).set("microsecond", 1000).toISOString()).toBe(
      "2024-05-15T10:20:30.123999789Z"
    );
    expect(read(date).set("nanosecond", -1).toISOString()).toBe("2024-05-15T10:20:30.123456Z");
    expect(read(date).set("ns", 1.9).isValid()).toBe(false);
    expect(read(read(date).set("us", Infinity)).isValid()).toBe(false);
  });
});

// NOTE: `node:vm` makes another realm, a browser has no such module.
it.runIf(typeof window === "undefined")(
  "should read the fields of another realm's object",
  async () => {
    const { runInNewContext } = await import("node:vm");
    const foreign = <{ hour: number }>runInNewContext("({ hour: 9 })");

    expect(read(yuga.utc("2024-05-15").set(foreign)).hour).toBe(9);
  }
);

describe("Reasons of setters (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { setters: addon } = await import("@/addons/setters/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory().set("day", 40, { overflow: "reject" }), "out-of-range"],
      [factory().set("year", 1e9), "out-of-range"],
      // @ts-expect-error -- a day or more written in the code.
      [factory().utcOffset(6000), "out-of-range"],
      // @ts-expect-error -- a day or more written in the code.
      [factory().utcOffset(-6000, true), "out-of-range"],
      [factory().utcOffset(Number.NaN), "out-of-range"],
      [factory().utcOffset("+99:00"), "unknown-zone"],
      // @ts-expect-error -- a day or more written in the code.
      [factory.tz("2024-01-01", "No/Zone").utcOffset(6000), "unknown-zone"],
      [factory.tz("2024-01-01", "No/Zone").set("day", 2), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
