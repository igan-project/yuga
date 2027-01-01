import { expectTypeOf, test } from "vitest";
/*
 * Core's types as an app sees them: `dist` through the package's `exports`, without the
 * repository's `paths` to `src` or its `src/declarations`. Every exported type and every member of
 * `yuga`, an instance and `yuga.$`, and what core doesn't have without an addon.
 */
import { defineAddon, Yuga, yuga } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { format as formatAddon } from "yugajs/addons/format";
import { dayOfYear } from "yugajs/addons/day-of-year";
import { inputs } from "yugajs/addons/inputs";
import { isDST } from "yugajs/addons/is-dst";
import { isLeapYear } from "yugajs/addons/is-leap-year";
import { isToday } from "yugajs/addons/is-today";
import { lenientParse } from "yugajs/addons/lenient-parse";
import { interval } from "yugajs/addons/interval";
import { minMax } from "yugajs/addons/min-max";
import { relativeTime } from "yugajs/addons/relative-time";
import { round } from "yugajs/addons/round";
import { toArray } from "yugajs/addons/to-array";
import { toObject } from "yugajs/addons/to-object";
import { weeks } from "yugajs/addons/weeks";
import { augment } from "yugajs/addons/augment";
import { recurrence } from "yugajs/addons/recurrence";
import { isBetween } from "yugajs/addons/is-between";
import { duration } from "yugajs/addons/duration";
import { calendar } from "yugajs/addons/calendar";

// Exported types.
type Assert<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const factory: yuga.Factory = yuga;
const yugaClass: yuga.YugaClass = Yuga;
const config: yuga.Config = {
  parsable: "2024-05-15",
  format: "YYYY-MM-DD",
  strict: true,
  utc: false,
  zone: "UTC",
};
const options: yuga.Options = { utc: true };
// @ts-expect-error -- `locale` is an option of yugajs/addons/locales (and of format, which installs it).
export const localeOption: yuga.Options = { utc: true, locale: "fr" };
const parsables: yuga.Parsable[] = [
  undefined,
  null,
  "2024-05-15",
  1715768400000,
  new Date(),
  yuga(),
  Temporal.Now.zonedDateTimeISO("Asia/Tokyo"),
  Temporal.Now.instant(),
];
const expandable: yuga.ExpandableParsable["zonedDateTime"] = Temporal.Now.zonedDateTimeISO();
const units: yuga.Unit[] = ["ms", "millisecond", "milliseconds", "Q", "Month", "YEARS", "d", "w"];
const short: yuga.Unit.Short = "d";
const long: yuga.Unit.Long = "day";
const plural: yuga.Unit.Plural = "days";
const loose: yuga.Unit.Loose = "Days";
const unitMap: yuga.Unit.Map["d"] = "day";
// @ts-expect-error -- Not a unit.
const notUnit: yuga.Unit = "fortnight";

// `Locale` (declarations/locale.d.ts).
const locale: yuga.Locale = {
  name: "en-work",
  months: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  // NOTE: The names used inside a date (`D MMMM`), a custom locale may supply them.
  $months: ["of January"],
  $monthsShort: undefined,
  weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  weekdaysShort: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  weekdaysMin: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  weekStart: 1,
  yearStart: 4,
  meridiem: (hour, minute, isLowercase) =>
    hour < 12 ? (isLowercase ? "am" : "AM") : isLowercase ? "pm" : "PM",
  ordinal: (n, token) => (token === "W" ? n : `${n}.`),
  invalidDate: "Invalid",
};

// The locales members come from a factory with `format` (it installs `locales`).
const withFormat = yuga.with(formatAddon);
const formattedDay = withFormat();
const monthsInDate: readonly string[] | undefined = withFormat.en.$months;
// @ts-expect-error -- Names are strings.
const notMonths: yuga.Locale["$monthsShort"] = [1];

// `Fields` (declarations/fields.d.ts): an instance is the class, like Day.js's `Dayjs`, both ways.
const day: Yuga = yuga();
const same: yuga.Yuga = day;

// The short getters and the `$` fields are internal: not on instances (`yugajs/declarations/internal` opens them, see `internal.test-d.ts`).
// @ts-expect-error -- `y` is hidden.
export const hiddenYear: number = day.y;
// @ts-expect-error -- `D` is hidden.
export const hiddenDate: number = day.D;
// @ts-expect-error -- `q` is hidden.
export const hiddenQuarter: number = day.q;
// @ts-expect-error -- `w` is hidden.
export const hiddenWeek: number = day.w;
// @ts-expect-error -- `$e` is hidden.
export const hiddenEpoch: number = day.$e;
// @ts-expect-error -- `$z` is hidden.
export const hiddenZone: string | undefined = day.$z;
// @ts-expect-error -- `$l` is hidden.
export const hiddenLocale: string = day.$l;
// @ts-expect-error -- `$k` is hidden.
export const hiddenChronology: string = day.$k;
// @ts-expect-error -- `$T` is hidden.
export const hiddenTemporal: Temporal.ZonedDateTime | null = day.$T;
// @ts-expect-error -- `$v` is hidden.
export const hiddenValid: boolean = day.$v;

// `Mutable` (declarations/mutable.d.ts).
const mutable: yuga.Mutable = <yuga.Mutable>day.clone();

