import { expectTypeOf, test } from "vitest";
import { yuga, type yuga as yugaType } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { calendar } from "yugajs/addons/calendar";
import { customParseFormat } from "yugajs/addons/custom-parse-format";
import { chronology } from "yugajs/addons/chronology";
import { diff } from "yugajs/addons/diff";
import { disambiguation } from "yugajs/addons/disambiguation";
import { duration } from "yugajs/addons/duration";
import { format } from "yugajs/addons/format";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import { isBetween } from "yugajs/addons/is-between";
import { plain } from "yugajs/addons/plain";
import { businessDays } from "yugajs/addons/business-days";
import { recurrence } from "yugajs/addons/recurrence";
import { relativeTime } from "yugajs/addons/relative-time";
import { setters } from "yugajs/addons/setters";
import { dayOfYear } from "yugajs/addons/day-of-year";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { isToday } from "yugajs/addons/is-today";
import { locales } from "yugajs/addons/locales";
import { minMax } from "yugajs/addons/min-max";
import { preciseDiff } from "yugajs/addons/precise-diff";
import { round } from "yugajs/addons/round";
import { toArray } from "yugajs/addons/to-array";
import { toObject } from "yugajs/addons/to-object";
import { weeks } from "yugajs/addons/weeks";

const factory = yuga.with(plain, bounds, diff, duration, setters, inputs, interval, isBetween);
const bare = yuga.with(plain);

type Ids = "plain" | "bounds" | "diff" | "duration" | "setters";
type Dates = yuga.Of<typeof factory>;

declare const text: string;
declare const amount: number;
declare const zone: string;
declare const day: Dates["PlainDate"];
declare const clock: Dates["PlainDateTime"];

test("reading may give an invalid value, a value doesn't", () => {
  const read = factory.plainDate(text);

  expectTypeOf(read).toExtend<yuga.PlainDate.Unchecked<Ids>>();
  // @ts-expect-error -- not checked yet
  read.add(1, "day");
  if (read.isValid()) read.add(1, "day");
  else expectTypeOf(read.reason).toEqualTypeOf<yuga.PlainDate.Reason>();
  expectTypeOf(read.or(null)).toExtend<Dates["PlainDate"] | null>();
  factory.plainDate(yuga()).add(1, "day");
  factory.plainDate(day).add(1, "day");
  factory.plainDate(clock).add(1, "day");
  factory.plainDate(Temporal.Now.plainDateISO()).add(1, "day");
  factory.plainDateTime(Temporal.Now.plainDateTimeISO()).add(1, "hour");
  factory.plainDateTime(day).add(1, "hour");
  factory.plainDate(read).isValid();
  factory.plainDate({ year: 2024, month: 5, day: 10 }).isValid();
  factory.plainDateTime({ year: 2024, month: 5, day: 10, hour: 7 }).isValid();
  // @ts-expect-error -- parts need a day
  factory.plainDate({ year: 2024, month: 5 });
  // @ts-expect-error -- not a value that is read
  factory.plainDate(new Date());
});

test("numbers written in the code give valid values, a `number` may not", () => {
  expectTypeOf(day.add(1, "day")).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(day.subtract(2, "months")).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(day.add({ days: 1, hours: 2 })).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(day.add(factory.duration({ days: 1 }))).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(day.set("day", 1)).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(day.set({ day: 1 })).toEqualTypeOf<Dates["PlainDate"]>();
  expectTypeOf(clock.set({ hour: 1 })).toEqualTypeOf<Dates["PlainDateTime"]>();
  expectTypeOf(clock.add(1, "hour")).toEqualTypeOf<Dates["PlainDateTime"]>();
  expectTypeOf(day.toPlainDateTime({ hour: 7 })).toEqualTypeOf<Dates["PlainDateTime"]>();
  expectTypeOf(clock.toPlainDate()).toEqualTypeOf<Dates["PlainDate"]>();
  // @ts-expect-error -- may be invalid
  day.add(amount, "day").add(1, "day");
  // @ts-expect-error -- may be invalid
  day.add({ days: amount }).add(1, "day");
  // @ts-expect-error -- may be invalid
  day.set({ day: amount }).add(1, "day");
  // @ts-expect-error -- may be invalid
  day.toPlainDateTime({ hour: amount }).add(1, "day");
});

