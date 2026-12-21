import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { shift } from "yugajs/addons/shift";

const factory = yuga.with(shift);

export const results: yuga.Yuga<"shift" | "format" | "locales" | "setters">[] = [
  factory.shifted(),
  factory.shifted("2024-08-12"),
  factory.shifted("2024-08-12", {}),
  factory.shifted("2024-08-12", { year: "08-01" }),
  factory.shifted("2024-08-12", { year: "08-01", month: 11, day: "06:00", week: 1 }),
  factory.shifted(new Date(), { year: "04-06" }, { zone: "Europe/London", locale: "en-gb" }),
  factory.shifted(yuga(), { year: "10-01" }, { utc: true }),
  factory.shifted("2024-08-12", { year: "08-01" }).unshift(),
];

// NOTE: A shifted instance has the API of every instance.
export const values: (number | string)[] = [
  factory.shifted("2024-08-12", { year: "08-01" }).year(),
  factory.shifted("2024-08-12", { year: "08-01" }).quarter(),
  factory.shifted("2024-08-12", { year: "08-01" }).week(),
  factory.shifted("2024-08-12", { year: "08-01" }).format("YYYY [Q]Q"),
];

export const shifts: yuga.Shifts = { year: "08-01", month: 11, day: "06:00", week: 1 };

const value = factory.shifted("2024-08-12", shifts);

if (value.isValid()) {
  // NOTE: Valid narrows the methods that are `null` when invalid, and `unshift` keeps it.
  const real: yuga.Yuga.Valid<
    "shift" | "format" | "locales" | "setters" | "weeks" | "conversions"
  > = value.unshift();
  const date: Temporal.PlainDate = real.toPlainDate();

  void date;
}

// Literal ranges: `month` is 1 to 31 (`yuga.DayOfMonth`) and `week` a `yuga.Weekday`, 0 to 6. A wide
// `number` passes, only a literal out of range is a type error.
const wide: number = Math.random();
export const ranged: yuga.Yuga<"shift" | "format" | "locales" | "setters">[] = [
  factory.shifted("2024-08-12", { month: 1, week: 0 }),
  factory.shifted("2024-08-12", { month: 31, week: 6 }),
  factory.shifted("2024-08-12", { month: wide, week: wide }),
  factory.shifted("2024-08-12", { year: "08-01", month: wide }, { utc: true }),
];
export const wideShifts: yuga.Shifts = { month: 32, week: 7 };
export const dayOfMonth: yuga.DayOfMonth = 31;
export const weekday: yuga.Weekday = 6;
// @ts-expect-error -- a month starts on the 1st to the 31st.
factory.shifted("2024-08-12", { month: 0 });
// @ts-expect-error -- a month starts on the 1st to the 31st.
factory.shifted("2024-08-12", { month: 32 });
// @ts-expect-error -- a week starts on 0 (Sunday) to 6.
factory.shifted("2024-08-12", { week: 7 });
// @ts-expect-error -- a week starts on 0 (Sunday) to 6.
factory.shifted("2024-08-12", { week: -1 }, { utc: true });
// @ts-expect-error -- 32 is not a day of the month.
export const notDay: yuga.DayOfMonth = 32;

// @ts-expect-error -- the year is "MM-DD" text.
factory.shifted("2024-08-12", { year: 801 });
// @ts-expect-error -- the month is the day it starts on, a number.
factory.shifted("2024-08-12", { month: "11" });
// @ts-expect-error -- the day is the time it starts at, text.
factory.shifted("2024-08-12", { day: 6 });
// @ts-expect-error -- not a shift.
factory.shifted("2024-08-12", { quarter: 1 });
// @ts-expect-error -- the shifts come second.
factory.shifted("2024-08-12", "08-01");

// A plain factory has no `shifted`, and an instance of it no `unshift`.
// @ts-expect-error -- `shifted` is only on a factory with the addon.
yuga.shifted("2024-08-12", { year: "08-01" });
// @ts-expect-error -- `unshift` is only on an instance of a factory with the addon.
yuga().unshift();

test("addons/shift types", () => {
  expectTypeOf(factory.shifted).toBeFunction();
  expectTypeOf(factory.shifted("2024-08-12", { year: "08-01" })).toEqualTypeOf<
    yuga.Yuga<"shift" | "diff" | "format" | "locales" | "setters" | "weeks" | "conversions">
  >();
  expectTypeOf(factory.shifted("2024-08-12").unshift).toBeFunction();
});

test("addons/shift types keep the factory through a chain", () => {
  const both = yuga.with(shift).with(isLeapYear);
  const shifted = both.shifted("2024-08-12", { year: "08-01" });

  expectTypeOf(shifted).toEqualTypeOf<
    yuga.Yuga<
      "shift" | "diff" | "format" | "locales" | "setters" | "weeks" | "conversions" | "isLeapYear"
    >
  >();
  expectTypeOf(shifted.unshift().isLeapYear()).toBeBoolean();
  expectTypeOf(shifted.add(1, "day").unshift().isLeapYear()).toBeBoolean();
});

test("addons/shift types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(factory().diff).returns.toEqualTypeOf<number>();
});