// The factory.
yuga();
// @ts-expect-error -- A format needs yugajs/addons/custom-parse-format, without it the date is invalid.
yuga("15/05/2024", "DD/MM/YYYY");
// @ts-expect-error -- Same, a list of formats.
yuga("15/05/2024", ["DD/MM/YYYY", "YYYY-MM-DD"], "en", true);
// @ts-expect-error -- Same, strict.
yuga("15/05/2024", "DD/MM/YYYY", true);
yuga("2024-05-15", { utc: true });
const isYuga: boolean = yuga.isYuga(day);
yuga.unix(1715768400);
yuga.unix(1715768400n);
yuga.tz("2024-05-15 10:20", "Asia/Tokyo");
// @ts-expect-error -- A format needs yugajs/addons/custom-parse-format.
yuga.tz("15/05/2024", "DD/MM/YYYY", "Asia/Tokyo");
const guess: string = yuga.tz.guess();
// A factory is immutable: `tz.default(zone)` is a new factory, `tz.default()` the zone (`null` for the system's).
const paris: yuga.Factory = yuga.tz.default("Europe/Paris");
const system: yuga.Factory = yuga.tz.default(null);
const defaultZone: string | null = yuga.tz.default();
// @ts-expect-error -- `tz.setDefault` is removed, `tz.default` returns a new factory.
yuga.tz.setDefault("Europe/Paris");
yuga.utc();
// @ts-expect-error -- A format needs yugajs/addons/custom-parse-format.
yuga.utc("2024-05-15", "YYYY-MM-DD", "en", true);
// @ts-expect-error -- Same, a list of formats.
yuga.utc("15/05/2024", ["DD/MM/YYYY", "YYYY-MM-DD"], "en", true);
const global: string = withFormat.locale();
const french: yuga.Factory<"format" | "locales"> = withFormat.locale("fr");
// @ts-expect-error -- A factory's `locale` takes a tag only, locales are registered with `define`.
void withFormat.locale("en-work", locale);
// @ts-expect-error -- A locale object doesn't register or switch a factory, `define` registers.
void withFormat.locale(locale);
withFormat.define({ locales: { "en-work": locale } });
const locales: Record<string, yuga.Locale> = withFormat.locales;
const ls: Record<string, yuga.Locale> = withFormat.Ls;
// `weekStart` is a `Weekday` and `yearStart` 1 to 7: a literal out of range is a type error, a
// `number` isn't (the runtime keeps integers in range and uses the default for anything else).
const weekday: yuga.Weekday = 6;
// @ts-expect-error -- 7 is not a weekday.
export const notWeekday: yuga.Weekday = 7;
const wide: number = Math.random() * 7;
const base = { ...withFormat.en, name: "en-wide" };
withFormat.define({ locales: { "en-wide": { ...base, weekStart: 1, yearStart: 4 } } });
withFormat.define({ locales: { "en-wide": { ...base, weekStart: wide, yearStart: wide } } });
withFormat.define({ locales: { "en-wide": { ...base, weekStart: weekday, yearStart: 7 } } });
// @ts-expect-error -- weekStart is a number.
withFormat.define({ locales: { "en-wide": { ...base, weekStart: "1" } } });
// @ts-expect-error -- weekStart is 0 to 6.
withFormat.define({ locales: { "en-wide": { ...base, weekStart: 7 } } });
// @ts-expect-error -- yearStart is 1 to 7.
withFormat.define({ locales: { "en-wide": { ...base, yearStart: 0 } } });
const en: yuga.Locale = withFormat.en;

// Addons of an app's own (declarations/addons.d.ts).
const extension = defineAddon<{ suffix: string }>({
  id: "extension",
  install({ config: extensionConfig, Class }) {
    const suffix: string = extensionConfig.suffix;
    return new Class({ parsable: suffix });
  },
});
const plugin = defineAddon<undefined>({
  id: "plugin",
  install({ yuga: yugaFactory }) {
    return yugaFactory();
  },
});
export const chained: yuga.Factory = yuga
  .with([extension, { suffix: "!" }])
  .with(plugin)
  .with([
    extension,
    {
      suffix: "?",
    },
  ]);

const optionalConfig = defineAddon<{ suffix: string } | undefined>({
  id: "optionalConfig",
  install() {},
});
void yuga.with([optionalConfig]);
void yuga.with([optionalConfig, { suffix: "!" }]);
// @ts-expect-error -- a required config is only accepted with its config.
void yuga.with([extension]);

// NOTE: A callback of a required config takes its parameters' types from the addon, in one entry.
const callbackConfig = defineAddon<{ f: (n: number) => string }, "callbackConfig">({
  id: "callbackConfig",
  install() {},
});
void yuga.with([
  callbackConfig,
  {
    f: (n) => {
      expectTypeOf(n).toEqualTypeOf<number>();
      return n.toFixed();
    },
  },
]);

const nestedConfig = defineAddon<{ deep: { n: number; f: (n: number) => string } }, "nestedConfig">(
  {
    id: "nestedConfig",
    install() {},
  }
);
void yuga.with([
  nestedConfig,
  {
    deep: {
      n: 1,
      f: (n) => {
        expectTypeOf(n).toEqualTypeOf<number>();
        return n.toFixed();
      },
    },
  },
]);

// NOTE: The same on a factory made by `with`.
void yuga.with(optionalConfig).with([
  callbackConfig,
  {
    f: (n) => {
      expectTypeOf(n).toEqualTypeOf<number>();
      return n.toFixed();
    },
  },
]);

// An instance.
day.clone();
// @ts-expect-error -- yugajs/addons/get.
day.get();
// @ts-expect-error -- yugajs/addons/get.
String(day.get("month"));
// @ts-expect-error -- yugajs/addons/setters.
day.set("month", 1);
day.add(1, "month").subtract(2, "weeks");
// @ts-expect-error -- not installed.
day.startOf("isoWeek");
// @ts-expect-error -- not installed.
day.endOf("day");
// @ts-expect-error -- not installed.
day.isBefore("2024-06-01");
// @ts-expect-error -- not installed.
day.isSameOrBefore("2024-06-01", "month");
// @ts-expect-error -- not installed.
day.isSame(day, "isoWeek");
// @ts-expect-error -- not installed.
day.isSameOrAfter(new Date());
// @ts-expect-error -- not installed.
day.isAfter(Temporal.Now.instant(), "D");
const compare: boolean[] = [day.isValid(), day.isUTC()];
// @ts-expect-error -- yugajs/addons/diff.
day.diff("2024-01-31", "month", true);
const formatted: string = formattedDay.format("dddd, MMMM Do YYYY");
const instanceLocale: string = formattedDay.localeName;
formattedDay.locale("fr");
// @ts-expect-error -- An instance's `locale` takes a name, `define` registers a locale.
formattedDay.locale(locale);
// @ts-expect-error -- An instance's `locale` takes no second argument, `define` registers a locale.
formattedDay.locale("en-work", locale);
const instanceZone: string | null = day.timeZoneId;
day.tz("Asia/Tokyo", true).utc(true).local(true);
// @ts-expect-error -- yugajs/addons/zone-names.
day.offsetName("long");
const daysInMonth: number = day.daysInMonth;
const offset: string | null = day.offset;
// @ts-expect-error -- yugajs/addons/setters.
day.utcOffset("+05:00", true);
// @ts-expect-error -- yugajs/addons/setters.
day.utcOffset(-300);
const outputs: [Date, Temporal.ZonedDateTime | null, number] = [
  day.toDate(),
  day.toTemporal(),
  day.valueOf(),
];
// @ts-expect-error -- yugajs/addons/conversions.
day.unix();
// @ts-expect-error -- yugajs/addons/conversions.
day.toInstant();
// @ts-expect-error -- yugajs/addons/conversions.
day.toPlainDate();
// @ts-expect-error -- yugajs/addons/weeks.
void day.weekOfYear;
const getters: number[] = [
  day.millisecond,
  day.second,
  day.minute,
  day.hour,
  day.dayOfWeek % 7,
  day.day,
  day.month - 1,
  day.quarter,
  day.year,
];
export const serialized: [string, string, string | null, string] = [
  day.toISOString(),
  day.toISOString(true),
  day.toJSON(),
  day.toString(),
];
// @ts-expect-error -- keepOffset is a boolean.
day.toISOString("yes");
export const validJson: string | null = day.isValid() ? day.toJSON() : null;
// @ts-expect-error -- yugajs/addons/zone-names.
day.toUTCString();
// @ts-expect-error -- yugajs/addons/setters: core's `hour` takes no argument.
day.set("hour", 1);
export const created: Yuga[] = [new Yuga({ parsable: "2024-05-15" })];
// @ts-expect-error -- The constructor from epoch milliseconds is internal, `Yuga.create` is public.
export const fromEpoch = new Yuga(0, "UTC", "en", "iso8601", null);
Yuga.create(0, undefined);

