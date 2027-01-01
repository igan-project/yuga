// cspell:ignore Kiritimati söndag Nhật tháng ONEDAY гараг tagoj plaincal
import { bounds } from "@/addons/bounds/index.js";
import { calendar as calendarAddon } from "@/addons/calendar/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { parseFormat } from "@/addons/parse-format/index.js";
import { chronology } from "@/addons/chronology/index.js";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
} from "@/addons/custom-chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { duration } from "@/addons/duration/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { iso } from "@/addons/iso/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { plain } from "@/addons/plain/index.js";
import { buddhistEra } from "@/addons/buddhist-era/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { format } from "@/addons/format/index.js";
import { disambiguation } from "@/addons/disambiguation/index.js";
import { advancedFormat } from "@/addons/advanced-format/index.js";
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { setters } from "@/addons/setters/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isBetween } from "@/addons/is-between/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { isToday } from "@/addons/is-today/index.js";
import { minMax } from "@/addons/min-max/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { round } from "@/addons/round/index.js";
import { toArray } from "@/addons/to-array/index.js";
import { toObject } from "@/addons/to-object/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { test } from "@fast-check/vitest";
import { read as asValid } from "../shared/valid.js";
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { packed, isNode, useSystemZone } from "./helpers.js";

const yuga = core.with(plain, duration, diff, bounds, setters);

const calendared = yuga.with(chronology);

const calendars = [
  "iso8601",
  "gregory",
  "hebrew",
  "persian",
  "islamic-civil",
  "islamic-umalqura",
  "chinese",
  "coptic",
  "ethiopic",
  "indian",
  "japanese",
  "buddhist",
  "roc",
] as const;

// NOTE: Days around today, and far ones: years with a sign and 6 digits, before 1970.
const isoDay = fc.oneof(
  fc.integer({ min: -30_000, max: 40_000 }),
  fc.integer({ min: -900_000, max: 4_000_000 })
);
const epochDay = new Temporal.PlainDate(1970, 1, 1);
const date = isoDay.map((days) => epochDay.add({ days }));
const nearDate = fc.integer({ min: -30_000, max: 40_000 }).map((days) => epochDay.add({ days }));
const dateTime = fc
  .tuple(date, fc.integer({ min: 0, max: 86_399 }), fc.integer({ min: 0, max: 999_999_999 }))
  .map(([day, seconds, nanoseconds]) =>
    day.toPlainDateTime().add({ seconds, nanoseconds: nanoseconds % 2 ? nanoseconds : 0 })
  );
const calendar = fc.constantFrom(...calendars);

const whole = (max: number) => fc.integer({ min: -max, max });
const dateDuration = fc.record({
  years: whole(30),
  months: whole(50),
  weeks: whole(50),
  days: whole(500),
});
// NOTE: One sign, Temporal refuses a mix.
const signed = <T extends Record<string, number>>(parts: fc.Arbitrary<T>) =>
  fc
    .tuple(parts, fc.constantFrom(1, -1))
    .map(
      ([of, sign]) =>
        <T>Object.fromEntries(Object.entries(of).map(([k, v]) => [k, Math.abs(v) * sign || 0]))
    );
const anyDuration = signed(
  fc.record({
    years: whole(30),
    months: whole(50),
    weeks: whole(50),
    days: whole(500),
    hours: whole(200),
    minutes: whole(500),
    seconds: whole(5000),
    milliseconds: whole(5000),
    microseconds: whole(5000),
    nanoseconds: whole(5000),
  })
);

const dateUnit = fc.constantFrom("year", "month", "week", "day");
const timeUnit = fc.constantFrom("hour", "minute", "second", "millisecond", "nanosecond");

// NOTE: Both as yuga writes a duration (weeks as days, no time as "P0D").
const written = (of: { toString(): string }) =>
  calendared.duration(Temporal.Duration.from(of.toString())).toString();

const readDate = (text: string) => calendared.plainDate(text).or(null)!;
const readDateTime = (text: string) => calendared.plainDateTime(text).or(null)!;

const fieldsOfDate = (value: Temporal.PlainDate | yugaType.PlainDate<"chronology">) => [
  value.year,
  value.month,
  value.day,
  value.dayOfWeek,
  value.daysInMonth,
  value.monthCode,
  value.calendarId,
];

describe("plainDate and plainDateTime against Temporal", () => {
  test.prop([date, calendar])("a date has Temporal's fields and text", (day, id) => {
    const temporal = day.withCalendar(id);
    const value = calendared.plainDate(temporal);

    expect(value.toString()).toBe(temporal.toString());
    expect(JSON.stringify(value)).toBe(JSON.stringify(temporal));
    expect(fieldsOfDate(value)).toEqual(fieldsOfDate(<never>temporal));
    expect(value.toTemporal().equals(temporal)).toBe(true);
    expect(readDate(value.toString()).equals(value)).toBe(true);
    expect(calendared.plainDate(value.toTemporal()).equals(temporal)).toBe(true);
  });

  test.prop([dateTime, calendar])("a date-time too, to the nanosecond", (clock, id) => {
    const temporal = clock.withCalendar(id);
    const value = calendared.plainDateTime(temporal);

    expect(value.toString()).toBe(temporal.toString());
    expect([value.hour, value.minute, value.second, value.millisecond, value.nanosecond]).toEqual([
      temporal.hour,
      temporal.minute,
      temporal.second,
      temporal.millisecond,
      temporal.nanosecond,
    ]);
    expect(value.toTemporal().equals(temporal)).toBe(true);
    expect(readDateTime(JSON.parse(JSON.stringify(value))).equals(value)).toBe(true);
    expect(value.toPlainDate().toString()).toBe(temporal.toPlainDate().toString());
  });

  test.prop([nearDate, calendar, anyDuration, fc.boolean()])(
    "add and subtract a duration to a date",
    (day, id, by, isAdd) => {
      const temporal = day.withCalendar(id);
      const value = calendared.plainDate(temporal);
      const method = isAdd ? "add" : "subtract";

      expect(value[method](by).toString()).toBe(temporal[method](by).toString());
      expect(value[method](calendared.duration(by).or(null)!).toString()).toBe(
        temporal[method](by).toString()
      );
      expect(value[method](Temporal.Duration.from(by)).toString()).toBe(
        temporal[method](by).toString()
      );
    }
  );

  test.prop([nearDate, signed(dateDuration), signed(fc.record({ hours: whole(100) }))])(
    "a date takes the whole days of the time, toward zero",
    (day, by, time) => {
      const value = calendared.plainDate(day);

      expect(value.add(time).toString()).toBe(day.add(time).toString());
      expect(value.add(by).toString()).toBe(day.add(by).toString());
    }
  );

  test.prop([dateTime, anyDuration, fc.boolean()])(
    "add and subtract a duration to a date-time",
    (clock, by, isAdd) => {
      const method = isAdd ? "add" : "subtract";

      expect(calendared.plainDateTime(clock)[method](by).toString()).toBe(
        clock[method](by).toString()
      );
    }
  );

  test.prop([nearDate, calendar, whole(100), dateUnit])(
    "add a number of a unit to a date",
    (day, id, amount, unit) => {
      const temporal = day.withCalendar(id);

      expect(calendared.plainDate(temporal).add(amount, unit).toString()).toBe(
        temporal.add({ [`${unit}s`]: amount }).toString()
      );
      expect(calendared.plainDate(temporal).subtract(amount, unit).toString()).toBe(
        temporal.subtract({ [`${unit}s`]: amount }).toString()
      );
    }
  );

  test.prop([dateTime, whole(100_000), timeUnit])("clock hours and smaller", (clock, by, unit) => {
    expect(yuga.plainDateTime(clock).add(by, unit).toString()).toBe(
      clock.add({ [`${unit}s`]: by }).toString()
    );
  });

  test.prop([
    nearDate,
    nearDate,
    calendar,
    fc.constantFrom(undefined, "year", "month", "week", "day"),
  ])("until and since of dates", (first, second, id, largestUnit) => {
    const [a, b] = [first.withCalendar(id), second.withCalendar(id)];
    const options = largestUnit ? { largestUnit } : {};
    const value = calendared.plainDate(a);

    for (const name of ["until", "since"] as const) {
      expect(written(value[name](b, options))).toBe(written(a[name](b, options)));
      expect(written(value[name](calendared.plainDate(b)))).toBe(written(a[name](b)));
    }
    expect(value.equals(b)).toBe(a.equals(b));
    expect(value.isBefore(b)).toBe(Temporal.PlainDate.compare(a, b) < 0);
    expect(value.isAfter(b)).toBe(Temporal.PlainDate.compare(a, b) > 0);
    expect(value.isSame(b)).toBe(Temporal.PlainDate.compare(a, b) === 0);
    expect(value < calendared.plainDate(b)).toBe(Temporal.PlainDate.compare(a, b) < 0);
    expect(value.diff(b)).toBe(b.until(a, { largestUnit: "day" }).days + 0);
  });

  test.prop([
    dateTime,
    dateTime,
    fc.constantFrom(undefined, "year", "month", "week", "day", "hour", "second"),
    fc.constantFrom(undefined, "day", "minute", "nanosecond"),
  ])("until and since of date-times", (a, b, largestUnit, smallestUnit) => {
    const options = {
      ...(largestUnit && { largestUnit }),
      ...(smallestUnit && { smallestUnit }),
    };
    const value = yuga.plainDateTime(a);

    for (const name of ["until", "since"] as const) {
      let expected: string;

      try {
        expected = a[name](b, options).toString();
      } catch {
        expect(value[name](b, <never>options).isValid()).toBe(false);
        continue;
      }

      expect(written(value[name](b, <never>options))).toBe(written(expected));
    }
  });

  test.prop([
    nearDate,
    calendar,
    fc.integer({ min: -3, max: 16 }),
    fc.integer({ min: -3, max: 40 }),
  ])("parts constrain as Temporal's", (day, id, month, dayOfMonth) => {
    const { year } = day.withCalendar(id);
    const parts = { year, month, day: dayOfMonth, calendar: id };
    // NOTE: The Japanese era calendar and the others take `year` as it is.
    let expected: string | undefined;

    try {
      expected = Temporal.PlainDate.from(parts).toString();
    } catch {}

    const value = calendared.plainDate(parts);

    expect(value.isValid() ? value.toString() : undefined).toBe(expected);
  });

  test.prop([
    dateTime,
    fc.constantFrom("", "+05:30", "-11:00"),
    fc.constantFrom("", "[Europe/Paris]"),
  ])(
    "an offset and a zone in text are ignored, as Temporal.PlainDate.from does",
    (clock, offset, zone) => {
      const text = `${clock.toString()}${offset}${zone}`;

      expect(yuga.plainDateTime(text).toString()).toBe(
        Temporal.PlainDateTime.from(text).toString()
      );
      expect(yuga.plainDate(text).toString()).toBe(Temporal.PlainDate.from(text).toString());
    }
  );

  test.prop([
    dateTime.filter(({ year }) => year > 1900 && year < 2100),
    fc.constantFrom(
      "America/New_York",
      "Europe/London",
      "Asia/Jerusalem",
      "Australia/Lord_Howe",
      "Pacific/Kiritimati"
    ),
  ])("in(zone) is the moment of the clock in the zone", (clock, zone) => {
    const expected = clock.toZonedDateTime(zone, { disambiguation: "compatible" });
    const moment = yuga.plainDateTime(clock).in(zone);

    expect(moment.toTemporal()?.epochNanoseconds).toBe(expected.epochNanoseconds);
  });
});

