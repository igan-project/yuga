// cspell:ignore yaer
import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { periods } from "yugajs/addons/periods";

const factory = yuga.with(periods);

export const results: yuga.Yuga<"periods" | "format" | "locales" | "setters">[] = [
  factory.periods(),
  factory.periods(factory()),
  factory.periods(factory(), {}),
  factory.periods(factory(), { year: "08-01" }),
  factory.periods(factory(), { year: "08-01", month: 11, day: "06:00", week: 1 }),
  factory.periods(factory(), { year: "04-06" }, { zone: "Europe/London", locale: "en-gb" }),
  factory.periods(yuga(), { year: "10-01" }, { utc: true }),
  factory.periods(factory(), { year: "08-01" }).withoutPeriods(),
];

// NOTE: an instance with periods has the API of every instance.
export const values: (number | string)[] = [
  factory.periods(factory(), { year: "08-01" }).year,
  factory.periods(factory(), { year: "08-01" }).quarter,
  factory.periods(factory(), { year: "08-01" }).weekOfYear,
  factory.periods(factory(), { year: "08-01" }).format("YYYY [Q]Q"),
];

export const periodStarts: yuga.Periods = { year: "08-01", month: 11, day: "06:00", week: 1 };

const value = factory.periods(factory(), periodStarts);

if (value.isValid()) {
  // NOTE: Valid stays valid through `withoutPeriods`.
  const real = value.withoutPeriods();
  const zoned: Temporal.ZonedDateTime = real.toTemporal();

  void zoned;
}

// Literal ranges: `month` is 1 to 31 (`yuga.DayOfMonth`) and `week` a `yuga.Weekday`, 0 to 6. A wide
// `number` passes, only a literal out of range is a type error.
const wide: number = Math.random();
export const ranged: (
  | yuga.Yuga<"periods" | "format" | "locales" | "setters">
  | yuga.Yuga.Invalid
)[] = [
  factory.periods(factory(), { month: 1, week: 7 }),
  factory.periods(factory(), { month: 31, week: 1 }),
  factory.periods(factory(), { month: wide, week: wide }),
  factory.periods(factory(), { year: "08-01", month: wide }, { utc: true }),
];
export const wideShifts: yuga.Periods = { month: 32, week: 7 };
export const dayOfMonth: yuga.DayOfMonth = 31;
export const weekday: yuga.Weekday = 6;
// @ts-expect-error -- a month starts on the 1st to the 31st.
factory.periods(factory(), { month: 0 });
// @ts-expect-error -- a month starts on the 1st to the 31st.
factory.periods(factory(), { month: 32 });
// @ts-expect-error -- a week starts on 1 (Monday) to 7 (Sunday).
factory.periods(factory(), { week: 0 });
// @ts-expect-error -- a week starts on 0 (Sunday) to 6.
factory.periods(factory(), { week: -1 }, { utc: true });
// @ts-expect-error -- 32 is not a day of the month.
export const notDay: yuga.DayOfMonth = 32;

// @ts-expect-error -- the year is "MM-DD" text.
factory.periods(factory(), { year: 801 });
// @ts-expect-error -- the month is the day it starts on, a number.
factory.periods(factory(), { month: "11" });
// @ts-expect-error -- the day is the time it starts at, text.
factory.periods(factory(), { day: 6 });
// @ts-expect-error -- not a period.
factory.periods(factory(), { quarter: 1 });
// @ts-expect-error -- the periodStarts come second.
factory.periods(factory(), "08-01");

// A plain factory has no `periods`, and an instance of it no `withoutPeriods`.
// @ts-expect-error -- `periods` is only on a factory with the addon.
yuga.periods("2024-08-12", { year: "08-01" });
// @ts-expect-error -- `withoutPeriods` is only on an instance of a factory with the addon.
yuga().withoutPeriods();

test("addons/periods types", () => {
  expectTypeOf(factory.periods).toBeFunction();
  expectTypeOf(factory.periods(factory(), { year: "08-01" })).toEqualTypeOf<
    yuga.Yuga<"periods" | "diff" | "format" | "locales" | "setters">
  >();
  expectTypeOf(factory.periods(factory()).withoutPeriods).toBeFunction();
});

test("addons/periods types keep the factory through a chain", () => {
  const both = yuga.with(periods).with(isLeapYear);
  const fiscal = both.periods(factory(), { year: "08-01" });

  expectTypeOf(fiscal).toEqualTypeOf<
    yuga.Yuga<"periods" | "diff" | "format" | "locales" | "setters" | "isLeapYear">
  >();
  expectTypeOf(fiscal.withoutPeriods().isLeapYear()).toBeBoolean();
  expectTypeOf(fiscal.add(1, "day").withoutPeriods().isLeapYear()).toBeBoolean();
});

test("addons/periods types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(factory().diff).returns.toEqualTypeOf<number>();
});

test("addons/periods types, what may not be a date", () => {
  type Date_ = yuga.Yuga<"periods" | "diff" | "format" | "locales" | "setters">;
  const start: string = "08-01";
  const zone: string = "UTC";
  const month: number = 8;

  expectTypeOf(factory.periods("2024-08-12")).toEqualTypeOf<Date_ | yuga.Yuga.Invalid>();
  expectTypeOf(factory.periods(factory(), { year: start })).toEqualTypeOf<
    Date_ | yuga.Yuga.Invalid
  >();
  expectTypeOf(factory.periods(factory(), { month })).toEqualTypeOf<Date_ | yuga.Yuga.Invalid>();
  expectTypeOf(factory.periods(factory(), {}, { zone })).toEqualTypeOf<Date_ | yuga.Yuga.Invalid>();
  // @ts-expect-error: it may be invalid
  factory.periods("2024-08-12").withoutPeriods();
});

// NOTE: The first day of the year and the start of the day written in the code.
declare const text: string;
const madeEarlier = { year: "08-01", day: "06:00" };

export const starts: (typeof results)[number][] = [
  factory.periods(factory(), { year: "02-29" }),
  factory.periods(factory(), { year: "12-31", day: "23:59:59" }),
  factory.periods(factory(), { day: "00:00" }),
];
export const uncheckedStarts: yuga.Yuga.Unchecked<"periods">[] = [
  factory.periods(factory(), { year: text }),
  factory.periods(factory(), { day: text }),
  factory.periods(factory(), madeEarlier),
  factory.periods(factory(), periodStarts),
];
// @ts-expect-error -- may be invalid, the year is any text.
export const anyYear: (typeof results)[number] = factory.periods(factory(), { year: text });
// @ts-expect-error -- February 30th is no day.
factory.periods(factory(), { year: "02-30" });
// @ts-expect-error -- April has 30 days.
factory.periods(factory(), { year: "04-31" });
// @ts-expect-error -- no thirteenth month.
factory.periods(factory(), { year: "13-01" }, { utc: true });
// @ts-expect-error -- "MM-DD".
factory.periods(factory(), { year: "8-1" });
// @ts-expect-error -- the day has 24 hours.
factory.periods(factory(), { day: "24:00" });
// @ts-expect-error -- "HH:mm".
factory.periods(factory(), { day: "6:00" });
// @ts-expect-error -- a typo.
factory.periods(factory(), { yaer: "08-01" });
export const firstDay: yuga.YearStart = "10-01";