// `Utils` (declarations/utils.d.ts).
const utils: yuga.Utils = yuga.$;
export const tokenFormatter: yuga.TokenFormatter = (instance, tokenLocale, format) =>
  format(instance, "YYYY", tokenLocale) + instance.year;
const shortUnit: yuga.Unit.Short | null = yuga.$.unit("months");
// @ts-expect-error -- Removed, `yuga.$.unit(name)` resolves a unit.
void yuga.$.short;
withFormat.$.formatToken("QQ", (instance, tokenLocale, format) =>
  format(instance, "Q", tokenLocale)
);
const parsed: number = yuga.$.parse(config, undefined);
const parsedZone: string | undefined = yuga.$.zone(config);
// @ts-expect-error -- Removed, the unit fields are computed by the instance.
yuga.$.cascade(mutable);
const epochOfParsable: number = yuga.$.epoch("2024-05-15");
yuga.$.hook(
  "preparse",
  (previous) => (input, hookConfig) => previous?.(input, hookConfig) ?? input
);
yuga.$.hook("parseString", (previous) => (input, hookConfig, timeZone) => {
  const result: number | undefined = previous?.(input, hookConfig, timeZone);

  return result;
});
// @ts-expect-error -- `parse` isn't a hook, it is wrapped by assigning it.
yuga.$.hook("parse", (previous: yuga.Utils["parse"]) => previous);
// @ts-expect-error -- A `postformat` returns a string.
yuga.$.hook("postformat", () => () => 1);
yuga.$.handlers.set(Map, {
  parse: (handlerConfig, timeZone) => yuga.$.parse(handlerConfig, timeZone),
});

const bounded = yuga.with(bounds)();

type Checks = [
  Assert<Equal<ReturnType<typeof yuga.tz.guess>, string>>,
  Assert<Equal<ReturnType<Yuga["toTemporal"]>, Temporal.ZonedDateTime>>,
  Assert<Equal<Parameters<typeof bounded.startOf>[0], yuga.Unit | "isoWeek">>,
];

// Not in core: each needs its addon or addon.
// @ts-expect-error -- yugajs/addons/format.
day.format("YYYY");
// @ts-expect-error -- yugajs/addons/locales (installed by yugajs/addons/format).
day.locale("fr");
// @ts-expect-error -- yugajs/addons/locales.
yuga.locale();
// @ts-expect-error -- yugajs/addons/locales.
void yuga.locales;
// @ts-expect-error -- yugajs/addons/locales.
void yuga.Ls;
// @ts-expect-error -- yugajs/addons/locales.
void yuga.en;
// @ts-expect-error -- yugajs/addons/locales, `locale` isn't an option of core.
yuga("2024", { locale: "fr" });
// @ts-expect-error -- yugajs/addons/format.
yuga.$.formatToken("QQ", () => "");
// @ts-expect-error -- yugajs/addons/day-of-year.
void day.dayOfYear;
// @ts-expect-error -- yugajs/addons/relative-time.
day.fromNow();
// @ts-expect-error -- yugajs/addons/weeks.
void day.weekOfYear;
// @ts-expect-error -- yugajs/addons/is-today.
day.isToday();
// @ts-expect-error -- yugajs/addons/round.
day.round("hour");
// @ts-expect-error -- yugajs/addons/round.
day.floor("hour");
// @ts-expect-error -- yugajs/addons/round.
day.ceil("hour");
// @ts-expect-error -- yugajs/addons/periods.
day.withoutPeriods();
// @ts-expect-error -- yugajs/addons/periods.
yuga.periods("2024-01-01", { year: "08-01" });
// @ts-expect-error -- yugajs/addons/precise-diff.
day.preciseDiff("2024-01-31");
// @ts-expect-error -- yugajs/addons/precise-diff.
yuga.preciseDiff("2024-01-31", "2025-03-01");
// @ts-expect-error -- yugajs/addons/is-dst.
day.isDST();
// @ts-expect-error -- yugajs/addons/chronology.
void day.monthCode;
// @ts-expect-error -- yugajs/addons/chronology.
yuga.chronology("persian");
// @ts-expect-error -- yugajs/addons/business-days.
day.isBusinessDay();
// @ts-expect-error -- yugajs/addons/business-days.
day.businessAdd(1);
// @ts-expect-error -- yugajs/addons/business-days.
day.monthBusinessWeeks();
// @ts-expect-error -- yugajs/addons/duration.
yuga.duration(1);
// @ts-expect-error -- yugajs/addons/duration-format (and yugajs/addons/duration).
yuga.duration(1).toLocaleString(undefined, { style: "long" });
// @ts-expect-error -- yugajs/addons/interval.
yuga.interval("2024-05-15T10:00Z/PT2H");
// @ts-expect-error -- yugajs/addons/min-max.
yuga.max(day);
// @ts-expect-error -- yugajs/addons/parse-format.
yuga.parseFormat("2024-01-01");
// @ts-expect-error -- yugajs/addons/parse-zone.
yuga.parseZone("2024-01-01T10:00:00+05:00");

