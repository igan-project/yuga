import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { preciseDiff } from "yugajs/addons/precise-diff";

const factory = yuga.with(preciseDiff);

const day = factory();

// the exact option of diff
export const exact: number = day.diff("2024-01-31", "month", { float: true, exact: true });
export const exactOptions: yuga.DiffOptions = { float: true, exact: true };

// the duration, with or without options
export const spans: yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales" | "setters">[] = [
  day.preciseDiff("2024-01-31"),
  day.preciseDiff(factory("2024-01-31"), {}),
  day.preciseDiff(0, { largest: "year", smallest: "day", roundingMode: "ceil" }),
  day.preciseDiff(new Date(), { largest: "M", smallest: "Minutes" }),
  day.preciseDiff(day, { largest: "hours", smallest: "ms", roundingMode: "halfEven" }),
];

// the object and the words
export const object: yuga.PreciseDiffObject = day.preciseDiff("2024-01-31", true);
export const words: string = factory.preciseDiff(day, "2024-01-31");

test("addons/precise-diff types", () => {
  expectTypeOf(day.preciseDiff("2024-01-31")).toEqualTypeOf<
    yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales" | "setters">
  >();
  expectTypeOf(day.preciseDiff("2024-01-31", true)).toEqualTypeOf<yuga.PreciseDiffObject>();
  expectTypeOf(day.preciseDiff("2024-01-31", true).firstDateWasLater).toBeBoolean();
  expectTypeOf(factory.preciseDiff).returns.toBeString();
});

// A plain factory has no `preciseDiff`.
// @ts-expect-error -- `preciseDiff` is only on a factory with the addon.
yuga.preciseDiff("2024-01-01", "2024-02-01");
// @ts-expect-error -- `preciseDiff` is only on an instance of a factory with the addon.
yuga().preciseDiff("2024-01-31");

test("addons/precise-diff types keep the factory through the duration", () => {
  const both = yuga.with(preciseDiff).with(isLeapYear);
  const span = both().preciseDiff("2024-01-31");

  expectTypeOf(span).toEqualTypeOf<
    yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales" | "setters" | "isLeapYear">
  >();
  expectTypeOf(both().add(span)).toEqualTypeOf<
    yuga.Yuga<"preciseDiff" | "diff" | "duration" | "locales" | "setters" | "isLeapYear">
  >();
});

// @ts-expect-error -- the object form is `true`.
day.preciseDiff("2024-01-31", false);
// @ts-expect-error -- not a rounding mode of Temporal.
day.preciseDiff("2024-01-31", { roundingMode: "up" });
// @ts-expect-error -- not a unit.
day.preciseDiff("2024-01-31", { largest: "fortnight" });
// @ts-expect-error -- not a unit.
day.preciseDiff("2024-01-31", { smallest: 1 });
// @ts-expect-error -- a parsable is needed.
day.preciseDiff();
// @ts-expect-error -- two parsables.
factory.preciseDiff(day);
