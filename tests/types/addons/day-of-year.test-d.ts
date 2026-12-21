import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { dayOfYear } from "yugajs/addons/day-of-year";

const factory = yuga.with(dayOfYear);

export const day: number = factory().dayOfYear();
export const set = factory().dayOfYear(100);

test("addons/day-of-year types, a factory with the addon has it", () => {
  expectTypeOf(factory().dayOfYear()).toEqualTypeOf<number>();
  // NOTE: The setter returns the factory's own instance, so the getter is still there.
  expectTypeOf(factory().dayOfYear(100)).toEqualTypeOf(factory());
  expectTypeOf(factory().dayOfYear(100).dayOfYear()).toEqualTypeOf<number>();
});

test("addons/day-of-year types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().dayOfYear();
});