test("a date has no unit below a day", () => {
  // @ts-expect-error -- no hours
  day.add(1, "hour");
  // @ts-expect-error -- no milliseconds
  day.subtract(1, "ms");
  // @ts-expect-error -- no hours
  day.set("hour", 1);
  // @ts-expect-error -- no hours
  day.set({ hour: 1 });
  // @ts-expect-error -- no hours
  day.diff(day, "hour");
  // @ts-expect-error -- no hours
  day.isSame(day, "hours");
  // @ts-expect-error -- no hours
  day.until(day, { largestUnit: "hour" });
  // @ts-expect-error -- no hours
  expectTypeOf(day.hour).toBeNever();
  day.add(1, "M").add(1, "Weeks").add(1, "quarter");
  expectTypeOf(clock.hour).toBeNumber();
  expectTypeOf(clock.nanosecond).toBeNumber();
});

test("no zone, and a moment only through one", () => {
  // @ts-expect-error -- no tz
  day.tz("UTC");
  // @ts-expect-error -- no utc
  clock.utc();
  // @ts-expect-error -- no valueOf in types that gives a number
  day.valueOf().toFixed();
  // @ts-expect-error -- no offset
  expectTypeOf(clock.offset).toBeNever();
  // @ts-expect-error -- no arithmetic
  expectTypeOf(day - day).toBeNumber();
  expectTypeOf(day.in("Asia/Tokyo")).toExtend<yuga.Yuga>();
  day.in("Asia/Tokyo").tz("UTC");
  // @ts-expect-error -- a zone from a variable may be unknown
  clock.in(zone).add(1, "day");
  expectTypeOf(day.toTemporal()).toEqualTypeOf<Temporal.PlainDate>();
  expectTypeOf(clock.toTemporal()).toEqualTypeOf<Temporal.PlainDateTime>();
  expectTypeOf(clock.toJSON()).toBeString();
});

test("comparing with a date of yuga or the other kind is an error", () => {
  const date = factory();

  day.isBefore(day);
  day.isBefore("2024-05-10");
  day.isBefore({ year: 2024, month: 5, day: 10 });
  day.equals(Temporal.Now.plainDateISO());
  day.diff(day, "week");
  clock.isSame(clock, "minute");
  // @ts-expect-error -- a date of yuga
  day.isBefore(date);
  // @ts-expect-error -- a date of yuga
  day.equals(date);
  // @ts-expect-error -- a date of yuga
  day.diff(date);
  // @ts-expect-error -- a date of yuga
  day.until(date);
  // @ts-expect-error -- the other kind
  day.isAfter(clock);
  // @ts-expect-error -- the other kind
  clock.isAfter(day);
  // @ts-expect-error -- not checked yet
  day.isSame(factory.plainDate(text));
  // @ts-expect-error -- a plain value
  date.isBefore(day);
  // @ts-expect-error -- a plain value
  date.diff(clock);
  // @ts-expect-error -- a plain value
  date.isSame(day);
  // @ts-expect-error -- a plain value
  date.isBetween(day, day);
  // @ts-expect-error -- a plain value
  factory(day);
  // @ts-expect-error -- a plain value and a date of yuga
  factory.interval(day, yuga());
  // @ts-expect-error -- a date of yuga is no date and time
  const not: Dates["PlainDate"] = date;
  // @ts-expect-error -- a date is no date and time
  const other: Dates["PlainDateTime"] = day;
  expectTypeOf(not).not.toBeAny();
  expectTypeOf(other).not.toBeAny();
});

