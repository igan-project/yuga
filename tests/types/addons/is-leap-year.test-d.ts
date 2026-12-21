import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";

const factory = yuga.with(isLeapYear);

export const leap: boolean = factory().isLeapYear();

test("addons/is-leap-year types, a factory with the addon has it", () => {
  expectTypeOf(factory().isLeapYear).returns.toEqualTypeOf<boolean>();
  expectTypeOf(factory().add(1, "year").isLeapYear).returns.toEqualTypeOf<boolean>();
});

test("addons/is-leap-year types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().isLeapYear();
});
