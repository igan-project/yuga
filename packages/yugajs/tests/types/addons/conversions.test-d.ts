import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { conversions } from "yugajs/addons/conversions";

const factory = yuga.with(conversions);

const day = factory("2024-05-15 10:20");

export const seconds: number = day.unix();
export const instant: Temporal.Instant | null = day.toInstant();
export const date: Temporal.PlainDate | null = day.toPlainDate();

// `isValid()` narrows: the conversions aren't `null` after it, and are without it.
export const checked: Temporal.PlainDate | null = day.isValid() ? day.toPlainDate() : null;
if (day.isValid()) {
  const validInstant: Temporal.Instant = day.toInstant();
  const validDate: Temporal.PlainDate = day.toPlainDate();

  void [validInstant, validDate];
}
// @ts-expect-error -- Without the check it can be `null`.
export const plain: Temporal.PlainDate = day.toPlainDate();
// @ts-expect-error -- Without the check it can be `null`.
export const instantUnchecked: Temporal.Instant = day.toInstant();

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