test("what the other addons add is there with them", () => {
  const value = bare.plainDate(yuga());

  value.add(1, "day").equals(value);
  expectTypeOf(value.year).toBeNumber();
  // @ts-expect-error -- no bounds
  value.isBefore(value);
  // @ts-expect-error -- no diff
  value.diff(value);
  // @ts-expect-error -- no setters
  value.set({ day: 1 });
  // @ts-expect-error -- no duration
  value.until(value);
  // @ts-expect-error -- no chronology
  expectTypeOf(value.monthCode).toBeNever();
  expectTypeOf(yuga.with(plain, chronology).plainDate(yuga()).monthCode).toBeString();
  expectTypeOf(day.until(day)).toExtend<yuga.Duration>();
  expectTypeOf(day.until(day, { largestUnit: "year" })).toExtend<yuga.Duration.Unchecked>();
});

test("a value of more addons is one of fewer, not the other way", () => {
  const few: yuga.PlainDate<"plain"> = day;

  // @ts-expect-error -- fewer addons
  const more: Dates["PlainDate"] = bare.plainDate(yuga());

  expectTypeOf(few).not.toBeAny();
  expectTypeOf(more).not.toBeAny();
});

test("format, relative time and disambiguation are there with their addons", () => {
  const printed = yuga.with(plain, format, relativeTime, disambiguation);
  const value = printed.plainDate("2024-05-05").or(null)!;
  const moment = value.toPlainDateTime();
  const choice = text as "compatible" | "reject";

  expectTypeOf(value.format("LL")).toBeString();
  expectTypeOf(value.toLocaleString("de", { dateStyle: "long" })).toBeString();
  expectTypeOf(value.from(value)).toBeString();
  expectTypeOf(moment.to("2024-05-05T07:00", { numeric: "always" })).toBeString();
  expectTypeOf(moment.in("Asia/Tokyo", { disambiguation: "later" })).toExtend<yuga.Yuga>();
  expectTypeOf(value.in("Asia/Tokyo", { disambiguation: "earlier" })).toExtend<yuga.Yuga>();
  // @ts-expect-error -- "reject" makes one to check
  moment.in("Asia/Tokyo", { disambiguation: "reject" }).format();
  // @ts-expect-error -- it may be "reject"
  value.in("Asia/Tokyo", { disambiguation: choice }).format();
  // @ts-expect-error -- no such choice
  moment.in("Asia/Tokyo", { disambiguation: "first" });
  // @ts-expect-error -- the other kind
  value.from(moment);
  // @ts-expect-error -- a date of yuga
  value.to(yuga());
  expectTypeOf(value.fromNow()).toBeString();
  // @ts-expect-error -- a plain value
  printed().from(value);

  const without = bare.plainDate(yuga());

  expectTypeOf(without.toLocaleString("de")).toBeString();
  // @ts-expect-error -- no format
  without.format("LL");
  // @ts-expect-error -- no relativeTime
  without.from(without);
  // @ts-expect-error -- no relativeTime
  without.to(without);
  // @ts-expect-error -- no disambiguation
  without.in("Asia/Tokyo", { disambiguation: "later" });
});

const ranges = yuga.with(interval, plain, businessDays, chronology, recurrence, format);
type Ranged = yuga.Of<typeof ranges>;

declare const from: Ranged["PlainDate"];
declare const at: Ranged["PlainDateTime"];
declare const days: Ranged["PlainDateInterval"];
declare const times: Ranged["PlainDateTimeInterval"];
declare const moments: Ranged["Interval"];
declare const moment: Ranged["Yuga"];

