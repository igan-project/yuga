import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { get } from "yugajs/addons/get";

const factory = yuga.with(get);

export const read: (number | string)[] = [
  factory().get("hour"),
  factory().get("Days"),
  factory().get(),
];

test("addons/get types, a factory with the addon has it", () => {
  expectTypeOf(factory().get("month")).toEqualTypeOf<number>();
  expectTypeOf(factory().get()).toEqualTypeOf<string>();
});

test("addons/get types, the unit is checked", () => {
  // @ts-expect-error -- not a unit.
  factory().get("fortnight");
});

test("addons/get types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().get("hour");
  // @ts-expect-error -- not installed.
  yuga().get();
});
