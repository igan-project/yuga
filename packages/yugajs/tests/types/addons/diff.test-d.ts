import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { diff } from "yugajs/addons/diff";

const factory = yuga.with(diff);

export const differences: number[] = [
  factory().diff(),
  factory().diff("2024-01-31"),
  factory().diff(factory(), "month", true),
  factory().diff(new Date(), "M", { float: true }),
  factory().diff(0, "Days", {}),
];

export const options: yuga.DiffOptions = { float: true };

test("addons/diff types, a factory with the addon has it", () => {
  expectTypeOf(factory().diff).returns.toEqualTypeOf<number>();
  expectTypeOf(factory().add(1, "day").diff).toBeFunction();
});

test("addons/diff types, the parsable and the unit are the factory's", () => {
  // @ts-expect-error -- not a unit.
  factory().diff("2024-01-31", "fortnight");
  // @ts-expect-error -- not an option.
  factory().diff("2024-01-31", "month", "float");
  // @ts-expect-error -- not an option.
  factory().diff("2024-01-31", "month", { precise: true });
  // @ts-expect-error -- the precise-diff addon adds it.
  factory().diff("2024-01-31", "month", { exact: true });
});

test("addons/diff types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().diff("2024-01-31");
});

test("addons/diff types take a valid date or text, not an unchecked one", () => {
  expectTypeOf(factory().diff("nope")).toEqualTypeOf<number>();
  // @ts-expect-error: it may be invalid
  factory().diff(factory("2024-01-31"));
});
