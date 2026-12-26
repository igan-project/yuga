import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { diff } from "yugajs/addons/diff";

const factory = yuga.with(diff);

export const differences: number[] = [
  factory().diff(),
  factory().diff("2024-01-31"),
  factory().diff(factory("2024-01-31"), "month", true),
  factory().diff(new Date(), "M", { float: true }),
  factory().diff(0, "Days", {}),
];

export const options: yuga.DiffOptions = { float: true };

test("addons/diff types, a factory with the addon has it", () => {
  expectTypeOf(factory().diff("2024-01-31")).toEqualTypeOf<number>();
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

// NOTE: `diff` measures a unit that spells the date in milliseconds, as Day.js does.
declare const anyUnit: yuga.Unit;
declare const dayOrMonth: "day" | "month" | undefined;

export const withAUnit: number[] = [
  factory().diff("2024-01-31", anyUnit),
  factory().diff("2024-01-31", dayOrMonth),
  factory().diff("2024-01-31", undefined, true),
  factory().diff("2024-01-31", "day"),
  factory().diff("2024-01-31", "d"),
  factory().diff("2024-01-31", "DAYS"),
];

test("addons/diff types, a unit that spells the date is refused", () => {
  // @ts-expect-error -- the date is no length.
  factory().diff("2024-01-31", "date");
  // @ts-expect-error -- the same.
  factory().diff("2024-01-31", "D");
  // @ts-expect-error -- the same.
  factory().diff("2024-01-31", "dates", true);
  // @ts-expect-error -- the same.
  factory().diff("2024-01-31", "DATE");
});