const text = (value: { isValid(): boolean; toString(): string; reason?: string | null }) =>
  value.isValid() ? value.toString() : value.reason;

describe("reading", () => {
  const all = core.with(plain, duration, lenientParse, iso, rfc2822, inputs);
  it.each([
    ["2024-05-10", "2024-05-10T00:00:00"],
    ["2024-05-10 23:00+05:00", "2024-05-10T23:00:00"],
    ["2024-05-10T23:00:00-1100", "2024-05-10T23:00:00"],
    ["2024/05/10 23:00 +05:00", "2024-05-10T23:00:00"],
    ["2024/05/10 23:00", "2024-05-10T23:00:00"],
    ["20240510T2300+05", "2024-05-10T23:00:00"],
    ["2024-W19-5T23:00+05:00", "2024-05-10T23:00:00"],
    ["Fri, 10 May 2024 23:00:00 +0500", "2024-05-10T23:00:00"],
    ["May 10, 2024", "2024-05-10T00:00:00"],
    ["-002024-05-10T23:00+05:00", "-002024-05-10T23:00:00"],
    ["2024-05-10T23:00:00Z", "unreadable"],
    ["2024-05-10t23:00z", "unreadable"],
    ["20240510T2300Z", "unreadable"],
    ["Fri, 10 May 2024 23:00:00 GMT", "unreadable"],
    ["2024-02-30", "unreadable"],
    ["nope", "unreadable"],
    ["", "unreadable"],
    ["2024-05-10[u-ca=hebrew]", "unknown-calendar"],
    ["2024-05-10[u-ca=iso8601]", "2024-05-10T00:00:00"],
  ])("%j", (input, expected) => {
    expect(text(all.plainDateTime(input))).toBe(expected);
  });

  it("reads a date of yuga in its own time zone", () => {
    const moment = all("2024-05-10T23:30:00.123456789Z").or(null)!.tz("Pacific/Kiritimati");

    expect(all.plainDate(moment).toString()).toBe("2024-05-11");
    expect(all.plainDateTime(moment).toString()).toBe("2024-05-11T13:30:00.123456789");
    expect(all.plainDate(moment.toTemporal()).toString()).toBe("2024-05-11");
    expect(all.plainDate(moment.toTemporal().toPlainDate()).toString()).toBe("2024-05-11");
  });

  it("reads plain values, of another factory too", () => {
    const other = core.with(plain).plainDateTime("2024-05-10T23:30:00").or(null)!;

    expect(all.plainDate(other).toString()).toBe("2024-05-10");
    expect(all.plainDateTime(all.plainDate(other)).toString()).toBe("2024-05-10T00:00:00");
    expect(all.plainDateTime(other).equals(other)).toBe(true);
    expect(other.toPlainDate().toPlainDateTime({ hour: 7 }).toString()).toBe("2024-05-10T07:00:00");
    expect(other.toPlainDate().toPlainDateTime().toString()).toBe("2024-05-10T00:00:00");
  });

  it("reads parts, with the month from 1", () => {
    expect(all.plainDate({ year: 2024, month: 5, day: 10 }).toString()).toBe("2024-05-10");
    expect(
      all.plainDateTime({ year: 2024, month: 5, day: 10, hour: 30, nanosecond: 5 }).toString()
    ).toBe("2024-05-10T23:00:00.000000005");
    expect(text(all.plainDate({ year: 2024, month: 0, day: 1 }))).toBe("out-of-range");
    expect(text(all.plainDate({ year: Number.NaN, month: 1, day: 1 }))).toBe("out-of-range");
    expect(text(all.plainDate({ year: 3e5, month: 1, day: 1 }))).toBe("out-of-range");
    expect(text(all.plainDate(<never>{ year: 2024 }))).toBe("unreadable");
    expect(text(all.plainDate({ year: 2024, month: 1, day: 1, calendar: "nope" }))).toBe(
      "unknown-calendar"
    );
  });

  it.each([null, undefined, 1, true, new Date(), Temporal.Now.instant()])(
    "gives an invalid value for %s",
    (input) => {
      expect(all.plainDate(<never>input).isValid()).toBe(false);
      expect(all.plainDateTime(<never>input).isValid()).toBe(false);
    }
  );

  it("keeps the calendar of what it's made from, with the chronology addon", () => {
    const hebrew = calendared("2024-05-10T12:00:00Z[UTC][u-ca=hebrew]").or(null)!;
    const value = calendared.plainDate(hebrew);

    expect(value.toString()).toBe("2024-05-10[u-ca=hebrew]");
    expect(value.calendarId).toBe("hebrew");
    expect(value.year).toBe(5784);
    expect(value.in("Asia/Tokyo").toString()).toBe(
      "2024-05-10T00:00:00+09:00[Asia/Tokyo][u-ca=hebrew]"
    );
    expect(calendared.plainDate("2024-05-10").toString()).toBe("2024-05-10");
    expect(calendared.locale("he-u-ca-hebrew").plainDate("2024-05-10").or(null)?.year).toBe(5784);
    // NOTE: Without it, as dates: a date of yuga and a plain value are ISO's, text and Temporal of
    // another calendar are invalid.
    expect(yuga.plainDate(hebrew).toString()).toBe("2024-05-10");
    expect(yuga.plainDate(<never>value).toString()).toBe("2024-05-10");
    expect(text(yuga.plainDate(hebrew.toTemporal()))).toBe("unknown-calendar");
  });
});

describe("values", () => {
  const day = yuga.plainDate("2024-05-10").or(null)!;
  const clock = yuga.plainDateTime("2024-05-10T12:30:00").or(null)!;

  it("are no dates of yuga", () => {
    expect(yuga.isYuga(day)).toBe(false);
    expect(yuga.isYuga(clock)).toBe(false);
    expect(yuga(<never>day).isValid()).toBe(false);
  });

  it("have no zone, offset or epoch, and a date no time", () => {
    const zoned = ["tz", "utc", "local", "offset", "timeZoneId"];
    const time = ["hour", "minute", "second", "millisecond", "nanosecond"];

    expect(zoned.filter((name) => name in day || name in clock)).toEqual([]);
    expect(time.filter((name) => name in day)).toEqual([]);
    expect(time.filter((name) => name in clock)).toEqual(time);
  });

  it("have no units below a day on a date", () => {
    const any = <yugaType.PlainDateTime<"bounds" | "diff" | "setters">>(<object>day);
    const later = <typeof any>(<object>yuga.plainDate("2024-05-11").or(null));

    expect(any.add(1, "hour").isValid()).toBe(false);
    expect(any.subtract(<number>1, "ms").isValid()).toBe(false);
    expect(any.add(1, <never>"bogus").isValid()).toBe(false);
    expect(any.set({ hour: 1 }).isValid()).toBe(false);
    expect(any.set("minute", 1).isValid()).toBe(false);
    expect(any.diff(later, "hour")).toBeNaN();
    expect(any.isBefore(later, "hour")).toBe(false);
    expect(any.isBefore(later)).toBe(true);
    expect(
      yuga
        .plainDate(day)
        .or(null)!
        .until(<never>later, <never>{ largestUnit: "hour" })
        .isValid()
    ).toBe(false);
  });

  it("add fractions, a date the whole days of them", () => {
    expect(day.add(1.5, "day").toString()).toBe("2024-05-11");
    expect(day.subtract(1.5, "day").toString()).toBe("2024-05-09");
    expect(day.add(1.5, "month").toString()).toBe("2024-06-25");
    expect(day.add(1, "quarter").toString()).toBe("2024-08-10");
    expect(day.add({ days: 1.5 }).toString()).toBe("2024-05-11");
    expect(clock.add(1.5, "day").toString()).toBe("2024-05-12T00:30:00");
  });

  it("set as a date does", () => {
    expect(day.set({ month: 2, day: 31 }).toString()).toBe("2024-02-29");
    expect(day.set("day", 1).toString()).toBe("2024-05-01");
    expect(day.set({ day: 40 }, { overflow: "reject" }).isValid()).toBe(false);
    expect(clock.set({ hour: 7 }).toString()).toBe("2024-05-10T07:30:00");
  });

  it("compare by unit", () => {
    expect(day.isSame("2024-05-01", "month")).toBe(true);
    expect(day.isSameOrBefore("2024-05-10")).toBe(true);
    expect(day.isSameOrAfter("2024-05-11")).toBe(false);
    expect(clock.isSame("2024-05-10", "day")).toBe(true);
    expect(clock.diff("2024-05-10")).toBe(45_000_000);
    expect(day.diff("2024-04-10", "month")).toBe(1);
    expect(day.equals({ year: 2024, month: 5, day: 10 })).toBe(true);
    expect(day.equals("nope")).toBe(false);
  });

  it("don't compare with a date of yuga or the other kind", () => {
    for (const other of [yuga(), clock, clock.toTemporal()]) {
      expect(day.isBefore(<never>other)).toBe(false);
      expect(day.isAfter(<never>other)).toBe(false);
      expect(day.equals(<never>other)).toBe(false);
      expect(day.diff(<never>other)).toBeNaN();
      expect(day.until(<never>other).isValid()).toBe(false);
    }
  });

  it("print as text and compare with < by their clock", () => {
    const before = yuga.plainDate("-000001-12-31").or(null)!;

    expect(`${day}`).toBe("2024-05-10");
    expect(before < day).toBe(true);
    expect(day > before).toBe(true);
    expect(JSON.stringify({ day, clock })).toBe(
      '{"day":"2024-05-10","clock":"2024-05-10T12:30:00"}'
    );
  });

  it("stay invalid, with their reason", () => {
    const bad = yuga.plainDate("2024-05-10[u-ca=hebrew]");
    const any = <yugaType.PlainDate<"bounds" | "diff" | "duration" | "setters">>(<object>bad);

    expect(any.isValid()).toBe(false);
    expect(any.or(day)).toBe(day);
    expect([any.year, any.month, any.day]).toEqual([Number.NaN, Number.NaN, Number.NaN]);
    for (const next of [
      any.add(1, "day"),
      any.add({ days: 1 }),
      any.set({ day: 1 }),
      any.toPlainDateTime({ hour: 1 }),
    ]) {
      expect((<{ reason: string }>(<object>next)).reason).toBe("unknown-calendar");
    }
    expect((<{ reason: string }>(<object>any.in("UTC"))).reason).toBe("unknown-calendar");
    expect(any.toString()).toBe("Invalid Date");
    expect(any.toJSON()).toBeNull();
    expect(any.toTemporal()).toBeNull();
    expect(any.isBefore(day)).toBe(false);
  });
});

