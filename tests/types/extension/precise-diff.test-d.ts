import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { preciseDiff } from "yugajs/extension/precise-diff";

yuga.extend(preciseDiff);

const day = yuga();

// the duration, with or without options
export const spans: yuga.Duration[] = [
  day.preciseDiff("2024-01-31"),
  day.preciseDiff(yuga("2024-01-31"), {}),
  day.preciseDiff(0, { largest: "year", smallest: "day", roundingMode: "ceil" }),
  day.preciseDiff(new Date(), { largest: "M", smallest: "Minutes" }),
  day.preciseDiff(day, { largest: "hours", smallest: "ms", roundingMode: "halfEven" }),
];

// the object and the words
export const object: yuga.PreciseDiffObject = day.preciseDiff("2024-01-31", true);
export const words: string = yuga.preciseDiff(day, "2024-01-31");

test("extension/precise-diff types", () => {
  expectTypeOf(day.preciseDiff("2024-01-31")).toEqualTypeOf<yuga.Duration>();
  expectTypeOf(day.preciseDiff("2024-01-31", true)).toEqualTypeOf<yuga.PreciseDiffObject>();
  expectTypeOf(day.preciseDiff("2024-01-31", true).firstDateWasLater).toBeBoolean();
  expectTypeOf(yuga.preciseDiff).returns.toBeString();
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
yuga.preciseDiff(day);