// Values of a factory with fewer addons aren't assignable to the type of one with more, the other
// way is: for every addon, also the ones that add no member to the types (`lenientParse`).
const fewer = yuga.with(formatAddon);
const more = yuga.with(formatAddon, isLeapYear);
const quiet = yuga.with(formatAddon, lenientParse);
// NOTE: The usage the codemod writes, `export type Yuga = ReturnType<typeof yuga>`.
type Day = ReturnType<typeof fewer>;
type MoreDay = ReturnType<typeof more>;
type QuietDay = ReturnType<typeof quiet>;
const inMore: MoreDay[] = [more()];
const inFewer: Day[] = [more(), quiet(), fewer()];
const inQuiet: QuietDay[] = [quiet(), quiet.utc(), quiet().add(1, "day")];
export const brands: [Day[], MoreDay[], QuietDay[], Yuga[]] = [
  inFewer,
  inMore,
  inQuiet,
  // NOTE: Every factory's instances go where core's own type is expected.
  [more(), quiet(), fewer(), yuga()],
];
// @ts-expect-error -- plain core has less than `yugajs/addons/format`.
export const fromCore: Day = yuga();
// @ts-expect-error -- `yugajs/addons/is-leap-year` isn't in `fewer`.
export const addMember: MoreDay = fewer();
// @ts-expect-error -- `yugajs/addons/lenient-parse` adds no member, but it is in the brand.
export const addQuiet: QuietDay = fewer();
// @ts-expect-error -- the other way too.
export const addQuietBack: MoreDay = quiet();
// @ts-expect-error -- factories follow the instances.
export const factoryFewer: yuga.Factory<"format" | "isLeapYear"> = fewer;
export const factoryMore: yuga.Factory<"format"> = more;
// @ts-expect-error -- `lenientParse` adds nothing to factories either.
export const factoryQuiet: typeof quiet = fewer;
export const factoryOfQuiet: typeof fewer = quiet;
// @ts-expect-error -- in a call.
void ((value: QuietDay) => value)(fewer());

// A duration, an interval and a rule of a factory with fewer addons.
const rich = yuga.with(interval, recurrence);
const richer = rich.with(isLeapYear);
const richerQuiet = rich.with(lenientParse);
export const durationFewer: ReturnType<typeof rich.duration> = richer.duration(1);
// @ts-expect-error -- not the other way.
export const durationMore: ReturnType<typeof richer.duration> = rich.duration(1);
// @ts-expect-error -- not with an addon that adds no member either.
export const durationQuiet: ReturnType<typeof richerQuiet.duration> = rich.duration(1);
export const spanFewer: ReturnType<typeof rich.interval> = richer.interval("2024-05-15/P1D");
// @ts-expect-error -- not the other way.
export const spanMore: ReturnType<typeof richer.interval> = rich.interval("2024-05-15/P1D");
// @ts-expect-error -- not with an addon that adds no member either.
export const spanQuiet: ReturnType<typeof richerQuiet.interval> = rich.interval("2024-05-15/P1D");
export const ruleFewer: ReturnType<typeof rich.recurrence> = richer.recurrence({
  frequency: "daily",
});
// @ts-expect-error -- not the other way.
export const ruleMore: ReturnType<typeof richer.recurrence> = rich.recurrence({
  frequency: "daily",
});

export type { Checks };
export {
  compare,
  daysInMonth,
  en,
  epochOfParsable,
  expandable,
  factory,
  formatted,
  getters,
  global,
  guess,
  instanceLocale,
  instanceZone,
  isYuga,
  locales,
  long,
  loose,
  ls,
  monthsInDate,
  notMonths,
  notUnit,
  offset,
  options,
  outputs,
  parsables,
  parsed,
  parsedZone,
  plural,
  same,
  paris,
  system,
  defaultZone,
  french,
  short,
  shortUnit,
  unitMap,
  units,
  utils,
  yugaClass,
};

// A value that may be invalid is checked, a valid one has no `null` for it.
const readDay = yuga("2024-05-15");

if (readDay.isValid()) {
  const zoned: Temporal.ZonedDateTime = readDay.add(1, "day").toTemporal();

  void zoned;
} else {
  // @ts-expect-error -- an invalid date has no conversions.
  void readDay.toTemporal();
}

// An addon that installs others (`dependencies`) names their ids in its own, so the factory's type
// has what they add. The ids must include the dependencies' (the list is checked against them), not
// the ids of what those install in turn.
const bundle = defineAddon<
  undefined,
  "recurrence" | "inputs" | "zoneNames" | "bounds" | "format" | "locales" | "setters" | "plain"
>({
  id: "recurrence",
  requires: [recurrence, inputs],
  install() {},
});
export const bundled: Yuga = yuga
  .with(bundle)
  .recurrence({ frequency: "daily" })
  .or(null)!
  .all()[0]!
  .add({ days: 1 });
defineAddon<undefined, "recurrence">({
  id: "recurrence",
  // @ts-expect-error the ids of the dependencies are missing from the addon's
  requires: [recurrence, inputs],
  install() {},
});
// Every dependency with dependencies of its own, named by its id alone.
const ofFormat = defineAddon<undefined, "ofFormat" | "format">({
  id: "ofFormat",
  requires: [formatAddon],
  install() {},
});
void yuga.with(ofFormat)().locale("fr").format();
void yuga
  .with(
    defineAddon<undefined, "ofCalendar" | "calendar">({
      id: "ofCalendar",
      requires: [calendar],
      install() {},
    })
  )()
  .format();
void yuga
  .with(
    defineAddon<undefined, "ofDuration" | "duration">({
      id: "ofDuration",
      requires: [duration],
      install() {},
    })
  )
  .locale("fr");
void defineAddon<undefined, "ofInterval" | "interval">({
  id: "ofInterval",
  requires: [interval],
  install() {},
});
void defineAddon<undefined, "ofRelativeTime" | "relativeTime">({
  id: "ofRelativeTime",
  requires: [relativeTime],
  install() {},
});
void defineAddon<undefined, "ofIsBetween" | "isBetween">({
  id: "ofIsBetween",
  requires: [isBetween],
  install() {},
});
defineAddon<undefined, "ofWrong" | "format">({
  id: "ofWrong",
  // @ts-expect-error -- `duration` isn't declared, though `locales` of its ids is (by `format`).
  requires: [duration],
  install() {},
});
// With only a config type the dependencies are taken as they are, and the type gets none of them.
const configured = defineAddon<{ n: number } | undefined>({
  id: "configured",
  requires: [formatAddon],
  install() {},
});
void yuga.with([configured, { n: 1 }]);
// @ts-expect-error -- no ids, so no `format`.
void yuga.with(configured)().format;
// The ids inferred from the dependencies, as before.
void yuga
  .with(
    defineAddon({
      id: "test1",
      requires: [formatAddon],
      install({ config: none }) {
        void none;
      },
    })
  )()
  .format();