// NOTE: ISO's months and days, the years a thousand on.
const later = ({ year, month, day }: CustomChronologyDate): CustomChronologyDate => ({
  year: year + 1000,
  month,
  day,
});
const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year - 1000, month, 0)).getUTCDate();

describe("plain values in a calendar of the app", () => {
  const addMonths = ({ year, month, day }: CustomChronologyDate, months: number) => {
    const index = year * 12 + month - 1 + months;
    const to = ((index % 12) + 12) % 12;
    const at = (index - to) / 12;

    return { year: at, month: to + 1, day: Math.min(day, daysInMonth(at, to + 1)) };
  };
  const shift: CustomChronology = {
    fieldsOf: later,
    isoOf: ({ year, month, day }) => ({ year: year - 1000, month, day }),
    addMonths,
    daysInMonth,
    monthsInYear: () => 12,
    inLeapYear: (year) => new Temporal.PlainDate(year - 1000, 1, 1).inLeapYear,
    names: () => ({ months: Array.from({ length: 12 }, (_, at) => `M${at}`) }),
  };
  const app = core.with(plain, duration, diff, bounds, setters, chronology, customChronology);

  app.define({ calendars: { shift } });

  const shifted = app.chronology(<never>"shift");

  it.each([
    ["an ISO factory", app],
    ["a factory of the calendar", shifted],
  ])("should read parts and set the time, with %s", (_, factory) => {
    const day = factory.plainDate({ year: 3024, month: 1, day: 31, calendar: "shift" });
    const at = day.or(null)!.toPlainDateTime({ hour: 2 }).or(null)!;

    // NOTE: As a date, a calendar of the app is printed as ISO's, without its id.
    expect(day.toString()).toBe("2024-01-31");
    expect(at.toString()).toBe("2024-01-31T02:00:00");
    expect([at.year, at.month, at.day, at.hour, at.calendarId]).toEqual([3024, 1, 31, 2, "shift"]);
    const read = factory.plainDateTime(`${String(at)}[u-ca=shift]`).or(null)!;

    expect([read.year, read.hour, read.calendarId]).toEqual([3024, 2, "shift"]);
  });

  it.each([
    ["date", "plainDate"],
    ["date-time", "plainDateTime"],
  ] as const)("should give a %s every method", (_, make) => {
    // NOTE: Typed as a date-time, which has what a date has.
    const value = <
      yugaType.PlainDateTime<"bounds" | "chronology" | "diff" | "duration" | "setters">
    >(<object>app[make](
      app("2024-01-31T02:00:00Z")
        .or(null)!
        .utc()
        .chronology(<never>"shift")
    ));
    const inIso = <yugaType.PlainDateTime>(<object>app[make]("2024-01-31T02:00:00"));
    const same = app[make]({
      year: 3024,
      month: 1,
      day: 31,
      calendar: "shift",
      ...(make === "plainDateTime" && { hour: 2 }),
    } as { year: number; month: number; day: number });

    expect(value.calendarId).toBe("shift");
    expect([value.year, value.month, value.day, value.dayOfWeek, value.monthCode]).toEqual([
      3024,
      1,
      31,
      3,
      "M01",
    ]);
    expect([value.quarter, value.daysInMonth]).toEqual([1, 31]);
    expect(value.equals(same as never)).toBe(true);
    expect(value.equals(inIso as never)).toBe(false);
    expect(value.add(1, "month").month).toBe(2);
    expect(value.add(1, "month").day).toBe(29);
    expect(value.subtract(1, "year").year).toBe(3023);
    expect(value.add(app.duration({ months: 1 })).toString()).toContain("2024-02-29");
    expect(value.set("day", 1).toString()).toContain("2024-01-01");
    expect(value.set({ year: 3000 }).toString()).toContain("2000-01-31");
    expect(value.isSame(same as never)).toBe(true);
    expect(value.isBefore(same as never)).toBe(false);
    expect(value.isSameOrAfter(same as never, "month")).toBe(true);
    expect(value.diff(value.add(1, "day") as never, "day")).toBe(-1);
    expect(value.until(value.add(1, "day") as never).toString()).toBe("P1D");
    expect(value.since(value.add(1, "day") as never).toString()).toBe("-P1D");
    expect(String(value)).toBe(String(inIso));
    expect(value.toJSON()).toBe(String(value));
    expect(value.toTemporal()).toEqual(inIso.toTemporal());
    expect(String(value.toTemporal())).toBe(String(inIso.toTemporal()));
    expect(value.in("Asia/Tokyo").calendarId).toBe("shift");
  });

  it("should go to an ordinary date and back", () => {
    const day = app.plainDate({ year: 3024, month: 1, day: 31, calendar: "shift" });
    const at = app.plainDateTime(day.or(null)!.toPlainDateTime({ hour: 2 }));
    const moment = at.or(null)!.in("UTC");

    expect([moment.year, moment.calendarId]).toEqual([3024, "shift"]);
    expect(app.plainDateTime(moment).toString()).toBe(at.toString());
    expect(app.plainDate(moment).toString()).toBe(day.toString());
    const midnight = app.plainDate(at).toPlainDateTime().or(null)!;

    expect([midnight.year, midnight.hour, midnight.calendarId]).toEqual([3024, 0, "shift"]);
    expect(at.or(null)!.toPlainDate().toString()).toBe(day.toString());
  });
});

describe("plain values at the ends of the range", () => {
  it.each(["+275760-01-01", "+275760-09-13", "-271821-04-20", "-271821-12-31", "-271821-05-01"])(
    "should make %s from text and from parts",
    (stamp) => {
      const of = Temporal.PlainDate.from(stamp);
      const parts = { year: of.year, month: of.month, day: of.day };

      for (const read of [yuga.plainDate(stamp), yuga.plainDate(parts)]) {
        const value = read.or(null)!;

        expect(value.toString()).toBe(stamp);
        expect(String(value.toTemporal())).toBe(stamp);
        expect(value.toPlainDateTime().toString()).toBe(`${stamp}T00:00:00`);
      }

      expect(yuga.plainDateTime(parts).toString()).toBe(`${stamp}T00:00:00`);
    }
  );

  it.each(["+275760-01-01T01:00:00", "+275760-09-12T23:59:59", "-271821-04-20T01:00:00"])(
    "should make %s from text, parts and a time",
    (stamp) => {
      const of = Temporal.PlainDateTime.from(stamp);
      const { year, month, day, hour, minute, second } = of;
      const start = yuga.plainDate({ year, month, day }).or(null)!;

      expect(yuga.plainDateTime(stamp).toString()).toBe(stamp);
      expect(yuga.plainDateTime({ year, month, day, hour, minute, second }).toString()).toBe(stamp);
      expect(start.toPlainDateTime({ hour, minute, second }).toString()).toBe(stamp);
    }
  );

  // NOTE: Core's range is `Date`'s: from the midnight of 04-20 to the one of 09-13.
  it.each([
    ["-271821-04-19", -271_821, 4, 19, 0],
    ["-271821-04-19T12:00", -271_821, 4, 19, 12],
    ["+275760-09-13T12:00", 275_760, 9, 13, 12],
  ])("should say %s is out of range", (stamp, year, month, day, hour) => {
    const temporal = hour ? Temporal.PlainDateTime.from(stamp) : Temporal.PlainDate.from(stamp);

    for (const value of [
      yuga.plainDateTime(stamp),
      yuga.plainDateTime(temporal),
      yuga.plainDateTime({ year, month, day, hour }),
    ]) {
      expect([value.isValid(), "reason" in value && value.reason]).toEqual([false, "out-of-range"]);
    }
  });

  it("should keep a constrained date past the last day out of range", () => {
    const value = yuga.plainDate({ year: 275760, month: 9, day: 31 });

    expect([value.isValid(), "reason" in value && value.reason]).toEqual([false, "out-of-range"]);
  });
});

describe("plain date-times with < and >", () => {
  it.each(["2024-05-10T00:00:00", "1969-12-31T23:59:59.999999", "1700-01-01T00:00:00"])(
    "should see a microsecond after %s",
    (stamp) => {
      const of = Temporal.PlainDateTime.from(stamp);
      const at = yuga.plainDateTime(of);
      const after = yuga.plainDateTime(of.add({ microseconds: 1 }));
      const before = yuga.plainDateTime(of.subtract({ microseconds: 1 }));

      expect([at < after, at > after, at > before, at < before]).toEqual([
        true,
        false,
        true,
        false,
      ]);
      expect(+after - +at).toBeGreaterThan(0);
    }
  );

  // NOTE: A few microseconds, or nanoseconds, apart, years -768 to 2983.
  const near = fc
    .tuple(
      fc.integer({ min: -1_000_000, max: 370_000 }),
      fc.integer({ min: 0, max: 86_399 }),
      fc.bigInt({ min: 0n, max: 999_999_999n }),
      fc.integer({ min: -5000, max: 5000 })
    )
    .map(([days, seconds, fraction, apart]) => {
      const of = epochDay
        .add({ days })
        .toPlainDateTime()
        .add({ seconds, nanoseconds: Number(fraction) });

      return [of, of.add({ nanoseconds: apart })] as const;
    });

  test.prop([near])("should never reverse Temporal's order", ([a, b]) => {
    const x = yuga.plainDateTime(a);
    const y = yuga.plainDateTime(b);
    const order = Temporal.PlainDateTime.compare(a, b);

    expect(Math.sign(+x - +y) * order).toBeGreaterThanOrEqual(0);
    expect(order < 0 ? x > y : order > 0 ? x < y : +x !== +y).toBe(false);
  });

  it("should sort by subtraction", () => {
    const texts = [
      "1969-12-31T23:59:59.999999",
      "2024-05-10T00:00:00.000002",
      "1969-12-31T23:59:59.999998",
      "2024-05-10T00:00:00.000001",
    ];
    const sorted = texts.map((stamp) => yuga.plainDateTime(stamp)).toSorted((a, b) => +a - +b);

    expect(sorted.map(String)).toEqual([texts[2], texts[0], texts[3], texts[1]]);
  });

  it("should compare dates as before", () => {
    const day = yuga.plainDate("1969-12-31").or(null)!;

    expect(+day).toBe(-864e5);
    expect(Number.isNaN(+yuga.plainDateTime("nope"))).toBe(true);
  });
});

