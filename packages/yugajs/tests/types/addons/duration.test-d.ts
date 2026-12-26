import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { duration } from "yugajs/addons/duration";
import { setters } from "yugajs/addons/setters";

const factory = yuga.with(duration);

const object: yuga.DurationObject = { hours: 1, minute: 30, s: 15, weeks: 1, years: 1, ms: 5 };
const temporal: Temporal.Duration = Temporal.Duration.from({ hours: 2 });
const other: yuga.Duration<"duration" | "locales"> = factory.duration(5, "minutes");
const inputs: yuga.DurationInput<"duration" | "locales">[] = [
  1000,
  "P1DT2H",
  object,
  temporal,
  other,
];

export const durations: yuga.Duration<"duration" | "locales">[] = [
  factory.duration(),
  factory.duration(1000),
  factory.duration(90, "minutes"),
  factory.duration(object),
  factory.duration("PT1H"),
  factory.duration(temporal),
  factory.duration(other),
  ...inputs.map((input) => factory.duration(input)),
];
export const is: boolean[] = [
  factory.isDuration(other),
  factory.isDuration(1),
  factory.isDuration(undefined),
];

// oxlint-disable-next-line typescript/no-restricted-types -- isDuration takes any value, this checks its narrowing
const value: unknown = other;

if (factory.isDuration(value)) {
  value.asHours();
}

export const parts: number[] = [
  other.get("hours"),
  other.milliseconds(),
  other.seconds(),
  other.minutes(),
  other.hours(),
  other.days(),
  other.weeks(),
  other.months(),
  other.years(),
];
export const totals: number[] = [
  other.as("hours"),
  other.asMilliseconds(),
  other.asSeconds(),
  other.asMinutes(),
  other.asHours(),
  other.asDays(),
  other.asWeeks(),
  other.asMonths(),
  other.asYears(),
  other.valueOf(),
];
export const derived: yuga.Duration<"duration" | "locales">[] = [
  other.add(1),
  other.add(1, "hour"),
  other.add(object),
  other.add("PT1H"),
  other.add(temporal),
  other.add(other),
  other.subtract(1),
  other.subtract(1, "hour"),
  other.subtract(object),
  other.subtract(other),
  other.locale("fr"),
  other.locale(factory.locale()),
  other.clone(),
];
export const strings: string[] = [
  other.format(),
  other.format("HH:mm:ss"),
  other.toISOString(),
  other.humanize(),
  other.humanize(true),
  other.humanize({ withSuffix: true, numeric: "always", round: false }),
  other.humanize({}),
  other.locale(),
];
export const json: string | null = other.toJSON();
export const asTemporal: Temporal.Duration | null = other.toTemporal();

export const added: yuga.Yuga<"duration" | "locales">[] = [
  factory().add(other),
  factory().add(1000),
  factory().subtract(other),
  factory().subtract(1000),
];

// NOTE: Every spelling of a unit a duration has, as a key and as a unit.
const spellings = <const>[
  [
    "ms",
    "millisecond",
    "milliseconds",
    "Millisecond",
    "Milliseconds",
    "MILLISECOND",
    "MILLISECONDS",
  ],
  ["s", "second", "seconds", "Second", "Seconds", "SECOND", "SECONDS"],
  ["m", "minute", "minutes", "Minute", "Minutes", "MINUTE", "MINUTES"],
  ["h", "hour", "hours", "Hour", "Hours", "HOUR", "HOURS"],
  ["d", "day", "days", "Day", "Days", "DAY", "DAYS"],
  ["w", "week", "weeks", "Week", "Weeks", "WEEK", "WEEKS"],
  ["M", "month", "months", "Month", "Months", "MONTH", "MONTHS"],
  ["y", "year", "years", "Year", "Years", "YEAR", "YEARS"],
];

export const everyUnit: yuga.DurationUnit[] = spellings.flat();
export const everyKey: yuga.DurationObject[] = spellings.flat().map((unit) => ({ [unit]: 1 }));
export const byUnit: yuga.Duration<"duration" | "locales">[] = spellings
  .flat()
  .flatMap((unit) => [factory.duration(1, unit), other.add(1, unit), other.subtract(1, unit)]);