void yuga.with(
  defineAddon<undefined>({
    id: "test2",
    install() {},
  })
  // @ts-expect-error without the dependencies' ids the factory has nothing of them
).recurrence;

// Twelve addons chained: the type keeps every one through the chain, and an error names the
// factory's type, not a dump of its members (`Yuga<"dayOfYear" | "inputs" | ...>`).
const many = yuga
  .with(isLeapYear, isDST, isToday)
  .with(dayOfYear, toArray, toObject)
  .with(weeks, round, minMax)
  .with(relativeTime, inputs, recurrence, bounds);
export const manyChained: [number, boolean, number[]] = [
  many().add(1, "day").startOf("week").dayOfYear,
  many().add(1, "day").isLeapYear(),
  many.recurrence({ frequency: "daily" }).or(null)!.all(2)[0]!.add(1, "day").toArray(),
];
// @ts-expect-error -- Not an addon of this factory: `Property 'nope' does not exist on type
// 'Yuga<"dayOfYear" | "inputs" | "isDST" | "isLeapYear" | ...>'`.
many("2024-05-15").add(1, "day").nope();
// @ts-expect-error -- The plain factory has none of them.
yuga("2024-05-15").add(1, "day").isLeapYear();

// @ts-expect-error -- yugajs/addons/augment.
yuga.augment({ "fn-1": () => {} });

// New members of a global patch are typed on `YugaMembers` (and `FactoryMembers`), the pattern the
// codemod points to.
declare module "yugajs" {
  namespace yuga {
    // oxlint-disable-next-line no-unused-vars -- The parameters have to match the declarations.
    interface YugaMembers<Ids extends string = never> {
      isPatchedWeekend(): boolean;
    }
    // oxlint-disable-next-line no-unused-vars -- The same.
    interface FactoryMembers<Ids extends string = never> {
      patchedAnswer(): number;
    }
  }
}

yuga.with(augment).augment({
  "fn-2": (Class, root) => {
    Class.prototype.isPatchedWeekend = () => true;
    root.patchedAnswer = () => 42;
  },
});
yuga().isPatchedWeekend() satisfies boolean;
yuga.with(inputs).patchedAnswer() satisfies number;
yuga.with(inputs)().isPatchedWeekend() satisfies boolean;
// @ts-expect-error -- Only what is declared.
yuga("2024-05-15").isPatchedNever();

// A generic factory or instance that requires an addon whose members are gated on another has the
// members that aren't.
declare module "yugajs" {
  namespace yuga {
    interface AddonKinds<Ids extends string> {
      gatedKind: {
        Yuga: { always(): number } & ("format" extends Ids ? { gated(): string } : {});
      };
    }
  }
}
export const fromGatedFactory = <Ids extends string>(given: yuga.Factory<Ids | "gatedKind">) =>
  given().always() satisfies number;
export const fromGatedInstance = <Ids extends string>(given: yuga.Yuga<Ids | "gatedKind">) =>
  given.always() satisfies number;

export const isoWeekSpellings: yuga.Unit[] = [
  "isoWeek",
  "isoweek",
  "isoweeks",
  "IsoWeek",
  "IsoWeeks",
  "ISOWEEK",
];

test("core types", () => {});

// A factory is an entry of `with`, and called with a factory it's the same.
const combinedA = yuga.with(formatAddon);
const combinedB = yuga.with(isLeapYear);
const combined: yuga.Factory<"format" | "isLeapYear"> = combinedA.with(combinedB);
export const combinedDay: yuga.Yuga<"format" | "isLeapYear"> = combined();
void combinedA
  .with(combinedB, isDST, [relativeTime, { rounding: Math.floor }])()
  .isDST();
combinedA.with(combinedB)().format("YYYY");
combinedA.with(combinedB)().isLeapYear();
combinedA(combinedB)().isLeapYear();
combinedA(combinedB)().format("YYYY");
// @ts-expect-error -- the instance of the one with fewer addons lacks the other's.
combinedA.with(combinedA)("2024-05-15").isLeapYear();
// @ts-expect-error -- an addon with a required config alone is not an entry, a factory is.
void yuga.with(1);

// A value of a generic type is parsed, never taken for a factory, and a value of an unknown type is
// no parsable (the same as before factories combined).
export function generic<T extends Date | string>(value: T) {
  const fromGeneric: Yuga | yuga.Yuga.Invalid = yuga(value);

  return fromGeneric;
}
// @ts-expect-error -- unknown is no parsable.
// oxlint-disable-next-line typescript/no-restricted-types -- the type test of an unknown value.
export const unknownDay = yuga(<unknown>1);
export const factoryOfFactory: yuga.Factory<"format"> = yuga(yuga.with(formatAddon));

// `any` and `never` are parsed (an instance), a JSON date used with a factory that has addons too.
// oxlint-disable-next-line typescript/no-explicit-any -- the type test of an `any` value (`JSON.parse`).
const json: { date: any } = { date: "2024-05-15" };
export const anyDay: Yuga = yuga(json.date);
export const neverDay: Yuga = yuga(<never>json.date);
export const anyFormatted: string = combinedA(json.date).format("YYYY");
export const anyWithAddon: boolean = combinedB(json.date).isLeapYear();

// A generic factory is a factory, `any` is parsed.
export function genericFactory<F extends typeof combinedA>(given: F) {
  const combinedGeneric: yuga.Factory<"format"> = combinedA(given);

  return combinedGeneric;
}
export function genericRoot<F extends typeof combinedA>(given: F) {
  return yuga(given);
}

