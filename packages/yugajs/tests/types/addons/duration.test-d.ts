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

export const durations: (yuga.Duration<"duration" | "locales"> | yuga.Duration.Invalid)[] = [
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
  value.or(other).asHours();
}

export const parts: number[] = [
  other.get("hours"),
  other.milliseconds,
  other.seconds,
  other.minutes,
  other.hours,
  other.days,
  other.weeks,
  other.months,
  other.years,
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
  other.add({ hours: 1 }),
  other.add(1, "hours"),
  other.add(temporal),
  other.add(other),
  other.subtract(1),
  other.subtract(1, "hour"),
  other.subtract({ hours: 1 }),
  other.subtract(other),
  other.locale("fr"),
  other.locale(factory.locale()),
  other.clone(),
];
export const strings: (string | null)[] = [
  other.format(),
  other.format("HH:mm:ss"),
  other.toISOString(),
  other.humanize(),
  other.humanize(true),
  other.humanize({ withSuffix: true, numeric: "always", round: false }),
  other.humanize({}),
  other.localeName,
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

// NOTE: A duration unit is a unit, and only the quarter spellings are left out: `get` has no quarter
// part to give. The constructor, `add`, `subtract` and `as` take them.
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
];
export const taken = [
  factory.duration({ quarters: 1, D: 1 }),
  factory.duration(1, "q").add(1, "day").subtract(1, "quarter"),
];
export const counted: number = other.as("quarter") + other.get("day");

// @ts-expect-error a duration has no quarter part (`NaN` at runtime)
other.get("quarter");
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

  expectTypeOf(wider().add(smaller)).toEqualTypeOf<yuga.Of<typeof wider>["Yuga"]>();
  expectTypeOf(wider().subtract(smaller)).toEqualTypeOf<yuga.Of<typeof wider>["Yuga"]>();
  expectTypeOf(wider.duration(1).add(smaller)).not.toBeAny();
});

test("addons/duration types, a valid duration has no null for invalid", () => {
  const span = yuga.with(duration).duration(1, "day");

  expectTypeOf(span.toJSON()).toEqualTypeOf<string>();
  expectTypeOf(span.localeName).toEqualTypeOf<string>();
  // NOTE: `null` for another reason too: parts of different signs.
  expectTypeOf(span.toTemporal()).toEqualTypeOf<Temporal.Duration | null>();
  expectTypeOf(span.isValid()).toBeBoolean();
});

test("addons/duration types, setters are not installed with duration", () => {
  const alone = yuga.with(duration)();
  const both = yuga.with(duration, setters)();

  expectTypeOf(alone).not.toHaveProperty("set");
  // @ts-expect-error `month` only reads without `yugajs/addons/setters`
  alone.set("month", 4);
  expectTypeOf(both).toHaveProperty("set");
  expectTypeOf(both.set("month", 4).month).toBeNumber();
});

declare const input: string;
declare const amount: number;
declare const someUnit: string;
const dates = yuga.with(duration);
type Dates = yuga.Of<typeof dates>;
declare const span: Dates["Duration"];
declare const broken: yuga.Duration.Invalid;

test("addons/duration types, only numbers written in the code skip the check", () => {
  const five = 5;
  const saved = { minutes: 5 } as const;
  const times = { short: { minutes: 5 } } as const;
  const checked = { minutes: 5 } satisfies yuga.DurationObject;
  const annotated: yuga.DurationObject = { minutes: 5 };
  let changing = 5;
  changing += 1;

  type Valid = Dates["Duration"];
  type Read = Dates["Duration"] | yuga.Duration.Invalid;

  expectTypeOf(dates.duration()).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(5)).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(5, "minutes")).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(-5, "minutes")).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(five, "minutes")).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration({ hours: 1, minutes: -30 })).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration({ minutes: five })).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(saved)).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(times.short)).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(<5 | 10>five, "days")).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(<{ minutes?: 5 }>saved)).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(span)).toEqualTypeOf<Valid>();
  expectTypeOf(dates.duration(Temporal.Duration.from("P1D"))).toEqualTypeOf<Valid>();

  expectTypeOf(dates.duration(input)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration("P1D")).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(amount)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(amount, "minutes")).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(Number.NaN)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(5 * 60, "seconds")).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(changing, "minutes")).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(5, someUnit)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration({ minutes: amount })).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration({ hours: 1, minutes: amount })).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(checked)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(annotated)).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(<Record<string, number>>{})).toEqualTypeOf<Read>();
  expectTypeOf(dates.duration(span.or(null) ?? broken)).toEqualTypeOf<Read>();
  // NOTE: An object with a unit is no duration.
  expectTypeOf(dates.duration({ minutes: 5 }, "hours")).toEqualTypeOf<Read>();

  // @ts-expect-error -- not a unit.
  dates.duration({ mins: 5 });
  // @ts-expect-error -- not a unit.
  dates.duration({ minutes: 5, mins: 1 });
  // @ts-expect-error -- not a unit.
  dates.duration(5, "mins");
  // @ts-expect-error -- a bigint isn't taken.
  dates.duration(5n, "minutes");
  // @ts-expect-error -- a part is a number.
  dates.duration({ minutes: "5" });
});

