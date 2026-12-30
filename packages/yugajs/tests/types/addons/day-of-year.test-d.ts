import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { dayOfYear } from "yugajs/addons/day-of-year";
import { setters } from "yugajs/addons/setters";

const factory = yuga.with(dayOfYear).with(setters);

export const day: number = factory().dayOfYear;
export const set = factory().set("dayOfYear", 100);

test("addons/day-of-year types, a factory with the addon has it", () => {
  expectTypeOf(factory().dayOfYear).toEqualTypeOf<number>();
  // NOTE: The setter returns the factory's own instance, so the getter is still there.
  expectTypeOf(factory().set("dayOfYear", 100)).toEqualTypeOf(factory());
  expectTypeOf(factory().set("dayOfYear", 100).dayOfYear).toEqualTypeOf<number>();
});

test("addons/day-of-year types, the field is readonly and set() comes with setters", () => {
  // @ts-expect-error -- `set` is the setters addon's.
  yuga.with(dayOfYear)().set("dayOfYear", 100);
  // @ts-expect-error -- read-only.
  factory().dayOfYear = 1;
  // @ts-expect-error -- core has no `dayOfYear`.
  void yuga().dayOfYear;
});

test("addons/day-of-year types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  void yuga().dayOfYear;
});