// Core's types are exactly what core does (#492).
test("core types, options, units and values of a call", () => {
  // `format` and `strict` are options of yugajs/addons/custom-parse-format: without it they do nothing.
  // @ts-expect-error -- No `format` option in core.
  yuga("2024", { format: "YYYY" });
  // @ts-expect-error -- No `strict` option in core.
  yuga("2024-02-30", { strict: true });
  yuga("2024", { utc: true, zone: "UTC" });

  // The spellings a unit has in types: lower, Capitalized and UPPER case, a bigint is its number.
  const spellings: yuga.Unit[] = ["H", "S", "W", "Y", "MS", "Q", "ISOWEEK", "ISOWEEKS", "MONTHS"];
  for (const unit of spellings) yuga().add(1, unit).subtract(1n, unit);
  yuga().add(1n, "d");
  yuga().subtract(1n, "d");
  // @ts-expect-error -- Read in any case at runtime, but only these spellings are typed.
  yuga().add(1, "mONTH");
  // @ts-expect-error -- A bigint is a number, a string isn't a value.
  yuga().add("1", "d");

  // The class of an instance is typed, `constructor.f` is the factory it belongs to.
  expectTypeOf(yuga().constructor.f).toEqualTypeOf<yuga.Factory>();
  expectTypeOf(yuga.with(bounds)().constructor.f).toEqualTypeOf<yuga.Factory<"bounds">>();
  expectTypeOf(yuga().constructor.create(0, undefined)).toEqualTypeOf<yuga.Yuga>();

  // `with` takes `[addon, config]` with a config that may be `undefined` when the addon accepts it.
  const maybe: { rounding: (value: number) => number } | undefined = Math.random()
    ? { rounding: Math.round }
    : undefined;
  yuga.with([relativeTime, maybe]);
  // @ts-expect-error -- An addon that takes no config has none to give, not even `undefined`.
  yuga.with([recurrence, undefined]);
  // @ts-expect-error -- A bare object (the old `with(addon, config)`) is no entry.
  yuga.with(relativeTime, { rounding: Math.round });
});

test("core types, the internals", () => {
  // The state of the class is internal, the factory of it isn't.
  expectTypeOf(Yuga.f).toEqualTypeOf<yuga.Factory>();
  // @ts-expect-error -- `$` is internal, hidden from the published types.
  void Yuga.$;
  // @ts-expect-error -- `s` is internal.
  void Yuga.s;
  // @ts-expect-error -- `a` is internal.
  void Yuga.a;

  // `previous` is typed by the name of the method, `undefined` when none has it.
  const previous = yuga.$.previous("add");

  expectTypeOf(previous.f).toEqualTypeOf<yuga.Yuga["add"] | undefined>();
  // @ts-expect-error -- Not a method.
  yuga.$.previous("bogus");
  // @ts-expect-error -- Not a method (a property).
  yuga.$.previous("constructor");

  // `handlers` are keyed by a constructor, typed with its instances.
  class Amount {
    constructor(readonly value: number) {}
  }
  yuga.$.handlers.set(Amount, {
    add: (instance, amount, sign) => {
      expectTypeOf(amount).toEqualTypeOf<Amount>();

      return instance.add(amount.value * sign);
    },
  });
  yuga.$.handlers.set(BigInt, { parse: () => 0 });
  // @ts-expect-error -- The value is an `Amount`.
  yuga.$.handlers.set(Amount, {
    add: (instance, amount: Date, sign) => instance.add(amount.getTime() * sign),
  });
  // @ts-expect-error -- A number is no constructor.
  yuga.$.handlers.set(1, {});
  expectTypeOf(yuga.$.handlers.get(Amount)).toEqualTypeOf<yuga.Handler<Amount> | undefined>();
  yuga.$.handlers.delete(Amount);
  expectTypeOf(yuga.$.handlers.has(Amount)).toEqualTypeOf<boolean>();

  // `number` reads what addons pass it: numbers, bigints, strings, nothing and anything with a
  // number to read (a duration, an instance).
  expectTypeOf(yuga.$.number)
    .parameter(0)
    .toEqualTypeOf<
      number | bigint | string | null | undefined | { readonly valueOf: () => number }
    >();
  yuga.$.number(yuga());
  yuga.$.number(1n);
  // @ts-expect-error -- An object without a number isn't what it reads.
  yuga.$.number({});
  // @ts-expect-error -- A boolean isn't either.
  yuga.$.number(true);
});

// NOTE: `with` infers an entry differently when it is the only one: every shape of config that needs
// its callback's parameter inferred, alone and among others.
test("with types a callback of a config in one entry as in several", () => {
  const lambda = defineAddon<{ f: (n: number) => string }, "lambda">({
    id: "lambda",
    install() {},
  });
  const method = defineAddon<{ f(n: number): string }, "method">({
    id: "method",
    install() {},
  });
  const optional = defineAddon<{ f?: (n: number) => string; o?: number }, "optional">({
    id: "optional",
    install() {},
  });
  const nested = defineAddon<{ deep: { f: (n: number) => string } }, "nested">({
    id: "nested",
    install() {},
  });
  const maybe = defineAddon<{ f: (n: number) => string } | undefined, "maybe">({
    id: "maybe",
    install() {},
  });

  yuga.with([lambda, { f: (n) => n.toFixed() }]);
  yuga.with([lambda, { f: (n) => n.toFixed() }], formatAddon);
  yuga.with(formatAddon, [lambda, { f: (n) => n.toFixed() }]);
  yuga.with(formatAddon).with([lambda, { f: (n) => n.toFixed() }]);
  yuga.with([lambda, { f: (n) => n.toFixed() }], [method, { f: (n) => n.toFixed() }]);
  yuga.with([
    method,
    {
      f(n) {
        return n.toFixed();
      },
    },
  ]);
  yuga.with([optional, { f: (n) => n.toFixed() }]);
  yuga.with([nested, { deep: { f: (n) => n.toFixed() } }]);
  yuga.with([maybe, { f: (n) => n.toFixed() }]);
});

test("a factory is a callback of an array of values", () => {
  expectTypeOf(["2024-01-01"].map(yuga)).toEqualTypeOf<ReturnType<typeof yuga>[]>();
  expectTypeOf(Array.from([1e12], yuga)).toEqualTypeOf<ReturnType<typeof yuga>[]>();
});

test("types, every field is readonly", () => {
  const instance = yuga();
  // @ts-expect-error -- read-only.
  instance.year = 1;
  // @ts-expect-error -- read-only.
  instance.month = 1;
  // @ts-expect-error -- read-only.
  instance.day = 1;
  // @ts-expect-error -- read-only.
  instance.dayOfWeek = 1;
  // @ts-expect-error -- read-only.
  instance.hour = 1;
  // @ts-expect-error -- read-only.
  instance.minute = 1;
  // @ts-expect-error -- read-only.
  instance.second = 1;
  // @ts-expect-error -- read-only.
  instance.millisecond = 1;
  // @ts-expect-error -- read-only.
  instance.microsecond = 1;
  // @ts-expect-error -- read-only.
  instance.nanosecond = 1;
  // @ts-expect-error -- read-only.
  instance.quarter = 1;
  // @ts-expect-error -- read-only.
  instance.daysInMonth = 1;
  // @ts-expect-error -- read-only.
  instance.offset = "";
  // @ts-expect-error -- read-only.
  instance.timeZoneId = "";
  // @ts-expect-error -- read-only.
  instance.calendarId = "";
  // @ts-expect-error -- read-only.
  instance.localeName = "";
});