test("addons/duration types, a value that may be invalid", () => {
  const read = dates.duration(input);

  // @ts-expect-error -- it isn't checked.
  read.asMinutes();
  // @ts-expect-error -- only an invalid one has it.
  void read.reason;

  if (read.isValid()) expectTypeOf(read).toEqualTypeOf<Dates["Duration"]>();
  else {
    expectTypeOf(read).toEqualTypeOf<yuga.Duration.Invalid>();
    expectTypeOf(read.reason).toEqualTypeOf<"unreadable" | "out-of-range">();
    // @ts-expect-error -- read only.
    read.reason = "unreadable";
  }

  expectTypeOf(read.or(span)).toEqualTypeOf<Dates["Duration"]>();
  expectTypeOf(read.or(null)).toEqualTypeOf<Dates["Duration"] | null>();
  expectTypeOf(span.or(null)).toEqualTypeOf<Dates["Duration"] | null>();
  // @ts-expect-error -- the fallback is valid or `null`.
  read.or(read);
  // @ts-expect-error -- the fallback is a duration.
  read.or(dates());
});

test("addons/duration types, methods", () => {
  // NOTE: A `number` gives a value that may be invalid.
  expectTypeOf(span.add(amount, "days")).toEqualTypeOf<Dates["Duration"] | yuga.Duration.Invalid>();
  expectTypeOf(span.subtract({ days: amount })).toEqualTypeOf<
    Dates["Duration"] | yuga.Duration.Invalid
  >();
  expectTypeOf(dates().add(amount, "day")).toEqualTypeOf<Dates["Yuga"] | yuga.Yuga.Invalid>();
  expectTypeOf(span.add("P1D")).toEqualTypeOf<Dates["Duration"] | yuga.Duration.Invalid>();
  expectTypeOf(span.add(1, someUnit)).toEqualTypeOf<Dates["Duration"] | yuga.Duration.Invalid>();
  // @ts-expect-error -- not checked.
  span.add(broken);
  // @ts-expect-error -- not checked.
  span.add(dates.duration(input));
  // @ts-expect-error -- not checked.
  dates().add(broken);
  // @ts-expect-error -- not a unit.
  span.add(1, "fortnights");
});

test("until and since are valid from dates and options written in the code", () => {
  const made = yuga.with(duration);
  const date = made().add(1, "day");
  const zoned = Temporal.Now.zonedDateTimeISO();
  const text: string = "2024-01-01";
  const word: string = "day";
  const count: number = 2;

  expectTypeOf(date.until(date)).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();
  expectTypeOf(date.since(zoned)).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();
  expectTypeOf(
    date.until(date, {
      largestUnit: "year",
      smallestUnit: "minutes",
      roundingMode: "halfEven",
      roundingIncrement: 15,
    })
  ).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();
  date.until(date, { smallestUnit: "day", roundingIncrement: 45 });
  date.until(date, { roundingIncrement: 500 });

  // A date that may be invalid, a `string` or a `number` variable.
  date.until(text).or(null);
  date.until(made().valueOf()).or(null);
  date.until(date, { largestUnit: word }).or(null);
  date.until(date, { smallestUnit: word, roundingIncrement: 3 }).or(null);
  date.since(date, { roundingMode: word }).or(null);
  date.since(date, { smallestUnit: "hour", roundingIncrement: count }).or(null);
  expectTypeOf(date.until(text)).toEqualTypeOf<yuga.Duration.Unchecked<"duration" | "locales">>();
  expectTypeOf(date.until(date, { largestUnit: word })).toEqualTypeOf<
    yuga.Duration.Unchecked<"duration" | "locales">
  >();
  const loose: yuga.DifferenceOptions = {};

  expectTypeOf(date.until(date, loose)).toEqualTypeOf<
    yuga.Duration.Unchecked<"duration" | "locales">
  >();

  // `undefined` options are none.
  expectTypeOf(date.until(date, undefined)).toEqualTypeOf<yuga.Duration<"duration" | "locales">>();

  // A union of units with an increment one of them refuses, or of numbers with one below 1.
  const either = <"hour" | "minute">word;
  const some = <0 | 5>count;

  expectTypeOf(date.until(date, { smallestUnit: either, roundingIncrement: 15 })).toEqualTypeOf<
    yuga.Duration.Unchecked<"duration" | "locales">
  >();
  expectTypeOf(date.until(date, { smallestUnit: either, roundingIncrement: 4 })).toEqualTypeOf<
    yuga.Duration<"duration" | "locales">
  >();
  expectTypeOf(date.until(date, { smallestUnit: "day", roundingIncrement: some })).toEqualTypeOf<
    yuga.Duration.Unchecked<"duration" | "locales">
  >();

  // A generic unit.
  const generic = <U extends yuga.DifferenceUnit>(generically: U) => {
    date.until(date, { largestUnit: generically }).or(null);
    date.since(date, { smallestUnit: generically }).or(null);
  };

  generic("day");

  // A function of its own that takes the options.
  const wrapped = (options?: yuga.DifferenceOptions) => date.until(date, options).or(null);

  wrapped();

  // @ts-expect-error 0 is no increment
  date.until(date, { smallestUnit: "day", roundingIncrement: 0 });
  // @ts-expect-error nor is a negative number
  date.since(date, { roundingIncrement: -1 });
  // @ts-expect-error an unknown unit
  date.until(date, { largestUnit: "quarter" });
  // @ts-expect-error an unknown unit
  date.until(text, { smallestUnit: "d" });
  // @ts-expect-error an unknown mode
  date.since(date, { roundingMode: "up" });
  // @ts-expect-error 7 doesn't divide an hour
  date.until(date, { smallestUnit: "minute", roundingIncrement: 7 });
  // @ts-expect-error 24 doesn't divide a day
  date.until(date, { smallestUnit: "hour", roundingIncrement: 24 });
  // @ts-expect-error no such option
  date.until(date, { largest: "day" });
  // @ts-expect-error an invalid date isn't one to count to
  date.until(made(text));
});