test("an interval of plain values, from the factory in either order", () => {
  const reversed = yuga.with(plain, interval);

  expectTypeOf(ranges.interval(from, "2024-05-05")).toEqualTypeOf<
    Ranged["PlainDateInterval"] | yugaType.PlainDateInterval.Invalid
  >();
  expectTypeOf(ranges.interval("2024-05-01", from)).toEqualTypeOf<
    Ranged["PlainDateInterval"] | yugaType.PlainDateInterval.Invalid
  >();
  expectTypeOf(
    ranges.interval({ start: from, last: "2024-05-05" }).or(days).kind
  ).toEqualTypeOf<"date">();
  expectTypeOf(ranges.interval({ start: from, duration: { days: 2 } }).or(days)).toEqualTypeOf(
    days
  );
  expectTypeOf(ranges.interval(at, "2024-05-05").or(times).kind).toEqualTypeOf<"date-time">();
  expectTypeOf(ranges.interval({ duration: { hours: 2 }, end: at }).or(times)).toEqualTypeOf(times);
  expectTypeOf(ranges.plainDate.interval("2024-05-01/P1D").or(days)).toEqualTypeOf(days);
  expectTypeOf(ranges.plainDate.interval("2024-05-01", "2024-05-02").or(days)).toEqualTypeOf(days);
  expectTypeOf(ranges.plainDateTime.interval({ start: at, end: at }).or(times)).toEqualTypeOf(
    times
  );
  expectTypeOf(reversed.plainDate.interval("2024-05-01/P1D").or(null)?.kind).toEqualTypeOf<
    "date" | undefined
  >();
  // NOTE: Ordinary input stays an ordinary interval.
  expectTypeOf(ranges.interval("2024-05-01", "2024-05-02").or(moments)).toEqualTypeOf(moments);
  expectTypeOf(moments.kind).toEqualTypeOf<"zoned">();
});

test("what an interval of plain values gives", () => {
  expectTypeOf(days.start).toEqualTypeOf(from);
  expectTypeOf(days.last).toEqualTypeOf<Ranged["PlainDate"] | null>();
  expectTypeOf(days.count("month")).toEqualTypeOf<number>();
  expectTypeOf(days.intersection(days)).toEqualTypeOf<Ranged["PlainDateInterval"] | null>();
  expectTypeOf(days.splitBy(1, "week")).toEqualTypeOf<Ranged["PlainDateInterval"][]>();
  expectTypeOf([...days]).toEqualTypeOf<Ranged["PlainDate"][]>();
  expectTypeOf([...times.iterate({ hours: 1 })]).toEqualTypeOf<Ranged["PlainDateTime"][]>();
  expectTypeOf(days.in("Asia/Tokyo").start).toEqualTypeOf<typeof moment>();
  expectTypeOf(ranges.interval.merge([days, days])).toEqualTypeOf<Ranged["PlainDateInterval"][]>();
  expectTypeOf(ranges.interval.xor([times])).toEqualTypeOf<Ranged["PlainDateTimeInterval"][]>();
  expectTypeOf(ranges.interval.merge([moments])).toEqualTypeOf<Ranged["Interval"][]>();

  // NOTE: A factory with more addons is assignable to the plain types.
  const wider: yugaType.PlainDateInterval = days;

  expectTypeOf(wider.formatRange()).toEqualTypeOf<string>();
});

test("mixing kinds and times of dates are errors", () => {
  // @ts-expect-error a plain value and a date
  ranges.interval(from, moment);
  // @ts-expect-error a date and a date and time
  ranges.interval(from, at);
  // @ts-expect-error a date and a date and time
  ranges.plainDate.interval(from, at);
  // @ts-expect-error a time on a date interval
  days.count("hour");
  // @ts-expect-error a time on a date interval
  days.splitBy(1, "minute");
  // @ts-expect-error a time on a date interval
  days.splitBy({ hours: 1 });
  // @ts-expect-error milliseconds are a time
  days.splitBy(1);
  // @ts-expect-error a time on a date interval
  ranges.interval({ start: from, duration: { hours: 1 } });
  // @ts-expect-error a last day is a date interval's
  ranges.interval({ start: at, last: at });
  // @ts-expect-error a last day is a date interval's
  expectTypeOf(times.last).toBeNullable();
  // @ts-expect-error a plain interval has no zone
  days.tz("UTC");
  // @ts-expect-error a plain interval and an ordinary one
  days.overlaps(moments);
  // @ts-expect-error an ordinary interval and a plain one
  moments.overlaps(days);
  // @ts-expect-error a date interval and one of date and times
  days.union(times);
  // @ts-expect-error a date of yuga
  days.contains(moment);
  // @ts-expect-error a date and time in a date interval
  days.contains(at);
});

