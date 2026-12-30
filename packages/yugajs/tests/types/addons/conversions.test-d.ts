import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { conversions } from "yugajs/addons/conversions";

const factory = yuga.with(conversions);

const day = factory();

export const seconds: number = day.unix();
export const instant: Temporal.Instant | null = day.toInstant();
export const date: Temporal.PlainDate | null = day.toPlainDate();

// `isValid()` narrows: the conversions aren't `null` after it, and are without it.
// A valid date has them without a `null`, only a reading needs the check.
export const checked: Temporal.PlainDate = day.toPlainDate();
export const instantOfDay: Temporal.Instant = day.toInstant();
// @ts-expect-error -- the date read from text may be invalid.
factory("2024-05-15").toPlainDate();

test("addons/conversions types, a factory with the addon has them", () => {
  expectTypeOf(day.unix).returns.toEqualTypeOf<number>();
  expectTypeOf(day.add(1, "day").toInstant).toBeFunction();
});

test("addons/conversions types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().unix();
  // @ts-expect-error -- not installed.
  yuga().toInstant();
  // @ts-expect-error -- not installed.
  yuga().toPlainDate();
});