describe("a date made from text with a time", () => {
  it("equals the same date", () => {
    const day = asValid(yuga.plainDate("2024-01-01T00:00:00.000000001"));

    expect(day.equals("2024-01-01")).toBe(true);
    expect(day.equals(asValid(yuga.plainDate("2024-01-01")))).toBe(true);
  });
});

const printed = core.with(plain, localizedFormat, advancedFormat, relativeTime, disambiguation);
const locales = Object.keys(import.meta.glob("../../src/locale/*.ts")).map(
  (path) => /([^/]+)\.ts$/.exec(path)![1]!
);
const clocks = ["2024-05-05T07:05:09.123", "2021-12-31T23:59:00", "0999-01-02T12:00:00"];

// NOTE: Every token a date and time answers, and those of a date.
const dayTokens = "YY YYYY M MM MMM MMMM D DD Do d dd ddd dddd Q wo gggg GGGG L LL l ll";
const clockTokens = `${dayTokens} H HH h hh k kk a A m mm s ss SSS SSSSSSSSS LT LTS LLL LLLL lll llll`;

// NOTE: An invalid value as a valid one is typed, to see what its methods give.
const invalid = (value: object) =>
  <{ format(): string; toLocaleString(locales: string): string }>value;

// NOTE: The factory of each locale, with its packs.
const everyLocale = () =>
  Promise.all(locales.map(async (tag) => [tag, await packed(printed, tag)] as const));