test("rules without a zone give plain intervals", () => {
  const holidays = ranges.recurrence({ frequency: "yearly", start: from });
  const meetings = ranges.recurrence({ frequency: "weekly", start: at });

  if (holidays.kind === "date") {
    expectTypeOf(holidays.intervals(from, "2025-01-01")).toEqualTypeOf<
      Ranged["PlainDateInterval"][]
    >();
    expectTypeOf(holidays.intervals(days)).toEqualTypeOf<Ranged["PlainDateInterval"][]>();
    expectTypeOf(holidays.between(days)).toEqualTypeOf<Ranged["PlainDate"][]>();
  }
  if (meetings.kind === "date-time") {
    expectTypeOf(meetings.intervals(times)).toEqualTypeOf<Ranged["PlainDateTimeInterval"][]>();
  }
});

test("business days and calendars of plain dates", () => {
  expectTypeOf(from.businessAdd(1)).toEqualTypeOf(from);
  expectTypeOf(at.nextBusinessDay()).toEqualTypeOf(at);
  expectTypeOf(from.monthBusinessWeeks()).toEqualTypeOf<Ranged["PlainDate"][][]>();
  expectTypeOf(from.businessDiff("2024-05-05")).toEqualTypeOf<number>();
  expectTypeOf(from.chronology("hebrew")).toEqualTypeOf(from);
  ranges.with([businessDays, { holidays: [from, "2024-05-05"] }]);
  // @ts-expect-error a time on a date
  from.businessAdd(1, "hour");
  // @ts-expect-error not a calendar
  from.chronology("martian");
});

const all = yuga.with(
  plain,
  format,
  relativeTime,
  chronology,
  isBetween,
  dayOfYear,
  isLeapYear,
  isToday,
  locales,
  minMax,
  preciseDiff,
  round,
  toArray,
  toObject,
  weeks
);

test("the methods of the other addons are there with their addon", () => {
  const date = all.plainDate("2024-01-01").or(all.plainDate(yuga()));
  const time = date.toPlainDateTime();

  expectTypeOf(date.startOf("month")).toEqualTypeOf(date);
  expectTypeOf(date.endOf("isoWeek")).toEqualTypeOf(date);
  expectTypeOf(time.endOf("minute")).toEqualTypeOf(time);
  expectTypeOf(date.locale("fr")).toEqualTypeOf(date);
  expectTypeOf(date.dayOfYear).toBeNumber();
  expectTypeOf(date.weekOfYear).toBeNumber();
  expectTypeOf(date.localeWeek).toBeNumber();
  expectTypeOf(date.isLeapYear()).toBeBoolean();
  expectTypeOf(date.isToday()).toBeBoolean();
  expectTypeOf(date.isBetween("2024-01-01", date)).toBeBoolean();
  expectTypeOf(date.fromNow()).toBeString();
  expectTypeOf(date.toArray()).toEqualTypeOf<[number, number, number]>();
  expectTypeOf(time.round("hour")).toEqualTypeOf(time);
  expectTypeOf(time.toObject().hour).toBeNumber();
  expectTypeOf(all.min(date, date)).toEqualTypeOf<typeof date | null>();
  expectTypeOf(all.max([time, time])).toEqualTypeOf<typeof time | null>();
  date.preciseDiff("2023-01-01", true);
  all.plainDate({ year: 2024, monthCode: "M03", day: 1 });

  // @ts-expect-error -- no hours
  date.startOf("hour");
  // @ts-expect-error -- a date has no `round`
  date.round("day");
  // @ts-expect-error -- no time of a date
  void date.toObject().hour;
  // @ts-expect-error -- kinds don't mix
  all.min(date, time);
  // @ts-expect-error -- needs bounds
  bare.plainDate("2024-01-01").startOf("day");
  // @ts-expect-error -- needs `weeks`
  void bare.plainDate("2024-01-01").weekOfYear;
  // @ts-expect-error -- needs `isToday`
  bare.plainDate("2024-01-01").isToday();
  expectTypeOf(date).toExtend<yugaType.PlainDate>();
  expectTypeOf(date).toExtend<yugaType.PlainDate<"plain">>();
});

