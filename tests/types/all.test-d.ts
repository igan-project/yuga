import { test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { advancedFormat } from "yugajs/addons/advanced-format";
import { arraySupport } from "yugajs/addons/array-support";
import { bigIntSupport } from "yugajs/addons/big-int-support";
import { buddhistEra } from "yugajs/addons/buddhist-era";
import { businessDays } from "yugajs/addons/business-days";
import { calendar, type CalendarFormats } from "yugajs/addons/calendar";
import { chronology } from "yugajs/addons/chronology";
import { customParseFormat } from "yugajs/addons/custom-parse-format";
import { dayOfYear } from "yugajs/addons/day-of-year";
import { isBetween } from "yugajs/addons/is-between";
import { isDST } from "yugajs/addons/is-dst";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { iso } from "yugajs/addons/iso";
import { isToday } from "yugajs/addons/is-today";
import { localizedFormat } from "yugajs/addons/localized-format";
import { objectSupport } from "yugajs/addons/object-support";
import { plainDateSupport } from "yugajs/addons/plain-date-support";
import { pluralGetSet } from "yugajs/addons/plural-get-set";
import { preParsePostFormat } from "yugajs/addons/pre-parse-post-format";
import { preciseDiff } from "yugajs/addons/precise-diff";
import { relativeTime, type RelativeTimeStrings } from "yugajs/addons/relative-time";
import { round } from "yugajs/addons/round";
import { toArray } from "yugajs/addons/to-array";
import { toObject } from "yugajs/addons/to-object";
import { weeks } from "yugajs/addons/weeks";
import { duration } from "yugajs/addons/duration";
import { durationFormat } from "yugajs/addons/duration-format";
import { interval } from "yugajs/addons/interval";
import { localeData } from "yugajs/addons/locale-data";
import { minMax } from "yugajs/addons/min-max";
import { parseFormat } from "yugajs/addons/parse-format";
import { parseZone } from "yugajs/addons/parse-zone";
import { recurrence } from "yugajs/addons/recurrence";
import { shift } from "yugajs/addons/shift";

const yuga = base
  .with(businessDays, { workingDays: [1, 2], holidays: ["2024-12-25"] })
  .with(
    advancedFormat,
    arraySupport,
    bigIntSupport,
    buddhistEra,
    calendar,
    chronology,
    customParseFormat,
    dayOfYear,
    isBetween,
    isDST,
    isLeapYear,
    iso,
    isToday,
    localizedFormat,
    objectSupport,
    plainDateSupport,
    pluralGetSet,
    preParsePostFormat,
    preciseDiff,
    relativeTime,
    round,
    toArray,
    toObject,
    weeks,
    duration,
    durationFormat,
    interval,
    localeData,
    minMax,
    parseFormat,
    parseZone,
    recurrence,
    shift
  );
// NOTE: The built-in addons without a config are `Addon<undefined>`, they take none.
// @ts-expect-error there is no config to give
base.with(iso, undefined);
// @ts-expect-error there is no config to give
base.with(isToday, {});
// @ts-expect-error there is no config to give
base.with(localizedFormat, undefined);
// @ts-expect-error there is no config to give
base.with(objectSupport, {});

const day = yuga();
const span = yuga.duration({ days: 1, hours: 2 });
const temporalDuration: Temporal.Duration = Temporal.Duration.from({ hours: 1 });

// plural getters and setters (addon), the factory's names (addon), a duration's (addon)
export const plural: number[] = [
  day.months(),
  day.weeks(),
  day.days(),
  day.hours(),
  day.minutes(),
  day.seconds(),
  day.milliseconds(),
  day.years(),
];
export const pluralSet: yugaType.Yuga[] = [
  day.months(1),
  day.weeks(1),
  day.days(1),
  day.hours(1),
  day.dates(1),
  day.quarters(1),
];
export const factoryNames: string[][] = [
  yuga.months(),
  yuga.monthsShort(),
  yuga.weekdays(true),
  yuga.weekdaysShort(),
  yuga.weekdaysMin(true),
];
export const durationNumbers: number[] = [
  span.months(),
  span.weeks(),
  span.days(),
  span.hours(),
  span.minutes(),
  span.asDays(),
];

// add, subtract and set: core's number + unit, object-support's object, duration's duration
export const arithmetic: yugaType.Yuga[] = [
  day.add(1, "day"),
  day.add(1),
  day.add({ days: 1, hours: 2 }),
  day.add(span),
  day.subtract(1, "week"),
  day.subtract({ months: 1 }),
  day.subtract(span),
  day.set("hour", 9),
  day.set({ hour: 9, minute: 30 }),
  day.set("date", 1).add(span).subtract({ hours: 1 }),
];
export const spans: yugaType.Duration[] = [
  yuga.duration({ hours: 1 }),
  yuga.duration(temporalDuration),
  span.add({ hours: 1 }),
  span.add(temporalDuration),
  span.subtract(1, "hour"),
];

// the instance's localeData from the one addon
export const data: yugaType.LocaleData = day.localeData();
export const factoryData: yugaType.LocaleData = yuga.localeData();
export const fromBoth: string[][] = [data.months(), factoryData.weekdays(), data.weekdaysMin()];
export const monthName: string | string[] = data.months(day);
export const updated: yugaType.Locale | null = yuga.updateLocale("en", {
  months: ["Jan."],
  formats: { LT: "H:mm" },
});

// the fields every addon adds to one locale
const calendarFormats: CalendarFormats = { sameDay: "[Today]", sameElse: "L" };
const relativeStrings: RelativeTimeStrings = {
  future: "in %s",
  past: "%s ago",
  s: "now",
  m: "a minute",
  mm: "%d minutes",
  h: "an hour",
  hh: "%d hours",
  d: "a day",
  dd: "%d days",
  M: "a month",
  MM: "%d months",
  y: "a year",
  yy: "%d years",
};
const locale: yugaType.Locale = {
  ...yuga.en,
  name: "en-all",
  calendar: calendarFormats,
  relativeTime: relativeStrings,
  formats: { LT: "HH:mm", L: "DD/MM/YYYY" },
  preparse: (input) => input.replaceAll("٠", "0"),
  postformat: (output) => output.replaceAll("0", "٠"),
};

yuga.locale("en-all", locale);

export const localized: string[] = [
  day.locale("en-all").format("LT L"),
  day.locale("en-all").calendar(),
  day.locale("en-all").fromNow(),
  span.locale("en-all").humanize(true),
  span.locale("en-all").toLocaleString({ style: "long" }),
];

// everything else still works together
export const others: (yugaType.Yuga | null)[] = [
  yuga.min(day, "2024-01-01"),
  yuga.max([day, day.add(span)]),
  yuga.median(day),
  yuga.recurrence({ frequency: "weekly", byDay: "monday" }, day).next(),
  yuga.parseZone("2024-01-01T10:00:00+05:00"),
  yuga.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", true),
];
// calendar systems next to the calendar words of `calendar()`, each with its own methods
export const calendars: (yugaType.Yuga | string | number)[] = [
  day.chronology("persian").add(1, "month"),
  day.chronology("hebrew").monthCode(),
  day.chronology("islamic-umalqura").year(),
  day.chronology(),
  yuga.chronology("persian"),
  yuga("2024-05-15", { chronology: "persian" }),
];
// shifted years, months, days and weeks next to core's units
export const shifted: (number | yugaType.Yuga)[] = [
  yuga.shifted(day, { year: "10-01" }).year(),
  yuga.shifted("2024-05-15", { year: "08-01", month: 11, day: "06:00", week: 1 }, { utc: true }),
  yuga.shifted().startOf("quarter").endOf("year").add(1, "month").unshift(),
];
// round, floor and ceil next to core's startOf
export const rounded: yugaType.Yuga[] = [
  day.round(15, "minute"),
  day.floor("day").startOf("hour"),
  day.ceil(1, "month").add(span),
];
// business days next to core's add and diff
export const business: (yugaType.Yuga | number | boolean)[] = [
  day.businessAdd(5),
  day.businessSubtract(1, "week").nextBusinessDay().previousBusinessDay(),
  day.businessDiff(day.add(1, "month"), true),
  day.isBusinessDay() && day.isHoliday(),
  day.businessDaysIntoMonth(),
  ...day.monthBusinessDays(),
  ...day.monthBusinessWeeks().flat(),
];
// preciseDiff: a duration, the object form and the string form
export const precise: [yugaType.Duration, yugaType.PreciseDiffObject, string] = [
  day
    .preciseDiff("2024-01-31", { largest: "year", smallest: "day", roundingMode: "ceil" })
    .add(span),
  day.preciseDiff("2024-01-31", true),
  yuga.preciseDiff(day, "2024-01-31"),
];
// an interval's duration is the duration addon's, its ends have every addon's methods
export const week: yugaType.Interval = yuga.interval({
  start: day,
  duration: span.add({ days: 6 }),
});
export const intervalValues: (number | boolean | string)[] = [
  week.duration().asDays(),
  week.start.isToday(),
  week.end.fromNow(),
  week.splitBy(1, "day")[0]!.start.isoWeek(),
];
// a guessed format is a format of core's (and `custom-parse-format`'s) tokens
export const guessed: (string | null)[] = [
  yuga.parseFormat("Thursday, February 6th, 2014 9:20pm"),
  yuga.parseFormat("04/03/2024", { preferredOrder: "DMY", locale: "fr" }),
  yuga.parseFormat(1397418578),
];
export const formatted: string[] = [
  day.format("Q Do X x k"),
  day.isoWeek().toString(),
  day.toArray().join(),
  JSON.stringify(day.toObject()),
];
export const flags: boolean[] = [
  day.isToday(),
  day.isLeapYear(),
  day.isBetween(day, day),
  yuga.isDuration(span),
  yuga.isRecurrence(span),
];

test("all types", () => {});
