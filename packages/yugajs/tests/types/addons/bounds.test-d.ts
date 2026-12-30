import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { isBetween } from "yugajs/addons/is-between";

const factory = yuga.with(bounds);

export const edges: yuga.Yuga<"bounds">[] = [
  factory().startOf("month"),
  factory().endOf("isoWeek"),
  factory().add(1, "day").startOf("Days"),
];

export const compared: boolean[] = [
  factory().isBefore("2024-01-01"),
  factory().isAfter(new Date(), "day"),
  factory().isSame(factory(), "isoWeek"),
  factory().isSameOrBefore(0, "year"),
  factory().isSameOrAfter("2024-01-01", "quarter"),
];

test("addons/bounds types, a factory with the addon has it", () => {
  expectTypeOf(factory().startOf("day")).toEqualTypeOf<yuga.Yuga<"bounds">>();
  expectTypeOf(factory().endOf("day").startOf("year").isSame).returns.toEqualTypeOf<boolean>();
});

test("addons/bounds types, the unit and the parsable are the factory's", () => {
  // @ts-expect-error -- not a unit.
  factory().startOf("fortnight");
  // @ts-expect-error -- a unit is required.
  factory().endOf();
  // @ts-expect-error -- not a unit.
  factory().isSame("2024-01-01", "fortnight");
  // @ts-expect-error -- not a parsable.
  factory().isBefore({});
});

test("addons/bounds types, an addon that needs it installs it", () => {
  expectTypeOf(yuga.with(isBetween)().startOf("day")).toEqualTypeOf<
    yuga.Yuga<"isBetween" | "bounds">
  >();
});

test("addons/bounds types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().startOf("day");
  // @ts-expect-error -- not installed.
  yuga().endOf("day");
  // @ts-expect-error -- not installed.
  yuga().isBefore("2024-01-01");
  // @ts-expect-error -- not installed.
  yuga().isAfter("2024-01-01");
  // @ts-expect-error -- not installed.
  yuga().isSame("2024-01-01");
  // @ts-expect-error -- not installed.
  yuga().isSameOrBefore("2024-01-01");
  // @ts-expect-error -- not installed.
  yuga().isSameOrAfter("2024-01-01");
});

test("addons/bounds types, a unit from a `string` variable may be no unit", () => {
  const unit: string = "day";

  expectTypeOf(factory().startOf(unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().endOf(unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().startOf("day")).toEqualTypeOf(factory());
  expectTypeOf(factory().endOf("day")).toEqualTypeOf(factory());
});
