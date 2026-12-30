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