export const inUnit: number[] = spellings
  .flat()
  .flatMap((unit) => [other.as(unit), other.get(unit)]);

// NOTE: A duration unit is a unit, and only the quarter and the date spellings are left out.
export const unit: yuga.Unit = <yuga.DurationUnit>"hours";
export const leftOut: Exclude<yuga.Unit, yuga.DurationUnit>[] = [
  "q",
  "Q",
  "quarter",
  "quarters",
  "Quarter",
  "Quarters",
  "QUARTER",
  "QUARTERS",
  "D",
  "date",
  "dates",
  "Date",
  "Dates",
  "DATE",
  "DATES",
];

// @ts-expect-error a duration has no quarters (`NaN` at runtime, the same as Day.js)
factory.duration({ quarters: 1 });
// @ts-expect-error nor the short quarter
factory.duration({ q: 1 });
// @ts-expect-error `D` is the date, days are `d`
factory.duration({ D: 1 });
// @ts-expect-error a duration has no date
factory.duration({ date: 1 });
// @ts-expect-error a quarter has no length
factory.duration(1, "quarter");
// @ts-expect-error a date has no length
factory.duration(1, "date");
// @ts-expect-error the same for `add`
other.add(1, "quarter");
// @ts-expect-error and `subtract`
other.subtract(1, "Q");
// @ts-expect-error and `as`
other.as("quarters");
// @ts-expect-error and `get`
other.get("D");
// @ts-expect-error `toLocaleString` with options is `yugajs/addons/duration-format`'s
other.toLocaleString({ style: "long" });

// A plain factory has no duration, and an instance of it no duration to add.
// @ts-expect-error -- `duration` is only on a factory with the addon.
yuga.duration(1);
// @ts-expect-error -- `isDuration` is only on a factory with the addon.
yuga.isDuration(1);
// @ts-expect-error -- a plain instance adds a number only.
yuga().add(other);

test("addons/duration types", () => {
  expectTypeOf(factory.duration(1)).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();
  expectTypeOf(other.add(other)).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();
  expectTypeOf(factory().add(other)).toEqualTypeOf<yuga.Yuga<"duration" | "locales">>();
  expectTypeOf(factory().subtract(other)).toEqualTypeOf<yuga.Yuga<"duration" | "locales">>();
});

test("addons/duration types keep the factory through an instance", () => {
  const both = yuga.with(duration).with(isLeapYear);
  const span = both.duration(1, "day");

  expectTypeOf(both().add(span)).toEqualTypeOf<yuga.Yuga<"duration" | "locales" | "isLeapYear">>();
  expectTypeOf(both().add(span).subtract(span).isLeapYear()).toBeBoolean();
  expectTypeOf(span.add(span)).toEqualTypeOf<
    yuga.Duration<"duration" | "locales" | "isLeapYear">
  >();
});

test("addons/duration types, a method taking a duration accepts one of any factory", () => {
  const smaller = yuga.with(duration).duration(5, "minutes");
  const wider = factory.with(isLeapYear);

  expectTypeOf(wider().add(smaller)).toEqualTypeOf<ReturnType<typeof wider>>();
  expectTypeOf(wider().subtract(smaller)).toEqualTypeOf<ReturnType<typeof wider>>();
  expectTypeOf(wider.duration(1).add(smaller)).not.toBeAny();
});

test("addons/duration types, isValid narrows toJSON like an interval's", () => {
  const span = yuga.with(duration).duration(1, "day");

  expectTypeOf(span.toJSON()).toEqualTypeOf<string | null>();
  expectTypeOf(span.isValid()).toBeBoolean();

  if (span.isValid()) expectTypeOf(span.toJSON()).toEqualTypeOf<string>();
});

test("addons/duration types, setters are not installed with duration", () => {
  const alone = yuga.with(duration)("2024-01-31");
  const both = yuga.with(duration, setters)("2024-01-31");

  expectTypeOf(alone).not.toHaveProperty("set");
  // @ts-expect-error `month` only reads without `yugajs/addons/setters`
  alone.month(3);
  expectTypeOf(both).toHaveProperty("set");
  expectTypeOf(both.month(3).month()).toBeNumber();
});
