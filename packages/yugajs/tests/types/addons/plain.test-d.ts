import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { chronology } from "yugajs/addons/chronology";
import { diff } from "yugajs/addons/diff";
import { disambiguation } from "yugajs/addons/disambiguation";
import { duration } from "yugajs/addons/duration";
import { format } from "yugajs/addons/format";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import { isBetween } from "yugajs/addons/is-between";
import { plain } from "yugajs/addons/plain";
import { relativeTime } from "yugajs/addons/relative-time";
import { setters } from "yugajs/addons/setters";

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
  // @ts-expect-error -- a plain value
  factory.interval(day, day);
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
  // @ts-expect-error -- "now" needs a zone
  value.fromNow();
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
