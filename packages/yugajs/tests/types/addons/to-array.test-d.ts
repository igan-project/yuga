import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { toArray } from "yugajs/addons/to-array";

const factory = yuga.with(toArray);

export const array: [number, number, number, number, number, number, number] = factory().toArray();

test("addons/to-array types, a factory with the addon has it", () => {
  expectTypeOf(factory().toArray).returns.toEqualTypeOf<
    [number, number, number, number, number, number, number]
  >();
  expectTypeOf(factory().add(1, "day").toArray).toBeFunction();
});

test("addons/to-array types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().toArray();
});
