import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { round } from "yugajs/addons/round";

const factory = yuga.with(round);

const day = factory();

export const rounded: (typeof day)[] = [
  day.round("hour"),
  day.round("Minutes"),
  day.round("day"),
  day.round("month"),
  day.round(15, "minute"),
  day.round(15, "m", "ceil"),
  day.round(1, "day", "round"),
  day.floor("week"),
  day.floor("isoWeek"),
  day.ceil("isoWeek"),
  day.round(1, "isoWeek", "floor"),
  day.floor(6, "hours"),
  day.ceil("s"),
  day.ceil(30, "second"),
];

test("addons/round types, the results keep the factory's type", () => {
  expectTypeOf(day.round("hour")).toEqualTypeOf(day);
  expectTypeOf(day.floor(15, "minute")).toEqualTypeOf(day);
  expectTypeOf(day.ceil("day").round("hour")).toEqualTypeOf(day);
  expectTypeOf(day.round("hour").startOf("day")).toEqualTypeOf(day);
});

test("addons/round types, a factory without it doesn't have them", () => {
  // @ts-expect-error -- not installed.
  yuga().round("hour");
  // @ts-expect-error -- not installed.
  yuga().floor("hour");
  // @ts-expect-error -- not installed.
  yuga().ceil("hour");
});

// @ts-expect-error -- not a unit.
day.round("fortnight");
// @ts-expect-error -- the directions of moment-round, not Temporal's other rounding modes.
day.round(15, "minute", "halfEven");
// @ts-expect-error -- the increment comes before the unit.
day.round("minute", 15);
// @ts-expect-error -- `floor` and `ceil` have their direction.
day.floor(15, "minute", "ceil");
// @ts-expect-error -- a unit is needed.
day.ceil();

test("addons/round types, a unit from a `string` variable may be no unit", () => {
  const unit: string = "day";

  expectTypeOf(factory().round(unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().floor(unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().ceil(1, unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().round(1, unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().round("day")).toEqualTypeOf(factory());
  expectTypeOf(factory().floor("day")).toEqualTypeOf(factory());
  expectTypeOf(factory().ceil(1, "day")).toEqualTypeOf(factory());
  expectTypeOf(factory().round(1, "day")).toEqualTypeOf(factory());
});

// NOTE: An increment written in the code is checked by its unit.
declare const count: number;
declare const someUnit: yuga.Unit;
declare const clockUnit: "second" | "minutes";

export const increments: (typeof day)[] = [
  day.round(500, "ms"),
  day.round(30, "Seconds"),
  day.floor(15, "MINUTES"),
  day.ceil(12, "h"),
  day.round(20, clockUnit),
  day.round(1, "M"),
  day.round(1, "isoWeek"),
  day.floor(1, someUnit),
];
export const unchecked: yuga.Yuga.Unchecked<"round">[] = [
  day.round(count, "minute"),
  day.floor(count, "h"),
  day.ceil(count, "day"),
  day.round(15, someUnit),
];
// @ts-expect-error -- may be invalid, the increment is any number.
export const notChecked: typeof day = day.round(count, "minute");
// @ts-expect-error -- 7 minutes don't divide an hour.
day.round(7, "minute");
// @ts-expect-error -- 24 hours is the next unit.
day.floor(24, "hour");
// @ts-expect-error -- 2 days.
day.ceil(2, "day");
// @ts-expect-error -- "M" is the month, not the minute.
day.round(15, "M");
// @ts-expect-error -- no increment.
day.round(0, "s", "floor");
// @ts-expect-error -- no unit of this unit's next one.
day.round(3, "ms");

export const fifteen: yuga.RoundIncrement<"minute"> = 15;
// @ts-expect-error -- 7 doesn't divide 60.
export const seven: yuga.RoundIncrement<"minute"> = 7;
