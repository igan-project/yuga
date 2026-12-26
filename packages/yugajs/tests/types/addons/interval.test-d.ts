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

const start = yuga("2024-05-15");
const span: yugaType.Duration<Ids> = yuga.duration({ hours: 2 });
const objects: yugaType.IntervalObject<Ids>[] = [
  { start, end: "2024-05-16" },
  { start: "2024-05-15", duration: { hours: 2 } },
  { start: new Date(), duration: "PT2H" },
  { duration: span, end: start },
  { duration: Temporal.Duration.from({ days: 1 }), end: 0 },
];

export const intervals: Interval[] = [
  yuga.interval(start, "2024-05-16"),
  yuga.interval(new Date(), Temporal.Now.instant()),
  yuga.interval("2024-05-15T10:00Z/PT2H"),
  yuga.interval({ start, duration: span }),
  ...objects.map((object) => yuga.interval(object)),
];

const value = intervals[0]!;
const other = intervals[1]!;

export const ends: Instance[] = [value.start, value.end];
export const numbers: number[] = [
  value.length(),
  value.length("hours", true),
  value.count(),
  value.count("isoWeek"),
];
export const lengthAsDuration: yugaType.Duration<Ids> = value.duration();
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
  yuga.interval.merge(intervals),
  yuga.interval.xor([value, other]),
  value.splitBy(1, "month"),
  value.splitBy({ hours: 1 }),
  value.splitBy("PT1H"),
  value.splitBy(span),
  value.splitAt("2024-05-15T12:00", start),
  value.divideEqually(3),
];
export const moments: Instance[] = [...value.iterate(1, "hour"), ...value.iterate({ minutes: 30 })];
export const changed: Interval[] = [
  value.withStart("2024-05-14"),
  value.withStart((instance) => instance.subtract(1, "day")),
  value.withEnd((instance) => instance.add(span)),
  value.tz("Asia/Tokyo"),
  value.tz("Asia/Tokyo", true),
  value.utc(),
  value.local(true),
  value.locale("fr"),
];
export const strings: string[] = [
  value.tz(),
  value.locale(),
  value.toISOString(),
  value.toString(),
  value.format(),
  value.format("YYYY-MM-DD", " to "),
  value.formatRange(),
  value.formatRange({ dateStyle: "long" }),
];
export const json: string | null = value.toJSON();

// oxlint-disable-next-line typescript/no-restricted-types -- isInterval takes any value, this checks its narrowing
const unknown: unknown = value;

if (yuga.isInterval(unknown)) {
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

// `isValid()` narrows: the ends are valid instances and `toJSON` isn't `null`.
export const checkedJson: string | undefined = value.isValid() ? value.toJSON() : undefined;
export const checkedStart: Temporal.ZonedDateTime | undefined = value.isValid()
  ? value.start.toTemporal()
  : undefined;
// @ts-expect-error -- Without the check the start can be invalid.
export const uncheckedStart: Temporal.ZonedDateTime = value.start.toTemporal();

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
  const range = f.interval({ start: [2024, 4, 15], end: [2024, 4, 16] });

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
  expectTypeOf(range.tz("UTC").locale("fr").withStart([2024, 1, 1])).toEqualTypeOf<typeof range>();
  expectTypeOf(range.union(range)).toEqualTypeOf<typeof range>();
  expectTypeOf(f.interval.merge([range])).toEqualTypeOf<(typeof range)[]>();
  expectTypeOf([...range.iterate(1, "day")]).toEqualTypeOf<
    yugaType.Yuga<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >[]
  >();
  expectTypeOf(range.duration()).toEqualTypeOf<
    yugaType.Duration<
      "interval" | "duration" | "diff" | "bounds" | "inputs" | "format" | "locales" | "setters"
    >
  >();
  // @ts-expect-error -- the plain factory's array input is the inputs addon's.
  yuga.interval([2024, 4, 15], [2024, 4, 16]);
  // @ts-expect-error -- its ends have no `add` by object.
  yuga.interval("2024-05-15/2024-05-16").end.add({ days: 1 });
  // Intervals work across factories at runtime, a method taking another interval accepts one of
  // any factory (what it returns is still this factory's).
  range.overlaps(base.with(interval).interval("2024-05-15/2024-05-16"));
  base.with(interval).interval("2024-05-15/2024-05-16").overlaps(range);
});

test("addons/interval types, rules read their occurrences as intervals with recurrence", () => {
  const f = base.with(interval, recurrence);
  const rule = f.recurrence({ frequency: "daily", duration: "PT2H" });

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
    >[]
  >();
  // @ts-expect-error -- the recurrence addon alone has no `intervals`.
  base.with(recurrence).recurrence("FREQ=DAILY").intervals("2024-01-01", "2024-01-08");
  // @ts-expect-error -- the interval addon alone has no rules.
  void base.with(interval).recurrence;
});

test("addons/interval types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(yuga().diff("2024-01-31")).toEqualTypeOf<number>();
});

test("addons/interval types, a method taking an interval accepts one of any factory", () => {
  const small = base.with(interval);
  const smaller = small.interval("2024-05-15", "2024-05-16");
  const wide = yuga.interval("2024-05-15", "2024-05-17");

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
  expectTypeOf(value.length("quarter")).toBeNumber();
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

declare const anyUnit: yugaType.Unit;

export const lengthOfAUnit = [value.length(anyUnit), value.length("d", true), value.length("Days")];

test("addons/interval types, `length` refuses a unit that spells the date", () => {
  // @ts-expect-error -- the date is no length.
  value.length("date");
  // @ts-expect-error -- the same.
  value.length("D", true);
});
