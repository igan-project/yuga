import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isBetween } from "yugajs/addons/is-between";

const factory = yuga.with(isBetween);

export const between: boolean[] = [
  factory().isBetween("2024-01-01", new Date()),
  factory().isBetween(factory(), "2030-01-01", "month"),
  factory().isBetween("2024-01-01", "2030-01-01", "isoWeek", "[)"),
];

test("addons/is-between types, a factory with the addon has it", () => {
  expectTypeOf(factory().isBetween).returns.toEqualTypeOf<boolean>();
  expectTypeOf(factory().add(1, "day").isBetween).toBeFunction();
});

test("addons/is-between types, the bounds are the factory's parsables", () => {
  // @ts-expect-error -- not a unit.
  factory().isBetween("2024-01-01", "2030-01-01", "fortnight");
  // @ts-expect-error -- not an inclusivity.
  factory().isBetween("2024-01-01", "2030-01-01", "day", "<>");
});

test("addons/is-between types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().isBetween("2024-01-01", "2030-01-01");
});
