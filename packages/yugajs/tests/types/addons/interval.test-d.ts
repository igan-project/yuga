import { expectTypeOf, test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import { locales } from "yugajs/addons/locales";
import { recurrence } from "yugajs/addons/recurrence";
import en from "yugajs/locale/range/en";

const yuga = base.with(interval);

type Ids = "interval" | "duration" | "diff" | "bounds" | "format" | "locales";
type Interval = yugaType.Interval<Ids>;
type Instance = yugaType.Yuga<Ids>;

const start = <Instance>yuga("2024-05-15");
const span: yugaType.Duration<Ids> = yuga.duration({ hours: 2 });
const objects: yugaType.IntervalObject<Ids>[] = [
  { start, end: "2024-05-16" },
  { start: "2024-05-15", duration: { hours: 2 } },
  { start: new Date(), duration: "PT2H" },
  { duration: span, end: start },
  { duration: Temporal.Duration.from({ days: 1 }), end: 0 },
];

export const intervals: (Interval | yugaType.Interval.Invalid)[] = [
  yuga.interval(start, "2024-05-16"),
  yuga.interval(new Date(), Temporal.Now.instant()),
  yuga.interval("2024-05-15T10:00Z/PT2H"),
  yuga.interval({ start, duration: span }),
  ...objects.map((object) => yuga.interval(object)),
];

const value = <Interval>intervals[0];
const other = <Interval>intervals[1];

export const ends: Instance[] = [value.start, value.end];
export const numbers: number[] = [
  value.length,
  value.end.diff(value.start, "hours", true),
  value.count(),
  value.count("isoWeek"),
];
export const lengthAsDuration: yugaType.Duration<Ids> = value.duration;
export const flags: boolean[] = [
  value.isValid(),
  value.isEmpty(),
  value.contains("2024-05-15T12:00"),
  value.contains(start, "day"),
  value.isBefore(new Date()),
  value.isAfter(0),
  value.overlaps(other),
  value.overlaps(other, "isoWeek"),
  value.abuts(other),
  value.engulfs(other),
  value.isSame(other, "month"),
  yuga.isInterval(value),
];
export const combined: (Interval | null)[] = [value.intersection(other), value.union(other)];
export const lists: Interval[][] = [
  value.difference(),
  value.difference(other, other),
  yuga.interval.merge([value, other]),
  yuga.interval.xor([value, other]),
  value.splitBy(1, "month"),
  value.splitBy({ hours: 1 }),
  value.splitBy("PT1H"),
  value.splitBy(span),
  value.splitAt("2024-05-15T12:00", start),
  value.divideEqually(3),
];
export const moments: Instance[] = [...value.iterate(1, "hour"), ...value.iterate({ minutes: 30 })];
export const changed: (Interval | yugaType.Interval.Invalid)[] = [
  value.withStart("2024-05-14"),
  value.withStart((instance) => instance.subtract(1, "day")),
  value.withEnd((instance) => instance.add(span)),
  value.tz("Asia/Tokyo"),
  value.tz("Asia/Tokyo", true),
  value.utc(),
  value.local(true),
  value.locale("fr"),
];
export const strings: (string | null)[] = [
  value.timeZoneId,
  value.localeName,
  value.toISOString(),
  value.toString(),
  value.format(),
  value.format("YYYY-MM-DD", " to "),
  value.formatRange(),
  value.formatRange({ dateStyle: "long" }),
];
export const json: string = value.toJSON();

// oxlint-disable-next-line typescript/no-restricted-types -- isInterval takes any value, this checks its narrowing
const unknown: unknown = value;

if (yuga.isInterval(unknown) && unknown.isValid()) {
  unknown.start.format();
}

// @ts-expect-error a duration needs the object form
yuga.interval(start, { hours: 2 });
// @ts-expect-error an object needs two of start, end and duration
yuga.interval({ start });
// @ts-expect-error the ends are read only
value.start = start;
// @ts-expect-error `divideEqually` takes a number of parts
value.divideEqually("3");

// The ends of a valid interval are valid.
export const startTemporal: Temporal.ZonedDateTime = value.start.toTemporal();

// @ts-expect-error -- The interval addon alone has no `yuga.recurrence`, it is yugajs/addons/recurrence's.
yuga.recurrence("FREQ=DAILY");

test("addons/interval types, a factory without the addon has no intervals", () => {
  // @ts-expect-error -- not installed.
  base.interval("2024-05-15/2024-05-16");
  // @ts-expect-error -- not installed.
  base.isInterval(1);
  // @ts-expect-error -- the interval addon installs `duration`, a factory without it has none.
  base.duration(1);
  expectTypeOf(yuga.duration).toBeFunction();
  expectTypeOf(base.with(inputs).with(interval).interval).toBeFunction();
});

test("addons/interval types, the ends and the intervals made from one are the factory's", () => {
  const f = base.with(interval, inputs);
  const read = f.interval({ start: [2024, 4, 15], end: [2024, 4, 16] });
  const range = <Exclude<typeof read, yugaType.InvalidBrand>>read;

  expectTypeOf(range.start).toEqualTypeOf<
    yugaType.Yuga<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >
  >();
  expectTypeOf(range.end.add({ days: 1 })).toEqualTypeOf<
    yugaType.Yuga<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >
  >();
  expectTypeOf(range.splitBy(1, "day")).toEqualTypeOf<(typeof range)[]>();
  expectTypeOf(range.tz("UTC").locale("fr").withStart([2024, 1, 1])).toEqualTypeOf<typeof read>();
  expectTypeOf(range.union(range)).toEqualTypeOf<typeof range>();
  expectTypeOf(f.interval.merge([range])).toEqualTypeOf<(typeof range)[]>();
  expectTypeOf([...range.iterate(1, "day")]).toEqualTypeOf<
    yugaType.Yuga<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >[]
  >();
  expectTypeOf(range.duration).toEqualTypeOf<
    yugaType.Duration<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >
  >();
  // @ts-expect-error -- the plain factory's array input is the inputs addon's.
  yuga.interval([2024, 4, 15], [2024, 4, 16]);
  // @ts-expect-error -- its ends have no `add` by object.
  value.end.add({ days: 1 });
  // Intervals work across factories at runtime, a method taking another interval accepts one of
  // any factory (what it returns is still this factory's).
  const plain = base.with(interval).interval("2024-05-15/2024-05-16");
  if (plain.isValid()) {
    range.overlaps(plain);
    plain.overlaps(range);
  }
});

test("addons/interval types, rules read their occurrences as intervals with recurrence", () => {
  const f = base.with(interval, recurrence);
  const read = f.recurrence({ frequency: "daily", duration: "PT2H" });
  const rule = <Exclude<typeof read, yugaType.InvalidBrand>>read;

  expectTypeOf(rule.intervals("2024-01-01", "2024-01-08")).toEqualTypeOf<
    yugaType.Interval<
      | "interval"
      | "duration"
      | "diff"
      | "bounds"
      | "recurrence"
      | "zoneNames"
      | "format"
      | "locales"
      | "setters"
      | "plain"
    >[]
  >();
  // @ts-expect-error -- the recurrence addon alone has no `intervals`.
  base.with(recurrence).recurrence("FREQ=DAILY").intervals("2024-01-01", "2024-01-08");
  // @ts-expect-error -- the interval addon alone has no rules.
  void base.with(interval).recurrence;
});

test("addons/interval types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(yuga().diff).returns.toEqualTypeOf<number>();
});

