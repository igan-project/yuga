import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { preciseDiff } from "yugajs/addons/precise-diff";

const factory = yuga.with(preciseDiff);

const day = factory();

// the exact option of diff
export const exact: number = day.diff("2024-01-31", "month", { float: true, exact: true });
export const exactOptions: yuga.PreciseDiffExactOptions = { float: true, exact: true };

// the duration, with or without options
export const spans: yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales">[] = [
  day.preciseDiff(factory()),
  day.preciseDiff(factory(), {}),
  day.preciseDiff(factory(), { largest: "year", smallest: "day", roundingMode: "ceil" }),
  day.preciseDiff(Temporal.Now.instant(), { largest: "M", smallest: "Minutes" }),
  day.preciseDiff(day, { largest: "hours", smallest: "ms", roundingMode: "halfEven" }),
];

// the object and the words
export const object: yuga.PreciseDiffObject = day.preciseDiff("2024-01-31", true);
export const words: string = factory.preciseDiff(day, "2024-01-31");

test("addons/precise-diff types", () => {
  expectTypeOf(day.preciseDiff(day)).toEqualTypeOf<
    yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales">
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
  const span = both().preciseDiff(both());

  expectTypeOf(span).toEqualTypeOf<
    yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales" | "isLeapYear">
  >();
  expectTypeOf(both().add(span)).toEqualTypeOf<
    yuga.Yuga<"preciseDiff" | "diff" | "duration" | "locales" | "isLeapYear">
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

// `exact` is the addon's: `diff` takes it with the addon only.
// @ts-expect-error -- a factory without the addon doesn't take `exact`.
yuga().diff("2024-01-31", "month", { exact: true });
// @ts-expect-error -- `exact` is not an option of the plain `DiffOptions`.
export const plainOptions: yuga.DiffOptions = { exact: true };
// @ts-expect-error -- not a boolean.
day.diff("2024-01-31", "month", { exact: "yes" });

// `largest` and `smallest` take the units the duration has parts for, in every spelling.
export const units: yuga.PreciseUnit[] = [
  "year",
  "months",
  "d",
  "D",
  "day",
  "Hours",
  "MINUTE",
  "s",
  "ms",
  "millisecond",
];
day.preciseDiff("2024-01-31", { largest: "years", smallest: "MILLISECONDS" });
// @ts-expect-error -- Temporal has no quarter.
day.preciseDiff("2024-01-31", { largest: "quarter" });
// @ts-expect-error -- Temporal has no quarter.
day.preciseDiff("2024-01-31", { smallest: "Q" });
// The week and the date are honoured (counted and rounded in days).
day.preciseDiff("2024-01-31", { largest: "week", smallest: "isoWeek" });
// Every spelling of the quarter is out.
export const quarters: Extract<
  yuga.Unit,
  "q" | "Q" | "quarter" | "quarters" | "Quarter" | "Quarters" | "QUARTER" | "QUARTERS"
> = "q";
// @ts-expect-error -- the quarter in every spelling is not a `PreciseUnit`.
export const quarterUnit: yuga.PreciseUnit = <typeof quarters>"q";

test("addons/precise-diff types, text may not be a date", () => {
  expectTypeOf(day.preciseDiff("2024-01-31")).toEqualTypeOf<
    yuga.Duration<"preciseDiff" | "diff" | "duration" | "locales"> | yuga.Duration.Invalid
  >();
  // @ts-expect-error: it may be invalid
  day.preciseDiff(factory("2024-01-31"));
});
