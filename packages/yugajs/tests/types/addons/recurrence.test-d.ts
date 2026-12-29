import { expectTypeOf, test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import fr from "yugajs/locale/recurrence/fr";
import { locales } from "yugajs/addons/locales";
import { recurrence } from "yugajs/addons/recurrence";

const yuga = base.with(duration, recurrence);

type Ids = "duration" | "recurrence" | "bounds" | "zoneNames" | "format" | "locales" | "setters";
type Rule = yugaType.Recurrence<Ids>;
type Instance = yugaType.Yuga<Ids>;

const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");
const options: yugaType.RecurrenceOptions = {
  frequency: "weekly",
  interval: 2,
  count: 10,
  until: "2025-01-01",
  byMonth: [1, 2],
  byWeekNumber: -1,
  byYearDay: [1, -1],
  byMonthDay: 15,
  byDay: ["monday", { weekday: "friday", nth: -1 }, { weekday: "sunday" }],
  byHour: 9,
  byMinute: [0, 30],
  bySecond: 0,
  byPosition: -1,
  weekStart: "sunday",
  dates: ["2024-02-01", start],
  exclude: [new Date()],
  includeStart: true,
  allDay: false,
  maximumIterations: 100,
  maximumCandidates: 1000,
  maximumOccurrences: 500,
};
const rule: Rule = yuga.recurrence(options, start);
const fromText: Rule = yuga.recurrence(
  "DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=WEEKLY"
);

export const one: (Instance | null)[] = [rule.next(), rule.previous(start, true), rule.next(0)];
export const many: Instance[][] = [
  rule.all(),
  rule.all(5),
  rule.between(start, "2024-06-01", true),
  [...rule],
  [...rule.iterate(start)],
];
export const found: [yugaType.RecurrenceFind<Ids>, yugaType.RecurrenceFindAll<Ids>] = [
  rule.next(start, true, { decided: true }),
  rule.between(start, "2024-06-01", true, { decided: true }),
];
export const foundBack: yugaType.RecurrenceFind<Ids> = rule.previous(start, undefined, {
  decided: true,
});
export const foundTypes: [Instance | null, boolean, Instance[]] = [
  found[0].date,
  found[1].decided,
  found[1].dates,
];
export const facts: (boolean | number | string | null)[] = [
  rule.isValid(),
  rule.contains(start),
  rule.contains(start, "day"),
  rule.contains("2024-01-01", "isoWeek"),
  rule.count,
  rule.toString(),
  rule.toJSON(),
  rule.timeZoneId,
  rule.humanize(),
  rule.humanize({ start: true, zone: false }),
  rule.localeName,
  yuga.isRecurrence(rule),
];
export const rules: Rule[] = [
  fromText.with({ count: 3 }),
  rule.tz("Asia/Tokyo"),
  rule.tz("Asia/Tokyo", true),
  rule.utc(),
  rule.utc(true),
  rule.local(),
  rule.local(true),
  rule.cancel(start),
  rule.cancel("2024-01-02 09:00"),
  rule.move(start, "2024-01-02 10:00"),
  rule.move(start, "2024-01-02 10:00", { duration: "PT1H" }),
  rule.with({ overrides: [{ date: start, start: "2024-01-02 10:00", duration: { hours: 1 } }] }),
  rule.with({ overrides: rule.options.overrides }),
  rule.locale("fr"),
  yuga.recurrence({ frequency: "day" }),
  yuga.recurrence("FREQ=DAILY", start),
  // strict: RFC 5545 only, for text and for options
  yuga.recurrence("FREQ=DAILY", start, true),
  yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY", undefined, false),
  yuga.recurrence({ frequency: "day" }, start, true),
];
// @ts-expect-error -- `strict` is a boolean.
yuga.recurrence("FREQ=DAILY", start, "strict");
export const normalized: yugaType.RecurrenceRule<Ids> = rule.options;
// the duration is a number of milliseconds, ISO 8601 text or a duration, and reads as a duration (the duration addon is plugged here)
export const lasts: (yugaType.Duration<Ids> | null)[] = [
  yuga.recurrence({ frequency: "day", duration: 36e5 }).duration(),
  yuga.recurrence({ frequency: "day", duration: "P1D" }).duration(),
  yuga.recurrence({ frequency: "day", duration: yuga.duration({ hours: 1 }) }).duration(),
];
export const frequency: yugaType.RecurrenceFrequency = rule.options.frequency;
export const weekStart: yugaType.RecurrenceWeekday = rule.options.weekStart;
// NOTE: An unset option is `null`, and the options read back.
export const unset: [number | null, Instance | null, readonly yugaType.RecurrenceDay[] | null] = [
  rule.options.count,
  rule.options.until,
  rule.options.byDay,
];
export const readBack: Rule = yuga.recurrence(rule.options);
export const nulls: Rule = yuga.recurrence({
  frequency: "daily",
  count: null,
  byDay: null,
});

// @ts-expect-error a frequency is required
yuga.recurrence({ count: 1 });
// @ts-expect-error not a weekday
yuga.recurrence({ frequency: "weekly", weekStart: "XX" });
// @ts-expect-error RFC 5545's code is not a weekday
yuga.recurrence({ frequency: "weekly", weekStart: "MO" });
// @ts-expect-error RFC 5545's code is not a weekday
yuga.recurrence({ frequency: "weekly", byDay: "2MO" });
// @ts-expect-error a weekday is a name, not a number
yuga.recurrence({ frequency: "weekly", byDay: { weekday: 5, nth: -1 } });
// @ts-expect-error the nth is `nth`, not `n`
yuga.recurrence({ frequency: "weekly", byDay: { weekday: "friday", n: -1 } });
// @ts-expect-error the options are not abbreviated
yuga.recurrence({ freq: "weekly" });
// @ts-expect-error the options are not abbreviated
yuga.recurrence({ frequency: "weekly", bySetPos: 1 });
// @ts-expect-error the options are not abbreviated
yuga.recurrence({ frequency: "weekly", byWeekNo: 1 });
// @ts-expect-error the options are not abbreviated
yuga.recurrence({ frequency: "weekly", rscale: "hebrew" });
// @ts-expect-error the options are not abbreviated
yuga.recurrence({ frequency: "weekly", maxOccurrences: 1 });
// @ts-expect-error `toJSON` is `null` for an invalid rule
export const json: string = rule.toJSON();
// @ts-expect-error the options are read-only
rule.options.count = 1;

// Literal ranges: the months 1 to 12, hours 0 to 23, minutes and seconds 0 to 59, and the weekday of
// A wide `number` passes, only a literal out of range is a type error.
const wide: number = Math.random();
const wides: number[] = [wide];
export const ranged: Rule[] = [
  yuga.recurrence({
    frequency: "yearly",
    byMonth: [1, 12],
    byHour: 23,
    byMinute: [0, 59],
    bySecond: 0,
    byDay: [{ weekday: "sunday" }, { weekday: "saturday", nth: -1 }],
  }),
  yuga.recurrence({
    frequency: "daily",
    byMonth: wide,
    byHour: wides,
    byMinute: wide,
    bySecond: wides,
  }),
  yuga.recurrence({ frequency: "daily", byMinute: [0, 30], bySecond: [0, 1] }),
  yuga.recurrence({ frequency: "daily" }).with({ byHour: [9, 17], byMonth: null }),
  yuga.recurrence({ frequency: "daily" }).with({ byHour: wide }),
];
export const wideOptions: yugaType.RecurrenceOptions = {
  frequency: "daily",
  byMonth: 13,
  byHour: wide,
};
export const day: yugaType.RecurrenceDay = { weekday: "monday", nth: wide };
// @ts-expect-error months are 1 to 12
yuga.recurrence({ frequency: "yearly", byMonth: 0 });
// @ts-expect-error months are 1 to 12
yuga.recurrence({ frequency: "yearly", byMonth: [1, 14] });
// RFC 7529: a leap month, a calendar and what to do with a date it doesn't have.
export const scaled = yuga.recurrence({
  frequency: "yearly",
  calendar: "hebrew",
  skip: "forward",
  byMonth: [5, { month: 5, leap: true }],
});
export const skipped: "omit" | "backward" | "forward" = scaled.options.skip;
export const scale: string | null = scaled.options.calendar;
yuga.recurrence({ frequency: "yearly", calendar: "hebrew", byMonth: { month: 5, leap: false } });
// @ts-expect-error `leap` is a boolean
yuga.recurrence({ frequency: "yearly", calendar: "hebrew", byMonth: { month: 5, leap: "yes" } });
// @ts-expect-error not a skip
yuga.recurrence({ frequency: "yearly", calendar: "hebrew", skip: "sideways" });
// @ts-expect-error hours are 0 to 23
yuga.recurrence({ frequency: "daily", byHour: 24 });
// @ts-expect-error hours are 0 to 23
yuga.recurrence({ frequency: "daily", byHour: [9, -1] });
// @ts-expect-error minutes are 0 to 59
yuga.recurrence({ frequency: "daily", byMinute: 60 });
// @ts-expect-error seconds are 0 to 59
yuga.recurrence({ frequency: "daily", bySecond: [0, 60] });
// @ts-expect-error minutes are checked apart from the seconds
yuga.recurrence({ frequency: "daily", byMinute: [60], bySecond: 0 });
// @ts-expect-error a weekday is a name, not a number
yuga.recurrence({ frequency: "weekly", byDay: { weekday: 1 } });
// @ts-expect-error a weekday is a name, not a number
yuga.recurrence({ frequency: "weekly", byDay: ["monday", { weekday: 1, nth: 1 }] });
// @ts-expect-error hours are 0 to 23
yuga.recurrence({ frequency: "daily" }).with({ byHour: 24 });
// @ts-expect-error a month is a number
yuga.recurrence({ frequency: "yearly", byMonth: "1" });
// Not ranged: the week numbers, days of the year and of the month, and set positions.
yuga.recurrence({
  frequency: "yearly",
  byWeekNumber: 60,
  byYearDay: 400,
  byMonthDay: 40,
  byPosition: 9,
});

// `isValid()` narrows: `toJSON` isn't `null` after it.
export const checkedJson: string | undefined = rule.isValid() ? rule.toJSON() : undefined;

// `conflicts` is the `recurrence-conflicts` addon's: without it a rule has none.
// @ts-expect-error not installed
rule.conflicts(rule);
// @ts-expect-error not installed
yuga.recurrence.conflicts([rule]);

test("addons/recurrence types", () => {
  // It is on a factory that has the addon only.
  // @ts-expect-error a factory without the addon has no `recurrence`
  void base.recurrence;
  // @ts-expect-error nor `isRecurrence`
  base.isRecurrence(1);
  // @ts-expect-error the factory of another addon doesn't
  base.with(inputs).recurrence("FREQ=DAILY");
  expectTypeOf(base.with(recurrence).recurrence).toBeFunction();
  expectTypeOf(base.with(inputs).with(recurrence).recurrence).toBeFunction();
});

test("addons/recurrence factory types", () => {
  // The dates of a dailyRule are the instances of its factory, with what the other addons add to them:
  // `set` and `add` by object are the inputs addon's.
  const plain = base.with(recurrence);
  const f = plain.with(inputs);
  const dailyRule = f.recurrence("FREQ=DAILY;COUNT=3");
  const date = dailyRule.all()[0]!;

  expectTypeOf(date).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
    >
  >();
  expectTypeOf(dailyRule.next()).toEqualTypeOf<yugaType.Yuga<
    "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
  > | null>();
  expectTypeOf(dailyRule.between("2024-01-01", [2024, 1, 7])).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
    >[]
  >();
  expectTypeOf(date.add({ days: 1 }).startOf("day").quarter).toEqualTypeOf<number>();
  dailyRule.all().map((item) => item.set({ hour: 1 }));
  for (const item of dailyRule) item.add({ days: 1 });
  // Rules made from a dailyRule are the factory's too.
  expectTypeOf(dailyRule.with({ count: 1 }).tz("UTC").locale("fr")).toEqualTypeOf<
    typeof dailyRule
  >();
  expectTypeOf(f.recurrence({ frequency: "daily" }, [2024, 1, 1])).toEqualTypeOf<
    typeof dailyRule
  >();
  expectTypeOf(f.isRecurrence).toBeFunction();

  // @ts-expect-error a factory without the inputs addon doesn't read an array
  plain.recurrence("FREQ=DAILY", [2024, 1, 1]);
  // @ts-expect-error its dates have no `add` by object
  plain.recurrence("FREQ=DAILY").all()[0]!.add({ days: 1 });
  // `set` comes with the setters addon, which recurrence installs.
  plain.recurrence("FREQ=DAILY").next()!.startOf("day").set({ hour: 1 });
  // @ts-expect-error rules of the factory without the inputs addon take no array either
  plain.recurrence("FREQ=DAILY").between([2024, 1, 1], [2024, 1, 2]);
  // @ts-expect-error a dailyRule has `intervals` with the interval addon only
  dailyRule.intervals("2024-01-01", "2024-01-08");
});

test("addons/recurrence with interval types", () => {
  const both = base.with(recurrence, interval);
  const dailyRule = both.recurrence({ frequency: "daily", duration: "PT2H" });
  const single = dailyRule.intervals("2024-01-01", "2024-01-08");

  expectTypeOf(single).toBeArray();
  expectTypeOf(dailyRule.between(single[0]!)).toEqualTypeOf<
    yugaType.Yuga<
      | "recurrence"
      | "interval"
      | "duration"
      | "diff"
      | "bounds"
      | "zoneNames"
      | "format"
      | "locales"
      | "setters"
    >[]
  >();
  // Each addon alone, in either order.
  base.with(interval, recurrence).recurrence("FREQ=DAILY").intervals("2024-01-01", "2024-01-08");
  base.with(interval).with(recurrence).recurrence("FREQ=DAILY").intervals(single[0]!);
  // @ts-expect-error the interval addon alone has no rules
  void base.with(interval).recurrence;
  // @ts-expect-error a dailyRule without the interval addon has no `intervals`
  base.with(recurrence).recurrence("FREQ=DAILY").intervals("2024-01-01", "2024-01-08");
  // @ts-expect-error nor an interval for `between`
  base.with(recurrence).recurrence("FREQ=DAILY").between(single[0]!);
});

test("addons/recurrence types, a locale takes `recurrence` only with the addon", () => {
  const withRule = base.with(recurrence);
  const plainLocales = base.with(locales);

  withRule.define({
    locales: {
      "en-recurrence-types": {
        ...withRule.en,
        name: "en-recurrence-types",
        recurrence: { every: "each {unit}", and: "&" },
      },
    },
  });
  expectTypeOf<yugaType.Locale<"recurrence">["recurrence"]>().toEqualTypeOf<
    Partial<yugaType.RecurrenceWords> | undefined
  >();
  plainLocales.define({
    locales: {
      "en-recurrence-plain": {
        ...plainLocales.en,
        name: "en-recurrence-plain",
        // @ts-expect-error -- not a field of a locale without the addon.
        recurrence: { every: "each" },
      },
    },
  });
});

test("addons/recurrence types, the rule's `duration` follows the factory", () => {
  // Text without the duration addon, a duration with it, whatever the order.
  expectTypeOf(base.with(recurrence).recurrence("FREQ=DAILY").duration()).toEqualTypeOf<
    string | null
  >();
  // NOTE: The types of the two orders are the same duration, and it goes where one of a factory
  // with fewer addons is expected (not the other way).
  type Length = yugaType.Duration<"recurrence" | "duration" | "locales" | "setters"> | null;
  const first = base.with(recurrence, duration).recurrence("FREQ=DAILY").duration();
  const second = base.with(duration, recurrence).recurrence("FREQ=DAILY").duration();

  expectTypeOf(first).toExtend<Length>();
  expectTypeOf<Length>().not.toExtend<typeof first>();
  expectTypeOf(first).toEqualTypeOf<typeof second>();
});

test("addons/recurrence types, a rule keeps its factory through every method", () => {
  const f = base.with(recurrence, inputs);
  const daily = f.recurrence("FREQ=DAILY;COUNT=3");

  expectTypeOf(daily.options.start).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
    >
  >();
  expectTypeOf(daily.options.dates[0]).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
    >
  >();
  expectTypeOf(daily.iterate().next().value).toEqualTypeOf<yugaType.Yuga<
    "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters"
  > | void>();
  expectTypeOf(daily.isValid() ? daily.with({ count: 1 }) : null).toEqualTypeOf<
    typeof daily | null
  >();
});

test("addons/recurrence types, the dates have the zone names' method it installs", () => {
  expectTypeOf(
    yuga.recurrence("FREQ=DAILY;COUNT=1").all()[0]!.offsetName
  ).returns.toEqualTypeOf<string>();
});

test("addons/recurrence types, a language pack merges over a locale by name", () => {
  const withRule = base.with(recurrence);
  const pack = fr;

  expectTypeOf(withRule.define({ locales: { fr: pack } })).toEqualTypeOf<null>();
});

// `frequency` takes the frequencies and the units a rule reads, in any case.
export const frequencies: yugaType.RecurrenceFrequencyInput[] = [
  "yearly",
  "WEEKLY",
  "Daily",
  "year",
  "Months",
  "isoWeeks",
  "w",
  "W",
  "M",
  "m",
  "d",
  "h",
  "s",
];
yuga.recurrence({ frequency: "DAYS" });
// @ts-expect-error -- a rule has no quarter.
yuga.recurrence({ frequency: "quarter" });
// @ts-expect-error -- a rule has no millisecond.
yuga.recurrence({ frequency: "millisecond" });
// NOTE: "D" reads as "d", units are case-insensitive.
yuga.recurrence({ frequency: "D" });
// @ts-expect-error -- the quarter is not a frequency.
yuga.recurrence({ frequency: "Q" });
// @ts-expect-error -- not a frequency.
yuga.recurrence({ frequency: "fortnightly" });

// `duration` takes milliseconds, ISO 8601 text, parts of the weeks to the milliseconds, or a duration.
yuga.recurrence({ frequency: "day", duration: "PT1H30M" });
yuga.recurrence({ frequency: "day", duration: "p2w" });
yuga.recurrence({ frequency: "day", duration: { days: 1, Hours: 2, ms: 5 } });
yuga.recurrence({ frequency: "day", duration: yuga.duration({ hours: 1 }) });
yuga.recurrence({ frequency: "day", duration: null });
// @ts-expect-error -- not text of a duration.
yuga.recurrence({ frequency: "day", duration: "nonsense" });
// @ts-expect-error -- not a unit of a duration.
yuga.recurrence({ frequency: "day", duration: { bogus: 1 } });
// @ts-expect-error -- years have no fixed length.
yuga.recurrence({ frequency: "day", duration: { years: 1 } });
// @ts-expect-error -- not a number of a part.
yuga.recurrence({ frequency: "day", duration: { hours: "1" } });
// @ts-expect-error -- any object is not a duration.
yuga.recurrence({ frequency: "day", duration: new Date() });

test("addons/recurrence types, the options take the factory's inputs", () => {
  const withInputs = base.with(recurrence, inputs);

  withInputs.recurrence({
    frequency: "daily",
    start: [2024, 5, 1],
    until: [2024, 5, 1],
    dates: [[2024, 5, 2]],
    exclude: [[2024, 5, 3]],
  });
  withInputs
    .recurrence({ frequency: "daily" })
    .with({ until: [2024, 5, 1], exclude: [[2024, 5, 3]] });
  expectTypeOf<
    yugaType.RecurrenceOptions<number, number, number, number, "inputs">["until"]
  >().toEqualTypeOf<yugaType.Parsable<"inputs"> | undefined>();

  // @ts-expect-error -- arrays are the inputs addon's.
  yuga.recurrence({ frequency: "daily", until: [2024, 5, 1] });
  // @ts-expect-error -- arrays are the inputs addon's.
  yuga.recurrence({ frequency: "daily", start: [2024, 5, 1] });
  // @ts-expect-error -- arrays are the inputs addon's.
  yuga.recurrence({ frequency: "daily", dates: [[2024, 5, 2]] });
  // @ts-expect-error -- arrays are the inputs addon's.
  yuga.recurrence({ frequency: "daily", exclude: [[2024, 5, 3]] });
});

test("addons/recurrence types, any rule is a rule of any factory", () => {
  const withInputs = base.with(recurrence, inputs);
  const plain: yugaType.AnyRecurrence = withInputs.recurrence({ frequency: "daily" });
  const timed: yugaType.AnyRecurrence = rule;

  expectTypeOf(plain.options).toBeObject();
  expectTypeOf(timed.count).toBeNumber();
  // @ts-expect-error -- not a rule.
  const bogus: yugaType.AnyRecurrence = { options: {} };
  void bogus;
});

declare const wanted: boolean;

export const either: Instance | null | yugaType.RecurrenceFind<Ids> = rule.next(start, true, {
  decided: wanted,
});
export const eitherBack: Instance | null | yugaType.RecurrenceFind<Ids> = rule.previous(
  start,
  true,
  { decided: wanted }
);
export const eitherRange: Instance[] | yugaType.RecurrenceFindAll<Ids> = rule.between(
  start,
  "2024-06-01",
  true,
  { decided: wanted }
);