test("addons/interval types, a method taking an interval accepts one of any factory", () => {
  const small = base.with(interval);
  const smaller = <yugaType.Interval<Ids>>small.interval("2024-05-15", "2024-05-16");
  const wide = <Interval>yuga.interval("2024-05-15", "2024-05-17");

  expectTypeOf(wide.overlaps(smaller)).toBeBoolean();
  expectTypeOf(wide.abuts(smaller)).toBeBoolean();
  expectTypeOf(wide.engulfs(smaller)).toBeBoolean();
  expectTypeOf(wide.isSame(smaller)).toBeBoolean();
  expectTypeOf(wide.intersection(smaller)).toEqualTypeOf<Interval | null>();
  expectTypeOf(wide.union(smaller)).toEqualTypeOf<Interval>();
  expectTypeOf(wide.difference(smaller, smaller)).toEqualTypeOf<Interval[]>();
  expectTypeOf(yuga.interval.merge([smaller, wide])).toEqualTypeOf<Interval[]>();
  expectTypeOf(yuga.interval.xor([smaller])).toEqualTypeOf<Interval[]>();
});

// The quarter is a core unit (no addon is needed to add, diff and bound quarters), so the interval's
// unit methods take it: `length` counts whole quarters, `count` the quarters it touches.
test("addons/interval types, the quarter is a core unit", () => {
  expectTypeOf(value.length).toBeNumber();
  expectTypeOf(value.count("Q")).toBeNumber();
  expectTypeOf(value.contains(start, "quarters")).toBeBoolean();
  expectTypeOf(value.overlaps(other, "quarter")).toBeBoolean();
  expectTypeOf(value.isSame(other, "q")).toBeBoolean();
  // @ts-expect-error -- not a unit.
  value.length("fortnight");
});

