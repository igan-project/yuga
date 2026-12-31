// cspell:ignore Kiritimati
import { bounds } from "@/addons/bounds/index.js";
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
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { setters } from "@/addons/setters/index.js";
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { test } from "@fast-check/vitest";
import { read as asValid } from "../shared/valid.js";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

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