describe("plain values in format and toLocaleString", () => {
  it("prints what a date of the same clock prints, in every locale", async () => {
    for (const [tag, factory] of await everyLocale()) {
      for (const at of clocks) {
        const dated = factory.utc(at).or(null)!;
        const value = factory.plainDateTime(at).or(null)!;
        const day = factory.plainDate(at).or(null)!;

        expect([tag, value.format(clockTokens)]).toEqual([tag, dated.format(clockTokens)]);
        expect([tag, day.format(dayTokens)]).toEqual([tag, dated.format(dayTokens)]);
        // NOTE: The day before the month, where the month's name has another form.
        expect([tag, day.format("D MMMM")]).toEqual([tag, dated.format("D MMMM")]);
        expect([tag, day.format("LLL | lll")]).toEqual([tag, dated.format("LL | ll")]);

        // NOTE: `LLLL` is the date of the date's, with its weekday where it has one.
        const full = day.format("LLLL");

        const weekday = dated.format("dddd");
        const isNamed = !dated.format("LLLL").includes(weekday) || full.includes(weekday);

        // NOTE: `ms-BN`'s full date has no weekday.
        expect([tag, isNamed || tag === "ms-BN"]).toEqual([tag, true]);
        expect([tag, /:|LLL/.test(full)]).toEqual([tag, false]);
        expect([tag, /:|lll/.test(day.format("llll"))]).toEqual([tag, false]);
      }
    }
  }, 60_000);

  it("prints toLocaleString as a date of the same clock does, in every locale", async () => {
    const day: Intl.DateTimeFormatOptions = { dateStyle: "full" };
    const parts: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" };
    const clock: Intl.DateTimeFormatOptions = { dateStyle: "long", timeStyle: "short" };

    for (const [tag, factory] of await everyLocale()) {
      for (const at of clocks) {
        const dated = factory.utc(at).or(null)!;
        const value = factory.plainDateTime(at).or(null)!;
        const plainDay = factory.plainDate(at).or(null)!;

        for (const options of [day, parts]) {
          expect([tag, plainDay.toLocaleString(tag, options)]).toEqual([
            tag,
            dated.toLocaleString(tag, options),
          ]);
        }

        expect([tag, value.toLocaleString(tag, clock)]).toEqual([
          tag,
          dated.toLocaleString(tag, clock),
        ]);
      }
    }
  }, 60_000);

  it("prints Temporal's text of a plain value by default", () => {
    for (const tag of ["en-US", "en-GB", "de", "ru", "he"]) {
      const temporal = Temporal.PlainDateTime.from("2024-05-05T07:05:09");
      const value = printed.plainDateTime(temporal).or(null)!;
      const spaced = (of: { toLocaleString: (locales: string) => string }) =>
        of
          .toLocaleString(tag)
          .replace(/[\u202f\u2068\u2069]/g, (space) => (space === "\u202f" ? " " : ""));

      expect([tag, spaced(value)]).toEqual([tag, spaced(temporal)]);
      expect([tag, spaced(value.toPlainDate())]).toEqual([tag, spaced(temporal.toPlainDate())]);
    }
  });

  it("leaves out of toLocaleString what Temporal does", () => {
    const value = printed.plainDateTime("2024-05-05T07:05:09").or(null)!;
    const day = value.toPlainDate();

    expect(day.toLocaleString("en", { timeZone: "Asia/Tokyo", timeZoneName: "long" })).toBe(
      "5/5/2024"
    );
    expect(day.toLocaleString("en", { hour: "numeric", month: "long" })).toBe("May");
    expect(day.toLocaleString("en", { hour12: true })).toBe("5/5/2024");
    expect(value.toLocaleString("en", { hour12: false })).toBe("5/5/2024, 07:05:09");
    // NOTE: What Temporal refuses is `toString`'s text.
    expect(day.toLocaleString("en", { timeStyle: "short" })).toBe("2024-05-05");
    expect(day.toLocaleString("en", { hour: "numeric" })).toBe("2024-05-05");
    expect(printed.plainDateTime("1500-03-01T07:00").or(null)!.toLocaleString("en")).toBe(
      "3/1/1500, 7:00:00 AM"
    );
    expect(printed.plainDate("1500-03-01").or(null)!.toLocaleString("en")).toBe("3/1/1500");
    expect(invalid(printed.plainDate("nope")).toLocaleString("en")).toBe("Invalid Date");
  });

  it("writes a token it has no answer for as it is", () => {
    const value = printed.plainDateTime("2024-05-05T07:05:09").or(null)!;

    expect(value.format("HH:mm Z ZZ z zzz X x [at]")).toBe("07:05 Z ZZ z zzz X x at");
    expect(value.toPlainDate().format("D S SS SSS SSSSSS [S]")).toBe("5 S SS SSS SSSSSS S");
    expect(value.format("LLL Z")).toBe("May 5, 2024 7:05 AM Z");
    expect(value.format("YYYY-MM-DDTHH:mm:ssZ")).toBe("2024-05-05T07:05:09Z");
    expect(value.toPlainDate().format("D H HH h hh k kk m mm s ss SSS SSSS a A Z X LT LTS")).toBe(
      "5 H HH h hh k kk m mm s ss SSS SSSS a A Z X LT LTS"
    );
  });

  it("prints ISO 8601 without a template, or the factory's own default", () => {
    const own = core.with(plain, format);

    expect(own.plainDate("2024-05-05").or(null)!.format()).toBe("2024-05-05");
    expect(own.plainDateTime("2024-05-05T07:05:09.5").or(null)!.format()).toBe(
      "2024-05-05T07:05:09"
    );
    own.$.format = "DD/MM/YYYY";
    expect(own.plainDate("2024-05-05").or(null)!.format()).toBe("05/05/2024");
    expect(invalid(own.plainDate("nope")).format()).toBe("Invalid Date");
  });

  it("prints ISO 8601 without a template in every calendar, with the addons in any order", () => {
    const orders = [
      core.with(plain, format, chronology),
      core.with(chronology, plain, format),
      core.with(format, chronology).with(plain),
      core.with(plain).with(chronology, format),
      core.with(plain, format, chronology, buddhistEra, preParsePostFormat, weeks, advancedFormat),
      core.with(weeks, buddhistEra, preParsePostFormat, chronology, advancedFormat, plain),
    ];

    for (const own of [...orders, orders[0]!.chronology("hebrew")]) {
      for (const id of ["hebrew", "japanese", "buddhist", "chinese", "gregory", "iso8601"]) {
        const day = own.plainDate(`2024-05-05[u-ca=${id}]`).or(null)!;
        const clock = own.plainDateTime(`2024-05-05T07:05:09.5[u-ca=${id}]`).or(null)!;

        expect([day.format(), day.format("")]).toEqual(["2024-05-05", "2024-05-05"]);
        expect(clock.format()).toBe("2024-05-05T07:05:09");
        expect(day.format("YYYY Z HH")).toBe(`${day.year} Z HH`);
      }
    }
  });

  it("writes a zone or a date's time of a custom locale's own format as it is", () => {
    const own = core.with(localesAddon, plain, localizedFormat);

    own.define({
      locales: {
        "x-zone": {
          name: "x-zone",
          months: own.en.months,
          weekdays: own.en.weekdays,
          ordinal: String,
          formats: { LT: "HH:mm Z", L: "DD z [a] [ LL" },
        },
      },
    });

    const custom = own("2024-05-05").or(null)!.locale("x-zone").or(null)!;

    expect(own.plainDateTime(custom).or(null)!.format("LT|L")).toBe("00:00 Z|05 z a [ May 5, 2024");
    expect(own.plainDate(custom).or(null)!.format("LT|[x")).toBe("LT|[x");
  });

  it("cuts the time out of a locale's own LLLL, or writes Intl's full date", async () => {
    const swedish = await packed(printed, "sv");
    const vietnamese = await packed(printed, "vi");

    expect(swedish.plainDate("2024-05-05").or(null)!.format("LLL | LLLL")).toBe(
      "5 maj 2024 | söndag 5 maj 2024"
    );
    // NOTE: Its `LLLL` starts with the time, and an engine's `LL` is or isn't in it.
    expect(vietnamese.plainDate("2024-05-05").or(null)!.format("LLLL")).toMatch(
      /^Chủ Nhật, (ngày )?5 tháng 5, 2024$/
    );
  });

  it("has the methods of the addons installed, before or after", () => {
    for (const factory of [core.with(plain, format), core.with(format, plain)]) {
      expect(factory.plainDate("2024-05-05").or(null)!.format("D")).toBe("5");
    }

    const bare = core.with(plain).plainDate("2024-05-05").or(null)!;

    expect(["format", "from", "to"].map((name) => Reflect.get(bare, name))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(bare.toLocaleString("de")).toBe("5.5.2024");
  });
});

describe("LLLL of a date in a format whose time comes first", () => {
  const dated = core.with(plain, localizedFormat);
  const full = (LLLL: string) => {
    dated.define({
      locales: {
        "x-time-first": {
          name: "x-time-first",
          months: dated.en.months,
          weekdays: dated.en.weekdays,
          ordinal: String,
          formats: { LL: "D MMMM YYYY", LLLL },
        },
      },
    });

    const shown = dated("2024-05-05").or(null)!.locale("x-time-first");

    return dated.plainDate(shown).or(null)!.format("LLLL");
  };

  it("is the date part alone, or Intl's full date", () => {
    expect(full("LT, dddd D MMMM YYYY")).toBe("Sunday 5 May 2024");
    expect(full("LTS [on] dddd, D MMMM YYYY")).toBe("Sunday, 5 May 2024");
    expect(full("k:mm - D MMMM YYYY, dddd")).toBe("5 May 2024, Sunday");
    expect(full("dddd HH:mm D MMMM YYYY")).toBe("Sunday, May 5, 2024");
    expect(full("D MMMM YYYY LT dddd")).toBe("Sunday, May 5, 2024");
  });

  it.skipIf(!Intl.DateTimeFormat.supportedLocalesOf("mn").length)(
    "keeps Mongolian's word after the weekday",
    async () => {
      const mongolian = await packed(printed, "mn");
      const shown = mongolian.plainDate("2024-05-05").or(null)!;

      expect(shown.format("LLLL")).toMatch(/ Ням гараг$/);
      expect(shown.format("llll")).toMatch(/ Ня гараг$/);
    }
  );
});

describe("toLocaleString of a long or full time", () => {
  const clock = "2024-05-05T07:05:09";

  it("names no zone, as Temporal.PlainDateTime prints it", async () => {
    const packs = await Promise.all(
      ["en", "he", "de", "ja", "ar", "fa"].map(
        async (tag) => [tag, await packed(printed, tag)] as const
      )
    );

    for (const [tag, factory] of packs) {
      const value = factory.plainDateTime(clock).or(null)!;

      for (const timeStyle of ["long", "full"] as const) {
        // NOTE: `Temporal`'s long and full time of a plain value are its medium one.
        expect([tag, value.toLocaleString(tag, { timeStyle })]).toEqual([
          tag,
          value.toLocaleString(tag, { timeStyle: "medium" }),
        ]);
      }
    }

    const english = await packed(printed, "en");
    const value = english.plainDateTime(clock).or(null)!;

    expect(value.toLocaleString("en-US", { timeStyle: "full" })).toBe("7:05:09 AM");
    expect(value.toLocaleString("en-US", { dateStyle: "long", timeStyle: "full" })).toBe(
      "May 5, 2024 at 7:05:09 AM"
    );
  });
});

describe("relative time of plain values", () => {
  const day = printed.plainDate("2024-05-05").or(null)!;

  it("counts a date in days and longer", () => {
    expect(
      ["2024-05-04", "2024-05-05", "2024-05-06", "2024-05-02", "2023-01-01"].map((other) =>
        day.from(other)
      )
    ).toEqual(["tomorrow", "today", "yesterday", "in 3 days", "in a year"]);
    expect(day.to("2024-05-06")).toBe("tomorrow");
    expect(day.from("2024-05-04", true)).toBe("a day");
    expect(day.from("2024-05-04", { numeric: "always" })).toBe("in 1 day");
    // NOTE: An explicit `numeric` wins over the words, `"auto"` is what a date says.
    expect(day.from("2024-05-04", { numeric: "auto" })).toBe("in a day");
    expect(day.from("nope")).toBe("Invalid Date");
  });

  it("uses a custom locale's own relativeTime strings, not English words", () => {
    const own = core.with(localesAddon, plain, relativeTime);

    own.define({
      locales: {
        "x-own": {
          name: "x-own",
          months: own.en.months,
          weekdays: own.en.weekdays,
          ordinal: String,
          relativeTime: { future: "X in %s", past: "X %s ago", d: "ONEDAY", dd: "%d DAYS" },
        },
      },
    });

    const shown = own.plainDate(own("2024-05-05").or(null)!.locale("x-own")).or(null)!;

    expect(
      ["2024-05-04", "2024-05-05", "2024-05-06", "2024-05-02"].map((other) => shown.from(other))
    ).toEqual(["X in ONEDAY", "X in 0 DAYS", "X ONEDAY ago", "X in 3 DAYS"]);
    expect(shown.from("2024-05-05", true)).toBe("0 DAYS");
  });

  it("never says a day for the same day", async () => {
    const same = "2024-05-05";
    const always = core.with(plain, [relativeTime, { numeric: "always" }]);

    expect(day.from(same)).toBe("today");
    expect(day.to(same)).toBe("today");
    expect(day.from(same, { numeric: "auto" })).toBe("today");
    expect(day.from(same, true)).toBe("0 days");
    expect(day.from(same, { withoutSuffix: true })).toBe("0 days");
    expect(day.from(same, { numeric: "always" })).toBe("in 0 days");
    expect(day.to(same, { numeric: "always" })).toBe("in 0 days");
    expect(always.plainDate(same).or(null)!.from(same)).toBe("in 0 days");

    const packs = await Promise.all(
      ["de", "he", "ja"].map(async (tag) => [tag, await packed(printed, tag)] as const)
    );

    for (const [tag, factory] of packs) {
      const value = factory.plainDate(same).or(null)!;
      const count = new Intl.RelativeTimeFormat(tag).format(0, "day");

      expect([tag, value.from(same, { numeric: "always" })]).toEqual([tag, count]);
      expect([tag, value.from(same, true)]).toEqual([tag, expect.stringContaining("0")]);
    }
  });

  it("says a date's distance with every numeric setting, with and without a suffix", async () => {
    const custom = core.with(localesAddon, plain, relativeTime);

    custom.define({
      locales: {
        "x-own": {
          name: "x-own",
          months: custom.en.months,
          weekdays: custom.en.weekdays,
          ordinal: String,
          relativeTime: { future: "X in %s", past: "X %s ago", d: "ONEDAY", dd: "%d DAYS" },
        },
      },
    });

    // NOTE: `eo` has its own words, `de` without its pack has `Intl`'s alone.
    const esperanto = await packed(printed, "eo");
    const german = core.with(localesAddon, plain, relativeTime).locale("de");
    const factories = <const>[
      ["en", printed],
      ["en-gb", await packed(printed, "en-gb")],
      ["eo", esperanto],
      ["de", german],
      ["x-own", custom.locale("x-own")],
    ];
    const settings = [undefined, "auto", "always", "never"] as const;

    const cases = factories.flatMap(([tag, factory]) =>
      [-2, -1, 0, 1, 2].flatMap((days) =>
        settings.flatMap((numeric) =>
          [false, true].map((withoutSuffix) => ({ tag, factory, days, numeric, withoutSuffix }))
        )
      )
    );
    const said: [string, number, string | undefined, boolean, string][] = [];
    const expected: typeof said = [];

    for (const { tag, factory, days, numeric, withoutSuffix } of cases) {
      const strings = tag === "x-own";
      const options = { numeric, withoutSuffix };
      const at = new Date(Date.UTC(2024, 4, 5 + days)).toISOString().slice(0, 10);
      const value = factory.plainDate(at).or(null)!.from("2024-05-05", options);
      const dated = factory
        .utc(at)
        .or(null)!
        .from(new Date(Date.UTC(2024, 4, 5)), options);
      const word = new Intl.RelativeTimeFormat(strings ? "en" : tag, { numeric: "auto" }).format(
        days,
        "day"
      );
      // NOTE: Written out for `eo`: WebKit on Linux has no words for it, its `Intl` says "+0 d".
      // Chromium doesn't know the language at all, the factory stays English.
      const count = strings
        ? "X in 0 DAYS"
        : factory().localeName === "eo"
          ? "post 0 tagoj"
          : new Intl.RelativeTimeFormat(tag).format(0, "day");
      const today = numeric === "always" || (strings && numeric !== "never") ? count : word;
      const isNamed = Math.abs(days) === 1 && !numeric && !withoutSuffix && !strings;
      // NOTE: Without a suffix the same day is "0 days" in every setting.
      const wanted =
        !days && withoutSuffix
          ? factory.plainDate(at).or(null)!.from("2024-05-05", true)
          : !days
            ? today
            : isNamed
              ? word
              : dated;
      // NOTE: `eo`'s own words and `Intl`'s differ, its named ones are tested above.
      const isOwn = tag === "eo" && wanted === word;

      said.push([tag, days, numeric, withoutSuffix, isOwn ? "" : value]);
      expected.push([tag, days, numeric, withoutSuffix, isOwn ? "" : wanted]);
    }

    expect(said).toEqual(expected);
    expect(printed.plainDate("2024-05-05").or(null)!.from("2024-05-05", true)).toBe("0 days");
    expect(
      printed
        .plainDate("2024-05-05")
        .or(null)!
        .from("2024-05-05", { numeric: "never", withoutSuffix: true })
    ).toBe("0 days");
  });

  it("uses the installed thresholds, without the ones shorter than a day", () => {
    const thresholds = [
      { l: "s", r: 44, d: "second" as const },
      { l: "hh", r: 21, d: "hour" as const },
      { l: "d", r: 35 },
      { l: "dd", r: 100, d: "day" as const },
      { l: "M", d: "month" as const },
    ];
    const configured = core.with(plain, [relativeTime, { thresholds }]);
    const shown = configured.plainDate("2024-05-05").or(null)!;
    const clock = configured.plainDateTime("2024-05-05T00:00").or(null)!;

    expect(shown.from("2024-03-26")).toBe("in 40 days");
    expect(shown.from("2024-03-26")).toBe(clock.from("2024-03-26T00:00"));
    expect(shown.from("2024-05-03")).toBe("in 2 days");
    expect(shown.from("2024-01-01")).toBe("in a month");
  });

  it("names the days in the locale", async () => {
    const french = await packed(printed, "fr");
    const tomorrow = french.plainDate("2024-05-06").or(null)!;

    expect(tomorrow.from("2024-05-05")).toBe("demain");
    expect(tomorrow.to("2024-05-05")).toBe("hier");
  });

  it("counts a date and time in hours too", () => {
    const value = printed.plainDateTime("2024-05-05T07:00").or(null)!;

    expect(value.from("2024-05-05T04:00")).toBe("in 3 hours");
    expect(value.to("2024-05-05T04:00")).toBe("3 hours ago");
    expect(value.from("2024-05-04T07:00")).toBe("in a day");
  });
});

describe("in() with disambiguation", () => {
  const clocksOf: [string, string][] = [
    ["2026-11-01T01:30", "America/New_York"],
    ["2026-03-08T02:30", "America/New_York"],
    // NOTE: Midnight is skipped.
    ["2024-09-08T00:00", "America/Santiago"],
  ];
  const choices = ["compatible", "earlier", "later", "reject"] as const;

  it("reads the clock as yuga(text, { zone, disambiguation })", () => {
    // NOTE: Typed as one, calls on a union of two factories aren't what this is about.
    const small = <typeof printed>(<object>core.with(disambiguation, plain));

    for (const factory of [printed, small]) {
      for (const [wall, zone] of clocksOf) {
        for (const choice of choices) {
          const expected = factory(wall, { zone, disambiguation: choice });
          const values = [factory.plainDateTime(wall)];

          if (wall.endsWith("00:00")) values.push(<never>factory.plainDate(wall));

          for (const value of values) {
            const found = value.or(null)!.in(zone, { disambiguation: choice });

            expect([found.toString(), Reflect.get(found, "reason")]).toEqual([
              expected.toString(),
              Reflect.get(expected, "reason"),
            ]);
          }
        }
      }
    }
  });
});

describe("chronology of a plain value (#619)", () => {
  const factory = yuga.with(plain, chronology);
  const lunar = <const>["hebrew", "islamic-umalqura", "islamic-civil", "islamic-tbla"];
  const systems = ["America/New_York", "UTC", "Pacific/Apia", "Pacific/Kiritimati"];

  test.prop([
    fc.integer({ min: -20_000, max: 20_000 }),
    fc.integer({ min: -800, max: 800 }),
    fc.constantFrom(...lunar),
    fc.constantFrom(...systems),
  ])("should give the calendar's fields and arithmetic, as Temporal", (at, days, id, system) => {
    // NOTE: A browser stays in its own zone, a page can't set it.
    if (isNode) useSystemZone(system);

    const start = Temporal.PlainDate.from("2000-01-01").add({ days: at });
    const expected = start.withCalendar(id);
    const of = factory.plainDate(start.toString()).or(null)!.chronology(id);
    const fields = <const>["year", "month", "monthCode", "day", "daysInMonth"];

    for (const field of fields) expect(of[field]).toBe(expected[field]);
    expect(of.calendarId).toBe(expected.calendarId);
    expect(String(of)).toBe(expected.toString());
    expect(String(of.add(1, "month"))).toBe(expected.add({ months: 1 }).toString());
    expect(String(of.add(days, "day"))).toBe(expected.add({ days }).toString());
    expect(String(of.chronology("iso8601"))).toBe(start.toString());
  });

  it("should keep the time of a date and time, and ignore an unknown calendar", () => {
    const at = factory.plainDateTime("2024-05-10T08:30").or(null)!;

    expect(String(at.chronology("hebrew"))).toBe("2024-05-10T08:30:00[u-ca=hebrew]");
    expect(String(at.chronology(<"hebrew">"martian"))).toBe("2024-05-10T08:30:00");
    expect((<typeof at>(<object>factory.plainDate("soon"))).chronology("hebrew").isValid()).toBe(
      false
    );
  });
});

// NOTE: The date of a date or date-time as text.
const dateOf = (value: { toString(): string }): string => value.toString().split("T")[0]!;

describe("the methods of the other addons", () => {
  const addons = [
    format,
    weeks,
    dayOfYear,
    isLeapYear,
    preciseDiff,
    localesAddon,
    isBetween,
    minMax,
    isToday,
    relativeTime,
    toObject,
    toArray,
    round,
  ] as const;
  const first = core.with(plain, duration, bounds, chronology, ...addons);
  const last = core.with(...addons, chronology, bounds, duration, plain);
  const extended = first.with(setters);
  const factories = [first, last, extended];
  // NOTE: Typed as valid, to call what only a valid value has.
  const unread = (make: typeof first) => make.plainDate("x" as never);
  type Read = { reason: string | null };
  const samples = [
    "2024-02-29T13:45:30.123456789",
    "2023-12-31T23:59:59.999999999",
    "2021-01-01T00:00:00",
    "1999-01-31T12:00:00",
    "-000050-03-15T06:00:00",
    "+010000-12-31T06:00:00",
  ];
  const units = ["year", "quarter", "month", "week", "isoWeek", "day"] as const;

  afterEach(() => void vi.useRealTimers());

  it.each(samples)("startOf, endOf and the numbers of %s are a UTC date's", (sample) => {
    for (const make of factories) {
      const value = make.plainDate(sample as never);
      const time = make.plainDateTime(sample as never);
      const utc = asValid(make.utc(sample + "Z"));

      for (const unit of units) {
        expect(value.startOf(unit).toString()).toBe(dateOf(utc.startOf(unit)));
        expect(value.endOf(unit).toString()).toBe(dateOf(utc.endOf(unit)));
        expect(time.startOf(unit).toTemporal()).toStrictEqual(
          utc.startOf(unit).toTemporal().toPlainDateTime()
        );
        expect(time.endOf(unit).toTemporal()).toStrictEqual(
          utc.endOf(unit).toTemporal().toPlainDateTime()
        );
      }

      const temporal = Temporal.PlainDate.from(sample);

      expect(value.dayOfYear).toBe(temporal.dayOfYear);
      expect(time.weekOfYear).toBe(temporal.weekOfYear);
      expect(value.yearOfWeek).toBe(temporal.yearOfWeek);
      expect(value.isLeapYear()).toBe(temporal.inLeapYear);
      expect([value.localeWeek, value.localeWeekYear, value.localeDayOfWeek]).toStrictEqual([
        utc.localeWeek,
        utc.localeWeekYear,
        utc.localeDayOfWeek,
      ]);
    }
  });

  it("ends a date-time at the last nanosecond, and has no hour of a date", () => {
    for (const make of factories) {
      expect(
        make
          .plainDateTime("2024-02-10T08:00" as never)
          .endOf("month")
          .toString()
      ).toBe("2024-02-29T23:59:59.999999999");

      const value = make.plainDate("2024-02-10" as never);

      expect(value.startOf("hour" as "day").isValid()).toBe(false);
      expect(value.endOf("minute" as "day").isValid()).toBe(false);
      expect((unread(make).startOf("month") as object as Read).reason).toBe("unreadable");
    }
  });

  it("differs precisely, rounds, and lists its parts", () => {
    for (const make of factories) {
      const value = make.plainDate("2024-05-15" as never);
      const time = make.plainDateTime("2024-05-15T13:45:30.5" as never);

      expect(value.preciseDiff("2023-03-12", true)).toStrictEqual(
        asValid(make.utc("2024-05-15")).preciseDiff(asValid(make.utc("2023-03-12")), true)
      );
      expect(value.preciseDiff(time as never)).toStrictEqual(value.preciseDiff("x"));
      expect(time.round("hour").toString()).toBe(
        Temporal.PlainDateTime.from("2024-05-15T13:45:30.5")
          .round({ smallestUnit: "hour" })
          .toString()
      );
      expect((date as { round?: object }).round).toBeUndefined();
      expect(value.toObject()).toStrictEqual({ year: 2024, month: 5, day: 15 });
      expect(value.toArray()).toStrictEqual(asValid(make.utc("2024-05-15")).toArray().slice(0, 3));
      expect(time.toObject()).toStrictEqual(asValid(make.utc("2024-05-15T13:45:30.5Z")).toObject());
      expect(time.toArray()).toStrictEqual(asValid(make.utc("2024-05-15T13:45:30.5Z")).toArray());
    }
  });

  it("prints one value in another language, keeping its kind", () => {
    for (const make of factories) {
      const value = make.plainDate("2024-05-15" as never);
      const french = value.locale("fr");

      expect(french.format("D MMMM")).toBe("15 mai");
      expect(french.toString()).toBe("2024-05-15");
      expect(value.format("D MMMM")).toBe("15 May");
    }
  });

  it("is between two values of its kind", () => {
    for (const make of factories) {
      const value = make.plainDate("2024-05-15" as never);

      expect(value.isBetween("2024-05-01", make.plainDate("2024-05-31" as never))).toBe(true);
      expect(value.isBetween("2024-05-15", "2024-05-31")).toBe(false);
      expect(value.isBetween("2024-05-15", "2024-05-31", "day", "[]")).toBe(true);
      expect(
        value.isBetween("2024-05-01", make.plainDateTime("2024-05-31" as never) as never)
      ).toBe(false);
      expect(value.isBetween("2024-05-01", "2024-05-31", "hour" as "day")).toBe(false);
    }
  });

  it("has a min and a max of one kind", () => {
    for (const make of factories) {
      const [a, b] = [make.plainDate("2024-05-15" as never), make.plainDate("2023-01-01" as never)];
      const [c, d] = [
        make.plainDateTime("2024-05-15T00:00:00.000000001" as never),
        make.plainDateTime("2024-05-15T00:00" as never),
      ];

      expect(make.min(a, b)).toBe(b);
      expect(make.max([a, b])).toBe(a);
      expect(make.min(c, d)).toBe(d);
      expect(make.max(c, d)).toBe(c);
      expect((make.max(a, unread(make)) as object as Read).reason).toBe("unreadable");
      expect(make.min(a, c as never)!.isValid()).toBe(false);
      expect(make.min(a, make.utc() as never)!.isValid()).toBe(false);
      expect(make.min(make.utc(), a as never)!.isValid()).toBe(false);
    }
  });

  it.each(["America/New_York", "Pacific/Apia", "Pacific/Kiritimati", "UTC"])(
    "compares with today in the system's zone, %s",
    (zone) => {
      // NOTE: A browser stays in its own zone, a page can't set it.
      if (isNode) useSystemZone(zone);

      vi.useFakeTimers({ toFake: ["Date"] });
      // NOTE: 2024-05-15 in New York, the 16th in Apia and Kiritimati.
      vi.setSystemTime(new Date("2024-05-15T12:30:00Z"));

      const today = new Intl.DateTimeFormat("sv-SE", isNode ? { timeZone: zone } : {}).format(
        new Date()
      );

      for (const make of factories) {
        const value = make.plainDate(today as never);
        const next = value.add(1, "day");

        expect([value.isToday(), next.isToday()]).toStrictEqual([true, false]);
        expect([next.isTomorrow(), value.subtract(1, "day").isYesterday()]).toStrictEqual([
          true,
          true,
        ]);
        expect(unread(make).isToday()).toBe(false);
        expect(next.fromNow()).toBe("tomorrow");
        expect(value.add(3, "day").fromNow()).toBe("in 3 days");
        expect(value.add(3, "day").toNow(true)).toBe("3 days");
        expect(make.plainDateTime((today + "T00:00") as never).isToday()).toBe(true);
        expect(unread(make).fromNow()).toBe(unread(make).from(value));
      }
    }
  );

  it("reads a monthCode in another calendar, as Temporal", () => {
    for (const make of factories) {
      for (const [id, year, monthCode] of [
        ["iso8601", 2024, "M03"],
        ["hebrew", 5784, "M05L"],
        ["hebrew", 5785, "M05L"],
        ["hebrew", 5785, "M07"],
        ["chinese", 2023, "M02L"],
        ["chinese", 2024, "M02L"],
      ] as const) {
        const parts = { year, monthCode, day: 10, calendar: id };

        expect(make.plainDate(parts as never).toString()).toBe(
          Temporal.PlainDate.from(parts).toString()
        );
      }

      expect(
        (make.plainDate({ year: 2024, monthCode: "M13", day: 1 } as never) as object as Read).reason
      ).toBe("out-of-range");
      expect(
        make.plainDate({ year: 2024, monthCode: "M03", month: 4, day: 1 } as never).isValid()
      ).toBe(false);
      expect(make.plainDate({ year: NaN, monthCode: "M03", day: 1 } as never).isValid()).toBe(
        false
      );
    }
  });
});

const dayOf = (epoch: number) => Math.floor(epoch / 864e5) * 864e5;

describe("calendar() of plain values", () => {
  const factories = [core.with(plain, calendarAddon), core.with(calendarAddon, plain)];
  const ordinary = core.with(calendarAddon, localizedFormat);
  const today = "2024-05-15";
  const offsets = [-20, -7, -6, -2, -1, 0, 1, 2, 6, 7, 20];
  const dayAt = (days: number) => Temporal.PlainDate.from(today).add({ days }).toString();

  it("says a date without a time", () => {
    for (const make of factories) {
      const texts = offsets.map((days) => make.plainDate(dayAt(days)).or(null)!.calendar(today));

      expect(texts).toStrictEqual([
        "04/25/2024",
        "05/08/2024",
        "Last Thursday",
        "Last Monday",
        "Yesterday",
        "Today",
        "Tomorrow",
        "Friday",
        "Tuesday",
        "05/22/2024",
        "06/04/2024",
      ]);
    }
  });

  it.each(["he", "ar", "ja", "zh", "de", "fr", "pt", "en-GB", "ru", "ko"])(
    "says an ordinary date's text without its time in %s",
    (tag) => {
      for (const make of factories) {
        for (const days of offsets) {
          const value = make.plainDate(dayAt(days)).or(null)!.locale(tag);
          const same = ordinary
            .utc(dayAt(days) + "T10:00")
            .or(null)!
            .locale(tag);
          const full = same.calendar(ordinary.utc(today).or(null));

          expect(value.calendar(today)).toBe(
            Math.abs(days + 0.5) > 6.5 ? full : full.replace(` ${same.format("LT")}`, "")
          );
        }
      }
    }
  );

  it("says a date-time as an ordinary date, in any system time zone", () => {
    for (const zone of ["America/New_York", "Pacific/Apia"]) {
      if (isNode) useSystemZone(zone);

      for (const make of factories) {
        for (const days of offsets) {
          const clockText = dayAt(days) + "T02:30";
          const value = make.plainDateTime(clockText).or(null)!;

          expect(value.calendar(today + "T23:00")).toBe(
            ordinary
              .utc(clockText)
              .or(null)!
              .calendar(today + "T23:00Z")
          );
          expect(value.locale("de").calendar(today + "T00:00")).toBe(
            ordinary
              .utc(clockText)
              .or(null)!
              .locale("de")
              .calendar(today + "T00:00Z")
          );
        }
      }
    }
  });

  it("compares with today in the system's time zone without a reference", () => {
    vi.useFakeTimers({ now: Date.UTC(2024, 4, 15, 23) });

    for (const [zone, day] of <const>[
      ["America/New_York", "2024-05-15"],
      ["Pacific/Apia", "2024-05-16"],
    ]) {
      if (!isNode) break;
      useSystemZone(zone);

      for (const make of factories) {
        expect(make.plainDate(day).or(null)!.calendar()).toBe("Today");
        expect(
          make
            .plainDateTime(day + "T09:00")
            .or(null)!
            .calendar()
        ).toBe("Today at 9:00 AM");
      }
    }

    vi.useRealTimers();
  });

  it("uses given formats, with plain values in functions", () => {
    const make = factories[0]!;
    const value = make.plainDate("2024-05-16").or(null)!;
    const seen: string[] = [];

    expect(value.calendar(today, { nextDay: "[Due] dddd h:mm" })).toBe("Due Thursday h:mm");
    expect(
      value.calendar(today, {
        nextDay(now) {
          seen.push(this.toString(), now.$plain!);
          return "soon";
        },
      })
    ).toBe("soon");
    expect(seen).toStrictEqual(["2024-05-16", "date"]);
    expect(value.calendar(today, {})).toBe("Tomorrow");
  });

  it("leaves out a locale's formats with a time for a date", () => {
    for (const make of factories) {
      // NOTE: Not a literal in the call: `calendar` is the type of an addon `define` doesn't name.
      const own = {
        months: make.en.months,
        weekdays: make.en.weekdays,
        calendar: { nextDay: "[Demain à] H:mm", sameDay: "[Ce jour]" },
      };

      make.define({ locales: { "x-plaincal": own } });

      const at = (value: string) => make.plainDate(value).or(null)!.locale("x-plaincal");

      expect(at("2024-05-16").calendar(today)).toBe("Tomorrow");
      expect(at(today).calendar(today)).toBe("Ce jour");
      expect(
        make
          .plainDateTime("2024-05-16T08:00")
          .or(null)!
          .locale("x-plaincal")
          .calendar(today + "T00:00")
      ).toBe("Demain à 8:00");
    }
  });

  it("gives a locale's function a value and a now on one clock", () => {
    vi.useFakeTimers({ now: Date.UTC(2024, 4, 15, 12) });
    // NOTE: 14 hours from UTC, where it is May 16, 02:00.
    if (isNode) useSystemZone("Pacific/Kiritimati");

    // NOTE: The clock of now here, as if it were UTC's.
    const here = Temporal.Now.plainDateTimeISO().toZonedDateTime("UTC").epochMilliseconds;

    for (const make of factories) {
      const seen: [number, number][] = [];

      function sameDay(this: yugaType.Yuga, now: yugaType.Yuga): string {
        seen.push([this.valueOf(), now.valueOf()]);

        return "Now";
      }

      // NOTE: Not a literal in the call: `calendar` is the type of an addon `define` doesn't name.
      const own = {
        months: make.en.months,
        weekdays: make.en.weekdays,
        calendar: { sameDay },
      };

      make.define({ locales: { "x-plaincal-of": own } });

      const value = make.plainDate(isNode ? "2024-05-16" : today).or(null)!;
      const on = value.toString();

      expect(value.locale("x-plaincal-of").calendar(on)).toBe("Now");
      expect(
        make.plainDateTime(`${on}T01:00`).or(null)!.locale("x-plaincal-of").calendar(`${on}T00:00`)
      ).toBe("Now");

      const midnight = Date.parse(`${on}T00:00Z`);
      expect(seen.map(([self, now]) => [self, dayOf(now)])).toStrictEqual([
        [midnight, dayOf(here)],
        [midnight + 36e5, dayOf(here)],
      ]);
      expect(seen[1]![1]).toBe(here);
    }

    vi.useRealTimers();
  });

  it("answers invalid values and wrong kinds as an ordinary date", () => {
    for (const make of factories) {
      expect((make.plainDate("x") as never as { calendar(): string }).calendar()).toBe(
        "Invalid Date"
      );
      expect(make.plainDate(today).or(null)!.calendar("x")).toBe("05/15/2024");
      expect(
        make
          .plainDate(today)
          .or(null)!
          .calendar(make(today) as never)
      ).toBe("05/15/2024");
    }
  });
});

describe("reading a plain value with a format", () => {
  const factories = [
    core.with(plain, customParseFormat, parseFormat, localizedFormat),
    core.with(localizedFormat, parseFormat, customParseFormat, plain),
  ];

  it("reads the clock the text shows, in any system time zone", () => {
    for (const zone of ["America/New_York", "Pacific/Apia"]) {
      if (isNode) useSystemZone(zone);

      for (const make of factories) {
        expect(make.plainDate("15/03/2024", "DD/MM/YYYY").toString()).toBe("2024-03-15");
        expect(make.plainDate("30/12/2011", "DD/MM/YYYY", true).toString()).toBe("2011-12-30");
        expect(make.plainDate("30/12/2011 23:00", "DD/MM/YYYY HH:mm").toString()).toBe(
          "2011-12-30"
        );
        expect(make.plainDateTime("10/03/2024 02:30", "DD/MM/YYYY HH:mm").toString()).toBe(
          "2024-03-10T02:30:00"
        );
        expect(
          make
            .plainDateTime("2011-12-30 10:00:00.123456789", "YYYY-MM-DD HH:mm:ss.SSSSSSSSS")
            .toString()
        ).toBe("2011-12-30T10:00:00.123456789");
        expect(make.plainDate("15 mars 2024", "D MMMM YYYY", "fr").toString()).toBe("2024-03-15");
        expect(make.plainDate("15 mars 2024", "LL", "fr", true).toString()).toBe("2024-03-15");
        expect(make.plainDate("2024-03-15", ["DD/MM/YYYY", "YYYY-MM-DD"], true).toString()).toBe(
          "2024-03-15"
        );
        expect(make.plainDate("2024-3-15", "YYYY-MM-DD", true).isValid()).toBe(false);
        expect(make.plainDate("31/31/x", "DD/MM/YYYY").isValid()).toBe(false);
        expect(make.plainDate("2024-03-15", []).isValid()).toBe(false);

        const guessed = make.parseFormat("04/03/2024", { preferredOrder: "DMY" })!;

        expect(make.plainDate("04/03/2024", guessed).toString()).toBe("2024-03-04");
      }
    }
  });

  it("treats a zone in the text as ISO 8601 text does", () => {
    if (isNode) useSystemZone("Pacific/Apia");

    for (const make of factories) {
      const template = "YYYY-MM-DD HH:mmZ";

      expect(make.plainDateTime("2024-03-15 23:30+02:00", template).toString()).toBe(
        "2024-03-15T23:30:00"
      );
      expect(make.plainDate("2024-03-15 23:30-0500", template).toString()).toBe("2024-03-15");
      expect(make.plainDate("2024-03-15 10:00Z", template).isValid()).toBe(false);
      expect(make.plainDate("2024-03-15 10:00Z", template, true).isValid()).toBe(false);
      expect(make.plainDate("1710500000", "X").isValid()).toBe(false);
      expect(make.plainDate("1710500000000", "x").isValid()).toBe(false);
      expect(make.utc("1710500000", "X").isValid()).toBe(true);
    }
  });

  it("ignores an offset in strict reading too", () => {
    if (isNode) useSystemZone("Pacific/Apia");

    for (const make of factories) {
      for (const [shown, template] of [
        ["2024-03-15 23:30+02:00", "YYYY-MM-DD HH:mmZ"],
        ["2024-03-15 23:30-05:30", "YYYY-MM-DD HH:mmZ"],
        ["2024-03-15 23:30+0200", "YYYY-MM-DD HH:mmZZ"],
        ["+02:00 2024-03-15 23:30", "Z YYYY-MM-DD HH:mm"],
      ] as const) {
        expect(make.plainDateTime(shown, template, true).toString()).toBe("2024-03-15T23:30:00");
        expect(make.plainDate(shown, template, true).toString()).toBe("2024-03-15");
      }

      const template = "YYYY-MM-DD HH:mmZ";

      // NOTE: The rest of the text is still checked, and the offset's form.
      expect(make.plainDate("2024-02-30 10:00+02:00", template, true).isValid()).toBe(false);
      expect(make.plainDate("2024-03-15 10:00+0200", template, true).isValid()).toBe(false);
      expect(make.plainDate("2024-03-15 10:00Z", template, true).isValid()).toBe(false);
    }
  });

  it("fills a missing year from today in the system's time zone", () => {
    vi.useFakeTimers({ now: Date.UTC(2024, 11, 31, 23) });

    for (const [zone, year] of <const>[
      ["America/New_York", "2024"],
      ["Pacific/Apia", "2025"],
    ]) {
      if (!isNode) break;
      useSystemZone(zone);

      for (const make of factories) {
        expect(make.plainDate("03-15", "MM-DD").toString()).toBe(year + "-03-15");
        expect(make.utc("03-15", "MM-DD").or(null)!.year).toBe(2024);
      }
    }

    vi.useRealTimers();
  });

  it("is unreadable without the customParseFormat addon, and takes map's index as no format", () => {
    const bare = core.with(plain);

    expect(
      (bare.plainDate as (...args: string[]) => object)("15/03/2024", "DD/MM/YYYY")
    ).toMatchObject({ reason: "unreadable" });

    for (const make of factories) {
      expect(["2024-03-15", "2024-03-16"].map(make.plainDate).map(String)).toStrictEqual([
        "2024-03-15",
        "2024-03-16",
      ]);
    }
  });
});

describe("floor, ceil, median and preciseDiff of plain values", () => {
  const make = core.with(plain, round, minMax, preciseDiff);

  it("rounds a date-time as an ordinary date", () => {
    const value = make.plainDateTime("2024-03-10T02:44:31").or(null)!;

    expect(value.floor("hour").toString()).toBe("2024-03-10T02:00:00");
    expect(value.ceil(15, "minute").toString()).toBe("2024-03-10T02:45:00");
    expect((make.plainDate("2024-03-10") as never as { floor?: object }).floor).toBeUndefined();
  });

  it("takes the median of plain values", () => {
    const dates = ["2024-03-03", "2024-01-01", "2024-02-02"].map(make.plainDate);

    expect(String(make.median(dates as never))).toBe("2024-02-02");
    expect(make.median([dates[0], make("2024-01-01")] as never)!.isValid()).toBe(false);
    expect(make.median(dates[0] as never, make.plainDate("x") as never)!.isValid()).toBe(false);
  });

  it("writes the difference of two plain values", () => {
    const a = make.plainDate("2024-01-01").or(null)!;
    const b = make.plainDate("2025-03-04").or(null)!;

    expect(make.preciseDiff(a, b)).toBe("1 year 2 months 3 days");
    expect(make.preciseDiff(a, "2025-03-04")).toBe("1 year 2 months 3 days");
  });
});

describe("the first and last day of the range", () => {
  const make = core.with(plain, bounds, chronology, weeks);
  const units = ["year", "quarter", "month", "week", "isoWeek", "day", "d"] as const;

  it.each(["+275760-09-13", "-271821-04-20"])(
    "gives %s's starts and ends where they are dates, as for any other date",
    (edge) => {
      const day = Temporal.PlainDate.from(edge);
      // NOTE: 400 years nearer, the same weekdays, months and years.
      const shift = day.year > 0 ? -400 : 400;
      const near = make.plainDate(day.add({ years: shift }).toString()).or(null)!;

      for (const unit of units) {
        for (const method of ["startOf", "endOf"] as const) {
          const found = Temporal.PlainDate.from(near[method](unit).toString());
          // NOTE: `Temporal`'s range of dates is a day longer at the start, core's starts here.
          let expected = "-";

          try {
            const moved = found.add({ years: -shift });

            if (Temporal.PlainDate.compare(moved, "-271821-04-20") >= 0) {
              expected = moved.toString();
            }
          } catch {
            // NOTE: Past `Temporal`'s range.
          }

          if (expected.startsWith("+275760-") && expected > "+275760-09-13") {
            expected = "-";
          }

          const got = make.plainDate(edge).or(null)![method](unit);

          expect(`${unit} ${method} ${got.isValid() ? got.toString() : "-"}`).toBe(
            `${unit} ${method} ${expected}`
          );
        }
      }
    }
  );

  const ids = <const>[
    "gregory",
    "hebrew",
    "chinese",
    "dangi",
    "coptic",
    "ethiopic",
    "ethioaa",
    "indian",
    "islamic-civil",
    "islamic-tbla",
    "islamic-umalqura",
    "persian",
    "japanese",
    "roc",
    "buddhist",
  ];

  it.each(ids)("reads a monthCode in the first days of the range in %s", (id) => {
    for (let days = 1; days < 70; days += 3) {
      const day = Temporal.PlainDate.from("-271821-04-19").add({ days }).withCalendar(id);
      const parts = { year: day.year, monthCode: day.monthCode, day: day.day, calendar: id };

      expect(make.plainDate(parts as never).toString()).toBe(day.toString());
    }
  });

  it.each(ids)("gives the ends that are dates in the last weeks of the range in %s", (id) => {
    for (let days = 0; days < 45; days++) {
      const day = Temporal.PlainDate.from("+275760-09-13").subtract({ days }).withCalendar(id);
      const value = make.plainDate(day.toString()).or(null)!;
      const toSaturday = 6 - (day.dayOfWeek % 7);

      for (const [unit, left] of <const>[
        ["day", 0],
        ["week", toSaturday],
        ["isoWeek", 7 - day.dayOfWeek],
        ["month", day.daysInMonth - day.day],
        ["year", day.daysInYear - day.dayOfYear],
      ]) {
        const got = value.endOf(unit);
        // NOTE: Past the last date there is none.
        const expected = left > days ? "-" : day.add({ days: left }).toString();

        expect(`${day} ${unit} ${got.isValid() ? got.toString() : "-"}`).toBe(
          `${day} ${unit} ${expected}`
        );
        expect(got.isValid() ? "" : (got as object as { reason: string }).reason).toBe(
          expected === "-" ? "out-of-range" : ""
        );
      }
    }
  });

  // NOTE: Calendars whose months start on the 14th, so a month ends on the last date, and with it
  // the year or the third quarter.
  it.each([
    [12, ["month", "quarter", "year"]],
    [9, ["month", "quarter"]],
    [8, ["month"]],
  ] as const)("gives the ends on the last date, as month %i of the year", (last, ending) => {
    // NOTE: The ISO month a year starts in, month `last` is August 14 to September 13.
    const first = ((8 - last + 12) % 12) + 1;
    // NOTE: 400 years back and forth, the calendar is asked past `Temporal`'s range.
    const isoDate = (year: number, month: number, day: number) => {
      const start = new Temporal.PlainDate(2000, first, 14).add({
        months: (year - 400 - 2000) * 12 + month - 1,
      });
      const { year: y, month: m, day: d } = start.add({ days: day - 1 });

      return { year: y + 400, month: m, day: d };
    };
    const monthOf = (read: CustomChronologyDate) => {
      const day = new Temporal.PlainDate(read.year, read.month, read.day);
      const since = (day.year - 2000) * 12 + day.month - first - (day.day < 14 ? 1 : 0);
      const year = 2000 + Math.floor(since / 12);
      const month = since - (year - 2000) * 12 + 1;
      const start = isoDate(year, month, 1);

      return {
        year,
        month,
        day: Temporal.PlainDate.from(start).until(day, { largestUnit: "day" }).days + 1,
      };
    };
    const length = (year: number, month: number) => {
      const { year: y, month: m } = isoDate(year, month, 1);

      return new Temporal.PlainDate(y - 400, m, 1).daysInMonth;
    };
    const own: CustomChronology = {
      fieldsOf: monthOf,
      isoOf: ({ year, month, day }) => isoDate(year, month, day),
      addMonths: ({ year, month, day }, months) => {
        const index = year * 12 + month - 1 + months;
        const at = Math.floor(index / 12);
        const to = index - at * 12 + 1;

        return { year: at, month: to, day: Math.min(day, length(at, to)) };
      },
      daysInMonth: length,
      monthsInYear: () => 12,
      inLeapYear: () => false,
      names: () => ({ months: Array.from({ length: 12 }, (_, at) => `M${at}`) }),
    };
    const app = core.with(plain, bounds, chronology, customChronology);

    app.define({ calendars: { own } });

    const value = app
      .plainDate("+275760-09-01")
      .or(null)!
      .chronology(<never>"own");

    for (const unit of ["month", "quarter", "year"] as const) {
      const got = value.endOf(unit);

      expect(`${unit} ${got.isValid() ? got.toString() : "-"}`).toBe(
        `${unit} ${(ending as readonly string[]).includes(unit) ? "+275760-09-13" : "-"}`
      );
    }
  });

  it("reads a monthCode in the first and last year", () => {
    for (const [year, monthCode, month] of [
      [-271821, "M09", 9],
      [-271821, "M12", 12],
      [275760, "M01", 1],
      [275760, "M09", 9],
    ] as const) {
      const read = make.plainDate({ year, monthCode, day: 1 } as never);

      expect(read.toString()).toBe(make.plainDate({ year, month, day: 1 }).toString());
      expect(read.isValid()).toBe(true);
    }
  });
});

// NOTE: What plain values do with these addons is code of the plain addon that they read, whatever
// the order the two come in.
describe.each([
  ["relativeTime", relativeTime, "tomorrow"],
  ["localizedFormat", localizedFormat, "May 10, 2024"],
  ["duration", duration, "2024-05-12"],
] as const)("plain values with the %s addon", (name, addon, expected) => {
  const pairText = (factory: yugaType.Factory<"plain">) => {
    const day = <yugaType.PlainDate<"relativeTime" | "localizedFormat" | "duration" | "format">>(
      factory.plainDate("2024-05-10")
    );

    return name === "relativeTime"
      ? typeof day.from === "function"
        ? day.from(day.add(-1, "d"))
        : ""
      : name === "localizedFormat"
        ? day.format("LLL")
        : day.add({ days: 1, hours: 24 }).toString();
  };

  it("should work in every order and way of installing the two", () => {
    for (const factory of [
      core.with(plain, addon),
      core.with(addon, plain),
      core.with(plain).with(addon),
      core.with(addon).with(plain),
    ]) {
      const plainFactory = <yugaType.Factory<"plain">>(<object>factory);

      expect(pairText(plainFactory)).toBe(expected);
      expect(pairText(plainFactory.tz.default("Asia/Tokyo"))).toBe(expected);
    }
  });

  it("should leave the factory before without the addon", () => {
    const base = core.with(plain, format);
    const before = pairText(base);

    expect(before).not.toBe(expected);
    base.with(addon);
    expect(pairText(base.with(format))).toBe(before);
  });
});