test("types reading with a format, calendar, floor, median and preciseDiff", () => {
  const make = yuga.with(plain, calendar, customParseFormat, round, minMax, preciseDiff);
  const date = make.plainDate("2024-05-10").or(null)!;
  const time = make.plainDateTime("2024-05-10T10:00").or(null)!;

  expectTypeOf(make.plainDate("10/05/2024", "DD/MM/YYYY")).toEqualTypeOf(make.plainDate(""));
  make.plainDate("10/05/2024", ["DD/MM/YYYY"], "fr", true);
  make.plainDateTime("10/05/2024", "DD/MM/YYYY", true);
  expectTypeOf(date.calendar()).toEqualTypeOf<string>();
  date.calendar(date, { sameDay: "[Today]", nextDay: (today) => today.toString() });
  date.calendar("2024-05-10", {
    sameDay() {
      return String(this.day);
    },
  });
  // @ts-expect-error a date's reference is no number
  date.calendar(1);
  time.calendar(time);
  expectTypeOf(time.floor("hour")).toEqualTypeOf(time);
  time.ceil(15, "minute");
  // @ts-expect-error a date has no floor
  date.floor("day");
  expectTypeOf(make.median(date, date)).toEqualTypeOf<typeof date | null>();
  expectTypeOf(make.preciseDiff(date, date)).toEqualTypeOf<string>();

  // @ts-expect-error without the addon there is no format
  yuga.with(plain).plainDate("10/05/2024", "DD/MM/YYYY");
});

test("takes plain values as read, without narrowing, where a plain value goes", () => {
  const make = yuga.with(
    plain,
    calendar,
    minMax,
    preciseDiff,
    bounds,
    diff,
    duration,
    isBetween,
    relativeTime,
    interval,
    businessDays
  );
  const date = make.plainDate("2024-05-10");
  const time = make.plainDateTime("2024-05-10T10:00");
  const list = ["2024-05-10"].map((value) => make.plainDate(value));
  const valid = date.or(null)!;

  expectTypeOf(make.min(date, date)).toEqualTypeOf<typeof date | null>();
  expectTypeOf(make.max([date, valid])).toEqualTypeOf<typeof date | null>();
  expectTypeOf(make.median(...list)).toEqualTypeOf<typeof date | null>();
  expectTypeOf(make.min(time, time)).toEqualTypeOf<typeof time | null>();
  expectTypeOf(make.min(valid, valid)).toEqualTypeOf<typeof valid | null>();
  expectTypeOf(make.median([valid])).toEqualTypeOf<typeof valid | null>();
  // @ts-expect-error dates and date-times don't mix
  make.min(date, time);
  // @ts-expect-error dates and date-times don't mix
  make.max([date, time]);
  make.preciseDiff(date, date);
  make.preciseDiff(time, time);
  make.preciseDiff(valid, date);
  // @ts-expect-error dates and date-times don't mix
  make.preciseDiff(date, time);

  // NOTE: As a date's methods, a value's take what was checked, not what was read.
  const ordinary = yuga.with(minMax, bounds, isBetween);
  const read = ordinary(text);

  // @ts-expect-error -- not checked yet
  ordinary().isBefore(read);
  // @ts-expect-error -- not checked yet
  ordinary().isBetween(read, read);
  // @ts-expect-error -- not checked yet
  valid.isBefore(date);
  // @ts-expect-error -- not checked yet
  valid.isBetween(date, date);
  // @ts-expect-error -- not checked yet
  valid.calendar(date);
  const checked = date.or(null)!;

  valid.isBetween(checked, "2024-05-10");
  valid.from(checked);
  valid.to(checked);
  valid.preciseDiff(checked);
  valid.calendar(checked);
  valid.isBefore(checked);
  valid.equals(checked);
  valid.diff(checked);
  valid.until(checked);
  valid.since(checked);
  valid.businessDiff(checked);
  make.interval(checked, checked);
});
