import { expectTypeOf, test } from "vitest";
import { yuga as base, type yuga as yugaType } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { inputs } from "yugajs/addons/inputs";
import { interval } from "yugajs/addons/interval";
import fr from "yugajs/locale/recurrence/fr";
import { locales } from "yugajs/addons/locales";
import { recurrence } from "yugajs/addons/recurrence";
import windows from "yugajs/zones/windows";

const yuga = base.with(duration, recurrence);

// A value read, checked.
const checked = <Read>(read: Read) => <Exclude<Read, yugaType.InvalidBrand>>read;

// The rule of a factory, checked.
const valid = <Read>(read: Read) => <Exclude<Read, yugaType.InvalidBrand>>read;

type Ids =
  | "duration"
  | "recurrence"
  | "bounds"
  | "zoneNames"
  | "format"
  | "locales"
  | "setters"
  | "plain";
// NOTE: A rule with a time zone, one without is of dates or date-times.
type Rule = yugaType.Recurrence<Ids, "zoned">;
type Instance = yugaType.Yuga<Ids>;

const start = <Instance>yuga.tz("2024-01-01 09:00", "Europe/Paris");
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
const rule = <Rule>yuga.recurrence(options, start);
const fromText = <Rule>(
  yuga.recurrence("DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=WEEKLY")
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
export const rules: (Rule | yugaType.Recurrence.Invalid)[] = [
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
  // strict: RFC 5545 only, for text and for options
  yuga.recurrence({ frequency: "day" }, start, true),
];
// NOTE: Text is a rule of any kind.
export const readText: yugaType.Recurrence.Unchecked<Ids>[] = [
  yuga.recurrence("FREQ=DAILY", start),
  yuga.recurrence("FREQ=DAILY", start, true),
  yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY", undefined, false),
];
// @ts-expect-error -- `strict` is a boolean.
yuga.recurrence("FREQ=DAILY", start, "strict");
export const normalized: yugaType.RecurrenceRule<Ids> = rule.options;
// the duration is a number of milliseconds, ISO 8601 text or a duration, and reads as a duration (the duration addon is plugged here)
export const lasts: (yugaType.Duration<Ids> | null)[] = [
  checked(yuga.recurrence({ frequency: "day", duration: 36e5 })).duration(),
  checked(yuga.recurrence({ frequency: "day", duration: "P1D" })).duration(),
  checked(yuga.recurrence({ frequency: "day", duration: yuga.duration({ hours: 1 }) })).duration(),
];
export const frequency: yugaType.RecurrenceFrequency = rule.options.frequency;
export const weekStart: yugaType.RecurrenceWeekday = rule.options.weekStart;
// NOTE: An unset option is `null`, and the options read back.
export const unset: [number | null, Instance | null, readonly yugaType.RecurrenceDay[] | null] = [
  rule.options.count,
  rule.options.until,
  rule.options.byDay,
];
export const readBack = <Rule>yuga.recurrence(rule.options);
export const nulls = <Rule>yuga.recurrence({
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
export const json: string = rule.toJSON();
// @ts-expect-error the options are read-only
rule.options.count = 1;

// Literal ranges: the months 1 to 12, hours 0 to 23, minutes and seconds 0 to 59, and the weekday of
// A wide `number` passes, only a literal out of range is a type error.
const wide: number = Math.random();
const wides: number[] = [wide];
export const ranged: (Rule | yugaType.Recurrence.Invalid)[] = [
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
  checked(yuga.recurrence({ frequency: "daily" })).with({ byHour: [9, 17], byMonth: null }),
  checked(yuga.recurrence({ frequency: "daily" })).with({ byHour: wide }),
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
export const scaled = checked(
  yuga.recurrence({
    frequency: "yearly",
    calendar: "hebrew",
    skip: "forward",
    byMonth: [5, { month: 5, leap: true }],
  })
);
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
checked(yuga.recurrence({ frequency: "daily" })).with({ byHour: 24 });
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
  const read = f.recurrence({ frequency: "daily", count: 3 });
  const dailyRule = <Exclude<typeof read, yugaType.InvalidBrand>>read;
  const date = dailyRule.all()[0]!;

  expectTypeOf(date).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
    >
  >();
  expectTypeOf(dailyRule.next()).toEqualTypeOf<yugaType.Yuga<
    "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
  > | null>();
  expectTypeOf(dailyRule.between("2024-01-01", [2024, 1, 7])).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
    >[]
  >();
  expectTypeOf(date.add({ days: 1 }).startOf("day").quarter).toEqualTypeOf<number>();
  dailyRule.all().map((item) => item.set({ hour: 1 }));
  for (const item of dailyRule) item.add({ days: 1 });
  // Rules made from a dailyRule are the factory's too.
  expectTypeOf(dailyRule.tz("UTC").locale("fr")).toEqualTypeOf<typeof dailyRule>();
  expectTypeOf(dailyRule.with({ count: 1 })).toEqualTypeOf<typeof read>();
  expectTypeOf(f.recurrence({ frequency: "daily" }, [2024, 1, 1])).toEqualTypeOf<typeof read>();
  expectTypeOf(f.isRecurrence).toBeFunction();

  const plainRule = <
    yugaType.Recurrence<
      "recurrence" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain",
      "zoned"
    >
  >plain.recurrence({ frequency: "daily" });
  // @ts-expect-error a factory without the inputs addon doesn't read an array
  plain.recurrence("FREQ=DAILY", [2024, 1, 1]);
  // @ts-expect-error its dates have no `add` by object
  plainRule.all()[0]!.add({ days: 1 });
  // `set` comes with the setters addon, which recurrence installs.
  plainRule.next()!.startOf("day").set({ hour: 1 });
  // @ts-expect-error rules of the factory without the inputs addon take no array either
  plainRule.between([2024, 1, 1], [2024, 1, 2]);
  // @ts-expect-error a dailyRule has `intervals` with the interval addon only
  dailyRule.intervals("2024-01-01", "2024-01-08");
});

test("addons/recurrence with interval types", () => {
  const both = base.with(recurrence, interval);
  const read = both.recurrence({ frequency: "daily", duration: "PT2H" });
  const dailyRule = <Exclude<typeof read, yugaType.InvalidBrand>>read;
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
      | "plain"
    >[]
  >();
  // Each addon alone, in either order.
  valid(base.with(interval, recurrence).recurrence({ frequency: "daily" })).intervals(
    "2024-01-01",
    "2024-01-08"
  );
  valid(base.with(interval).with(recurrence).recurrence({ frequency: "daily" })).intervals(
    single[0]!
  );
  // @ts-expect-error the interval addon alone has no rules
  void base.with(interval).recurrence;
  // @ts-expect-error a dailyRule without the interval addon has no `intervals`
  valid(base.with(recurrence).recurrence({ frequency: "daily" })).intervals(
    "2024-01-01",
    "2024-01-08"
  );
  // @ts-expect-error nor an interval for `between`
  valid(base.with(recurrence).recurrence({ frequency: "daily" })).between(single[0]!);
});

test("addons/recurrence types, `define` takes names of zones", () => {
  const withRule = base.with(recurrence);

  expectTypeOf(withRule.define({ zones: windows })).toEqualTypeOf<null>();
  withRule.define({ zones: { "Head Office": "Europe/Paris" } });
  // @ts-expect-error a name is a zone's id
  withRule.define({ zones: { "Head Office": 2 } });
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
  expectTypeOf(
    valid(base.with(recurrence).recurrence({ frequency: "daily" })).duration()
  ).toEqualTypeOf<string | null>();
  // NOTE: The types of the two orders are the same duration, and it goes where one of a factory
  // with fewer addons is expected (not the other way).
  type Length = yugaType.Duration<
    "recurrence" | "duration" | "locales" | "setters" | "plain"
  > | null;
  const first = valid(
    base.with(recurrence, duration).recurrence({ frequency: "daily" })
  ).duration();
  const second = valid(
    base.with(duration, recurrence).recurrence({ frequency: "daily" })
  ).duration();

  expectTypeOf(first).toExtend<Length>();
  expectTypeOf<Length>().not.toExtend<typeof first>();
  expectTypeOf(first).toEqualTypeOf<typeof second>();
});

test("addons/recurrence types, a rule keeps its factory through every method", () => {
  const f = base.with(recurrence, inputs);
  const read = f.recurrence({ frequency: "daily", count: 3 });
  const daily = <Exclude<typeof read, yugaType.InvalidBrand>>read;

  expectTypeOf(daily.options.start).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
    >
  >();
  expectTypeOf(daily.options.dates[0]).toEqualTypeOf<
    yugaType.Yuga<
      "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
    >
  >();
  expectTypeOf(daily.iterate().next().value).toEqualTypeOf<yugaType.Yuga<
    "recurrence" | "inputs" | "bounds" | "zoneNames" | "format" | "locales" | "setters" | "plain"
  > | void>();
  expectTypeOf(read.isValid() ? read : null).toEqualTypeOf<typeof daily | null>();
});

test("addons/recurrence types, the dates have the zone names' method it installs", () => {
  expectTypeOf(rule.all()[0]!.offsetName).returns.toEqualTypeOf<string>();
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
  valid(withInputs.recurrence({ frequency: "daily" })).with({
    until: [2024, 5, 1],
    exclude: [[2024, 5, 3]],
  });
  expectTypeOf<
    yugaType.RecurrenceOptions<number, number, number, number, "inputs">["until"]
  >().toEqualTypeOf<yugaType.RecurrenceDate<"inputs"> | undefined>();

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
  const plain: yugaType.AnyRecurrence = <yugaType.Recurrence>(
    withInputs.recurrence({ frequency: "daily" })
  );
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

test("addons/recurrence types, yuga.recurrence may be invalid", () => {
  const made = yuga.recurrence({ frequency: "daily" });

  expectTypeOf(made).toEqualTypeOf<Rule | yugaType.Recurrence.Invalid>();
  // @ts-expect-error -- it may be invalid.
  made.next();
  // @ts-expect-error -- a valid rule has no reason.
  void rule.reason;

  if (made.isValid()) {
    expectTypeOf(made).toEqualTypeOf<Rule>();
    expectTypeOf(made.toJSON()).toBeString();
    expectTypeOf(made.timeZoneId).toBeString();
    expectTypeOf(made.localeName).toBeString();
    expectTypeOf(made.next()).toEqualTypeOf<Instance | null>();
  } else {
    expectTypeOf(made).toEqualTypeOf<yugaType.Recurrence.Invalid>();
    expectTypeOf(made.reason).toEqualTypeOf<
      | "unreadable"
      | "out-of-range"
      | "end-before-start"
      | "unknown-zone"
      | "unknown-calendar"
      | "skipped-time"
      | "repeated-time"
    >();
    // @ts-expect-error -- read only.
    made.reason = "unreadable";
    // @ts-expect-error -- an invalid rule has no members of a valid one.
    made.all();
  }

  expectTypeOf(made.or(rule)).toEqualTypeOf<Rule>();
  expectTypeOf(made.or(null)).toEqualTypeOf<Rule | null>();
  // @ts-expect-error -- the fallback is a valid rule or `null`.
  made.or(made);
});

test("addons/recurrence types, which methods of a valid rule may make an invalid one", () => {
  const zone: string = "Europe/Paris";

  type Made = Rule | yugaType.Recurrence.Invalid;

  expectTypeOf(rule.with({ count: 1 })).toEqualTypeOf<Made>();
  expectTypeOf(rule.cancel("2024-01-02")).toEqualTypeOf<Made>();
  expectTypeOf(rule.move("2024-01-02", "2024-01-03")).toEqualTypeOf<Made>();
  expectTypeOf(rule.tz(zone)).toEqualTypeOf<Made>();
  expectTypeOf(rule.tz("Asia/Tokyo")).toEqualTypeOf<Rule>();
  expectTypeOf(rule.utc()).toEqualTypeOf<Rule>();
  expectTypeOf(rule.local()).toEqualTypeOf<Rule>();
  expectTypeOf(rule.locale("fr")).toEqualTypeOf<Rule>();
});

test("addons/recurrence types, methods take valid values", () => {
  const date = yuga("2024-01-01");
  const length = yuga.duration("PT1H");

  // @ts-expect-error -- unchecked.
  rule.next(date);
  // @ts-expect-error -- unchecked.
  rule.between(date, "2024-02-01");
  // @ts-expect-error -- unchecked.
  rule.contains(date);
  // @ts-expect-error -- unchecked.
  rule.cancel(date);
  // @ts-expect-error -- unchecked.
  yuga.recurrence({ frequency: "daily", start: date });
  // @ts-expect-error -- unchecked.
  yuga.recurrence({ frequency: "daily", duration: length });
});

test("addons/recurrence types, the types of a factory", () => {
  type Kinds = yugaType.Of<typeof yuga>;

  // NOTE: Without a kind it is a rule of any.
  expectTypeOf<Kinds["Recurrence"]>().toEqualTypeOf<yugaType.Recurrence<Ids>>();
  expectTypeOf<yugaType.Of<typeof base>["Recurrence"]>().toBeNever();
});

test("addons/recurrence types, the kind of a rule narrows it", () => {
  const f = base.with(recurrence);
  const date = f.plainDate("2024-05-10");
  const clock = f.plainDateTime("2024-05-10T09:00");

  expectTypeOf(
    f.recurrence({ frequency: "daily", start: date }).or(null)!.kind
  ).toEqualTypeOf<"date">();
  expectTypeOf(
    f.recurrence({ frequency: "daily", start: clock }).or(null)!.kind
  ).toEqualTypeOf<"date-time">();
  expectTypeOf(
    f.recurrence({ frequency: "daily", allDay: true }).or(null)!.kind
  ).toEqualTypeOf<"date">();
  expectTypeOf(f.recurrence({ frequency: "daily" }).or(null)!.kind).toEqualTypeOf<"zoned">();

  // NOTE: Text may be any of the three.
  const read = f.recurrence("FREQ=DAILY").or(null)!;

  expectTypeOf(read.kind).toEqualTypeOf<yugaType.RecurrenceKind>();

  if (read.kind === "date") {
    expectTypeOf(read.next()!.day).toBeNumber();
    // @ts-expect-error -- a date has no time.
    void read.next()!.hour;
    // @ts-expect-error -- and no intervals.
    void read.intervals;
  } else if (read.kind === "date-time") {
    expectTypeOf(read.next()!.hour).toBeNumber();
    // @ts-expect-error -- nor a zone.
    void read.next()!.offsetName;
  } else {
    expectTypeOf(read.next()!.offsetName).toBeFunction();
  }
});

test("exclude takes intervals only with the interval addon", () => {
  const without = base.with(recurrence);
  const intervals = base.with(recurrence, interval);
  const holiday = intervals.interval("2027-05-01", "2027-05-06");

  intervals.recurrence({ frequency: "daily", exclude: ["2027-05-10", holiday] });
  // @ts-expect-error: no interval without its addon.
  without.recurrence({ frequency: "daily", exclude: [holiday] });
  expectTypeOf(intervals.recurrence("FREQ=DAILY")).toExtend<object | null>();

  const daily = without.recurrence({ frequency: "daily" });

  // NOTE: A skipped day is given back as its date, in text.
  if (daily.isValid()) {
    expectTypeOf<string>().toExtend<(typeof daily.options.exclude)[number]>();
    without.recurrence(daily.options);
  }
});
