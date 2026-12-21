import { test } from "vitest";
import { yuga } from "yugajs";
import { duration } from "yugajs/plugin/duration";
import { recurrence } from "yugajs/plugin/recurrence";

yuga.plug(duration);
yuga.plug(recurrence);

const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");
const options: yuga.RecurrenceOptions = {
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
  except: [new Date()],
  includeStart: true,
  allDay: false,
  maximumIterations: 100,
  maximumCandidates: 1000,
  maximumOccurrences: 500,
};
const rule: yuga.Recurrence = yuga.recurrence(options, start);
const fromText: yuga.Recurrence = yuga.recurrence(
  "DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=WEEKLY"
);

export const one: (yuga.Yuga | null)[] = [rule.next(), rule.previous(start, true), rule.next(0)];
export const many: yuga.Yuga[][] = [
  rule.all(),
  rule.all(5),
  rule.between(start, "2024-06-01", true),
  [...rule],
  [...rule.iterate(start)],
];
export const facts: (boolean | number | string | null)[] = [
  rule.isValid(),
  rule.contains(start),
  rule.contains(start, "day"),
  rule.contains("2024-01-01", "isoWeek"),
  rule.count(),
  rule.toString(),
  rule.toJSON(),
  rule.humanize(),
  rule.humanize({ start: true, zone: false }),
  rule.locale(),
  yuga.isRecurrence(rule),
];
export const rules: yuga.Recurrence[] = [
  fromText.with({ count: 3 }),
  rule.tz("Asia/Tokyo"),
  rule.tz("Asia/Tokyo", true),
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
export const normalized: yuga.RecurrenceRule = rule.options;
// the duration is a number of milliseconds, ISO 8601 text or a duration, and reads as a duration (the duration plugin is plugged here)
export const lasts: (yuga.Duration | null)[] = [
  yuga.recurrence({ frequency: "day", duration: 36e5 }).duration,
  yuga.recurrence({ frequency: "day", duration: "P1D" }).duration,
  yuga.recurrence({ frequency: "day", duration: yuga.duration({ hours: 1 }) }).duration,
];
export const frequency: yuga.RecurrenceFrequency = rule.options.frequency;
export const weekStart: yuga.RecurrenceWeekday = rule.options.weekStart;
// NOTE: An unset option is `null`, and the options read back.
export const unset: [number | null, yuga.Yuga | null, readonly yuga.RecurrenceDay[] | null] = [
  rule.options.count,
  rule.options.until,
  rule.options.byDay,
];
export const readBack: yuga.Recurrence = yuga.recurrence(rule.options);
export const nulls: yuga.Recurrence = yuga.recurrence({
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
export const ranged: yuga.Recurrence[] = [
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
export const wideOptions: yuga.RecurrenceOptions = {
  frequency: "daily",
  byMonth: 13,
  byHour: wide,
};
export const day: yuga.RecurrenceDay = { weekday: "monday", nth: wide };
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
export const checkedJson: string | null = rule.isValid() ? rule.toJSON() : null;

// `conflicts()` returns whether, whether it is decided, and where.
const conflicts = rule.conflicts(rule);
export const conflict: boolean = conflicts.conflict;
export const decided: boolean = conflicts.decided;
export const conflictAt: yuga.Yuga | null = conflicts.at;
export const conflictMethod: "calculated" | "generated" = conflicts.method;
// @ts-expect-error only the two methods
export const otherMethod: "other" = conflicts.method;
// @ts-expect-error not a rule
rule.conflicts("2024-01-01");
// @ts-expect-error `at` can be null
export const conflictAtDate: yuga.Yuga = conflicts.at;

// A list gives a list of results, and the static form the pairs, with the rules themselves.
const results: yuga.RecurrenceConflict[] = rule.conflicts([rule, rule]);
export const firstConflict: boolean = results[0]!.conflict;
const pairs: yuga.RecurrencePair[] = yuga.recurrence.conflicts([rule, rule]);
export const pairA: yuga.Recurrence = pairs[0]!.a;
export const pairB: yuga.Recurrence = pairs[0]!.b;
export const pairDecided: boolean = pairs[0]!.decided;
export const pairAt: yuga.Yuga | null = pairs[0]!.at;
// @ts-expect-error a list is not a result
export const notAResult: boolean = rule.conflicts([rule]).conflict;
// @ts-expect-error not a list of rules
yuga.recurrence.conflicts("2024-01-01");
// @ts-expect-error a pair has no position
export const pairIndex: number = pairs[0]!.index;

test("plugin/recurrence types", () => {});
