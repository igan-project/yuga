import { test } from "vitest";
import { yuga } from "yugajs";
import { duration } from "yugajs/plugin/duration";

yuga.plug(duration);

const object: yuga.DurationObject = { hours: 1, minute: 30, s: 15, weeks: 1, years: 1, ms: 5 };
const temporal: Temporal.Duration = Temporal.Duration.from({ hours: 2 });
const other: yuga.Duration = yuga.duration(5, "minutes");
const inputs: yuga.DurationInput[] = [1000, "P1DT2H", object, temporal, other];

export const durations: yuga.Duration[] = [
  yuga.duration(),
  yuga.duration(1000),
  yuga.duration(90, "minutes"),
  yuga.duration(object),
  yuga.duration("PT1H"),
  yuga.duration(temporal),
  yuga.duration(other),
  ...inputs.map((input) => yuga.duration(input)),
];
export const is: boolean[] = [
  yuga.isDuration(other),
  yuga.isDuration(1),
  yuga.isDuration(undefined),
];

const value: unknown = other;

if (yuga.isDuration(value)) {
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
export const derived: yuga.Duration[] = [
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
  other.locale(yuga.locale()),
  other.clone(),
];
export const strings: string[] = [
  other.format(),
  other.format("HH:mm:ss"),
  other.toISOString(),
  other.toJSON(),
  other.humanize(),
  other.humanize(true),
  other.humanize({ withSuffix: true, numeric: "always", round: false }),
  other.humanize({}),
  other.locale(),
];
export const asTemporal: Temporal.Duration = other.toTemporal();

// NOTE: `Intl.DurationFormat`'s options, every style and the per-unit ones.
const options: Intl.DurationFormatOptions = {
  style: "digital",
  hours: "2-digit",
  minutesDisplay: "always",
  fractionalDigits: 3,
};

export const localized: string[] = [
  other.toLocaleString(),
  other.toLocaleString({ style: "long" }),
  other.toLocaleString({ style: "short" }),
  other.toLocaleString({ style: "narrow" }),
  other.toLocaleString({ style: "digital", fractionalDigits: 2 }),
  other.toLocaleString({ hoursDisplay: "always", seconds: "numeric" }),
  other.toLocaleString(options),
];

// @ts-expect-error not a style of `Intl.DurationFormat`
other.toLocaleString({ style: "full" });
// @ts-expect-error the locale is the duration's (`duration.locale("fr")`)
other.toLocaleString("fr");

export const added: yuga.Yuga[] = [
  yuga().add(other),
  yuga().add(1000),
  yuga().subtract(other),
  yuga().subtract(1000),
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
export const byUnit: yuga.Duration[] = spellings
  .flat()
  .flatMap((unit) => [yuga.duration(1, unit), other.add(1, unit), other.subtract(1, unit)]);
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
yuga.duration({ quarters: 1 });
// @ts-expect-error nor the short quarter
yuga.duration({ q: 1 });
// @ts-expect-error `D` is the date, days are `d`
yuga.duration({ D: 1 });
// @ts-expect-error a duration has no date
yuga.duration({ date: 1 });
// @ts-expect-error a quarter has no length
yuga.duration(1, "quarter");
// @ts-expect-error a date has no length
yuga.duration(1, "date");
// @ts-expect-error the same for `add`
other.add(1, "quarter");
// @ts-expect-error and `subtract`
other.subtract(1, "Q");
// @ts-expect-error and `as`
other.as("quarters");
// @ts-expect-error and `get`
other.get("D");

test("plugin/duration types", () => {});