test("types, core has no addon's field", () => {
  // @ts-expect-error -- an addon's.
  void yuga().dayOfYear;
  // @ts-expect-error -- an addon's.
  void yuga().weekOfYear;
  // @ts-expect-error -- an addon's.
  void yuga().localeWeek;
  // @ts-expect-error -- an addon's.
  void yuga().monthCode;
  // @ts-expect-error -- an addon's.
  void yuga().businessDaysIntoMonth;
});

declare const text: string;
declare const count: number;
declare const word: string;

test("core types, which results may be invalid", () => {
  type Valid = yuga.Yuga;
  type Read = yuga.Yuga | yuga.Yuga.Invalid;
  const valid = yuga();

  expectTypeOf(yuga()).toEqualTypeOf<Valid>();
  expectTypeOf(yuga(valid)).toEqualTypeOf<Valid>();
  expectTypeOf(yuga(Temporal.Now.zonedDateTimeISO())).toEqualTypeOf<Valid>();
  expectTypeOf(yuga(Temporal.Now.instant())).toEqualTypeOf<Valid>();
  expectTypeOf(yuga.utc()).toEqualTypeOf<Valid>();
  expectTypeOf(yuga.utc(valid)).toEqualTypeOf<Valid>();
  expectTypeOf(yuga.tz(valid, "Asia/Tokyo")).toEqualTypeOf<Valid>();
  expectTypeOf(yuga(valid, { zone: "Asia/Tokyo" })).toEqualTypeOf<Valid>();

  expectTypeOf(yuga(text)).toEqualTypeOf<Read>();
  expectTypeOf(yuga("2024-05-15")).toEqualTypeOf<Read>();
  expectTypeOf(yuga(count)).toEqualTypeOf<Read>();
  expectTypeOf(yuga(0)).toEqualTypeOf<Read>();
  expectTypeOf(yuga(new Date())).toEqualTypeOf<Read>();
  expectTypeOf(yuga(null)).toEqualTypeOf<Read>();
  expectTypeOf(yuga(<string | undefined>text)).toEqualTypeOf<Read>();
  expectTypeOf(yuga(yuga(text))).toEqualTypeOf<Read>();
  expectTypeOf(yuga.utc(text)).toEqualTypeOf<Read>();
  expectTypeOf(yuga.tz(text)).toEqualTypeOf<Read>();
  expectTypeOf(yuga.tz(valid, word)).toEqualTypeOf<Read>();
  expectTypeOf(yuga(valid, { zone: word })).toEqualTypeOf<Read>();
  expectTypeOf(yuga.unix(0)).toEqualTypeOf<Read>();

  expectTypeOf(valid.add(1, "day")).toEqualTypeOf<Valid>();
  expectTypeOf(valid.add(count, "day")).toEqualTypeOf<Read>();
  expectTypeOf(valid.subtract(1)).toEqualTypeOf<Valid>();
  expectTypeOf(valid.tz("Asia/Tokyo")).toEqualTypeOf<Valid>();
  expectTypeOf(valid.utc().local().clone()).toEqualTypeOf<Valid>();
  expectTypeOf(valid.add(1, word)).toEqualTypeOf<Read>();
  expectTypeOf(valid.subtract(1, word)).toEqualTypeOf<Read>();
  expectTypeOf(valid.tz(word)).toEqualTypeOf<Read>();
  // @ts-expect-error -- not a unit.
  valid.add(1, "fortnights");

  expectTypeOf(valid.toJSON()).toEqualTypeOf<string>();
  expectTypeOf(valid.offset).toEqualTypeOf<string>();
  expectTypeOf(valid.timeZoneId).toEqualTypeOf<string>();
  expectTypeOf(valid.calendarId).toEqualTypeOf<string>();
  expectTypeOf(valid.localeName).toEqualTypeOf<string>();
});

test("core types, a value that may be invalid", () => {
  const read = yuga(text);

  // @ts-expect-error -- it isn't checked.
  void read.year;
  // @ts-expect-error -- it isn't checked.
  read.add(1, "day");
  // @ts-expect-error -- only an invalid one has it.
  void read.reason;

  if (read.isValid()) expectTypeOf(read).toEqualTypeOf<yuga.Yuga>();
  else {
    expectTypeOf(read).toEqualTypeOf<yuga.Yuga.Invalid>();
    expectTypeOf(read.reason).toEqualTypeOf<
      | "unreadable"
      | "out-of-range"
      | "unknown-zone"
      | "unknown-calendar"
      | "skipped-time"
      | "repeated-time"
    >();
    // @ts-expect-error -- read only.
    read.reason = "unreadable";
  }

  expectTypeOf(read.or(yuga())).toEqualTypeOf<yuga.Yuga>();
  expectTypeOf(read.or(null)).toEqualTypeOf<yuga.Yuga | null>();
  expectTypeOf(yuga().or(null)).toEqualTypeOf<yuga.Yuga | null>();
  // @ts-expect-error -- the fallback is valid or `null`.
  read.or(read);
  // @ts-expect-error -- the fallback is a date.
  read.or(text);
  // @ts-expect-error -- not checked.
  const unchecked: yuga.Yuga = read;
  void unchecked;
});

test("core types, a factory's types", () => {
  const dates = yuga.with(formatAddon);
  type Dates = yuga.Of<typeof dates>;
  const read: Dates["Yuga"] | yuga.Yuga.Invalid = dates(text);
  const date: Dates["Yuga"] = read.or(dates());

  date.format("YYYY");
  // NOTE: A plain date takes a factory's, not the other way.
  const plain: yuga.Yuga = date;
  // @ts-expect-error -- no `format`.
  const wider: Dates["Yuga"] = plain;
  void wider;
  expectTypeOf<Dates["Duration"]>().toBeNever();
  expectTypeOf<yuga.Of<typeof yuga>["Recurrence"]>().toBeNever();
  void more;
});

