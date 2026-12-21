import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isToday } from "yugajs/addons/is-today";

const factory = yuga.with(isToday);

export const days: boolean[] = [
  factory().isToday(),
  factory().isTomorrow(),
  factory().isYesterday(),
];

test("addons/is-today types, a factory with the addon has them", () => {
  expectTypeOf(factory().isToday).returns.toEqualTypeOf<boolean>();
  expectTypeOf(factory().isTomorrow).returns.toEqualTypeOf<boolean>();
  expectTypeOf(factory().add(1, "day").isYesterday).returns.toEqualTypeOf<boolean>();
});

test("addons/is-today types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().isToday();
  // @ts-expect-error -- not installed.
  yuga().isTomorrow();
  // @ts-expect-error -- not installed.
  yuga().isYesterday();
});
