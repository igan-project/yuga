import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { minMax } from "yugajs/addons/min-max";

const factory = yuga.with(minMax);

const a = factory();
const b = factory();
const parsables: yuga.Parsable<"minMax">[] = [a, "2024-03-01", new Date(), 0];

export const results: (yuga.Yuga<"minMax"> | yuga.Yuga.Invalid | null)[] = [
  factory.min(a, b),
  factory.min([a, b]),
  factory.min(),
  factory.min(...parsables),
  factory.min(parsables),
  factory.max(a, b),
  factory.max([a, b]),
  factory.max(),
  factory.max(...parsables),
  factory.max(parsables),
  factory.median(a, b, "2024-03-01"),
  factory.median([a, b]),
  factory.median(),
  factory.median(...parsables),
  factory.median(parsables),
];

const earliest = factory.min(a, b);

export const day: yuga.Yuga<"minMax"> | undefined = earliest?.add(1, "day");

// A plain factory has no min / max / median.
// @ts-expect-error `min` is only on a factory with the addon
yuga.min(a, b);
// @ts-expect-error `max` is only on a factory with the addon
yuga.max(a, b);
// @ts-expect-error `median` is only on a factory with the addon
yuga.median(a, b);

test("addons/min-max types", () => {
  expectTypeOf(factory.min).toBeFunction();
  expectTypeOf(factory.min(a, b)).toEqualTypeOf<yuga.Yuga<"minMax"> | null>();
  expectTypeOf(factory.max([a, b])).toEqualTypeOf<yuga.Yuga<"minMax"> | null>();
  expectTypeOf(factory.median(a, b)).toEqualTypeOf<yuga.Yuga<"minMax"> | null>();
});

test("addons/min-max types keep the factory through the result", () => {
  const both = yuga.with(minMax).with(isLeapYear);
  const x = both.min(both());

  expectTypeOf(x).toEqualTypeOf<yuga.Yuga<"minMax" | "isLeapYear"> | null>();
  expectTypeOf(x?.isLeapYear()).toEqualTypeOf<boolean | undefined>();
});

test("addons/min-max types, dates give a date and text may not", () => {
  expectTypeOf(factory.min(a, "2024-03-01")).toEqualTypeOf<
    yuga.Yuga<"minMax"> | yuga.Yuga.Invalid | null
  >();
  // @ts-expect-error: it may be invalid
  factory.min(a, factory("2024-03-01"));
  // @ts-expect-error: it may be invalid
  factory.max([factory("2024-03-01")]);
});