test("types, an app types its own functions with the names of values that may be invalid", () => {
  // oxlint-disable unicorn/consistent-function-scoping -- they are what is tested here.
  const label = (date: yuga.Yuga.Unchecked): string => date.or(null)?.toISOString() ?? "No date";
  const read = (input: yuga.Readable): yuga.Yuga.Unchecked => yuga(input);
  const unchecked = read("2024-01-01");

  // oxlint-enable unicorn/consistent-function-scoping
  const ordered = yuga.with(bounds)();

  label(unchecked);
  expectTypeOf(read(unchecked)).toEqualTypeOf<yuga.Yuga.Unchecked>();
  // @ts-expect-error -- a method of a date takes a checked date.
  ordered.isBefore(unchecked);
  const checked = unchecked.or(null);

  if (checked) ordered.isBefore(checked);
});

// NOTE: A method with a `string` unit overload takes an override with the one signature it had
// before (#733), and so do `subtract`, `tz` and the rest.
defineAddon<undefined>({
  id: "test3",
  install({ Class: { prototype } }) {
    prototype.add = function (this: Yuga, value: number, unit?: yuga.Unit): Yuga {
      return value === 0 && unit === undefined ? this : this.clone();
    };
  },
});

// NOTE: The class's types declare no member of their own, one would hide the interface's (#733).
type Differing<A, B> = {
  [K in keyof A | keyof B]: K extends keyof A & keyof B
    ? Equal<A[K], B[K]> extends true
      ? never
      : K
    : K;
}[keyof A | keyof B];

test("types, the class `Yuga` has the members of `yuga.Yuga`, after `instanceof` too", () => {
  const exported: Assert<Equal<Differing<Yuga, yuga.Yuga>, never>> = true;
  const narrowed = (value: object, amount: number, zone: string): void => {
    if (!(value instanceof Yuga)) return;

    const members: Assert<Equal<Differing<typeof value, yuga.Yuga>, never>> = true;

    expectTypeOf(value.add(1, "day")).toEqualTypeOf<yuga.Yuga>();
    expectTypeOf(value.add(amount, "day")).toEqualTypeOf<yuga.Yuga.Unchecked>();
    expectTypeOf(value.add(1, zone)).toEqualTypeOf<yuga.Yuga.Unchecked>();
    expectTypeOf(value.subtract(amount)).toEqualTypeOf<yuga.Yuga.Unchecked>();
    expectTypeOf(value.tz(zone)).toEqualTypeOf<yuga.Yuga.Unchecked>();
    void members;
  };

  void exported;
  expectTypeOf(narrowed).toBeFunction();
});

test("equals takes what a date is read from", () => {
  const date = yuga().add(1, "day");

  expectTypeOf(date.equals(date)).toEqualTypeOf<boolean>();
  date.equals("2024-01-01");
  date.equals(Temporal.Now.zonedDateTimeISO());
  // @ts-expect-error an invalid date isn't one to compare with
  date.equals(yuga("2024-01-01"));
});

// `defineAddon` takes one object. Its `id` can't be left out.
// @ts-expect-error no id
defineAddon({ install() {} });
// @ts-expect-error nor with a config type
defineAddon<number>({ install() {} });
// @ts-expect-error the id is one of the ids of the addon's type
defineAddon<undefined, "own" | "diff">({ id: "other", requires: [diff], install() {} });
// A part of `when` has the types of a factory with both addons, and the addon's own config.
defineAddon<{ n: number }, "pair">({
  id: "pair",
  install({ yuga: installed }) {
    // @ts-expect-error `interval` may not be there
    void installed.interval;
  },
  when: {
    interval({ config: own, Class, yuga: both }) {
      expectTypeOf(own).toEqualTypeOf<{ n: number }>();
      void Class.prototype;
      void both.interval("2024-01-01", "2024-01-05").or(null)?.count("day");
    },
  },
});
defineAddon({
  id: "unknownPartner",
  install() {},
  when: {
    // @ts-expect-error no addon has this id
    nothingHasThisId() {},
  },
});
// An addon made in the call of `with` leaves the factory's type whole.
expectTypeOf(
  yuga.with(dayOfYear, defineAddon({ id: "inline", install() {} }))().dayOfYear
).toEqualTypeOf<number>();

// The factory's types in `install` and in `when`, with no type argument, one and two, with and
// without `requires`.
defineAddon({
  id: "wrapper",
  install({ config: none, Class: { prototype }, yuga: { $ } }) {
    expectTypeOf(none).toEqualTypeOf<undefined>();
    const add = $.previous("add");

    prototype.add = function (this: yuga.Yuga, value: number, unit?: yuga.Unit) {
      return <yuga.Yuga>add.f!.call(this, value, unit!);
    };
  },
  when: {
    interval({ yuga: both }) {
      void both.interval("2024-01-01", "2024-01-05");
    },
  },
});
defineAddon({
  id: "needsInterval",
  requires: [interval],
  install({ yuga: own }) {
    void own.interval("2024-01-01", "2024-01-05");
  },
  when: {
    duration({ yuga: both }) {
      void both.interval("2024-01-01", "2024-01-05");
      void both.duration(1, "day");
    },
  },
});
defineAddon<undefined>({
  id: "configOnly",
  install({ yuga: own }) {
    // @ts-expect-error no ids, no addon's members
    void own.interval;
  },
  when: {
    interval({ yuga: both }) {
      void both.interval("2024-01-01", "2024-01-05");
    },
  },
});
defineAddon<undefined>({
  id: "configOnlyRequires",
  requires: [interval],
  install({ Class: { prototype }, yuga: { $ } }) {
    const add = $.previous("add");

    prototype.add = function (this: yuga.Yuga, value: number, unit?: yuga.Unit) {
      return <yuga.Yuga>add.f!.call(this, value, unit!);
    };
  },
  when: {
    duration({ yuga: both }) {
      void both.duration(1, "day");
    },
  },
});
defineAddon<undefined, "twoArguments">({
  id: "twoArguments",
  install({ yuga: own }) {
    // @ts-expect-error the id has no members of its own
    void own.interval;
  },
  when: {
    interval({ yuga: both }) {
      void both.interval("2024-01-01", "2024-01-05");
    },
  },
});
defineAddon<undefined, "twoRequires" | "interval">({
  id: "interval",
  requires: [interval],
  install({ yuga: own }) {
    void own.interval("2024-01-01", "2024-01-05");
  },
  when: {
    duration({ yuga: both }) {
      void both.interval("2024-01-01", "2024-01-05");
      void both.duration(1, "day");
    },
  },
});
