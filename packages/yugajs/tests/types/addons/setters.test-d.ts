import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { weeks } from "yugajs/addons/weeks";
import { setters } from "yugajs/addons/setters";

const factory = yuga.with(setters);

export const moved: yuga.Yuga<"setters">[] = [
  factory().set("hour", 5),
  factory().set("month", 2),
  factory()
    .set("year", 2024)
    .set("month", 1)
    .set("day", 2)
    .set({ minute: 3, second: 4 }, { overflow: "constrain" }),
  factory().set("dayOfWeek", 1).set("quarter", 3),
  factory().utcOffset(-240),
  factory().utcOffset("+05:30", true),
];

export const read: number[] = [factory().hour, factory().year, factory().day];

test("addons/setters types, a factory with the addon has the setter forms and set", () => {
  expectTypeOf(factory().set("hour", 5)).toEqualTypeOf<yuga.Yuga<"setters">>();
  expectTypeOf(factory().set("day", 1)).toEqualTypeOf<yuga.Yuga<"setters">>();
  expectTypeOf(factory().hour).toEqualTypeOf<number>();
});

test("addons/setters types, the unit and the value are checked", () => {
  // @ts-expect-error -- not a unit.
  factory().set("fortnight", 1);
  // @ts-expect-error -- a value is required.
  factory().set("day");
  // @ts-expect-error -- not a number.
  factory().set("hour", "5");
});

test("addons/setters types, an addon that needs it installs it", () => {
  expectTypeOf(yuga.with(weeks)().set("hour", 5)).toEqualTypeOf<
    yuga.Yuga<"weeks" | "format" | "locales" | "setters">
  >();
});

test("addons/setters types, a factory without it only reads", () => {
  // @ts-expect-error -- core has no `set`.
  yuga().set("hour", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("millisecond", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("second", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("minute", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("dayOfWeek", 5);
  // @ts-expect-error -- core has no `week`.
  yuga().set("weekOfYear", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().utcOffset(-240);
  // @ts-expect-error -- core has no `set`.
  yuga().set("day", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("month", 6);
  // @ts-expect-error -- core has no `set`.
  yuga().set("quarter", 5);
  // @ts-expect-error -- core has no `set`.
  yuga().set("year", 5);
  // @ts-expect-error -- not installed.
  yuga().set("hour", 5);
  expectTypeOf(yuga().hour).toEqualTypeOf<number>();
});

test("addons/setters types, set() refuses unknown keys", () => {
  // @ts-expect-error -- not a field.
  factory().set({ fortnight: 1 });
  // @ts-expect-error -- not a field, next to one that is.
  factory().set({ hour: 1, fortnight: 1 });
  // @ts-expect-error -- `date` is not a unit.
  factory().set({ date: 1 });
  // @ts-expect-error -- `date` is not a unit.
  factory().set("date", 1);
  // @ts-expect-error -- not an overflow.
  factory().set("day", 1, { overflow: "wrap" });
});

test("addons/setters types, what may give an invalid date", () => {
  type Result = yuga.Yuga<"setters"> | yuga.Yuga.Invalid;
  const unit: string = "day";
  const offset: string = "+05:00";
  const overflow: yuga.SetOptions = {};
  const values: Record<string, number> = { day: 1 };

  expectTypeOf(factory().set("day", 31, { overflow: "reject" })).toEqualTypeOf<Result>();
  expectTypeOf(factory().set({ day: 31 }, { overflow: "reject" })).toEqualTypeOf<Result>();
  expectTypeOf(factory().set("day", 31, overflow)).toEqualTypeOf<Result>();
  expectTypeOf(factory().set(unit, 1)).toEqualTypeOf<Result>();
  expectTypeOf(factory().set(values)).toEqualTypeOf<Result>();
  expectTypeOf(factory().utcOffset(offset)).toEqualTypeOf<Result>();
  expectTypeOf(factory().set("day", 1)).toEqualTypeOf(factory());
  // @ts-expect-error: it may be invalid
  factory().set("day", Math.random()).add(1, "day");
  // @ts-expect-error: it may be invalid
  void factory().set("day", 31, { overflow: "reject" }).hour;
});

// NOTE: An offset written in the code is less than a day.
declare const minutes: number;
declare const either: number | string;
const dated = yuga.with(setters)();

export const offsets: (typeof dated)[] = [
  dated.utcOffset(0),
  dated.utcOffset(-4),
  dated.utcOffset(16),
  dated.utcOffset(330),
  dated.utcOffset(999.5),
  dated.utcOffset(-1439, true),
  dated.utcOffset("+05:30"),
];
export const uncheckedOffsets: yuga.Yuga.Unchecked<"setters">[] = [
  dated.utcOffset(minutes),
  dated.utcOffset(either, true),
];
// @ts-expect-error -- may be invalid, the offset is any number.
export const anyOffset: typeof dated = dated.utcOffset(minutes);
// @ts-expect-error -- a day.
dated.utcOffset(1440);
// @ts-expect-error -- a day behind.
dated.utcOffset(-1440, true);
// @ts-expect-error -- more than a day.
dated.utcOffset(2000);
// @ts-expect-error -- more than a day.
dated.utcOffset(100000);