// A range pack (`yugajs/locale/range/en`) is a partial locale with the text CLDR has for a range, registered
// under the language's name or loaded by `yuga.locale(tag)`.
test("addons/interval types, range packs", () => {
  const withLocales = base.with(interval, locales);

  expectTypeOf(en).toEqualTypeOf<yugaType.RangePack>();
  expectTypeOf(en.range).toEqualTypeOf<yugaType.RangeRules>();
  expectTypeOf(withLocales.define).toBeCallableWith({ locales: { en } });
  expectTypeOf(withLocales.locale("en-GB")).toEqualTypeOf<typeof withLocales>();
  expectTypeOf(withLocales.en.range).toEqualTypeOf<yugaType.RangeRules | undefined>();
});

test("addons/interval types, yuga.interval may be invalid, also from two valid dates", () => {
  const made = yuga.interval(yuga(), yuga());

  expectTypeOf(made).toEqualTypeOf<Interval | yugaType.Interval.Invalid>();
  // @ts-expect-error -- it may be invalid.
  made.format();
  // @ts-expect-error -- a valid interval has no reason.
  void value.reason;

  if (made.isValid()) {
    expectTypeOf(made).toEqualTypeOf<Interval>();
    expectTypeOf(made.toJSON()).toBeString();
    expectTypeOf(made.timeZoneId).toBeString();
    expectTypeOf(made.localeName).toBeString();
    expectTypeOf(made.duration).toEqualTypeOf<yugaType.Duration<Ids>>();
  } else {
    expectTypeOf(made).toEqualTypeOf<yugaType.Interval.Invalid>();
    expectTypeOf(made.reason).toEqualTypeOf<
      | "unreadable"
      | "out-of-range"
      | "unknown-zone"
      | "unknown-calendar"
      | "skipped-time"
      | "repeated-time"
      | "end-before-start"
    >();
    // @ts-expect-error -- read only.
    made.reason = "unreadable";
    // @ts-expect-error -- an invalid interval has no members of a valid one.
    void made.start;
  }

  expectTypeOf(made.or(value)).toEqualTypeOf<Interval>();
  expectTypeOf(made.or(null)).toEqualTypeOf<Interval | null>();
  expectTypeOf(value.or(null)).toEqualTypeOf<Interval | null>();
  // @ts-expect-error -- the fallback is a valid interval or `null`.
  made.or(made);
  // @ts-expect-error -- another kind of value.
  made.or(yuga());
});

test("addons/interval types, methods take valid values or what is read", () => {
  const unchecked = yuga.interval("2024-05-15/2024-05-16");
  const date = yuga("2024-05-15");
  const length = yuga.duration("PT1H");

  // Reading takes them all.
  yuga.interval(date, "2024-05-16");
  yuga.interval({ start: date, duration: length });
  // @ts-expect-error -- unchecked.
  value.overlaps(unchecked);
  // @ts-expect-error -- unchecked.
  value.union(unchecked);
  // @ts-expect-error -- unchecked.
  value.difference(unchecked);
  // @ts-expect-error -- unchecked.
  yuga.interval.merge([unchecked]);
  // @ts-expect-error -- unchecked.
  value.contains(date);
  // @ts-expect-error -- unchecked.
  value.withEnd(date);
  // @ts-expect-error -- unchecked.
  value.splitBy(length);
});

test("addons/interval types, a zone or clock kept from a variable may make it invalid", () => {
  const zone: string = "Europe/Paris";
  const keep: boolean = true;

  expectTypeOf(value.tz("Asia/Tokyo")).toEqualTypeOf<Interval>();
  expectTypeOf(value.utc()).toEqualTypeOf<Interval>();
  expectTypeOf(value.local()).toEqualTypeOf<Interval>();
  expectTypeOf(value.locale("fr")).toEqualTypeOf<Interval>();
  expectTypeOf(value.tz(zone)).toEqualTypeOf<Interval | yugaType.Interval.Invalid>();
  expectTypeOf(value.tz("Asia/Tokyo", keep)).toEqualTypeOf<Interval | yugaType.Interval.Invalid>();
  expectTypeOf(value.utc(keep)).toEqualTypeOf<Interval | yugaType.Interval.Invalid>();
  expectTypeOf(value.withStart("2024-05-14")).toEqualTypeOf<Interval | yugaType.Interval.Invalid>();
});

test("addons/interval types, the types of a factory", () => {
  type Kinds = yugaType.Of<typeof yuga>;

  expectTypeOf<Kinds["Interval"]>().toEqualTypeOf<Interval>();
  expectTypeOf<yugaType.Of<typeof base>["Interval"]>().toBeNever();
});
