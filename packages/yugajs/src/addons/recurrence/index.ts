// cspell:ignore VALARM
import { leapDay, zoneOf } from "../../internal.js";
import { wallOf as wallFields } from "../../internal.js";
import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { setters } from "yugajs/addons/setters";
import { plain as plainDates } from "yugajs/addons/plain";
import { zoneNames } from "yugajs/addons/zone-names";
import { format } from "yugajs/addons/format";
import { type Calendar, calendarOf } from "./calendar.js";
import { getRuleIntervals } from "../../shared/rule-intervals.js";
import { getRuleObserve } from "../../shared/rule-observe.js";
import { dateOf, dayNumber, mod } from "./days.js";
import { pad } from "../../text.js";
import { weekdayOf } from "../../shared/weekday.js";
import { takePacks } from "../../shared/packs.js";
import { humanize, weekdayNames as weekdays } from "./humanize.js";
import type { Calc, Compiled, Engine, Profile, Progressions, Shape } from "./types.js";

const {
  abs: mathAbs,
  ceil: mathCeil,
  floor: mathFloor,
  max: mathMax,
  min: mathMin,
  round: mathRound,
} = Math;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The `zones` of `yuga.define`.
     */
    export interface Definitions<
      Ids extends string = never,
      // oxlint-disable-next-line no-unused-vars
      W extends number = number,
      // oxlint-disable-next-line no-unused-vars
      Y extends number = number,
    > {
      /**
       * Other names of time zones for the `TZID`s of calendar files, each with its IANA name (or
       * offset), for every factory that has `recurrence`. Names are read case-insensitively, the
       * last definition of one wins, and a name that `Temporal` knows as a zone keeps that zone.
       * Call it on a factory with the addon, after `with(recurrence)`. `yugajs/zones/windows` has
       * the Windows names Outlook and Exchange write. A rule keeps the IANA name, so `toString`
       * writes that. `yugajs/addons/recurrence`.
       *
       * @example
       *   import windows from "yugajs/zones/windows";
       *
       *   yuga.define({ zones: windows });
       *   yuga.define({ zones: { "Head office": "Europe/Paris" } });
       */
      zones?: Readonly<Record<string, string>> | undefined;
    }

    /**
     * The options of a rule's `humanize`.
     */
    /**
     * What a rule repeats: moments in a time zone, dates, or clock times without a time zone.
     */
    export type RecurrenceKind = "zoned" | "date" | "date-time";

    export interface RecurrenceValues<Ids extends string = never> {
      zoned: yugaType.Yuga<Ids>;
      date: yugaType.PlainDate<Ids>;
      "date-time": yugaType.PlainDateTime<Ids>;
    }

    /**
     * What every method of a rule takes for a date, whatever its kind: a rule without a time zone
     * reads the clock it shows, one with a zone reads a plain value in that zone. A moment (a
     * `Temporal.Instant`, a `Date`, a number, text with a `Z`) has no clock of its own: a rule
     * without a time zone reads the one `yuga()` shows, in the default time zone or the system's.
     */
    export type RecurrenceDate<Ids extends string = never> =
      | yugaType.Parsable<Ids>
      | yugaType.PlainDate
      | yugaType.PlainDate<Ids>
      | yugaType.PlainDate.Invalid
      | yugaType.PlainDateTime
      | yugaType.PlainDateTime<Ids>
      | yugaType.PlainDateTime.Invalid
      | Temporal.PlainDate
      | Temporal.PlainDateTime;

    /**
     * What `exclude` takes besides a date, added by other addons: the `interval` addon's intervals.
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the addons' members use it.
    export interface RecurrenceExclusions<Ids extends string = never> {}

    export type RecurrenceExclusion<Ids extends string = never> =
      RecurrenceExclusions<Ids>[keyof RecurrenceExclusions<Ids>];

    export interface RecurrenceHumanizeOptions {
      /**
       * Add the date of the start (`"starting from January 6, 2025"`), `false` by default.
       */
      start?: boolean | undefined;
      /**
       * Add the time zone's abbreviation after the times (`"at 9:30 AM EST"`), `true` by default.
       */
      zone?: boolean | undefined;
    }

    /**
     * How often a rule repeats, RFC 5545's `FREQ` in lowercase.
     */
    export type RecurrenceFrequency =
      | "yearly"
      | "monthly"
      | "weekly"
      | "daily"
      | "hourly"
      | "minutely"
      | "secondly";

    /**
     * A frequency as a rule reads it: `RecurrenceFrequency` in any case (`"weekly"`, `"WEEKLY"`,
     * `"Weekly"`).
     */
    export type RecurrenceFrequencyWord =
      | RecurrenceFrequency
      | Capitalize<RecurrenceFrequency>
      | Uppercase<RecurrenceFrequency>;

    /**
     * The units of a rule's frequency, any spelling a rule reads: the year, month, week
     * (`"isoWeek"` too), day, hour, minute and second (`"month"`, `"Months"`, `"HOUR"`, `"w"`,
     * `"M"`). The millisecond and the quarter have no frequency in RFC 5545, and the removed
     * `"date"` is not a unit: a rule with them is invalid.
     */
    export type RecurrenceFrequencyUnit =
      | "y"
      | "Y"
      | "M"
      | "d"
      | "D"
      | "h"
      | "H"
      | "m"
      | "s"
      | "S"
      | yuga.Unit.Week
      | RecurrenceUnitName<"year" | "month" | "day" | "hour" | "minute" | "second">;

    /**
     * What a rule's `frequency` takes: a frequency (`"weekly"`) or a unit (`"week"`), any case.
     */
    export type RecurrenceFrequencyInput = RecurrenceFrequencyWord | RecurrenceFrequencyUnit;

    /**
     * The spellings of unit names: `"day"`, `"days"`, `"Day"`, `"Days"`, `"DAY"`, `"DAYS"`.
     */
    export type RecurrenceUnitName<Name extends string> =
      | Name
      | `${Name}s`
      | Capitalize<Name | `${Name}s`>
      | Uppercase<Name | `${Name}s`>;

    /**
     * A duration as an ISO 8601 string, RFC 5545's `dur-value` without years and months
     * (`"PT1H30M"`, `"P1DT2H"`, `"P2W"`), any case, with an optional `+`.
     */
    export type RecurrenceIsoDuration = `${"+" | ""}${"P" | "p"}${string}`;

    /**
     * A duration as an object of parts by unit (`{ days: 1, hours: 2 }`): the week, day, hour,
     * minute, second and millisecond, any spelling a rule reads, the same as `DurationObject` of
     * the duration addon without the years and months (a rule with them is invalid).
     */
    export type RecurrenceDurationParts = {
      readonly [
        K in
          | "w"
          | "W"
          | "d"
          | "D"
          | "h"
          | "H"
          | "m"
          | "s"
          | "S"
          | "ms"
          | yuga.Unit.Week
          | RecurrenceUnitName<"day" | "hour" | "minute" | "second" | "millisecond">
      ]?: number | undefined;
    };

    /**
     * What a rule's `duration` takes: milliseconds, an ISO 8601 string, an object of parts, or a
     * duration of the factory (with the duration addon).
     */
    export type RecurrenceDurationInput<Ids extends string = never> =
      | number
      | RecurrenceIsoDuration
      | RecurrenceDurationParts
      | RecurrenceDurationLike<Ids>;

    /**
     * A duration object as a rule reads it, with the duration addon: what has `asMilliseconds()`
     * (the duration of the factory, and any other). Not the factory's `Duration<Ids>`, which would
     * make the options (a parameter) invariant in the addons.
     */
    export type RecurrenceDurationLike<Ids extends string> = "duration" extends Ids
      ? { asMilliseconds(): number }
      : never;

    /**
     * A day of the week, written out in lowercase.
     */
    export type RecurrenceWeekday =
      | "monday"
      | "tuesday"
      | "wednesday"
      | "thursday"
      | "friday"
      | "saturday"
      | "sunday";

    /**
     * A month of `byMonth`, 1 (January) to 12 (a calendar can have a 13th).
     */
    export type RecurrenceMonth = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

    /**
     * A leap month of `byMonth` in the `calendar` (RFC 7529's `"5L"`): the month `month` that
     * follows the regular month of that number (the Hebrew Adar I is `{ month: 5, leap: true }`,
     * after Shevat). A plain number is the regular month only: `5` never matches the leap month.
     */
    export interface RecurrenceLeapMonth {
      month: number;
      /**
       * `true` for the leap month, `false` (or unset) is the regular month, the same as the plain
       * number.
       */
      leap?: boolean | undefined;
    }

    /**
     * What RFC 7529's `SKIP` does with a date the calendar doesn't have (the 30th of a 29-day
     * month, a leap month in a year without one): `"omit"` leaves it out, `"backward"` moves it to
     * the previous valid month or day, `"forward"` to the next.
     */
    export type RecurrenceSkip = "omit" | "backward" | "forward";

    /**
     * An hour of `byHour`, 0 to 23.
     */
    export type RecurrenceHour =
      | 0
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7
      | 8
      | 9
      | 10
      | 11
      | 12
      | 13
      | 14
      | 15
      | 16
      | 17
      | 18
      | 19
      | 20
      | 21
      | 22
      | 23;

    /**
     * A minute of `byMinute` or a second of `bySecond`, 0 to 59 (sixty values).
     */
    export type RecurrenceSixty =
      | 0
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7
      | 8
      | 9
      | 10
      | 11
      | 12
      | 13
      | 14
      | 15
      | 16
      | 17
      | 18
      | 19
      | 20
      | 21
      | 22
      | 23
      | 24
      | 25
      | 26
      | 27
      | 28
      | 29
      | 30
      | 31
      | 32
      | 33
      | 34
      | 35
      | 36
      | 37
      | 38
      | 39
      | 40
      | 41
      | 42
      | 43
      | 44
      | 45
      | 46
      | 47
      | 48
      | 49
      | 50
      | 51
      | 52
      | 53
      | 54
      | 55
      | 56
      | 57
      | 58
      | 59;

    /**
     * A number that has to be in a range when it is a literal: any `number` (a variable, a computed
     * value) when `N` is `number`, otherwise `N` when it is in `Range` and `Range` when it isn't,
     * so that a literal out of range is a type error. This is what the type parameters of
     * `RecurrenceOptions` are checked with.
     */
    export type RecurrenceRanged<N extends number, Range extends number> =
      number extends yugaType.Unbranded<N> ? number : N extends Range ? N : Range;

    /**
     * A day of `byDay`: a weekday (`"monday"`), or the nth one of the month or year (`{ weekday:
     * "monday", nth: 1 }` is the first Monday, `{ weekday: "friday", nth: -1 }` the last Friday).
     * In an object, `weekday` is the weekday and `nth` the nth one.
     */
    export type RecurrenceDay =
      | RecurrenceWeekday
      | { weekday: RecurrenceWeekday; nth?: number | undefined };

    /**
     * A day of `byDay` as a rule reads it: a weekday, or the nth one.
     */
    export type RecurrenceNormalDay =
      | RecurrenceWeekday
      | { weekday: RecurrenceWeekday; nth: number };

    /**
     * An occurrence of a rule that happens differently, a changed event of iCalendar (RFC 5545's
     * `RECURRENCE-ID`): at another time, or with another length. An entry with neither `start` nor
     * `duration`, or with those the occurrence has, changes nothing.
     */
    export interface RecurrenceOverride<Ids extends string = never> {
      /**
       * The start the occurrence has in the rule as written: from its pattern, from `dates`, or the
       * one `includeStart` adds. It is read as `dates` are. A date that isn't an occurrence, or the
       * same one twice, makes an invalid rule. It can be in `exclude` too: an override that changes
       * something wins, one that changes nothing leaves it excluded.
       */
      date: RecurrenceDate<Ids>;
      /**
       * The start the occurrence has instead, read as `dates` are.
       */
      start?: RecurrenceDate<Ids> | undefined;
      /**
       * The length of the occurrence, the rule's `duration` by default.
       */
      duration?: RecurrenceDurationInput<Ids> | null | undefined;
    }

    /**
     * An override as a rule reads it: `start` is the `date` for one that doesn't move, `duration`
     * is `null` for one with the rule's length. A moved one stays moved where a change of time zone
     * makes its `start` the moment of its `date`.
     */
    export interface RecurrenceRuleOverride<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > {
      readonly date: RecurrenceValues<Ids>[K];
      readonly start: RecurrenceValues<Ids>[K];
      readonly duration: RecurrenceIsoDuration | null;
    }

    /**
     * The options of a recurrence rule, RFC 5545's `RRULE` parts and its `DTSTART`, `RDATE` and
     * `EXDATE`. A list of numbers can be a single number.
     *
     * The type parameters are the types of `byMonth`, `byHour`, `byMinute` and `bySecond`
     * (together, both are 0 to 59). They are `number` (any number) by default,
     * `yuga.recurrence(options)` infers them from a literal, so that one out of range (`byHour:
     * 24`) is a type error. A wide `number` (a variable) is fine, and an invalid value is an
     * invalid rule at runtime.
     *
     * The dates of a rule are in whole seconds, as RFC 5545's: the milliseconds, microseconds and
     * nanoseconds of `start`, `until`, `dates`, `exclude` and a moved or cancelled occurrence are
     * dropped. A date a query takes (`contains`, `between`, `next`) is compared as it is.
     */
    export interface RecurrenceOptions<
      M extends number = number,
      H extends number = number,
      I extends number = number,
      S extends number = number,
      Ids extends string = never,
    > {
      /**
       * How often the rule repeats: a frequency (`"weekly"`, `"WEEKLY"`) or a unit (`"week"`,
       * `"w"`, units ignore case: `"D"` is `"d"`), see `RecurrenceFrequencyInput`. Others
       * (`"quarter"`, `"millisecond"`) make an invalid rule.
       */
      frequency: RecurrenceFrequencyInput;
      /**
       * The first occurrence, if it matches the rule (see `includeStart`). It sets the time zone
       * and the locale of the occurrences, and the parts the rule leaves out (the time, the day of
       * the month of a monthly rule…). Read to the second, now by default.
       */
      start?: RecurrenceDate<Ids> | undefined;
      /**
       * Every how many periods (`2` with `"weekly"` is every other week), 1 by default.
       */
      interval?: number | undefined;
      /**
       * How many occurrences the rule has, RFC 5545's `COUNT` (`null` is none, the same as unset).
       */
      count?: number | null | undefined;
      /**
       * The last moment an occurrence can be at (inclusive), RFC 5545's `UNTIL` (`null` is none,
       * the same as unset). A date without a time (`"2027-03-16"`, a `plainDate`) includes that
       * whole day of a rule with a time. A string without an offset (or any wall-clock value) is
       * read in the start's time zone, not the system's; an instance, `Date`, number or string with
       * an offset keeps its moment.
       */
      until?: RecurrenceDate<Ids> | undefined;
      /**
       * The months (1 to 12, 13 in a calendar that has it, a leap month is an object).
       */
      byMonth?:
        | RecurrenceRanged<M, RecurrenceMonth>
        | readonly RecurrenceRanged<M, RecurrenceMonth>[]
        | RecurrenceLeapMonth
        | readonly (RecurrenceMonth | 13 | RecurrenceLeapMonth)[]
        | null
        | undefined;
      /**
       * The calendar the months, days and years of the `by` parts are in, RFC 7529's `RSCALE`: a
       * chronology id of `yugajs/addons/chronology` (or `custom-chronology`), case-insensitive,
       * with the CLDR aliases (`"islamicc"` is `"islamic-civil"`, `"gregorian"` is `"gregory"`).
       * Without the addon, or for an unknown calendar, the rule is invalid (`"gregorian"` always
       * works). The start, `until` and every occurrence stay Gregorian instants; only the expansion
       * of `byMonth`, `byMonthDay`, `byYearDay` and the nth weekday of `byDay` is in the calendar
       * (read in the rule's time zone). `byWeekNumber` is invalid in another calendar. A leap month
       * in `byMonth` needs it, and months are numbered by month code (a number or leap month the
       * calendar never has is invalid).
       */
      calendar?: string | null | undefined;
      /**
       * What to do with a date the `calendar` doesn't have (see `RecurrenceSkip`), `"omit"` by
       * default. Without `calendar` it is ignored, and invalid in a strict rule.
       */
      skip?: RecurrenceSkip | null | undefined;
      /**
       * The weeks of the year (1 to 53, -1 is the last one), weeks starting on `weekStart` whose
       * first week has at least 4 days of the year (ISO weeks with `"monday"`).
       */
      byWeekNumber?: number | readonly number[] | null | undefined;
      /**
       * The days of the year (1 to 366, -1 is the last one).
       */
      byYearDay?: number | readonly number[] | null | undefined;
      /**
       * The days of the month (1 to 31, -1 is the last one).
       */
      byMonthDay?: number | readonly number[] | null | undefined;
      /**
       * The days of the week (`["monday", { weekday: "friday", nth: -1 }]`). The nth weekday is of
       * the month in a monthly rule (and in a yearly one with `byMonth`), of the year in a yearly
       * one, faster rules ignore the n.
       */
      byDay?: RecurrenceDay | readonly RecurrenceDay[] | null | undefined;
      /**
       * The hours (0 to 23).
       */
      byHour?:
        | RecurrenceRanged<H, RecurrenceHour>
        | readonly RecurrenceRanged<H, RecurrenceHour>[]
        | null
        | undefined;
      /**
       * The minutes (0 to 59).
       */
      byMinute?:
        | RecurrenceRanged<I, RecurrenceSixty>
        | readonly RecurrenceRanged<I, RecurrenceSixty>[]
        | null
        | undefined;
      /**
       * The seconds (0 to 59).
       */
      bySecond?:
        | RecurrenceRanged<S, RecurrenceSixty>
        | readonly RecurrenceRanged<S, RecurrenceSixty>[]
        | null
        | undefined;
      /**
       * The occurrences to keep within each period, once the other parts are applied (1 is the
       * first, -1 the last).
       */
      byPosition?: number | readonly number[] | null | undefined;
      /**
       * The first day of the week, `"monday"` by default (RFC 5545's, not the locale's).
       */
      weekStart?: RecurrenceWeekday | undefined;
      /**
       * Dates added to the rule's, RFC 5545's `RDATE`. A string without an offset (or any
       * wall-clock value) is read in the start's time zone, not the system's; an instance, `Date`,
       * number or string with an offset keeps its moment.
       */
      dates?: readonly RecurrenceDate<Ids>[] | undefined;
      /**
       * Dates removed from the rule's, RFC 5545's `EXDATE`. Read like `dates`: a string without an
       * offset is in the start's time zone. A date with a time removes the occurrence at that
       * moment. A date without one (`"2027-03-16"`, a `plainDate`) removes every occurrence that
       * starts on that day. With the `interval` addon an interval removes every occurrence that
       * starts in it, its end excluded; an invalid one makes the rule invalid. The ISO 8601 text of
       * an interval (`"start/end"`, as `rule.options` and its JSON hold one) does the same, without
       * the addon too. A day the zone skipped removes nothing. In development a time that is no
       * occurrence, on a day that has one, logs a warning.
       */
      exclude?: readonly (RecurrenceDate<Ids> | RecurrenceExclusion<Ids>)[] | undefined;
      /**
       * The occurrences that happen differently: at another time, or with another length (see
       * `RecurrenceOverride`). All of them apply at once to the rule as written, so their order
       * doesn't matter, chains and swaps work. An overridden occurrence still counts toward
       * `count`, and `start` isn't limited by `count` or `until`. An occurrence moved onto the
       * start of another makes one of the two, with the override's length (of two overrides with
       * one start, a moved one wins, then the later `date`).
       */
      overrides?: readonly RecurrenceOverride<Ids>[] | undefined;
      /**
       * The start is an occurrence even when it doesn't match the rule (it counts toward `count`),
       * rrule-temporal's `includeDtstart`. RFC 5545 has no part for it: `toString` writes it as the
       * experimental line `X-YUGA-INCLUDE-START:TRUE` (nothing when `false`): `yuga.recurrence`
       * reads it back, and other readers skip it.
       */
      includeStart?: boolean | undefined;
      /**
       * The rule is of dates (RFC 5545's `VALUE=DATE`): its occurrences are `plainDate` values, the
       * date each given date shows in its own time zone, which is then dropped. A `plainDate` start
       * makes such a rule without it, and set when the text has `VALUE=DATE`. A date rule has no
       * times: `byHour`, `byMinute` and `bySecond` are ignored (RFC 5545 3.3.10), and with
       * `hourly`, `minutely` or `secondly` the rule is invalid.
       *
       * NOTE: `DTSTART;VALUE=DATE;TZID=…` (and the `X-YUGA-TZID` line older text of yuga has) is
       * read leniently and the zone left out, strictly a `TZID` there is invalid.
       */
      allDay?: boolean | undefined;
      /**
       * How many periods in a row a query scans without an occurrence before it stops: 200,000 by
       * default on the Gregorian calendar, where it is a guard (a rule's pattern repeats every 400
       * years and a search ends at the end of that), and 10,000 in another calendar
       * (`RSCALE=CHINESE`…, rrule-temporal's `maxIterations`), at most 200,000. A rule whose next
       * occurrence is further away than that (in periods) reads as if it had no more, `next()` is
       * `null` and iteration ends, `{ decided: true }` says `false`. Raise it for a sparse rule in
       * a calendar.
       */
      maximumIterations?: number | undefined;
      /**
       * How many days and times in a row a query evaluates without an occurrence before it stops:
       * 2,000,000 by default on the Gregorian calendar and 1,000,000 in another calendar
       * (rrule-temporal's `maxCandidateEvaluations`), at most 2,000,000. Like `maximumIterations`,
       * a search it stops is `decided: false`.
       */
      maximumCandidates?: number | undefined;
      /**
       * How many occurrences `all()` and `count()` list at most, 100,000 by default: they stop
       * there, rather than running out of memory (`FREQ=SECONDLY;COUNT=999999999` counts 100,000).
       * `all()` of a rule without an end is its first `maximumOccurrences`.
       */
      maximumOccurrences?: number | undefined;
      /**
       * How long each occurrence lasts (`null` is none, the same as unset): milliseconds, an ISO
       * 8601 string (`"PT1H30M"`, `"P1DT2H"`, `"P2W"`) or a duration (`yuga.duration()` of the
       * duration addon, read by its weeks, days, hours, minutes, seconds and milliseconds). RFC
       * 5545's `DURATION`, which `toString` writes as a line of its own, and `rule.duration()`
       * reads as its normal ISO 8601 string.
       *
       * Days and weeks are nominal, as in RFC 5545: a day is a calendar day (the end of an
       * occurrence is its start plus the days, then the time, so a day across a DST change is 23 or
       * 25 hours), the rest is exact time. A duration built from milliseconds or a unit of fixed
       * length (`yuga.duration(36, "h")` is `PT36H`) is exact time, one of days or weeks
       * (`yuga.duration(31, "d")` is `P31D`), parts or ISO text keeps its days. Parts can also be a
       * plain object (`{ days: 1, hours: 2 }`, with or without the duration addon).
       *
       * RFC 5545 has whole seconds and whole days only, so these make an invalid rule: a fraction
       * of a second (`"PT1.5S"`, `1500.5`) or of a day (`{ days: 1.5 }`), years and months (no
       * fixed length, also as a unit), parts of opposite signs (`{ days: 2, hours: -1 }`, no
       * borrowing between days and time), a negative or invalid duration, any other object (a date,
       * an instance) and one longer than the dates' range (8.64e15 milliseconds). With the interval
       * addon, `intervals()` of a rule with a time zone reads the occurrences as `Interval`s of
       * this duration.
       */
      duration?: RecurrenceDurationInput<Ids> | null | undefined;
    }

    /**
     * The normalized options of a rule: lists sorted and without duplicates (`byDay` as weekdays
     * and `{ weekday, nth }` objects), every date an instance in the rule's time zone and locale,
     * `null` for an option that is unset.
     */
    export interface RecurrenceRule<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > {
      readonly frequency: RecurrenceFrequency;
      readonly start: RecurrenceValues<Ids>[K];
      readonly interval: number;
      readonly count: number | null;
      readonly until: RecurrenceValues<Ids>[K] | null;
      readonly byMonth: readonly (RecurrenceMonth | 13 | RecurrenceLeapMonth)[] | null;
      /**
       * The calendar of the rule (`"hebrew"`, `"gregory"`…), `null` for the default.
       */
      readonly calendar: string | null;
      readonly skip: RecurrenceSkip;
      readonly byWeekNumber: readonly number[] | null;
      readonly byYearDay: readonly number[] | null;
      readonly byMonthDay: readonly number[] | null;
      readonly byDay: readonly RecurrenceNormalDay[] | null;
      readonly byHour: readonly number[] | null;
      readonly byMinute: readonly number[] | null;
      readonly bySecond: readonly number[] | null;
      readonly byPosition: readonly number[] | null;
      readonly weekStart: RecurrenceWeekday;
      readonly dates: readonly RecurrenceValues<Ids>[K][];
      /**
       * The excluded dates. A day of a rule with a time is its date (`"2027-03-16"`), an interval
       * the object given or its `"start/end"` text (after `tz`, a day of the old zone is one).
       */
      readonly exclude: readonly (RecurrenceValues<Ids>[K] | RecurrenceExclusion<Ids> | string)[];
      readonly overrides: readonly RecurrenceRuleOverride<Ids, K>[];
      readonly includeStart: boolean;
      readonly allDay: boolean;
      readonly maximumIterations: number;
      readonly maximumCandidates: number;
      readonly maximumOccurrences: number;
      readonly duration: RecurrenceIsoDuration | null;
    }

    /**
     * The type of a rule's `duration`: a duration of the factory with the duration addon (it
     * registers it as the `Duration` of its entry), the text of the rule's `DURATION` without it.
     */
    export type RuleDuration<Ids extends string> = "duration" extends Ids
      ? RuleDurationValue<Ids>
      : string;

    /**
     * The duration of the factory when it has the duration addon, `never` otherwise.
     */
    export type RuleDurationValue<Ids extends string> = "duration" extends Ids
      ? "duration" extends keyof yuga.AddonKinds<Ids>
        ? yuga.AddonKinds<Ids>["duration"] extends { Value: infer Value }
          ? Value
          : never
        : never
      : never;

    /**
     * The result of `next` and `previous` with `{ decided: true }`: an occurrence and whether the
     * search is final.
     */
    export interface RecurrenceFind<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > {
      /**
       * The occurrence, `null` when there is none, for an invalid date, or when the search stopped
       * at a cap before it found one (`decided` is then `false`).
       */
      date: RecurrenceValues<Ids>[K] | null;
      /**
       * Whether the search reached an answer: `false` when it stopped at a safety cap
       * (`maximumIterations`, `maximumCandidates` or `maximumOccurrences`), `date` is then `null`,
       * or an occurrence that may not be the nearest, and the rule may have one further on. `true`
       * when the answer is final, a rule that has ended, or an invalid date, included.
       */
      decided: boolean;
    }

    /**
     * The result of `between` with `{ decided: true }`: the occurrences in a range and whether the
     * list is complete.
     */
    export interface RecurrenceFindAll<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    > {
      /**
       * The occurrences, in order, `maximumOccurrences` at most.
       */
      dates: RecurrenceValues<Ids>[K][];
      /**
       * Whether the search reached an answer: `false` when it stopped at a safety cap
       * (`maximumIterations`, `maximumCandidates` or `maximumOccurrences`), the list may then be
       * missing occurrences of the range. `true` when the list is final, an empty one for an
       * invalid date included.
       */
      decided: boolean;
    }

    /**
     * A recurrence rule (RFC 5545's `RRULE`, `RDATE` and `EXDATE`), immutable. Its occurrences are
     * instances in the time zone and locale of its start, in order and without duplicates.
     *
     * - The rule expands in wall-clock time (the same as rrule.js), at every frequency: a weekly
     *   09:00 rule stays at 09:00 across DST, and an "every 30 minutes" rule has the hour a time
     *   zone repeats once (at a fall back).
     * - Dates that don't exist are left out and don't count toward `count`: the 31st of a shorter
     *   month, February 29 in other years. A time the time zone skips moves forward by the length
     *   of the gap (RFC 5545 3.3.5, the same as `yuga.tz`): 02:30 on a spring forward is 03:30, an
     *   occurrence there once if the rule has 03:30 too. A time it repeats is the earlier one.
     * - The years are 0 to 9999, the ones RFC 5545 writes: a start or `until` past them is an invalid
     *   rule, and a rule ends in 9999.
     * - A start at the later of a time the time zone repeats keeps its offset, but `toString`'s
     *   `DTSTART;TZID=…` has no offset: read back, it is the earlier one.
     * - A rule no day matches (`BYMONTHDAY=31;BYMONTH=2`) has no occurrences, its queries end at
     *   once. On the Gregorian calendar (no `RSCALE`, or `GREGORIAN`) a rule's pattern repeats
     *   every 400 years (146,097 days, whole weeks), so a search skips the periods that can't match
     *   (the time of an hourly or faster rule is solved, not stepped, together with the days its
     *   date parts select) and ends when a whole cycle of periods has no occurrence:
     *   `FREQ=DAILY;INTERVAL=7;BYDAY=TU` from a Monday has none, and the answer of `next`,
     *   `previous` and `between` is final (`{ decided: true }` says `true`). A `COUNT` is counted
     *   in whole cycles, so a search past `maximumOccurrences` of it is final too, for a rule that
     *   is calculated (not an hourly or faster rule with `BYSETPOS`, a day part or an hour set,
     *   which is generated up to 200,000 occurrences). The caps (`maximumIterations`,
     *   `maximumCandidates`, `maximumOccurrences`) stop a query rather than hang or run out of
     *   memory: `maximumIterations` and `maximumCandidates` default to 200,000 periods and
     *   2,000,000 days and times on the Gregorian calendar (the work of a few cycles, which a rule
     *   with a long one, a time of day and a rare date together, can reach) and to 10,000 and
     *   1,000,000 in another calendar (`RSCALE=CHINESE`, `HEBREW`…, which don't repeat in a usable
     *   span), where a rule whose next occurrence is further away reads as finished (raise them for
     *   a sparse one). A cap that is set is used as it is on any calendar, at most the default of
     *   the Gregorian one, and a search it stops reads `decided: false`. `maximumOccurrences` cuts
     *   a list. The same query on the same rule always ends at the same place.
     * - Text or options it can't read make an invalid rule (`isValid()` is `false`, `toString()` is
     *   `"Invalid Recurrence"`), the same as an invalid date: it has no occurrences, and a rule
     *   from it (`with`, `tz`, `locale`) is invalid too. Nothing throws for text or options it
     *   can't read. Rules need `Temporal`, native or a polyfill, as core does.
     */
    export type RecurrenceZoned<K extends RecurrenceKind> = K extends "date" ? "date" : "zoned";

    export interface RecurrenceMembers<
      Ids extends string = never,
      K extends RecurrenceKind = "zoned",
    >
      extends Iterable<RecurrenceValues<Ids>[K]>, yugaType.Checkable<yuga.Recurrence> {
      /**
       * What the rule repeats, narrows the dates it gives.
       */
      readonly kind: K;
      /**
       * The normalized options, `with` takes them. An invalid rule's are the options as given (as
       * read from text, none when it can't be read).
       */
      readonly options: RecurrenceRule<Ids, K>;

      /**
       * How long each occurrence lasts (`options.duration`, whole milliseconds), a method like the
       * interval's `duration()`: the rule's `options.duration` is the part, this is the value read
       * from it:
       *
       * - With the duration addon installed (whichever is installed first, it is checked when this is
       *   read), a duration, `yuga.duration("P1DT2H")`, whose days stay days: `"P1D"` is 1 day, not
       *   24 hours. A week count reads as days (`"P2W"` is `"P14D"`, the duration's own text);
       * - Without it, the ISO 8601 text in its normal form (`"P1D"`, `"P2W"`, `"PT1H30M"`,
       *   `"P1DT2H"`);
       * - `null` when unset, and for an invalid rule.
       *
       * Typed as a duration when the duration addon's types are loaded, as text otherwise.
       */
      duration(): RuleDuration<Ids> | null;

      /**
       * How long the occurrence that starts at `date` lasts: its override's `duration`, or else the
       * rule's (as `duration()` reads it). `null` when there is no occurrence there, and when it
       * has no length. The date is read as `cancel` reads it.
       */
      duration(date: RecurrenceDate<Ids> | undefined): RuleDuration<Ids> | null;

      /**
       * Whether the rule could be read. Only a value that may be invalid needs the check.
       */
      isValid(): this is Recurrence<Ids, K>;

      /**
       * The first occurrence after a date (now by default). `null` means there is none, or the date
       * is invalid. A date without an offset (a string, another wall clock) is read in the rule's
       * time zone, the start's, here and in every query. An instance, `Date`, number or string with
       * an offset is its moment. `maximumOccurrences` doesn't stop the search. On the Gregorian
       * calendar the answer is always final: a rule that has none ends the search once its cycle of
       * 400 years is read. Only a rule in another calendar (`RSCALE`), a search that would take
       * over the default caps of 200,000 periods or 2,000,000 days or times, or one stopped by a
       * `maximumIterations` or `maximumCandidates` that is set, stops at a safety cap: with `{
       * decided: true }` the result says so.
       *
       * @param inclusive - An occurrence at the date itself counts.
       * @param options - `{ decided: true }` gives `{ date, decided }`, `decided` being `false`
       *   when a `null` date is a search that stopped at a safety cap (a rule that is still live
       *   reads as finished: see `maximumIterations` and `maximumCandidates`, which a search of a
       *   Gregorian rule reaches only when they are set below their defaults).
       */
      next(
        after?: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): RecurrenceValues<Ids>[K] | null;
      next(
        after: RecurrenceDate<Ids> | undefined,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): RecurrenceFind<Ids, K>;
      next(
        after?: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): RecurrenceValues<Ids>[K] | null | RecurrenceFind<Ids, K>;
      /**
       * The last occurrence before a date (now by default). `null` means there is none, or the date
       * is invalid. A date without an offset is read in the rule's time zone, as by `next`. The
       * answer is final on the Gregorian calendar, as `next`'s is.
       *
       * @param inclusive - An occurrence at the date itself counts.
       * @param options - `{ decided: true }` gives `{ date, decided }`, as `next`.
       */
      previous(
        before?: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): RecurrenceValues<Ids>[K] | null;
      previous(
        before: RecurrenceDate<Ids> | undefined,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): RecurrenceFind<Ids, K>;
      previous(
        before?: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): RecurrenceValues<Ids>[K] | null | RecurrenceFind<Ids, K>;
      /**
       * The occurrences between two dates, `maximumOccurrences` at most: a longer list is cut
       * there. A date without an offset is read in the rule's time zone, as by `next`. None for a
       * date it can't read. On the Gregorian calendar only `maximumOccurrences` cuts a range.
       *
       * @param inclusive - Occurrences at either date count.
       * @param options - `{ decided: true }` gives `{ dates, decided }`: `decided` is `false` when
       *   the search stopped at a safety cap (`maximumIterations`, `maximumCandidates` when set,
       *   `maximumOccurrences`), and the range may have more occurrences.
       */
      between(
        from: RecurrenceDate<Ids>,
        to: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): RecurrenceValues<Ids>[K][];
      between(
        from: RecurrenceDate<Ids>,
        to: RecurrenceDate<Ids>,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): RecurrenceFindAll<Ids, K>;
      between(
        from: RecurrenceDate<Ids>,
        to: RecurrenceDate<Ids>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): RecurrenceValues<Ids>[K][] | RecurrenceFindAll<Ids, K>;
      /**
       * Every occurrence, or the first `limit` ones, `maximumOccurrences` at most (100,000 by
       * default): a rule without `count` or `until` gives its first `maximumOccurrences`, and a
       * longer one is cut there without a sign (`between` says so with `{ decided: true }`).
       */
      all(limit?: number): RecurrenceValues<Ids>[K][];
      /**
       * The occurrences at or after a date (all of them by default), lazily: a loop can stop
       * anywhere, even in a rule without an end. A date without an offset is read in the rule's
       * time zone, as by `next`.
       */
      iterate(from?: RecurrenceDate<Ids>): Generator<RecurrenceValues<Ids>[K], void, undefined>;
      /**
       * Every occurrence, lazily (`for (const date of rule)`).
       */
      [Symbol.iterator](): Generator<RecurrenceValues<Ids>[K], void, undefined>;
      /**
       * Whether a date is an occurrence, at the same moment (a date without an offset is read in
       * the rule's time zone, as by `next`). With a unit, whether an occurrence is in the same unit
       * as the date, in the rule's time zone (`"day"` is whether the rule occurs on that day),
       * `"week"` from the locale's first day of the week. With a `duration` an occurrence is a
       * window, `[start, start + duration)`: a date inside it counts, and so does a window that
       * overlaps the unit (one that ends where the unit starts doesn't), even if it started before.
       * An all-day occurrence without a `duration` lasts one calendar day (RFC 5545). The answer is
       * the rule's own (`count`, `until`, `dates` and `exclude`): it isn't cut at
       * `maximumOccurrences`, as `all()` is: the last occurrence of a `count` is calculated (a rule
       * that can't be calculated is read as its first 200,000 occurrences). `false` for a date or a
       * unit it can't read.
       */
      contains(date: RecurrenceDate<Ids>, unit?: yugaType.Unit | "isoWeek"): boolean;
      /**
       * The number of occurrences, `all().length`: `maximumOccurrences` at most (`COUNT=999999999`
       * counts 100,000 by default). `Infinity` for a rule without `count` or `until`, it has no
       * end, unless no day matches it (`BYMONTH=2;BYMONTHDAY=30`): it counts 0, and the start of
       * `includeStart` and `dates`.
       */
      readonly count: number;
      /**
       * A new rule with some options changed (`undefined` or `null` removes one). An override whose
       * occurrence the change leaves out (a smaller `count`, an earlier `until`, other parts) is
       * dropped. `overrides` given in the call are checked as `yuga.recurrence` checks them. A rule
       * without a time zone stays one, whatever `start` is given as: an ordinary date is read as
       * the clock it shows (`tz` gives the rule a zone). `allDay` changes between dates and
       * date-times.
       */
      with<
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: Partial<RecurrenceOptions<M, H, I, S, Ids>> & { start?: never; allDay?: never }
      ): yuga.Recurrence.Unchecked<Ids, K>;
      /**
       * A new rule in which `date` isn't an occurrence: it leaves `dates`, and goes into `exclude`
       * when the rule's frequency and parts make it. An occurrence moved there by an override is
       * cancelled by the date it is at now. The date is read as `dates` and `exclude` are: in the
       * rule's time zone, and as a day for an all-day rule. A date that isn't an occurrence changes
       * nothing, an invalid one makes an invalid rule. A cancelled occurrence still counts toward
       * `count`, and stays cancelled in another time zone (see `tz`). A rule in the system's zone
       * reads date strings in the factory's default zone when it has one.
       *
       * @example
       *   yuga
       *     .recurrence({ frequency: "daily", count: 3 }, "2024-05-15 09:00")
       *     .or(null)
       *     ?.cancel("2024-05-16 09:00");
       *   // May 15 and 17
       */
      with<
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: Partial<RecurrenceOptions<M, H, I, S, Ids>>
      ): yuga.Recurrence.Unchecked<Ids>;
      /**
       * A new rule in which `date` isn't an occurrence: it leaves `dates`, and goes into `exclude`
       * when the rule's frequency and parts make it. An occurrence moved there by an override is
       * cancelled by the date it is at now. The date is read as `dates` and `exclude` are: in the
       * rule's time zone, and as a day for an all-day rule. A date that isn't an occurrence changes
       * nothing, an invalid one makes an invalid rule. A cancelled occurrence still counts toward
       * `count`, and stays cancelled in another time zone (see `tz`). A rule in the system's zone
       * reads date strings in the factory's default zone when it has one.
       *
       * @example
       *   yuga
       *     .recurrence({ frequency: "daily", count: 3 }, "2024-05-15 09:00")
       *     .or(null)
       *     ?.cancel("2024-05-16 09:00");
       *   // May 15 and 17
       */
      cancel(date: RecurrenceDate<Ids>): yuga.Recurrence.Unchecked<Ids, K>;
      /**
       * A new rule with the occurrence at `from` moved to `to`, by an override (see the `overrides`
       * option). `from` is where the occurrence is now, also when it was moved before, and it keeps
       * its length unless `duration` gives another. Moving it back to its original start with the
       * rule's length removes the override. Moving it onto another occurrence makes one of the two.
       * The rule is invalid when `from` isn't an occurrence, or a date or the `duration` is
       * invalid. Both dates are read as `cancel` reads its date. `count` and `until` don't limit
       * `to`, and `tz` keeps the moment of `to`.
       *
       * @example
       *   yuga
       *     .recurrence({ frequency: "weekly", count: 2 }, "2024-05-15 09:00")
       *     .or(null)
       *     ?.move("2024-05-22 09:00", "2024-05-23 14:00", { duration: "PT1H" });
       *   // May 15 09:00 and May 23 14:00, for an hour
       */
      move(
        from: RecurrenceDate<Ids>,
        to: RecurrenceDate<Ids>,
        options?: { duration?: RecurrenceDurationInput<Ids> | undefined }
      ): yuga.Recurrence.Unchecked<Ids, K>;
      /**
       * The same rule in another time zone: the same moments (`start.tz(zone)`), so a 09:00 rule in
       * New York is a 15:00 rule in Paris. Later occurrences and by-parts follow the new zone's
       * clock changes. A rule of date-times gives a rule in the zone at the same clock times, a
       * rule of dates is returned as it is.
       *
       * An `exclude` date or the date of an override stays on its occurrence, which is then
       * cancelled, moved or resized in the new zone too. A moved start and the dates of `dates`
       * keep their moment. Where the pattern itself changes, so that the occurrence no longer
       * exists (a rule on the 31st that the change takes to the 30th), its original moment stays
       * excluded and a moved or resized occurrence stays as one of `dates`. A length alone is
       * dropped there if another occurrence is cancelled at that moment or has a length of its own.
       * One of `dates` takes place even at the moment of a cancelled occurrence.
       *
       * @param keepLocalTime - Keep the wall clock of every date (a 09:00 rule stays at 09:00).
       */
      tz<Zone extends string>(
        zone: string extends Zone ? never : Zone,
        keepLocalTime?: boolean
      ): Recurrence<Ids, RecurrenceZoned<K>>;
      /**
       * A time zone from a `string` variable may be unknown, so the result may be invalid.
       */
      tz(zone: string, keepLocalTime?: boolean): yuga.Recurrence.Unchecked<Ids, RecurrenceZoned<K>>;
      /**
       * The same rule in UTC, `tz("UTC", keepLocalTime)`. Later occurrences and by-parts follow the
       * new zone's clock changes, `exclude` and `overrides` stay on their occurrences.
       *
       * @example
       *   yuga
       *     .recurrence(
       *       { frequency: "daily" },
       *       Temporal.ZonedDateTime.from("2024-05-15T09:00[Europe/Paris]")
       *     )
       *     .or(null)
       *     ?.utc();
       *   // at 07:00 UTC
       *
       * @param keepLocalTime - Keep the wall clock of every date.
       */
      utc(keepLocalTime?: boolean): Recurrence<Ids, RecurrenceZoned<K>>;
      /**
       * The same rule in the system's time zone, as `tz` moves it to another. A rule in the
       * system's zone reads date strings as `yuga(string)` does: in the factory's default zone when
       * it has one. Later occurrences and by-parts follow the new zone's clock changes, `exclude`
       * and `overrides` stay on their occurrences, as with `tz`.
       *
       * @example
       *   yuga
       *     .recurrence(
       *       { frequency: "daily" },
       *       Temporal.ZonedDateTime.from("2024-05-15T09:00[Asia/Tokyo]")
       *     )
       *     .or(null)
       *     ?.local(true);
       *   // at 09:00 where the system is
       *
       * @param keepLocalTime - Keep the wall clock of every date.
       */
      local(keepLocalTime?: boolean): Recurrence<Ids, RecurrenceZoned<K>>;
      /**
       * The id of the rule's time zone, the start's (Temporal's `timeZoneId`).
       *
       * @example
       *   yuga.recurrence({ frequency: "daily" }, Temporal.ZonedDateTime.from("2024-05-15[Asia/Tokyo]"))
       *   .or(null)?.timeZoneId; // "Asia/Tokyo"
       */
      readonly timeZoneId: K extends "zoned" ? string : null;

      /**
       * The name of the start's locale, `null` when the rule is invalid.
       */
      readonly localeName: string;
      /**
       * The name of the locale of the occurrences.
       */
      /**
       * The same rule with occurrences in another locale.
       */
      locale(preset: string | yugaType.Locale<Ids>): Recurrence<Ids, K>;

      /**
       * The iCalendar lines (`DTSTART`, `RRULE`, `RDATE`, `EXDATE` and `DURATION`, as `PT1H30M`,
       * and `X-YUGA-INCLUDE-START:TRUE` with `includeStart`), which `yuga.recurrence` reads back. A
       * time zone is a `TZID` (the system's by its name, `Z` for UTC), a rule without one is
       * written as `VALUE=DATE` or floating times, as it is. A fixed offset is `TZID=+03:00`, which
       * RFC 5545 has no zone for: `yuga.recurrence` reads it back, other readers may not. `"Invalid
       * Recurrence"` for an invalid rule.
       *
       * The second time of a repeated hour is written in UTC (`Z`) in `RDATE`, `EXDATE` and
       * periods. A start there reads back as the first: iCalendar has no local time for the second
       * one.
       *
       * The occurrences that days and intervals of `exclude` skip are written one `EXDATE` each.
       * Past 1,000,000 of them the text is `"Invalid Recurrence"`, which reads back as an invalid
       * rule.
       *
       * Overrides are written as the dates they amount to: a moved occurrence is an `EXDATE` and an
       * `RDATE`, and one with a length of its own an `RDATE` with `VALUE=PERIOD` (date-times in an
       * all-day rule too, which RFC 5545 has no dates for). The occurrences stay the same, the link
       * of a moved one to its original date is lost. RFC 5545 can't say that an occurrence was
       * moved onto its own start (by a change of time zone), so a rule read back treats it as a
       * plain one when its zone changes again.
       */
      toString(): string;
      /**
       * The same as `toString` (`"Invalid Recurrence"` past its limit of skipped occurrences),
       * `null` for an invalid rule (the same as an invalid date).
       */
      toJSON(): string;
      /**
       * The rule in words (`"every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times"`),
       * rrule-temporal's `toText`, in the rule's locale: names, ordinals, units and times come from
       * the locale, the connecting words from its `recurrence` (English's for the ones it lacks).
       * `"Invalid Recurrence"` for an invalid rule. A moved occurrence counts as an excluded date
       * and an additional one, a length of its own isn't said. Of days and intervals the skipped
       * occurrences are counted, up to 1,000 (`"1000+"` past that).
       */
      humanize(options?: yugaType.RecurrenceHumanizeOptions): string;
    }

    /**
     * `yuga.recurrence`: a function that makes a rule, with the functions that are about many.
     */
    export interface RecurrenceFactory<Ids extends string = never> {
      (text: string, start?: RecurrenceDate<Ids>, strict?: boolean): yuga.Recurrence.Unchecked<Ids>;
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S, Ids> & { allDay: true },
        start?: RecurrenceDate<Ids>,
        strict?: boolean
      ): yuga.Recurrence.Unchecked<Ids, "date">;
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S, Ids> & {
          // NOTE: Both: the one with no ids keeps a factory's rules those of a factory with fewer
          // addons, the one with `Ids` makes this overload the strict match.
          start: yugaType.PlainDate | yugaType.PlainDate<Ids> | yugaType.PlainDate.Invalid;
        },
        start?: undefined,
        strict?: boolean
      ): yuga.Recurrence.Unchecked<Ids, "date">;
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S, Ids> & {
          // NOTE: Both: the one with no ids keeps a factory's rules those of a factory with fewer
          // addons, the one with `Ids` makes this overload the strict match.
          start:
            | yugaType.PlainDateTime
            | yugaType.PlainDateTime<Ids>
            | yugaType.PlainDateTime.Invalid;
          allDay?: false | undefined;
        },
        start?: undefined,
        strict?: boolean
      ): yuga.Recurrence.Unchecked<Ids, "date-time">;
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S, Ids> & {
          start?: yugaType.Parsable<Ids> | undefined;
          allDay?: false | undefined;
        },
        start?: yugaType.Parsable<Ids>,
        strict?: boolean
      ): yuga.Recurrence.Unchecked<Ids, "zoned">;
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S, Ids>,
        start?: RecurrenceDate<Ids>,
        strict?: boolean
      ): yuga.Recurrence.Unchecked<Ids>;
    }

    export interface AddonKinds<Ids extends string> {
      recurrence: {
        Requires: Id;
        Factory: {
          recurrence: RecurrenceFactory<Ids>;
          /**
           * Whether a value is a recurrence rule.
           */
          // oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
          isRecurrence(value: unknown): value is yuga.Recurrence.Unchecked<Ids>;
        };
        Locale: {
          /**
           * The words of `rule.humanize()` the locale translates, English's for the rest.
           */
          recurrence?: Partial<RecurrenceWords>;
        };
      };
    }

    /**
     * A rule of any factory, what a method that reads another rule takes: the members of a rule
     * that are the same whatever its factory (its options, the count and the text).
     */
    export type AnyRecurrence = Pick<
      RecurrenceMembers<string>,
      "count" | "toString" | "toJSON" | "humanize"
    > & {
      readonly kind: RecurrenceKind;
      readonly options: Omit<
        RecurrenceRule<string>,
        "start" | "until" | "dates" | "exclude" | "overrides"
      > & {
        readonly start: RecurrenceAnyValue;
        readonly until: RecurrenceAnyValue | null;
        readonly dates: readonly RecurrenceAnyValue[];
        readonly exclude: readonly (RecurrenceAnyValue | RecurrenceExclusion<string> | string)[];
        readonly overrides: readonly {
          readonly date: RecurrenceAnyValue;
          readonly start: RecurrenceAnyValue;
          readonly duration: RecurrenceIsoDuration | null;
        }[];
      };
    };

    /**
     * A date of a rule of any kind and factory.
     */
    export type RecurrenceAnyValue =
      | yugaType.Yuga<string>
      | Pick<yugaType.PlainDate, "year" | "month" | "day" | "toString">;

    /**
     * A rule of a factory with the addons `Ids`: its occurrences are that factory's instances, and
     * the rules made from it its own. Without addons it is `Recurrence`.
     */
    export type Recurrence<
      Ids extends string = never,
      K extends RecurrenceKind = RecurrenceKind,
    > = K extends RecurrenceKind
      ? RecurrenceMembers<Ids, K> &
          yugaType.Kinds<Ids, "Recurrence"> &
          yugaType.Kinds<Ids, RecurrenceKindEntry[K]>
      : never;

    /**
     * Where an addon adds members to the rules of one kind only (`Recurrence` is for every kind).
     */
    export interface RecurrenceKindEntry {
      zoned: "ZonedRecurrence";
      date: "DateRecurrence";
      "date-time": "DateTimeRecurrence";
    }

    export namespace Recurrence {
      /**
       * Why a rule is invalid: a time zone `Temporal` doesn't know (a `TZID` such as Outlook's
       * `"Pacific Standard Time"` without `yugajs/zones/windows`, the start's time zone), a start
       * or `until` outside the years 0 to 9999, an invalid start's or `until`'s own reason, a range
       * in `exclude` that ends before it starts, or text or an option that can't be read.
       */
      export type Reason = yugaType.Yuga.Reason | "end-before-start";

      /**
       * A rule that can't be used until it's checked: `yuga.recurrence(text)` gives a `Recurrence |
       * Recurrence.Invalid`. It's the same for every factory.
       */
      export interface Invalid extends yugaType.InvalidValue<yuga.Recurrence, Reason> {
        // NOTE: In types only, so that `kind` narrows a rule that may be invalid.
        readonly kind?: undefined;
      }

      /**
       * A rule that is valid or not, what reading gives: check it with `isValid()` or `or()`.
       */
      export type Unchecked<
        Ids extends string = never,
        K extends RecurrenceKind = RecurrenceKind,
      > = yugaType.OrInvalid<yuga.Recurrence<Ids, K>, Invalid>;
    }
  }
}

/**
 * Recurring dates, RFC 5545's recurrence rules (`RRULE`, `RDATE` and `EXDATE`): `yuga.recurrence()`
 * and `yuga.isRecurrence()`.
 *
 * ```ts
 * import { recurrence } from "yugajs/addons/recurrence";
 * const yuga = base.with(recurrence);
 * ```
 *
 * NOTE: A new engine on the core's wall-clock arithmetic, inspired by and tested against
 * rrule-temporal (MIT) and rrule.js. RFC 7529 (`RSCALE`, `SKIP`) works through the calendars of
 * `yugajs/addons/chronology` (and `custom-chronology`): see `calendar` and `skip`. `SKIP` moves the
 * dates a yearly or monthly rule expands (a month of `byMonth` only in a yearly one), weekly and
 * faster rules limit to the days the calendar has. A day counted from the end that the month
 * doesn't have (`-31` in a month of 30 days) is left out whatever `skip` is. Rules in a calendar
 * are generated by `conflicts` (no calculation), which is the `recurrence-conflicts` addon's
 * (`yugajs/addons/recurrence-conflicts`).
 */
// NOTE: The kind of a rule without a time zone, `undefined` for one with.
type Kind = "date" | "date-time" | undefined;

// NOTE: What is given for a date of a rule, `$plain` on a plain value.
type Given = (yugaType.Parsable<Id> & { $plain?: "date" | "date-time" }) | undefined;

// NOTE: The engine is the install function's body, a class and its caches per factory (a rule
// reaches its factory and its class without any factory-wide state): its helpers that read nothing
// of the factory are in it too.
/* oxlint-disable unicorn/consistent-function-scoping */
/**
 * What every factory's `Recurrence` extends (each has its own class), so `isRecurrence` is true for
 * a rule of any factory, the same as `isDuration` and `isInterval`.
 */
class RuleBase {
  // NOTE: The marker of the rules, of another copy of yugajs too.
  declare $isRecurrenceClass: true;
}

RuleBase.prototype.$isRecurrenceClass = true;

// NOTE: The `zones` of `yuga.define` by lowercase name, for every factory.
const zoneAliases = new Map<string, string>();

type Id = "recurrence" | "zoneNames" | "bounds" | "format" | "locales" | "setters" | "plain";

const addon: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "recurrence",
  requires: [zoneNames, bounds, format, setters, plainDates],
  when: {
    // NOTE: The rules' `intervals()` is the interval addon's code, see `shared/rule-intervals.ts`.
    interval({ yuga: factory }) {
      const { $p } = <typeof factory.recurrence & { $p: object }>factory.recurrence;

      getRuleIntervals()?.($p, factory);
    },
    // NOTE: And their `observe()` the observable addon's, see `shared/rule-observe.ts`.
    observable({ yuga: factory }) {
      const { $p } = <typeof factory.recurrence & { $p: { observe?: Function } }>factory.recurrence;
      const observe = getRuleObserve();

      if (observe) $p.observe ??= observe;
    },
  },
  install({ Class: Yuga, yuga: factory }) {
    // NOTE: The factory keeps the recurrence packs it is given (`yuga.locale(tag, packs)`).
    takePacks(factory, "recurrence");

    factory.$.definers.zones = (zones) => {
      for (const name in <Record<string, string>>zones)
        zoneAliases.set(name.toLowerCase(), (<Record<string, string>>zones)[name]!);
    };
    // NOTE: The duration addon's part of the factory, when it is installed (in either order).
    const durations = (): Partial<yugaType.Factory<"duration">> =>
      <typeof factory & Partial<yugaType.Factory<"duration">>>factory;
    const frequencies = <const>[
      "yearly",
      "monthly",
      "weekly",
      "daily",
      "hourly",
      "minutely",
      "secondly",
    ];
    // NOTE: The short unit of each frequency, in the same order.
    const frequencyUnits = ["y", "M", "w", "d", "h", "m", "s"];
    // NOTE: The periods a day has in each frequency faster than daily, and the seconds in one of them.
    const perDay = [0, 0, 0, 1, 24, 1440, 86400];

    /**
     * The nominal days and the total milliseconds (days included) of an ISO 8601 duration
     * (`PT1H30M`, `P1DT2H`, `P2W`), `null` for text it can't read: years and months have no fixed
     * length, and a sign is `+` only.
     */
    const readDuration = (text: string): [number, number] | null => {
      const parts =
        /^\+?P(?!$)(?:(\d+)W)?(?:(\d+)D)?(?:T(?!$)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i.exec(
          text.trim()
        );

      if (!parts) return null;

      const [w, d, h, m, s] = parts
        .slice(1)
        .map((part) => parseFloat(part?.replace(",", ".") ?? "0"));
      const days = w! * 7 + d!;

      return [days, days * 864e5 + mathRound((h! * 60 + m!) * 6e4 + s! * 1e3)];
    };

    /**
     * The days and the milliseconds of the text `durationOf` wrote.
     */
    const unpack = (text: string): [number, number] => {
      const [days, total] = readDuration(text)!;

      return [days, total - days * 864e5];
    };

    // NOTE: The milliseconds of a part of a duration object, by its short unit (none for years, months
    // and any other, which are `NaN`).
    const partLengths: Record<string, number> = {
      w: 6048e5,
      d: 864e5,
      h: 36e5,
      m: 6e4,
      s: 1e3,
      ms: 1,
    };

    type DurationOption = NonNullable<yugaType.RecurrenceOptions["duration"]>;

    /**
     * The nominal days and the total milliseconds of a duration: a duration of the duration addon
     * (its `$n` and `$ms`), a number of milliseconds, an ISO 8601 string or an object of parts
     * (with or without the addon). `NaN` for anything else, and for years and months.
     */
    const split = (input: DurationOption): [number, number] => {
      if (typeof input === "number") return [0, input];

      if (typeof input === "string") return readDuration(input) ?? [NaN, NaN];

      if (durations().isDuration?.(input)) {
        const { $n, $ms } = <typeof input & { $n: number; $ms: number }>input;

        return [$n, $ms];
      }

      // NOTE: A plain object of any realm: its prototype is the last of its chain.
      const prototype = <object | null>Object.getPrototypeOf(input);

      if (prototype && Object.getPrototypeOf(prototype)) return [NaN, NaN];

      // NOTE: A part that is `undefined` is absent, as in `yuga.duration`.
      const entries = Object.entries(<typeof input & Record<string, number>>input).filter(
        ([, value]) => value !== undefined
      );
      let days = 0;
      let total = entries.length ? 0 : NaN;

      for (const [key, value] of entries) {
        const unit = factory.$.unit(key);

        if (typeof value !== "number") return [NaN, NaN];

        total += value * (partLengths[unit!] ?? NaN);
        if (unit === "w") days += value * 7;
        else if (unit === "d") days += value;
      }

      return [days, total];
    };

    /**
     * The ISO 8601 text of a duration (see `split`) as days and milliseconds, both whole and not
     * negative, the milliseconds in whole seconds and the total within the dates' range (8.64e15
     * milliseconds): days don't lend to the time, and a fraction of a day is invalid.
     *
     * @throws { RangeError } When it is none of them, the constructor catches it.
     */
    const durationOf = (input: DurationOption): string => {
      const [days, total] = split(input);
      // NOTE: A rounding error of a fraction of a millisecond isn't one.
      let ms = total - days * 864e5;

      if (mathAbs(ms - mathRound(ms)) <= 1e-3) ms = mathRound(ms);

      if (!(
        Number.isInteger(days) &&
        days >= 0 &&
        ms >= 0 &&
        ms % 1e3 === 0 &&
        days * 864e5 + ms <= 8.64e15
      ))
        fail();

      return writeDuration([days, ms]);
    };

    /**
     * The length of a rule's occurrences as an override writes it: a timed rule without a duration
     * has none (RFC 5545 has no period of no length), the day of an all-day one is a default.
     */
    const lengthOf = ({ duration, allDay }: Options) => duration ?? (allDay ? null : "PT0S");

    /**
     * An ISO 8601 duration of days (weeks when they are whole) and milliseconds (`P1DT2H`).
     */
    const writeDuration = ([days, ms]: readonly [number, number]): string => {
      const h = mathFloor(ms / 36e5);
      const m = mathFloor((ms % 36e5) / 6e4);
      const s = (ms % 6e4) / 1e3;
      const time = `${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s ? `${s}S` : ""}`;

      // NOTE: Weeks only without a time, RFC 5545's `dur-week`.
      const date = days ? (days % 7 || ms ? `${days}D` : `${days / 7}W`) : "";

      return `P${date}${time ? `T${time}` : date ? "" : "T0S"}`;
    };

    const lists = <const>[
      ["byMonth", "BYMONTH", 1, 12, false],
      ["byWeekNumber", "BYWEEKNO", 1, 53, true],
      ["byYearDay", "BYYEARDAY", 1, 366, true],
      ["byMonthDay", "BYMONTHDAY", 1, 31, true],
      ["byDay", "BYDAY", 0, 0, false],
      ["byHour", "BYHOUR", 0, 23, false],
      ["byMinute", "BYMINUTE", 0, 59, false],
      ["bySecond", "BYSECOND", 0, 59, false],
      ["byPosition", "BYSETPOS", 1, 366, true],
    ];

    type Mutable<T> = { -readonly [K in keyof T]: T[K] };
    type Wall = [number, number, number, number, number, number, number];

    // NOTE: The parts of the rules no day matches (see `compile`).
    const never = new Set<string>();

    /**
     * The first day of the week of a day (since the Unix Epoch, a Thursday), for weeks starting on
     * `weekStart` (0 is Sunday).
     */
    const weekOf = (day: number, weekStart: number): number => day - mod(day + 4 - weekStart, 7);

    /**
     * Whether a list has a value counted from the start (`index`, from 1) or from the end of
     * `length` (`-1` is the last).
     */
    const has = (list: readonly number[], index: number, length: number): boolean =>
      list.includes(index) || list.includes(index - length - 1);

    /**
     * Whether a day is in one of the weeks of `byWeekNumber`.
     *
     * NOTE: A week belongs to the year of its 4th day (it has at least 4 days of it), December 28
     * is always in the last week of its year.
     */
    const weekNoOk = (rule: Compiled, byWeekNumber: readonly number[], day: number): boolean => {
      const fourth = weekOf(day, rule.weekStart) + 3;
      const weekYear = dateOf(fourth)[0];
      const first = dayNumber(weekYear, 0, 1);
      const last = weekOf(dayNumber(weekYear, 11, 28), rule.weekStart) + 3;

      return has(
        byWeekNumber,
        mathFloor((fourth - first) / 7) + 1,
        mathFloor((last - first) / 7) + 1
      );
    };

    /**
     * Whether a day (since the Unix Epoch) matches the date parts of a rule.
     */
    const matches = (rule: Compiled, day: number): boolean => {
      if (rule.cal) return calMatches(rule, day);

      const { byMonth, byWeekNumber, byYearDay, byMonthDay, weekdays: plain, ordinals } = rule;

      // NOTE: perf, a rule of weekdays alone (or of none) needs no date.
      if (!(byMonth || byWeekNumber || byYearDay || byMonthDay || ordinals))
        return !plain || plain.includes(weekdayOf(day));

      const [year, month, date] = dateOf(day);

      // NOTE: perf, before the lengths of the month and the year.
      if (byMonth && !byMonth.includes(month + 1)) return false;

      const monthLength = factory.$.daysInMonth(year, month);
      // NOTE: perf, the day of the year only when a part needs it. The nth weekday is of the month (a
      // monthly rule, a yearly one with `byMonth`) or of the year.
      const inMonth = rule.f === 1 || !!byMonth;
      const inYear = byYearDay || (ordinals && !inMonth);
      // NOTE: A year is 337 days and its February.
      const yearLength = 337 + factory.$.daysInMonth(year, 1);
      const dayOfYear = inYear ? day - dayNumber(year, 0, 1) + 1 : 0;

      if (byMonthDay && !has(byMonthDay, date, monthLength)) return false;
      if (byYearDay && !has(byYearDay, dayOfYear, yearLength)) return false;
      if (byWeekNumber && !weekNoOk(rule, byWeekNumber, day)) return false;
      if (plain || ordinals) {
        const weekday = weekdayOf(day);

        if (plain?.includes(weekday)) return true;

        // NOTE: The nth weekday, counted in weeks from either end.
        const before = inMonth ? date - 1 : dayOfYear - 1;
        const after = inMonth ? monthLength - date : yearLength - dayOfYear;

        for (const [nthWeekday, n] of ordinals ?? []) {
          if (
            nthWeekday === weekday &&
            mathFloor((n! > 0 ? before : after) / 7) + 1 === mathAbs(n!)
          ) {
            return true;
          }
        }

        return false;
      }

      return true;
    };

    /**
     * The ordinal months (from 0) of a calendar year that `byMonth` selects, with `skip` (RFC 7529
     * 4.1): a month the year doesn't have (the leap `5L` of a common year) is left out, or moves to
     * the previous (the regular 5) or the next month (6), which is the first month of the next year
     * when the missing one would have come last (`12L`). All of them without `byMonth`.
     */
    const monthsSel = (
      rule: Compiled,
      months: CalendarMonthList,
      year: number
    ): CalendarMonthList[number][] => {
      if (!rule.calMonths) return months;

      const chosen = new Set<CalendarMonthList[number]>();

      for (const [num, leap] of rule.calMonths) {
        const at = months.findIndex((month) => month.num === num && month.leap === leap);

        if (at >= 0) chosen.add(months[at]!);
        // NOTE: A monthly rule limits to the months, only a yearly one expands them (and moves them).
        else if (rule.skip && !rule.f) {
          // NOTE: A month's place in the year: the leap month is right after the regular one.
          const place = num * 2 + +leap;
          const before = months.findLastIndex((month) => month.num * 2 + +month.leap < place);
          const after = months.findIndex((month) => month.num * 2 + +month.leap > place);
          // NOTE: Forward from the last month of the year is the first of the next, if it can be read.
          const moved =
            rule.skip < 0 ? months[before] : (months[after] ?? rule.cal!.year(year + 1)?.months[0]);

          if (moved) chosen.add(moved);
        }
      }

      return [...chosen];
    };

    type CalendarMonthList = { first: number; length: number; num: number; leap: boolean }[];

    /**
     * The days a calendar year (`year`) of a rule expands its date parts to (RFC 7529 4.1's order:
     * `BYMONTH`, `SKIP`, `BYYEARDAY`, `BYMONTHDAY`, `SKIP`, `BYWEEKNO`, `BYDAY`), in order and
     * without duplicates, with the same days as a set. A day `skip` moves forward can be in the
     * next year.
     *
     * @param only - The ordinal month a monthly period is.
     */
    const imageOf = (rule: Compiled, year: number, only?: number): [number[], Set<number>] => {
      const key = `${year}|${only}`;
      const cache = (rule.images ??= new Map());
      const kept = cache.get(key);

      if (kept) return kept;

      const { cal, skip, byMonthDay, byYearDay, byWeekNumber, weekdays: plain, ordinals } = rule;
      const calendarYear = cal!.year(year);
      const days: number[] = [];

      if (calendarYear) {
        const { months, first: from, end } = calendarYear;
        let selected = monthsSel(rule, months, year);

        if (only !== undefined)
          selected = rule.calMonths
            ? selected.filter((month) => month === months[only])
            : [months[only]!];

        for (const { first, length } of selected) {
          if (byMonthDay) {
            for (const value of byMonthDay) {
              const date = value > 0 ? value : length + value + 1;

              // NOTE: A date the month doesn't have: `skip` moves it to the last day (backward) or to
              // the first of the next month (forward). Counted from the end, one before the first is
              // left out.
              if (date >= 1 && date <= length) days.push(first + date - 1);
              else if (value > 0 && skip) days.push(skip < 0 ? first + length - 1 : first + length);
            }
          } else {
            for (let day = first; day < first + length; day++) days.push(day);
          }
        }

        const inMonth = rule.f === 1 || !!rule.calMonths;
        const kinds = plain || ordinals;
        const wanted = days.filter((day) => {
          if (byYearDay && !has(byYearDay, day - from + 1, end - from)) return false;
          if (byWeekNumber && !weekNoOk(rule, byWeekNumber, day)) return false;
          if (!kinds) return true;

          const weekday = weekdayOf(day);

          if (plain?.includes(weekday)) return true;

          const at = cal!.of(day);
          const own = cal!.year(at[0])!;
          const date = at[2];
          const before = inMonth ? date - 1 : day - own.first;
          const after = inMonth ? own.months[at[1]]!.length - date : own.end - day - 1;

          return (ordinals ?? []).some(
            ([nth, n]) =>
              nth === weekday && mathFloor((n! > 0 ? before : after) / 7) + 1 === mathAbs(n!)
          );
        });
        const sorted = [...new Set(wanted)].toSorted(ascending);

        days.length = 0;
        days.push(...sorted);
      }

      if (cache.size > 199) cache.clear();

      const image: [number[], Set<number>] = [days, new Set(days)];

      cache.set(key, image);

      return image;
    };

    /**
     * Whether a day matches the date parts of a rule in its calendar, as a limit: a day is one the
     * expansion of its year (or of the one before, `skip` forward can end in the next year) has.
     */
    const calMatches = (rule: Compiled, day: number): boolean => {
      return imageOf(rule, rule.cal!.of(day)[0])[1].has(day);
    };

    /**
     * The calendar year and ordinal month of the `n`th month after the start's (the rule's periods
     * of a monthly rule), `undefined` past the calendar's years.
     */
    const monthAt = (rule: Compiled, n: number): [year: number, month: number] | undefined => {
      if (n < 0) {
        let year = rule.calYear;
        let month = rule.calMonth + n;

        // NOTE: Back across the years, the months of the year before are counted from its end.
        while (month < 0) {
          const calendarYear = rule.cal!.year(--year);

          if (!calendarYear) return undefined;
          month += calendarYear.months.length;
        }

        return [year, month];
      }

      let [at, year, month] =
        rule.cursor && rule.cursor[0] <= n ? rule.cursor : [0, rule.calYear, rule.calMonth];

      for (let left = n - at; ;) {
        const calendarYear = rule.cal!.year(year);

        if (!calendarYear) return undefined;

        const here = calendarYear.months.length - month;

        if (left < here) {
          month += left;
          break;
        }

        left -= here;
        month = 0;
        year++;
      }

      rule.cursor = [n, year, month];

      return [year, month];
    };

    /**
     * The months from the start's month to the one of a calendar year and ordinal month, 0 before
     * it.
     */
    const monthsFrom = (rule: Compiled, year: number, month: number): number => {
      let count = -rule.calMonth;

      for (let at = rule.calYear; at < year; at++) count += rule.cal!.year(at)?.months.length ?? 12;

      return mathMax(0, count + month);
    };

    /**
     * The period of a daily or faster rule at a wall clock: days, hours, minutes or seconds since
     * the Unix Epoch.
     */
    const periodOf = (
      f: number,
      day: number,
      hour: number,
      minute: number,
      second: number
    ): number =>
      f === 3
        ? day
        : f === 4
          ? day * 24 + hour
          : f === 5
            ? (day * 24 + hour) * 60 + minute
            : ((day * 24 + hour) * 60 + minute) * 60 + second;

    /**
     * The date of a rule at an epoch, in its time zone and locale, in the ISO calendar (RFC 5545's,
     * whatever the factory's chronology of `yugajs/addons/chronology`).
     */
    const dateIn = (rule: Compiled, epoch: number): yugaType.Yuga<Id> =>
      Yuga.create(epoch, rule.zone, rule.locale, "iso8601");

    const { offsetWindow } = factory.$;

    /**
     * The window of one offset of the rule's time zone at an epoch (core's `offsetWindow`).
     */
    const windowOf = (rule: Compiled, epoch: number) =>
      offsetWindow(epoch, rule.zone ?? factory.tz.guess());

    /**
     * The index of the period (from the start's, 0) whose wall clock has an epoch, 0 before the
     * start.
     */
    const indexAt = (rule: Compiled, epoch: number, forward: boolean): number => {
      if (!(epoch > rule.start)) return 0;

      const { f, interval } = rule;
      // NOTE: A wall clock in a gap is the time past it, which can be in the next period (Singapore
      // skipped the end of 1981): a search forward by days or longer starts from the day before.
      const from = forward && f < 4 ? epoch - 864e5 : epoch;
      const [y, M, D] = wallFields(dateIn(rule, from));
      const offset = (at: number) => windowOf(rule, at)[2];
      // NOTE: How the offset changed in the last day and a bit, when the epoch is less than that after it.
      const shift = f > 3 ? offset(epoch) - offset(epoch - 936e5) : 0;
      const lift = forward ? mathMax(shift, 0) : mathMin(shift, 0);
      const moved = lift && offset(epoch - mathAbs(lift)) !== offset(epoch) ? lift : 0;
      const day = dayNumber(y, M, D);
      // NOTE: In the rule's calendar, a yearly or monthly period is the calendar's.
      const at = rule.cal && f < 2 ? rule.cal.of(day) : undefined;
      const distance = at
        ? f
          ? monthsFrom(rule, at[0], at[1])
          : at[0] - rule.calYear
        : f === 0
          ? // NOTE: The calendar year, also with `byWeekNumber`: `expand` reads the days of the
            // calendar year in those weeks.
            y - rule.year
          : f === 1
            ? (y - rule.year) * 12 + M - rule.month
            : f === 2
              ? (weekOf(day, rule.weekStart) - rule.week) / 7
              : // NOTE: A wall clock in a gap is the same time past it (`02:15` is `02:45` in a 30-minute
                // gap), so for the first `shift` after it its period is before the epoch's: a search
                // forward starts that much earlier. The wall clocks of the first pass of a repeated hour
                // are after the epoch's: a search back (`forward` false) ends that much later.
                mathFloor((from + offset(epoch) - moved) / (864e5 / perDay[f]!)) - rule.period;

      return mathMax(0, mathFloor(distance / interval));
    };

    const ascending = (a: number, b: number) => a - b;

    // NOTE: perf, the wall clocks of a day that doesn't match (see `expand`), no array each time.
    const none: number[] = [];

    /**
     * Instances by time, without duplicates (at the same moment).
     */
    const sortDates = (list: yugaType.Yuga<Id>[]): yugaType.Yuga<Id>[] =>
      list
        .toSorted((a, b) => a.$e - b.$e)
        .filter((date, at, sorted) => !at || date.$e !== sorted[at - 1]!.$e);

    /**
     * Whether an instance has a wall clock, to the second.
     */
    const sameWall = (date: yugaType.Yuga<Id>, wall: Wall): boolean => {
      const [y, M, D, h, m, s] = wallFields(date);

      return (
        y === wall[0] &&
        M === wall[1] &&
        D === wall[2] &&
        h === wall[3] &&
        m === wall[4] &&
        s === wall[5]
      );
    };

    /**
     * The epoch of a wall clock in the rule's time zone.
     *
     * NOTE: A wall clock the time zone skips moves forward by the length of the gap (RFC 5545
     * 3.3.5, the same as core's `fromWall`): 02:30 on a spring forward of New York is 03:30. It can
     * be the moment of a later wall clock (an hourly rule's 02:00 is 03:00). An all-day date is its
     * start of day, moved forward where the time zone skips midnight.
     */
    const epochAt = (rule: Compiled, wall: Wall): number => {
      const epoch = factory.$.fromWall(wall, rule.zone);

      // NOTE: The start keeps its offset, at a wall clock the time zone repeats it may be the later.
      return epoch < rule.start && epoch + 864e5 > rule.start && sameWall(rule.startInstance, wall)
        ? rule.start
        : epoch;
    };

    /**
     * The wall clock of UTC epoch milliseconds (see `wallsOn`).
     */
    const wallOf = (naive: number): Wall => {
      const day = mathFloor(naive / 864e5);
      const [y, M, D] = dateOf(day);
      // NOTE: perf, integers (small ones in V8, as the wall clocks of `expand`).
      const time = ((naive - day * 864e5) / 1e3) | 0;

      return [y, M, D, mathFloor(time / 3600), mathFloor(time / 60) % 60, time % 60, 0];
    };

    /**
     * The epochs of wall clocks in the rule's time zone, without duplicates (at the same moment),
     * in order: a moved wall clock can be after the next one (02:30 is 03:30, after 03:00).
     *
     * NOTE: perf, the wall clocks of a period are UTC epoch milliseconds, and the offset window is
     * read once for the ones in it (a period has one, or two around a transition): a wall clock two
     * days or more within it (further than any offset from a transition, see `fromWall`) is the
     * wall clock less the window's offset. The others take `epochAt`.
     *
     * @param clocks - The wall clocks as UTC epoch milliseconds.
     * @param from - Leave out the ones before it.
     */
    const instancesOf = (rule: Compiled, clocks: number[], from: number): number[] => {
      const epochs: number[] = [];
      // NOTE: perf, the epochs in order and without duplicates need no `Set` and no sort.
      let ordered = true;
      const { zone } = rule;
      let window: readonly number[] = [NaN, NaN, NaN];

      for (const naive of clocks) {
        // NOTE: A system time zone rule (no `zone`) is core's to read, and the ends of the range too.
        if (zone && mathAbs(naive) < 8.63e15 && !(naive >= window[0]! && naive < window[1]!)) {
          window = offsetWindow(naive, zone);
        }

        const epoch =
          naive - 1.728e8 >= window[0]! && naive + 1.728e8 < window[1]!
            ? naive - window[2]!
            : epochAt(rule, wallOf(naive));

        // NOTE: perf, no instance for a wall clock before `from`. Not a number past the range.
        if (epoch >= from) {
          ordered &&= !(epoch <= epochs.at(-1)!);
          epochs.push(epoch);
        }
      }

      return ordered ? epochs : [...new Set(epochs)].toSorted(ascending);
    };

    /**
     * The time around a transition (3 days, as UTC epoch milliseconds of the wall clocks) where a
     * wall clock may be moved by a gap, repeated, or out of the order of the wall clocks. Offsets
     * and gaps are under a day: further from any transition, a wall clock has the offset of its
     * side of them.
     */
    const margin = 2.592e8;

    /**
     * The wall clocks of a day as UTC epoch milliseconds in order, none when it doesn't match.
     * Faster than daily, the hour, minute and second of the period are the ones the rule leaves to
     * it (and the day matches).
     */
    const wallsOn = (
      rule: Compiled,
      day: number,
      hour: number,
      minute: number,
      second: number,
      days?: Set<number>
    ): number[] =>
      rule.f > 2 || (days ? days.has(day) : matches(rule, day))
        ? rule.times.map(
            ([h, m, s]) =>
              day * 864e5 +
              (h! < 0 ? hour : h!) * 36e5 +
              (m! < 0 ? minute : m!) * 6e4 +
              (s! < 0 ? second : s!) * 1e3
          )
        : none;

    /**
     * The epochs of the instances at the positions of `byPosition` in the days `first` to `last` of
     * a period, and the number of its wall clocks (not a number when they weren't all read).
     *
     * The positions count the instances of the wall clocks, in order and without duplicates. Away
     * from the transitions of the time zone (`margin`) a wall clock has an instance of its own, in
     * the order of the wall clocks. So the wall clocks are read from either end of the period up to
     * the furthest position (`1` reads the first day that matches, `-1` the last one), and only the
     * ones around a transition are converted to place them (a start at the later of a repeated time
     * is one), the others once picked.
     *
     * NOTE: perf, a period can have hundreds of wall clocks (the weekdays of a yearly rule) and a
     * few positions.
     *
     * @param zone - The time zone of the rule, the system's id when it has none.
     * @param hour - The hour, minute and second of a period faster than daily (see `wallsOn`).
     */
    const positionsOf = (
      rule: Compiled,
      zone: string,
      first: number,
      last: number,
      hour: number,
      minute: number,
      second: number,
      days?: Set<number>
    ): [epochs: number[], walls: number] => {
      const near: number[] = [];
      const epochs: number[] = [];
      let walls = NaN;

      // NOTE: The transitions within `margin` of the period (the ends of the offset windows of core).
      for (
        let window = offsetWindow(first * 864e5 - margin, zone);
        window[1] < last * 864e5 + 864e5 + margin;
        window = offsetWindow(window[1], zone)
      )
        near.push(window[1]);

      // NOTE: From the start of the period (`direction` 1), then from its end.
      for (const direction of [1, -1]) {
        const furthest = mathMax(...rule.byPosition!.map((position) => position * direction));
        // NOTE: The wall clocks in order, and the epochs of the ones converted (`exact`, their indexes).
        const values: number[] = [];
        const exact: number[] = [];
        let around: number[] = [];
        let previous = NaN;
        let count = 0;
        let day = direction > 0 ? first : last;

        // NOTE: The epochs around a transition in order and without duplicates, all after the wall
        // clocks before them and before the ones after them.
        const flush = () => {
          for (const epoch of around.length
            ? around.toSorted((a, b) => (a - b) * direction)
            : none) {
            // NOTE: Against the last epoch only (a wall clock as UTC can equal an epoch by chance).
            if (epoch !== previous && epoch === epoch) {
              exact.push(values.length);
              values.push((previous = epoch));
            }
          }

          around = [];
        };

        for (; values.length < furthest && day >= first && day <= last; day += direction) {
          const list = wallsOn(rule, day, hour, minute, second, days);

          count += list.length;

          // NOTE: perf, a loop rather than `toReversed` (a day that doesn't match has none).
          for (
            let at = direction > 0 ? 0 : list.length - 1;
            at >= 0 && at < list.length;
            at += direction
          ) {
            const wall = list[at]!;

            if (near.some((transition) => mathAbs(transition - wall) < margin)) {
              around.push(epochAt(rule, wallOf(wall)));
            } else {
              flush();
              values.push(wall);
            }
          }
        }

        flush();

        if (day < first || day > last) walls = count;

        for (const position of rule.byPosition!) {
          const at = position * direction - 1;

          if (at >= 0 && at < values.length) {
            epochs.push(exact.includes(at) ? values[at]! : epochAt(rule, wallOf(values[at]!)));
          }
        }
      }

      return [[...new Set(epochs)].toSorted(ascending), walls];
    };

    const gcdOf = (a: number, b: number): number => (b ? gcdOf(b, a % b) : a);

    const timed = (rule: Compiled): boolean =>
      !rule.cal &&
      rule.f > 3 &&
      !!(rule.byHour || (rule.f > 4 && rule.byMinute) || (rule.f > 5 && rule.bySecond));

    /**
     * The periods of a day of an hourly or faster rule that pass its time parts, read once.
     */
    const periodsOf = (rule: Compiled): number[] => {
      if (!rule.fit) {
        const { f } = rule;
        const unit = 86400 / perDay[f]!;

        rule.fit = [];

        for (let at = 0; at < perDay[f]!; at++) {
          const time = at * unit;

          if (
            (!rule.byHour || rule.byHour.includes(mathFloor(time / 3600))) &&
            (f < 5 || !rule.byMinute || rule.byMinute.includes(mathFloor(time / 60) % 60)) &&
            (f < 6 || !rule.bySecond || rule.bySecond.includes(time % 60))
          )
            rule.fit.push(at);
        }
      }

      return rule.fit;
    };

    /**
     * Whether a period of a rule with time parts can land on a time of day that passes them (the
     * times of its periods repeat every `perDay / gcd(interval, perDay)` of them), read once: a
     * rule that can't never has an occurrence.
     */
    const reaches = (rule: Compiled): boolean => {
      const step = gcdOf(rule.interval, perDay[rule.f]!);
      const phase = mod(rule.period, perDay[rule.f]!);

      return (rule.reach ??= periodsOf(rule).some((at) => (at - phase) % step === 0));
    };

    /**
     * The first period at or after `index` of a rule faster than daily whose time of day passes the
     * time parts and whose day matches, before `limit` (`Infinity` for none), or with `back` the
     * last one at or before `index` (`-1` for none).
     *
     * NOTE: The periods that land on a time of day `at` are one residue class of the index (the
     * time of a period moves by `interval` in `perDay` of them: a congruence, solved with the
     * inverse of `interval / gcd` from the extended Euclid algorithm), and their days move by
     * `interval / gcd` days from one to the next. So the days of a time of day are an arithmetic
     * progression, searched for the first that matches (at most 146,097 of them: the dates repeat
     * after that), and the work of an answer is the days it reads, not the periods.
     */
    const jump = (rule: Compiled, index: number, limit: number, back = false): number => {
      const { f, interval } = rule;
      const size = perDay[f]!;
      const step = gcdOf(interval, size);
      const modulus = size / step;
      const days = interval / step;
      const phase = mod(rule.period, size);
      const first = mathFloor(rule.period / size);
      let best = back ? -1 : limit;
      let [r0, r1, t0, t1] = [modulus, days % modulus, 0, 1];

      // NOTE: The inverse of `days` modulo `modulus`.
      while (r1) {
        const quotient = mathFloor(r0 / r1);

        [r0, r1, t0, t1] = [r1, r0 - quotient * r1, t1, t0 - quotient * t1];
      }

      const inverse = mod(t0, modulus);
      const span = 146097 / gcdOf(days, 146097);

      const fit = periodsOf(rule);

      // NOTE: The nearest day that matches (in the direction): no period of a time of day can be on one
      // between it and `index`, so a time of day starts from it. Going back it ends at the start (a
      // rule no day matches never gets here, see `compile`, so going forward finds one).
      let edge = mathFloor((rule.period + index * interval) / size);

      for (let left = 146097; left-- > 0 && !matches(rule, edge);) edge += back ? -1 : 1;

      if (back && edge < first) return -1;

      for (const at of fit) {
        if ((at - phase) % step === 0) {
          // NOTE: The period `near + tries * modulus` is on day `day + tries * days`.
          const near = mod(((at - phase) / step) * inverse, modulus);
          const day = first + mathFloor((phase + near * interval) / size);
          let tries = back
            ? mathMin(mathFloor((index - near) / modulus), mathFloor((edge - day) / days))
            : mathMax(0, mathCeil((index - near) / modulus), mathCeil((edge - day) / days));

          for (
            let left = span;
            left-- > 0 &&
            tries >= 0 &&
            (back ? near + tries * modulus > best : near + tries * modulus < best);
            tries += back ? -1 : 1
          ) {
            if (matches(rule, day + tries * days)) {
              best = near + tries * modulus;
              break;
            }
          }
        }
      }

      return back || best < limit ? best : Infinity;
    };

    // NOTE: Whether the last `expand` ended at a safety cap (`recurrenceConflicts` tells it from the end of a rule).
    let cut = false;

    // NOTE: Whether the search that just ran reached its answer: not when it ended at a cap. A rule no
    // day matches (`maximumIterations` is -1) ends at once without scanning, which is its answer.
    const decided = (): boolean => !cut;

    /**
     * The rule's occurrences in its periods `index` to `end` (excluded), from its start and up to
     * its `until`, without `count`, `dates` and `exclude`.
     *
     * Each period is expanded on its own (a year, a month, a week…): its days that match the date
     * parts, at each time of `times`, then `byPosition`. Wall clocks the time zone skips move
     * forward, an occurrence at the moment of an earlier one is left out.
     *
     * NOTE: perf, a period faster than daily that a date or time part rules out jumps to the first
     * period of the next day (or hour, or minute) that can match.
     *
     * @param scanned - The periods and the candidates (days and times) scanned since the last
     *   occurrence. Past `maximumIterations` or `maximumCandidates` the expansion ends.
     * @param from - An epoch the caller wants the occurrences at or after, some before it may be
     *   left out.
     * @yields The occurrences, in order.
     */
    function* expand(
      rule: Compiled,
      index: number,
      end = Infinity,
      scanned: [periods: number, candidates: number] = [0, 0],
      from = -Infinity
    ): Generator<yugaType.Yuga<Id>, void, undefined> {
      const { f, interval, times, byPosition } = rule;

      // NOTE: `byPosition` counts the occurrences before `from`.
      if (byPosition) from = -Infinity;
      // NOTE: A date `skip` moves forward is the first day of the next period: the period before the
      // first one asked for expands too (a start on the first of a month the day before carried to).
      if (rule.cal && rule.skip > 0 && f < 2) index--;

      // NOTE: The transitions of the system's time zone are its id's, the same as core's offsets (read
      // once, a secondly rule has thousands of periods).
      const zone = rule.zone ?? factory.tz.guess();

      // NOTE: Faster than daily, the last day checked (a day has many periods).
      let checked = NaN;
      let matched = false;
      // NOTE: The last occurrence, a moved wall clock can be at its moment or before it (the minutes of
      // a 30-minute gap are the next 30).
      let yielded = -Infinity;
      // NOTE: The period of the last occurrence: a whole cycle of periods after it without another
      // ends the rule (see `cycle`).
      let base = index;

      while (index < end) {
        if (index - base > rule.cycle) return;

        // NOTE: The safety caps end a search that finds nothing (a rule that never matches).
        if (scanned[0] > rule.maximumIterations || scanned[1] > rule.maximumCandidates) {
          cut = scanned[0] + scanned[1] > 0;

          return;
        }

        let first: number;
        let last: number;
        let hour = 0;
        let minute = 0;
        let second = 0;
        let next = index + 1;
        // NOTE: The days a period of a rule in its calendar expands to (see `imageOf`).
        let image: Set<number> | undefined;

        if (rule.cal && f < 2) {
          const at = f ? monthAt(rule, index * interval) : [rule.calYear + index * interval, 0];
          const calendarYear = at && rule.cal.year(at[0]!);

          if (!calendarYear) {
            // NOTE: The period before the first (see above) may be one the calendar can't read.
            if (index < 0) {
              index++;
              continue;
            }

            return;
          }

          const [days, set] = imageOf(rule, at[0]!, f ? at[1] : undefined);
          const month = calendarYear.months[at[1]!]!;

          image = set;
          first = f ? month.first : calendarYear.first;
          last = f ? month.first + month.length - 1 : calendarYear.end - 1;
          // NOTE: A day `skip` moves forward can be in the next period.
          if (days.length) {
            first = mathMin(first, days[0]!);
            last = mathMax(last, days.at(-1)!);
          }
          scanned[0]++;
        } else if (f < 3) {
          const year = rule.year + (f ? 0 : index * interval);
          // NOTE: A yearly rule's period starts in January.
          const month = f ? rule.month + index * interval : 0;

          // NOTE: A yearly rule with `byWeekNumber` expands the days of the calendar year in those weeks
          // (rrule.js's reading): a week across New Year has days in both years.
          first = f === 2 ? rule.week + index * interval * 7 : dayNumber(year, month, 1);
          last = f === 2 ? first + 6 : dayNumber(year, month + (f ? 1 : 12), 0);
          // NOTE: A weekly rule in a calendar ends at the first week wholly in a year it can't read,
          // as a yearly or monthly one does. A week across New Year keeps the days it can read.
          if (
            rule.cal &&
            !rule.cal.year(rule.cal.of(first)[0]) &&
            !rule.cal.year(rule.cal.of(last)[0])
          )
            return;
          scanned[0]++;
        } else {
          const perPeriod = 86400 / perDay[f]!;
          const period = rule.period + index * interval;
          const day = mathFloor(period / perDay[f]!);
          const time = (period - day * perDay[f]!) * perPeriod;

          first = last = day;
          hour = mathFloor(time / 3600);
          minute = mathFloor(time / 60) % 60;
          second = time % 60;

          if (day * 864e5 + time * 1e3 - 864e5 > rule.until) return;

          if (day !== checked) {
            checked = day;
            // NOTE: A rule in a calendar ends at the first day in a year it can't read.
            if (rule.cal && !rule.cal.year(rule.cal.of(day)[0])) return;
            matched = matches(rule, day);
            scanned[1]++;
          }

          // NOTE: The first period of the next day, hour or minute where a part doesn't match. A day
          // that doesn't match isn't a period scanned (`maximumCandidates` counts it), so a sparse rule
          // (February 29 on a Monday) goes on as long as a yearly one would.
          const skip = !matched
            ? 86400
            : f > 3 && rule.byHour && !rule.byHour.includes(hour)
              ? 3600 * (hour + 1)
              : f > 4 && rule.byMinute && !rule.byMinute.includes(minute)
                ? 3600 * hour + 60 * (minute + 1)
                : f > 5 && rule.bySecond && !rule.bySecond.includes(second)
                  ? time + 1
                  : -1;

          scanned[0] += +matched;

          if (skip >= 0) {
            index = mathMax(
              next,
              mathCeil(((day * 86400 + skip) / perPeriod - rule.period) / interval)
            );

            // NOTE: The skip above moved one period: with time parts, and a thousand and more days and times
            // read without an occurrence (a rare date and a time of day that meet far apart), the next
            // period that fits both is solved (`jump`), none is the rule's end.
            if (index === next && timed(rule) && scanned[1] > 2e3) {
              index = jump(rule, index, end);
              scanned[1]++;

              if (index === Infinity) return;
            } else if (
              matched &&
              index === next &&
              (interval * perPeriod >= 3600 || scanned[0] > 1e3)
            ) {
              // NOTE: A day that matches and a time that doesn't, with a step of an hour or more (or a
              // thousand periods without an occurrence): the periods repeat their times every
              // `86400 / gcd(step, 86400)` of them, the next that fits is read from them (none is the
              // rule's end, every period's time is one of them).
              // NOTE: Whether the period at `index + at` has a time the time parts allow.
              const fits = (at: number): boolean => {
                const t = mod(rule.period + (index + at) * interval, perDay[f]!) * perPeriod;

                return (
                  (f < 4 || !rule.byHour || rule.byHour.includes(mathFloor(t / 3600))) &&
                  (f < 5 || !rule.byMinute || rule.byMinute.includes(mathFloor(t / 60) % 60)) &&
                  (f < 6 || !rule.bySecond || rule.bySecond.includes(t % 60))
                );
              };
              const size = 86400 / gcdOf(interval * perPeriod, 86400);
              let at = 0;

              // NOTE: A window (`end`) is read to its end only.
              const limit = mathMin(size, end - index);

              while (at < limit && !fits(at)) at++;

              if (at === size) return;

              scanned[1]++;
              index += at;
            }

            continue;
          }
        }

        // NOTE: A day starts within a day of its epoch in any time zone (offsets are under 24 hours).
        if (first * 864e5 - 864e5 > rule.until) return;

        if (f < 3) scanned[1] += last - first + 1;

        let selected: number[];
        // NOTE: With `byPosition`, the wall clocks of the period, not a number when `positionsOf` didn't
        // read them all.
        let walls = 0;
        let found = false;
        let ended = false;

        if (byPosition) {
          [selected, walls] = positionsOf(rule, zone, first, last, hour, minute, second, image);
        } else {
          const list: number[] = [];

          // NOTE: perf, a day that ends over a day before `from` has none at or after it (offsets are
          // under 24 hours).
          for (let day = mathMax(first, mathFloor(from / 864e5) - 1); day <= last; day++) {
            // NOTE: perf, a day on a weekday the rule can't be on jumps to the next one it can.
            const skip = rule.skips[weekdayOf(day)]!;

            if (skip) {
              day += skip - 1;
              continue;
            }

            if (f > 2 || (image ? image.has(day) : matches(rule, day))) {
              for (const [h, m, s] of times) {
                list.push(
                  day * 864e5 +
                    (h! < 0 ? hour : h!) * 36e5 +
                    (m! < 0 ? minute : m!) * 6e4 +
                    (s! < 0 ? second : s!) * 1e3
                );
              }
            }
          }

          scanned[1] += list.length;
          selected = instancesOf(rule, list, from);
        }

        for (const epoch of selected) {
          if (epoch < rule.start || epoch <= yielded) continue;
          if ((ended = epoch > rule.until)) break;

          scanned[0] = scanned[1] = 0;
          base = index;
          yielded = epoch;
          found = true;

          yield dateIn(rule, epoch);
        }

        // NOTE: A period without an occurrence counts its wall clocks, the ones `positionsOf` didn't
        // read too.
        if (!found) {
          if (walls !== walls) {
            walls = 0;
            for (let day = first; day <= last; day++) {
              walls += wallsOn(rule, day, 0, 0, 0, image).length;
            }
          }

          scanned[1] += walls;
        }

        if (ended) return;

        index = next;
      }
    }

    /**
     * Epoch milliseconds read to the second (an RFC 5545 date-time).
     */
    const toSecond = (epoch: number): number => epoch - mod(epoch, 1e3);

    /**
     * Ends the reading of a rule: it is invalid (an "Invalid Recurrence").
     *
     * @throws { RangeError } Always, the constructor catches it.
     */
    const fail = (why?: yugaType.Recurrence.Reason | null): never => {
      // NOTE: `$y` is the rule's `reason`, without it the rule is `"unreadable"`.
      throw Object.assign(new RangeError("Invalid Recurrence"), { $y: why });
    };

    /**
     * The time zone of a `TZID`, one `Temporal` doesn't know is an invalid rule.
     */
    const zoneOfId = (id: string): string =>
      factory.$.zone({ zone: id }) ||
      factory.$.zone({ zone: zoneAliases.get(id.toLowerCase()) || id }) ||
      fail("unknown-zone");

    /**
     * A parsable's date, its text read in `zone`.
     */
    const readIn = (parsable: yugaType.Parsable<Id> | undefined, zone: string | undefined) => {
      // NOTE: The system's time zone is `undefined`, which a factory with a default zone reads as
      // its own: one without it reads the text of such a rule.
      const reader =
        zone === undefined && factory.tz.default()
          ? (system ??= factory.tz.default(null))
          : factory;

      return reader.tz(parsable, zone);
    };
    let system: yugaType.Factory<Id> | undefined;

    // NOTE: The wall clock something shows, as an instance in UTC: of a plain value or its text, of a
    // date in its own time zone, of a moment in the default one.
    const clockOf = (value: Given): yugaType.Yuga<Id> => {
      // NOTE: A moment (a number, a `Date`, a `Temporal.Instant`, text with a `Z` or a zone's name)
      // has no clock of its own: the one `yuga()` shows.
      const moment =
        typeof value === "string"
          ? /(\d\s*z|\b(gmt|utc|[ecmp][sd]t))(\[.*\])?\s*$/i.test(value)
          : typeof value !== "object" ||
            (!!value &&
              ("getTime" in value || "epochNanoseconds" in value || Array.isArray(value)));

      return (<{ $u: yugaType.Yuga<Id> }>(
        (<object>(
          (<yugaType.Factory<"plain">>(<object>factory)).plainDateTime(
            <never>(moment ? factory(<yugaType.Parsable>value) : value)
          )
        ))
      )).$u;
    };
    const wrap = (kind: "date" | "date-time", of: yugaType.Yuga<Id>): yugaType.Yuga<Id> =>
      (<{ $plain: (of: yugaType.Yuga<Id>, date: boolean) => yugaType.Yuga<Id> }>(
        (<object>factory)
      )).$plain(of, kind === "date");

    const readable = (epoch: number): number => (epoch === epoch ? epoch : fail());
    const epochOf = (parsable: yugaType.Parsable<Id>) => readable(factory.$.epoch(parsable));

    /**
     * A list option (set) as sorted numbers without duplicates, `null` when empty.
     *
     * @throws { RangeError } For a value that isn't an integer between `min` and `max` (or its
     *   negative, when `signed`).
     */
    const numbers = (
      value: number | readonly number[],
      min: number,
      max: number,
      signed: boolean
    ): number[] | null => {
      const list = [value].flat();

      for (const item of list) {
        const size = signed ? mathAbs(item) : item;

        if (!Number.isInteger(item) || size < min || size > max) {
          fail();
        }
      }

      return list.length ? [...new Set(list)].toSorted(ascending) : null;
    };

    /**
     * `byMonth` as numbers and leap months (`{ month, leap: true }`) sorted (a leap month after the
     * regular one), without duplicates, `null` when empty. Months go to 13 (Ethiopic's) and leap
     * months are for a rule with a calendar.
     *
     * @throws { RangeError } For a month that isn't an integer in range, a leap month without
     *   `calendar`.
     */
    const monthKey = (item: number | { month: number }) =>
      typeof item === "number" ? item * 2 : item.month * 2 + 1;

    const months = (
      value: NonNullable<yugaType.RecurrenceOptions["byMonth"]>,
      calendar: Calendar | undefined,
      start: yugaType.Yuga<Id>
    ): (number | { month: number; leap: true })[] | null => {
      const list = [value].flat();
      const normal: (number | { month: number; leap: true })[] = [];

      for (const item of list) {
        const object = typeof item === "object";
        const month = object ? item.month : item;
        // NOTE: `{ month: 5, leap: false }` is the plain 5, `leap` is a boolean or unset.
        const leap = object && item.leap === true;

        if (
          !Number.isInteger(month) ||
          !(calendar
            ? calendar.has(
                month,
                leap,
                calendar.of(dayNumber(start.year, start.month - 1, start.day))[0]
              )
            : month >= 1 && month <= 12 && !leap)
        )
          fail();

        normal.push(leap ? { month, leap: true } : month);
      }

      const sorted = normal.toSorted((a, b) => monthKey(a) - monthKey(b));

      return sorted.length
        ? sorted.filter((item, at) => !at || monthKey(item) !== monthKey(sorted[at - 1]!))
        : null;
    };

    /**
     * A `byDay` item as a rule reads it: a weekday, or an object of the weekday and its nth.
     *
     * @throws { RangeError } When it isn't a weekday, or its nth isn't between 1 and 53 (or -53 and
     *   -1).
     */
    const normalDay = (item: yugaType.RecurrenceDay): yugaType.RecurrenceNormalDay => {
      const object = typeof item === "object";
      const name = object ? item.weekday : item;
      const nth = object ? item.nth : undefined;

      if (
        !weekdays.includes(name) ||
        (nth !== undefined && (!Number.isInteger(nth) || !nth || mathAbs(nth) > 53)) ||
        // NOTE: An unknown key, such as the old `n`, is an invalid rule, not every weekday.
        (object && Object.keys(item).some((key) => key !== "weekday" && key !== "nth"))
      ) {
        fail();
      }

      return nth === undefined ? name : { weekday: name, nth };
    };

    // NOTE: perf, the codes of the weekdays (`MO`) in the order of `weekdays`.
    const dayCodes = weekdays.map((name) => name.slice(0, 2).toUpperCase());

    /**
     * A weekday of RRULE text (`"MO"`, `"-1FR"`) as a `byDay` item, one that isn't a weekday is
     * left for `normalDay` to fail.
     */
    const textDay = (text: string): yugaType.RecurrenceDay => {
      const code = text.slice(-2);
      const prefix = text.slice(0, -2);
      // NOTE: Letters of ASCII only (`ſ` is an `S` in upper case).
      const weekday =
        weekdays[
          code.charCodeAt(0) < 128 && code.charCodeAt(1) < 128
            ? dayCodes.indexOf(code.toUpperCase())
            : -1
        ]!;

      return prefix ? { weekday, nth: integer(prefix, 2) } : weekday;
    };

    /**
     * The RFC 5545 code of a `byDay` item (`"-1FR"`).
     */
    const dayCode = (day: yugaType.RecurrenceNormalDay): string =>
      typeof day === "object"
        ? `${day.nth}${dayCodes[weekdays.indexOf(day.weekday)]}`
        : dayCodes[weekdays.indexOf(day)]!;

    /**
     * The integer of text of an optional sign and up to `digits` digits (`+5`, `-12`), `NaN` when
     * it isn't one. It has no sign with `unsigned`.
     */
    const integer = (text: string, digits = Infinity, unsigned?: boolean): number => {
      const sign = +(!unsigned && (text.charCodeAt(0) === 43 || text.charCodeAt(0) === 45));

      if (text.length === sign || text.length - sign > digits) return NaN;

      for (let at = sign; at < text.length; at++) {
        const code = text.charCodeAt(at);

        if (code < 48 || code > 57) return NaN;
      }

      return +text;
    };

    /**
     * A positive integer option, `fallback` when unset (`undefined` or `null`).
     */
    const positive = (value: number | null | undefined, fallback: number | null = null) => {
      if (value == null) return fallback;
      return Number.isInteger(value) && value > 0 ? value : fail();
    };

    /**
     * An instance as an RFC 5545 date (`20240101`) or date-time (`20240101T090000`, UTC ones with a
     * `Z`), with its wall clock.
     */
    const icsDate = (instance: yugaType.Yuga<Id>, date?: boolean): string =>
      pad(instance.year, 4) +
      pad(instance.month) +
      pad(instance.day) +
      (date
        ? ""
        : `T${pad(instance.hour)}${pad(instance.minute)}${pad(instance.second)}${zoneOf(instance) === "UTC" ? "Z" : ""}`);

    /**
     * The number of `size` digits of text at a position, `NaN` when one isn't a digit.
     */
    const digitsAt = (text: string, at: number, size: number): number => {
      let value = 0;

      for (const end = at + size; at < end; at++) {
        const digit = text.charCodeAt(at) - 48;

        if (!(digit >= 0 && digit < 10)) return NaN;

        value = value * 10 + digit;
      }

      return value;
    };

    /**
     * An RFC 5545 date or date-time to epoch milliseconds: in UTC with a `Z`, otherwise in `zone`.
     * A date is the start of its day, or the last second of it with `end` (an inclusive `UNTIL`).
     *
     * @throws { RangeError } When it isn't one.
     */
    const readDate = (text: string, zone: string | undefined, end?: boolean): number => {
      const date = text.trim();
      const { length } = date;
      // NOTE: `20240101` or `20240101T090000`, with a `Z` for UTC (fixed positions, `T` and `Z` in
      // either case).
      const time = length > 8;
      const utc = length === 16;

      if (
        length !== 8 &&
        !(
          (length === 15 || utc) &&
          (date.charCodeAt(8) | 32) === 116 &&
          (!utc || (date.charCodeAt(15) | 32) === 122)
        )
      ) {
        fail();
      }

      const y = digitsAt(date, 0, 4);
      const M = digitsAt(date, 4, 2);
      const D = digitsAt(date, 6, 2);
      const h = time ? digitsAt(date, 9, 2) : 0;
      const m = time ? digitsAt(date, 11, 2) : 0;
      const s = time ? digitsAt(date, 13, 2) : 0;

      // NOTE: Not a number for a character that isn't a digit.
      if (!(y + M + D + h + m + s >= 0)) fail();

      const epoch = factory.$.fromWall(
        [y, M - 1, D + +(!time && !!end), h, m, s, 0],
        utc ? "UTC" : zone
      );

      return time ? epoch : epoch - +!!end * 1e3;
    };

    /**
     * The normalized options of a rule, and the index of its frequency.
     *
     * @throws { RangeError } When they aren't valid.
     */
    const normalize = (
      input: yugaType.RecurrenceOptions,
      strict?: boolean,
      carried?: boolean
    ): [options: Options, f: number, kind: Kind] => {
      const { frequency } = input;
      const name = typeof frequency === "string" ? frequency.toLowerCase() : "";
      let f = frequencies.indexOf(<(typeof frequencies)[number]>name);

      if (f < 0) f = frequencyUnits.indexOf(<string>factory.$.unit(frequency));
      // NOTE: `$day`: a date rule read in a time zone, for `conflicts` (see `$z`).
      const { $day: bound, $wall } = <{ $day?: boolean; $wall?: yugaType.Yuga<Id> }>input;
      // NOTE: RFC 5545 has no rule faster than a day for dates.
      if (f < 0 || ((input.allDay || (<Given>input.start)?.$plain === "date") && f > 3)) fail();

      // NOTE: A plain start, or `allDay`, is a rule without a time zone: it is expanded in UTC.
      const begin = <Given>input.start;
      const kind: Kind =
        input.allDay || begin?.$plain === "date" ? "date" : begin?.$plain && "date-time";
      const base = <yugaType.Yuga>(
        (<object>(
          (kind
            ? clockOf(begin)
            : factory.isYuga(input.start)
              ? input.start
              : factory(<yugaType.Parsable>input.start))
        ))
      );

      // NOTE: An invalid start passes its own reason on.
      if (!base.isValid()) fail((<yugaType.Yuga.Invalid>(<object>base)).reason);

      const { $z: zone } = base;
      // NOTE: A start of another factory takes a chosen locale, as any date given to this one. The
      // rule's own start (`with`, `locale`) keeps its own.
      const locale = (kind || input.start instanceof Yuga ? base : <yugaType.Yuga>factory(base)).$l;
      const days = bound || kind === "date";
      // NOTE: Every date is in the rule's time zone and locale, to the second (at its start of day in an
      // all-day rule).
      const instance = (given: yugaType.RecurrenceDate<Id>, read = epochOf) => {
        const parsable = <yugaType.Parsable<Id>>given;
        // NOTE: RFC 5545's calendar is the ISO one, the chronology of the start is dropped
        // (`yugajs/addons/chronology`).
        const date = Yuga.create(toSecond(read(parsable)), zone, locale, "iso8601");

        // NOTE: RFC 5545 writes the years 0000 to 9999.
        if (date.year < 0 || date.year > 9999) fail("out-of-range");

        return days ? date.startOf("day") : date;
      };
      // NOTE: RFC 5545 reads `RDATE`, `EXDATE` and `UNTIL` in the start's time zone: a wall clock (a string
      // without an offset) is read in it, as `yuga.tz(parsable, zone)` does (a gap or overlap resolves
      // the same), a moment keeps its own.
      const inZone = (parsable: yugaType.Parsable<Id>) => {
        const date = <yugaType.Yuga.Unchecked>(
          (kind
            ? clockOf(<Given>parsable)
            : (<Given>parsable)?.$plain
              ? readIn(String(parsable), zone)
              : readIn(parsable, zone))
        );

        return date.isValid() ? factory.$.epoch(date) : fail(date.reason);
      };

      const start = instance(base);
      // NOTE: The calendar date of a date without a time, `YYYY-MM-DD`: a whole day of a rule with a time.
      const dayIn = (given: Given): string | undefined =>
        // NOTE: perf, an instance is no date without a time, and its text is slow to write.
        !days && !factory.isYuga(given) && dateOnly.test(String(given))
          ? (<yugaType.Yuga<Id>>(<object>readIn(String(given), "UTC"))).format("YYYY-MM-DD")
          : undefined;
      // NOTE: A date without a time ends a rule with a time after that day, and before it when the
      // zone skipped it.
      const endOf = (given: yugaType.RecurrenceDate<Id>) => {
        const date = instance(given, inZone);
        const day = dayIn(<Given>given);

        return day ? Yuga.create(boundsOf(day, zone)[1]! - 1000, zone, locale, "iso8601") : date;
      };
      const options = <Mutable<Options>>{
        frequency: frequencies[f],
        start,
        interval: positive(input.interval, 1),
        count: positive(input.count),
        until: input.until == null ? null : endOf(input.until),
      };

      // NOTE: RFC 7529: the calendar of the date parts, and what to do with a date it doesn't have.
      // Without a calendar, `skip` is ignored, and invalid in a strict rule.
      const calendar =
        input.calendar == null
          ? undefined
          : (calendarOf(input.calendar, Yuga, factory.$.daysInMonth) ?? fail());
      const skip = input.skip?.toLowerCase();

      if (
        (input.skip != null && skip !== "omit" && skip !== "backward" && skip !== "forward") ||
        (strict && !calendar && skip !== "omit" && input.skip != null)
      ) {
        fail();
      }

      options.calendar = calendar?.id ?? null;
      options.skip = calendar && skip ? <yugaType.RecurrenceSkip>skip : "omit";

      for (const [key, , min, max, signed] of lists) {
        // NOTE: `never`, a write through a union of keys needs the intersection of their types.
        // NOTE: perf, a part that isn't set (nearly all of them) is none. So is a time part of an
        // all-day rule, RFC 5545 3.3.10: "MUST be ignored" with a `DATE` start.
        options[key] = <never>(input[key] == null ||
        (days && (key === "byHour" || key === "byMinute" || key === "bySecond"))
          ? null
          : key === "byDay"
            ? // NOTE: An empty list is no list, as with the other keys.
              [input.byDay].flat().length
              ? [
                  ...new Map(
                    [input.byDay].flat().map((item) => {
                      const day = normalDay(item!);

                      return [dayCode(day), day];
                    })
                  ).values(),
                ]
              : null
            : key === "byMonth"
              ? months(input.byMonth!, calendar, start)
              : numbers(
                  input[key],
                  min,
                  // NOTE: A day of the year counts in the calendar's year, 13 months of 30 days at most.
                  key === "byYearDay" && calendar && !calendar.gregorian ? 390 : max,
                  signed
                ));
      }

      // NOTE: Weeks are ISO's, a calendar that isn't Gregorian has none.
      if (calendar && !calendar.gregorian && options.byWeekNumber) fail();

      const weekStart = (options.weekStart = <yugaType.RecurrenceWeekday>(
        normalDay(input.weekStart ?? "monday")
      ));

      // NOTE: RFC 5545 has no rule with both `COUNT` and `UNTIL`, nor with an nth weekday along with
      // `BYWEEKNO` (a week has one of each weekday).
      if (
        typeof weekStart === "object" ||
        (options.count && options.until) ||
        (options.byWeekNumber && options.byDay?.some((day) => typeof day === "object"))
      ) {
        fail();
      }

      // NOTE: Strict: the rules of RFC 5545 3.3.10 for which parts go with which frequency (`yearly` is
      // 0, `monthly` 1, `weekly` 2 and `daily` 3).
      if (
        strict &&
        ((options.byWeekNumber?.length && f) ||
          (options.byYearDay?.length && f > 0 && f < 4) ||
          (options.byMonthDay?.length && f === 2) ||
          (options.byDay?.some((day) => typeof day === "object") && f > 1) ||
          (options.byPosition?.length &&
            !lists.some(([key]) => key !== "byPosition" && options[key]?.length)))
      ) {
        fail();
      }

      const dates = (list?: readonly yugaType.Parsable[]) =>
        sortDates((list ?? []).map((date) => instance(date, inZone)));

      options.dates = dates(<yugaType.Parsable<Id>[] | undefined>input.dates);
      const exact: yugaType.Yuga<Id>[] = [];
      const wholes: string[] = [];
      const spans: Skipped[] = [];

      for (const given of <Given[]>(<object>(input.exclude ?? []))) {
        const text = typeof given === "string";

        if (text ? intervalText.test(given) : typeof given === "object" && "end" in given) {
          const span = <{ isValid?(): boolean; reason: yugaType.Recurrence.Reason }>(<object>given);

          if (text) {
            const [from, to] = boundsOf(given, zone).map(readable);

            if (to! < from!) fail("end-before-start");
          } else if (!span.isValid!()) fail(span.reason);

          spans.push(<Skipped>(<object>given));
          continue;
        }

        const date = instance(given, inZone);
        const day = dayIn(given);

        if (day) wholes.push(day);
        else exact.push(date);
      }

      options.exclude = [...sortDates(exact), ...new Set(wholes), ...spans];
      options.overrides = (input.overrides ?? [])
        .map((given) => {
          const { date, start: moved, duration } = given;
          const at = instance(date, inZone);
          const own = {
            date: at,
            start: moved === undefined ? at : instance(moved, inZone),
            duration:
              duration == null ? null : <yugaType.RecurrenceIsoDuration>durationOf(duration),
          };

          if (movers.has(given) || own.start.$e !== at.$e) movers.add(own);

          return own;
        })
        .toSorted((a, b) => a.date.$e - b.date.$e);

      const twice = ({ date }: { date: yugaType.Yuga<Id> }, at: number) =>
        date.$e === options.overrides[at + 1]?.date.$e;

      // NOTE: Carried ones can come onto one date (`allDay`), the last of them stays.
      if (options.overrides.some(twice)) {
        if (!carried) fail();

        options.overrides = options.overrides.filter((own, at) => !twice(own, at));
      }

      options.includeStart = !!input.includeStart;
      options.allDay = days;
      if ($wall) (<{ $wall?: yugaType.Yuga<Id> }>options).$wall = $wall;
      // NOTE: The caps of a Gregorian rule default to the guard of its long cycles (200,000 periods and
      // 2,000,000 days and times), those of a rule in a calendar to 10,000 and 1,000,000. A cap given is
      // used as it is on either, at most 200,000 and 2,000,000, so a query ends within a second (and
      // fits in memory) however high it is set. Each other cap is at most twice its default.
      options.maximumIterations = mathMin(
        positive(input.maximumIterations, calendar ? 1e4 : 2e5)!,
        2e5
      );
      options.maximumCandidates = mathMin(
        positive(input.maximumCandidates, calendar ? 1e6 : 2e6)!,
        2e6
      );
      options.maximumOccurrences = mathMin(positive(input.maximumOccurrences, 1e5)!, 2e5);

      options.duration =
        input.duration == null ? null : <yugaType.RecurrenceIsoDuration>durationOf(input.duration);

      // NOTE: An override's length that is the rule's changes nothing.
      const same = lengthOf(options);

      options.overrides.forEach((own) => {
        if (own.duration === same) (<Mutable<typeof own>>own).duration = null;
      });

      return [options, f, kind];
    };

    /**
     * Whether a valid rule has no end: no `count`, no `until`, and a day it matches (a rule no day
     * matches has no occurrences, see `compile`).
     */
    const endless = ({ $r, $i }: Recurrence): boolean =>
      $r?.maximumIterations >= 0 && !$i.count && !$i.until;

    // oxlint-disable-next-line typescript/no-unsafe-declaration-merging
    interface Recurrence extends yugaType.RecurrenceMembers<Id> {}
    // oxlint-disable-next-line typescript/no-unsafe-declaration-merging
    class Recurrence extends RuleBase {
      declare or: yugaType.ValueClass<yugaType.Recurrence, yugaType.Recurrence.Reason>["or"];

      declare $i: Options;
      declare $k: Kind;
      declare $v?: yugaType.RecurrenceRule<Id>;
      // NOTE: The days and milliseconds of the duration, for the interval addon.
      declare $u: [number, number] | null;
      // NOTE: The window of an occurrence, `$u` or one calendar day for an all-day rule without a
      // duration (RFC 5545), which ends at the start of the next day (a day whose midnight is skipped by a
      // DST change starts later than 00:00, and is shorter than 24 hours). `recurrenceConflicts` reads it too.
      declare $a: [number, number] | null;
      // NOTE: The compiled rule (`undefined` when invalid).
      declare $r: Compiled;
      // NOTE: Whether the rule was made strict: `with` (so `tz` and `locale`) checks the same.
      declare $s: boolean;
      // NOTE: Why the rule is invalid, only an invalid one has it (see `fail`).
      declare $y: yugaType.Recurrence.Reason | undefined;

      constructor(
        text: string | yugaType.RecurrenceOptions,
        at?: yugaType.Parsable<Id>,
        strict?: boolean,
        // NOTE: Whether the overrides come from another rule (`with`): those that no longer name an
        // occurrence are dropped.
        carried?: boolean
      ) {
        super();

        // NOTE: An invalid rule (RFC 5545 text or options it can't read) has the options as given and
        // no compiled rule, the same as an invalid date: every query finds nothing.
        let input = <yugaType.RecurrenceOptions>(typeof text === "string" ? {} : text);

        this.$u = this.$a = null;
        this.$s = !!strict;

        try {
          let changes: Change[] = [];
          let periods: Period[] = [];

          if (typeof text === "string") [input, changes, periods] = parse(text, at, strict);
          else if (at !== undefined) input = { ...text, start: at };

          const [options, f, kind] = normalize(input, strict, carried);

          this.$k = kind;

          this.$i = options;
          this.$u = options.duration ? unpack(options.duration) : null;
          this.$a = this.$u ?? (options.allDay ? [1, 0] : null);
          if (changes.length || periods.length) {
            // NOTE: A rule of its own, what this one reads is cached on the object.
            // NOTE: A plain start again, so the rule keeps its kind.
            const own = kind ? { ...options, start: wrap(kind, options.start) } : options;
            const edited = changedBy(
              new Recurrence(<yugaType.RecurrenceOptions>(<object>own)),
              changes,
              periods
            );

            this.$i = edited.$i;
            this.$k = edited.$k;
            this.$r = edited.$r || fail(edited.$y);
          } else {
            this.$r = compile(options, f);

            if (options.overrides.length) override(this, carried);
          }
        } catch (error) {
          // NOTE: Without `Temporal` core's `ReferenceError` is thrown: a missing polyfill isn't the
          // input's fault, and would pass unnoticed.
          if (error instanceof ReferenceError) throw error;

          // NOTE: An override that names no occurrence is read on the compiled rule.
          if (this.$r) this.$r = <never>undefined;
          this.$y = (<{ $y?: yugaType.Recurrence.Reason } | null>error)?.$y;
          // NOTE: The options as given (an object, so reading an option of an invalid rule doesn't throw).
          this.$i = <Options>input;
        }
      }

      // NOTE: What an argument or a result is in a rule of this kind.
      $out(date: yugaType.Yuga<Id>): yugaType.Yuga<Id> {
        return this.$k ? wrap(this.$k, date) : date;
      }
      $map(dates: yugaType.Yuga<Id>[]): yugaType.Yuga<Id>[] {
        return this.$k ? dates.map((date) => wrap(this.$k!, date)) : dates;
      }
      *$each(from: number): Generator<yugaType.Yuga<Id>, void, undefined> {
        for (const date of stream(this, from)) yield wrap(this.$k!, date);
      }

      // NOTE: The class is typed as the zoned rule, what it gives in the others is cast.
      get kind(): "zoned" {
        // NOTE: `undefined` for an invalid rule, as its type says.
        return <"zoned">(this.$r ? (this.$k ?? "zoned") : undefined);
      }

      get options(): yugaType.RecurrenceRule<Id> {
        const options = this.$i;

        if (!this.$k || !this.$r) return <yugaType.RecurrenceRule<Id>>(<object>options);

        const out = (date: yugaType.Yuga<Id>) => wrap(this.$k!, date);

        return (this.$v ??= <yugaType.RecurrenceRule<Id>>(<object>{
          ...(<yugaType.RecurrenceRule<Id>>(<object>options)),
          start: out(options.start),
          until: options.until && out(options.until),
          dates: options.dates.map(out),
          exclude: <never>options.exclude.map((date) => (isExact(date) ? out(date) : date)),
          overrides: options.overrides.map((own) => ({
            date: out(own.date),
            start: out(own.start),
            duration: own.duration,
          })),
        }));
      }

      // NOTE: For `conflicts`, which reasons about single moments: the rule with each one its
      // days and intervals skip excluded, `null` for more than can be listed.
      // NOTE: The occurrences the days and intervals of `exclude` skip, for `toString`, `humanize` and
      // the conflicts addon: at most `most`, and one more when there are more.
      $sk(most = 1e6): yugaType.Yuga<Id>[] {
        const rule = this.$r;
        const list: yugaType.Yuga<Id>[] = [];
        // NOTE: An override wins over a skipped day, as over an excluded date.
        const full = (date: yugaType.Yuga<Id>) =>
          !rule.targets?.has(date.$e) && list.push(date) > most;

        for (const [from, to] of rule.gaps ?? []) {
          for (const instance of ruleFrom(this, from)) {
            if (instance.$e >= to) break;
            if (full(instance)) return list;
          }

          for (const date of rule.dates) {
            if (date.$e >= from && date.$e < to && full(date)) return list;
          }
        }

        return list;
      }

      $capped(): boolean {
        return !!expansions.get(this)?.capped;
      }

      // NOTE: The moment of a date a query takes: a wall-clock value (a string without an offset) is
      // read in the rule's time zone, the start's, as `dates`, `exclude` and `until` are. `NaN` for a
      // date it can't read, and for an invalid rule. The interval addon's `intervals` reads through it.
      // NOTE: Occurrences are whole seconds, so a moment with microseconds or nanoseconds is between
      // two milliseconds: `up` gives the one after it, for a bound that is at or after it (`>=`,
      // or `<` as its end), without it the one before.
      $q(date: yugaType.Parsable<Id> | undefined, up?: boolean): number {
        if (!this.$r) return NaN;

        const moment = this.$mt(date);

        return moment.$e + (up && moment.$n ? 1 : 0);
      }

      // NOTE: perf, an instance is its own moment.
      $mt(date: yugaType.Parsable<Id> | undefined): yugaType.Yuga<Id> {
        if (this.$k) return clockOf(<Given>date);
        if (factory.isYuga(date)) return <yugaType.Yuga<Id>>date;

        return <yugaType.Yuga<Id>>(
          readIn((<Given>date)?.$plain ? String(date) : date, this.$i.start.$z)
        );
      }

      $rv(from: yugaType.Parsable<Id>, to: yugaType.Parsable<Id>): boolean {
        if (!this.$r) return false;

        const start = this.$mt(from);
        const end = this.$mt(to);

        return start.$e === end.$e && start.$n > end.$n;
      }

      duration(date?: yugaType.Parsable<Id>): yugaType.RuleDuration<Id> | null {
        let text: string | null = this.$r && this.$u ? this.$i.duration! : null;

        if (date !== undefined) {
          const at = this.$t(date);

          if (at !== at || !occurs(this, at)) return null;

          const own = this.$r.lengths?.get(at);

          if (own) text = writeDuration(own);
        }

        // NOTE: Checked at the read, not when installed, so the order of the addons doesn't matter.
        return <yugaType.RuleDuration<Id> | null>(
          (text && durations().duration ? durations().duration!(text) : text)
        );
      }

      // NOTE: The epoch of an occurrence a date names, read as the `dates` of the rule are. `NaN` for
      // one it can't read, and for an invalid rule.
      $t(date: yugaType.Parsable<Id>): number {
        const epoch = this.$q(date);

        if (epoch !== epoch) return NaN;

        const { start, allDay } = this.$i;
        const at = Yuga.create(toSecond(epoch), start.$z, start.$l, "iso8601");

        return (allDay ? at.startOf("day") : at).$e;
      }

      // NOTE: The end of the window of an occurrence (excluded): the days of its length are calendar
      // days, the ones of the default window of an all-day rule end at the start of a day.
      // `recurrenceConflicts` and the interval addon read it too.
      $f(instance: yugaType.Yuga<Id>): number {
        const own = this.$r.lengths?.get(instance.$e);
        const [days, ms] = own ?? this.$a ?? [0, 0];

        if (!days) return instance.$e + ms;

        const next = instance.add(<0>days, "d");
        const shifted = (own || this.$u ? next : next.startOf("day")).$e;

        return (shifted === shifted ? shifted : instance.$e + days * 864e5) + ms;
      }

      // NOTE: The occurrences with a length of their own that start before `before` and end at or
      // after `least`, in order: a search that looks back by the rule's length misses the longer ones.
      $o(before: number, least: number): yugaType.Yuga<Id>[] {
        const found: yugaType.Yuga<Id>[] = [];

        for (const [at, [days, ms]] of this.$r.lengths ?? []) {
          // NOTE: perf, 3 days to spare for the clock changes before the exact end is read.
          if (at < before && at + days * 864e5 + ms + 2.592e8 >= least) {
            const instance = dateIn(this.$r, at);

            if (this.$f(instance) >= least) found.push(instance);
          }
        }

        return sortDates(found);
      }

      // NOTE: Not in the class's type: only a `Recurrence.Invalid` has `reason` there.
      /**
       * @internal
       */
      get reason(): yugaType.Recurrence.Reason | null {
        return this.$r ? null : (this.$y ?? "unreadable");
      }

      isValid(): this is yugaType.Recurrence<Id, "zoned"> {
        return !!this.$r;
      }

      next(
        after?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): yugaType.Yuga<Id> | null;
      next(
        after: yugaType.Parsable<Id> | undefined,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): yugaType.RecurrenceFind<Id>;
      next(
        after?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id> | null | yugaType.RecurrenceFind<Id>;
      next(
        after?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id> | null | yugaType.RecurrenceFind<Id> {
        const from = this.$q(after, inclusive);
        let date: yugaType.Yuga<Id> | null = null;

        retry(this, (rule) => {
          cut = false;
          date = null;

          date = firstFrom(rule, inclusive ? from : from + 1);

          return cut;
        });

        if (date) date = this.$out(date);

        return options?.decided ? { date, decided: decided() } : date;
      }

      previous(
        before?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): yugaType.Yuga<Id> | null;
      previous(
        before: yugaType.Parsable<Id> | undefined,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): yugaType.RecurrenceFind<Id>;
      previous(
        before?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id> | null | yugaType.RecurrenceFind<Id>;
      previous(
        before?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id> | null | yugaType.RecurrenceFind<Id> {
        // NOTE: The last occurrence before `to` (excluded).
        const to = this.$q(before, !inclusive) + +!!inclusive;
        let result: yugaType.Yuga<Id> | undefined;

        cut = false;

        if (this.$r && to === to) {
          const { dates } = this.$r;

          retry(this, (rule) => {
            cut = false;
            result = rulePrevious(rule, to);

            // NOTE: perf, a skipped span is passed in one step.
            while (result && isExcluded(rule.$r, result.$e)) {
              const at: number = result.$e;

              result = rulePrevious(rule, spanOf(rule.$r, at)?.[0] ?? at);
            }

            return cut;
          });

          // NOTE: perf, dates are sorted, the last one before `to` that isn't excluded.
          for (let at = dates.length - 1; at >= 0; at--) {
            const date = dates[at]!;

            if (date.$e < to && !isExcluded(this.$r, date.$e)) {
              if (!result || date.$e > result.$e) result = date;
              break;
            }
          }
        }

        const date = result ? this.$out(result) : null;

        return options?.decided ? { date, decided: decided() } : date;
      }

      // NOTE: The types of `from` and `to` are open for the interval addon's range.
      between(
        from: yugaType.Parsable<Id>,
        to?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: false | undefined }
      ): yugaType.Yuga<Id>[];
      between(
        from: yugaType.Parsable<Id>,
        to: yugaType.Parsable<Id> | undefined,
        inclusive: boolean | undefined,
        options: { decided: true }
      ): yugaType.RecurrenceFindAll<Id>;
      between(
        from: yugaType.Parsable<Id>,
        to?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id>[] | yugaType.RecurrenceFindAll<Id>;
      between(
        from: yugaType.Parsable<Id>,
        to?: yugaType.Parsable<Id>,
        inclusive?: boolean,
        options?: { decided?: boolean | undefined }
      ): yugaType.Yuga<Id>[] | yugaType.RecurrenceFindAll<Id> {
        const dates = this.$b(from, to, !!inclusive, !!inclusive);

        return options?.decided ? { dates, decided: decided() } : dates;
      }

      // NOTE: For the interval addon (see `wire` in it), which reads an interval as the range of
      // `between` (its start in, its end out) and adds `intervals`.
      $b(
        from: yugaType.Parsable<Id>,
        to: yugaType.Parsable<Id> | undefined,
        startIncluded: boolean,
        endIncluded: boolean
      ): yugaType.Yuga<Id>[] {
        const start = this.$q(from, startIncluded);
        const end = this.$q(to, !endIncluded);
        const result: yugaType.Yuga<Id>[] = [];

        cut = false;

        // NOTE: An invalid `to` (`NaN`) has none, and no search to cut.
        if (end !== end) return result;

        retry(this, (rule) => {
          cut = false;
          result.length = 0;

          // NOTE: A number the stream only compares, never read as a date (one past the latest is fine).
          for (const instance of stream(rule, startIncluded ? start : start + 1)) {
            if (!(instance.$e < end || (endIncluded && instance.$e === end))) break;

            // NOTE: So does `maximumOccurrences` (the same as `all`), with one more in the range.
            if (result.length >= this.$r.maximumOccurrences) {
              cut = true;
              break;
            }

            result.push(instance);
          }

          // NOTE: A list cut at `maximumOccurrences` is cut by the rule's too.
          return cut && result.length < this.$r.maximumOccurrences;
        });

        return this.$map(result);
      }

      all(limit?: number): yugaType.Yuga<Id>[] {
        const result: yugaType.Yuga<Id>[] = [];
        // NOTE: `NaN` for an invalid rule, and for a limit that isn't a number.
        const most = mathMin(factory.$.number(limit ?? Infinity), this.$r?.maximumOccurrences);

        if (!(most > 0)) return result;

        for (const instance of stream(this, -Infinity)) {
          if (result.push(instance) >= most) break;
        }

        return this.$map(result);
      }

      iterate(from?: yugaType.Parsable<Id>): Generator<yugaType.Yuga<Id>, void, undefined> {
        const at = from === undefined ? -Infinity : this.$q(from, true);

        return this.$k ? this.$each(at) : stream(this, at);
      }

      [Symbol.iterator](): Generator<yugaType.Yuga<Id>, void, undefined> {
        return this.$k ? this.$each(-Infinity) : stream(this, -Infinity);
      }

      contains(date: yugaType.Parsable<Id>, unit?: yugaType.Unit | "isoWeek"): boolean {
        if (!this.$r) return false;

        const moment = this.$mt(date);
        const epoch = moment.$e;

        if (epoch !== epoch) return false;

        const { $z, $l } = this.$i.start;

        let first = epoch;
        let last = epoch;
        // NOTE: The microseconds and nanoseconds left of the moment, or of the start of its unit.
        let rest = moment.$n;

        if (unit != null) {
          // NOTE: The unit of the date in the rule's time zone and locale (`NaN` for a unit it can't
          // read).
          const day = Yuga.create(epoch, $z, $l, "iso8601", moment.$n);
          const unitStart = day.startOf(unit);

          first = unitStart.$e;
          rest = unitStart.$n;
          last = day.endOf(unit).$e;

          if (first !== first || last !== last) return false;
        }

        const [days, ms] = this.$a || [0, 0];
        const rule = uncapped(this);

        // NOTE: Where a start must be to be in the unit, or at the date: past `first` when the moment
        // is after it by microseconds or nanoseconds.
        const next = rest ? first + 1 : first;

        // NOTE: A longer occurrence from before that, its window is open at its end.
        if (this.$o(next, first + 1).length) return true;

        // NOTE: Occurrences of no length: the first one at or after the start of the unit is in it
        // when it isn't after its end (or at the date itself, without a unit).
        if (!days && !ms) {
          // NOTE: An occurrence with a length of its own starts in the unit, or is found above.
          for (const instance of stream(rule, next)) return instance.$e <= last;

          return false;
        }

        // NOTE: An occurrence with a duration is a window, `[start, end)`, and a date is in it, or a unit
        // overlaps it (a window that ends where the unit starts doesn't), so the first one that can is a
        // duration before the unit: the days of a window are calendar days in the rule's zone, so the
        // look-back takes them off the same way (or by their length in time when that is further, a
        // skipped day), with an hour to spare for a DST change in the milliseconds. Not before the
        // earliest date, a look-back that long would be unreadable.
        const latest = first - ms;
        const back = days
          ? mathMin(
              Yuga.create(latest, $z, $l, "iso8601").subtract(<0>days, "d").$e,
              latest - days * 864e5
            )
          : latest;

        for (const instance of stream(
          rule,
          mathMax(-8.64e15, (back === back ? back : latest - days * 864e5) - 36e5)
        )) {
          if (instance.$e > last) break;

          // NOTE: One that starts in the unit is in it, with a length of no time too.
          if (instance.$e >= next || this.$f(instance) > first) return true;
        }

        return false;
      }

      get count(): number {
        return endless(this) ? Infinity : this.all().length;
      }

      // NOTE: `quiet` is for the changes the rule makes itself, which warn about nothing.
      with(options: Changes, quiet?: boolean): Recurrence {
        // NOTE: An invalid rule stays invalid, the same as an invalid date.
        if (!this.$r) return this;

        // NOTE: A rule without a time zone keeps being one (`tz` gives it a zone), a new start is
        // read by the clock it shows, as every date given to it.
        const start =
          this.$k &&
          wrap(
            "date-time",
            clockOf(<Given>(options && "start" in options ? options.start : this.$i.start))
          );

        const rule = this.$w({ ...options, ...(start && { start }) });

        try {
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          const dev = process.env.NODE_ENV !== "production";

          if (dev && !quiet && options.exclude) warnTimes(rule);
        } catch {}

        return rule;
      }

      // NOTE: `with`, a start taken as it is.
      $w(options: Changes): Recurrence {
        return new Recurrence(
          <yugaType.RecurrenceOptions>(<object>{ ...this.$i, ...options }),
          undefined,
          this.$s,
          !options?.overrides
        );
      }

      // NOTE: The rule with every date of its options moved by `to`, an all-day one keeps its dates.
      // `exclude` and `overrides` stay on their occurrences (see `rezoned`).
      $m(
        to: (date: yugaType.Yuga<Id>, keepLocalTime: boolean) => yugaType.Yuga<Id>,
        keepLocalTime?: boolean,
        bind?: boolean
      ): Recurrence {
        // NOTE: A date rule has no zone to move to, `bind` gives it one (see `$z`).
        if (!this.$r || (this.$k === "date" && !bind)) return this;

        const { start, until, dates, exclude, overrides } = this.$i;
        const keep = !!(keepLocalTime || this.$k);
        const move = (date: yugaType.Yuga<Id>) => to(date, keep);
        const changed = { start: move(start), until: until && move(until), dates: dates.map(move) };
        const exact = exactOf(exclude);
        const carried =
          exact.length || overrides.length
            ? rezoned(this, changed, to, keep, bind)
            : { exclude: [], overrides: [] };
        const skipped = <Skipped[]>exclude.filter((date) => !isExact(date));

        if (!skipped.length) return this.$w({ ...(bind && this.$bd()), ...changed, ...carried });

        // NOTE: Days and intervals of plain dates are dates of a calendar, `keep` keeps them. Else they
        // stay the same moments, as excluded dates do: written as the text of an interval.
        const rest = skipped.map((item) => {
          // NOTE: Text with an offset is of moments.
          const calendar = !/T.*(Z|[+-]\d)/.test(String(item));

          if (calendar === keep) return item;

          return boundsOf(item, start.$z)
            .map((at) => {
              const moved = keep && move(Yuga.create(at, start.$z, start.$l, "iso8601")).$e;

              // NOTE: Past the latest moment there is nothing to move to.
              return new Date(moved || at).toISOString();
            })
            .join("/");
        });

        return this.$w({
          ...(bind && this.$bd()),
          ...changed,
          ...carried,
          exclude: <never>[...(carried.exclude ?? []), ...rest],
        });
      }

      // NOTE: The options of a rule read in a time zone, for `conflicts` (see `$z`).
      $bd(): object {
        return { $wall: this.$i.start, ...(this.$k === "date" && { allDay: false, $day: true }) };
      }

      // NOTE: A rule without a time zone read in one, the same clock times (whole days for dates,
      // the rule's own length for date-times), for `conflicts`.
      $z(zone: string): Recurrence {
        return this.$m((date) => <yugaType.Yuga<Id>>date.tz(zone, true), true, true);
      }

      // NOTE: The moment an occurrence arrives, without a zone in the default one (`observe`).
      $ms(occurrence: yugaType.Yuga<Id>): number {
        return +(this.$k ? factory(String(occurrence)) : occurrence);
      }

      cancel(date: yugaType.Parsable<Id>): Recurrence {
        if (!this.$r) return this;

        // NOTE: Read as the `dates` of the rule are, one it can't read makes an invalid rule.
        const read = this.with({ dates: [date], exclude: [], overrides: [] });

        if (!read.$r) return read;

        const day = read.$i.dates[0]!;

        if (!occurs(this, day.$e)) return this.with({});

        const [dates, exclude, overrides] = this.$x(day);

        return this.with({ dates, exclude, overrides }, true);
      }

      // NOTE: The lists of the options without the occurrence at `at`: its date (unless it moved
      // away) and the ones of the overrides that put an occurrence there leave `dates`, go into
      // `exclude` when the pattern makes them, and lose their overrides. `keep` (the date of an
      // override) stays in the lists, without its override.
      $x(
        at: yugaType.Yuga<Id>,
        keep?: number
      ): [
        yugaType.Yuga<Id>[],
        Options["exclude"][number][],
        yugaType.RecurrenceRuleOverride<Id>[],
      ] {
        const { dates, exclude, overrides } = this.$i;
        const gone = new Map<number, yugaType.Yuga<Id>>();
        let away = false;

        for (const { date, start, duration } of overrides) {
          if (start.$e === at.$e && (date.$e !== at.$e || duration !== null))
            gone.set(date.$e, date);
          else if (date.$e === at.$e && start.$e !== at.$e) away = true;
        }

        if (!away) gone.set(at.$e, at);
        if (keep !== undefined) gone.delete(keep);

        return [
          dates.filter((date) => !gone.has(date.$e)),
          [
            ...exclude.filter((date) => !isExact(date) || !gone.has(date.$e)),
            ...[...gone.values()].filter((date) => makes(this, date.$e)),
          ],
          overrides.filter(({ date }) => !gone.has(date.$e) && date.$e !== keep),
        ];
      }

      move(
        from: yugaType.Parsable<Id>,
        to: yugaType.Parsable<Id>,
        options?: { duration?: yugaType.RecurrenceOptions["duration"] }
      ): Recurrence {
        if (!this.$r) return this;

        const given = options?.duration;
        // NOTE: Both dates read as in `cancel`, and the duration as the rule's.
        const read = this.with(
          {
            dates: [from],
            exclude: [to],
            overrides: [],
            ...(given != null && { duration: given }),
          },
          true
        );

        if (!read.$r) return read;

        const source = read.$i.dates[0]!;
        const target = <yugaType.Yuga<Id>>read.$i.exclude[0]!;

        // NOTE: A start that is no date makes an invalid rule.
        if (!occurs(this, source.$e)) return this.with({ start: "" });

        if (source.$e === target.$e && given == null) return this.with({});

        // NOTE: The override that puts the occurrence at `from`, if any.
        const own = this.$r.targets?.get(source.$e);
        const origin = <yugaType.Yuga<Id>>own?.date ?? source;
        let duration = given == null ? (own?.duration ?? null) : read.$i.duration;

        if (duration === lengthOf(this.$i)) duration = null;

        const [dates, exclude, overrides] = this.$x(source, origin.$e);
        // NOTE: The occurrences moved to `to` become one with this one, an override in place there
        // only goes (its date stays).
        const merged = new Map<number, yugaType.Yuga<Id>>();
        const rest = overrides.filter(({ date, start }) => {
          if (start.$e !== target.$e) return true;
          if (date.$e !== target.$e) merged.set(date.$e, date);

          return false;
        });
        // NOTE: One that stays where it is stays moved.
        const still = !!own && source.$e === target.$e && movers.has(own);
        const back = !still && target.$e === origin.$e && duration === null;
        const entry = { date: origin, start: target, duration };

        if (still) movers.add(entry);

        return this.with(
          {
            dates: dates.filter((date) => !merged.has(date.$e)),
            exclude: [
              ...exclude.filter((date) => !back || !isExact(date) || date.$e !== origin.$e),
              ...[...merged.values()].filter((date) => makes(this, date.$e)),
            ],
            overrides: back ? rest : [...rest, entry],
          },
          true
        );
      }

      tz(zone: string, keepLocalTime?: boolean): Recurrence {
        return this.$m((date, keep) => <yugaType.Yuga<Id>>date.tz(zone, keep), keepLocalTime);
      }

      utc(keepLocalTime?: boolean): Recurrence {
        return this.tz("UTC", keepLocalTime);
      }

      local(keepLocalTime?: boolean): Recurrence {
        return this.$m((date, keep) => date.local(keep), keepLocalTime);
      }

      // NOTE: `null` when invalid, which the type of an invalid rule doesn't show (the same for
      // `timeZoneId` and `toJSON`).
      get localeName(): string {
        return this.$r ? this.$i.start.localeName : <never>null;
      }

      get timeZoneId(): string {
        return this.$r && !this.$k ? this.$i.start.timeZoneId : <never>null;
      }

      locale(preset: string): Recurrence {
        return this.$r && preset
          ? this.with({ start: this.$out(this.$i.start.locale(preset)) })
          : this;
      }

      toString(): string {
        if (!this.$r) return "Invalid Recurrence";

        const { $i: options, $k } = this;
        const { start, until, allDay, frequency, interval, count, weekStart, duration } = options;
        const { dates, exclude: exact } = flat(this);
        const skipped = this.$sk();

        if (skipped.length > 1e6) return "Invalid Recurrence";

        // NOTE: RFC 5545 has no range or day to exclude, each occurrence they skip is written.
        const exclude = skipped.length ? sortDates([...exact, ...skipped]) : exact;
        const { lengths, targets } = this.$r;
        const zone = zoneOf(start);
        // NOTE: A time zone is a `TZID`, the system's by its name too, except UTC (a `Z`). A day has
        // no `TZID` (RFC 5545 3.2.19) and no `Z`: the zone of the days is `X-YUGA-TZID`, UTC too, without
        // it they are read in the system's zone.
        const params = allDay ? ";VALUE=DATE" : zone !== "UTC" ? `;TZID=${zone}` : "";
        // NOTE: The second time of a repeated hour, its wall clock reads as the first: it is written
        // in UTC (a `Z`), on a line of its own (a `TZID` is for local times, RFC 5545 3.2.19).
        const later = (date: yugaType.Yuga<Id>): boolean => {
          const [y, M, D, h, m, s] = wallFields(date);

          return (
            !allDay && zone !== "UTC" && factory.$.fromWall([y, M, D, h, m, s, 0], zone) !== date.$e
          );
        };
        const line = (name: string, list: readonly yugaType.Yuga<Id>[]) => {
          const utc = list.filter(later);
          const second = new Set(utc);
          const local = list.filter((date) => !second.has(date));

          return (
            (local.length
              ? `\n${name}${params}:${local.map((date) => icsDate(date, allDay)).join(",")}`
              : "") +
            (utc.length ? `\n${name}:${utc.map((date) => icsDate(date.utc())).join(",")}` : "")
          );
        };
        const { calendar, skip } = options;
        let rule = `${calendar ? `RSCALE=${calendar === "gregory" ? "GREGORIAN" : calendar.toUpperCase()};` : ""}FREQ=${frequency.toUpperCase()}`;

        if (interval > 1) rule += `;INTERVAL=${interval}`;
        if (count) rule += `;COUNT=${count}`;
        // NOTE: `UNTIL` is in UTC when the start has a time zone (RFC 5545), a date in an all-day rule.
        if (until) rule += `;UNTIL=${icsDate(allDay ? until : until.utc(), allDay)}`;

        for (const [key, part] of lists) {
          if (options[key]) {
            rule += `;${part}=${options[key]
              .map((item) =>
                key === "byDay"
                  ? dayCode(<yugaType.RecurrenceNormalDay>item)
                  : typeof item === "object"
                    ? `${(<yugaType.RecurrenceLeapMonth>item).month}L`
                    : item
              )
              .join(",")}`;
          }
        }

        if (skip !== "omit") rule += `;SKIP=${skip.toUpperCase()}`;

        if (weekStart !== "monday") rule += `;WKST=${dayCode(weekStart)}`;

        // NOTE: An occurrence with a length of its own is a period (RFC 5545 3.8.5.2), of date-times
        // for an all-day rule too: RFC 5545 has no period of dates, they are read at the rule's zone.
        const periods = [...(lengths ?? [])]
          .toSorted(([a], [b]) => a - b)
          .map(([at, own]) => [targets!.get(at)!.start, writeDuration(own)] as const);
        const periodLine = (utc: boolean) => {
          const own = periods
            .filter(([date]) => later(date) === utc)
            .map(([date, length]) => `${icsDate(utc ? date.utc() : date)}/${length}`);

          return own.length
            ? `\nRDATE${allDay || utc ? "" : params};VALUE=PERIOD:${own.join(",")}`
            : "";
        };
        const period = periodLine(false) + periodLine(true);
        const plain = lengths ? dates.filter((date) => !lengths.has(date.$e)) : dates;

        // NOTE: The start keeps its `TZID`, which gives the rule its time zone.
        const text = `DTSTART${params}:${icsDate(start, allDay)}\nRRULE:${rule}${line("RDATE", plain)}${period}${line("EXDATE", exclude)}${duration === null ? "" : `\nDURATION:${duration}`}${options.includeStart ? "\nX-YUGA-INCLUDE-START:TRUE" : ""}`;

        // NOTE: A floating time has no `Z`.
        return $k ? text.replace(/(T\d{6})Z/g, "$1") : text;
      }

      toJSON(): string {
        return this.$r ? this.toString() : <never>null;
      }

      humanize(options?: yugaType.RecurrenceHumanizeOptions): string {
        if (!this.$r) return "Invalid Recurrence";

        // NOTE: An occurrence moved to another time is said as that, not as the excluded date and
        // the added one `flat` has for it.
        const { targets, made } = this.$r;
        const moved = this.$i.overrides.filter(
          (own) =>
            own.date.$e !== own.start.$e &&
            targets?.get(own.start.$e) === own &&
            made!.has(own.date.$e)
        );
        const from = new Set(moved.map(({ date }) => date.$e));
        const to = new Set(moved.map(({ start }) => start.$e));
        const { dates, exclude } = flat(this);
        // NOTE: Only their number is said: the occurrences skipped, counted up to 1,000.
        const skipped = this.$sk(1e3);
        const excluded = sortDates([...exclude, ...skipped.slice(0, 1e3)]);

        return humanize(
          {
            ...this.$i,
            dates: dates.filter((date) => !to.has(date.$e)),
            exclude: excluded.filter((date) => !from.has(date.$e)),
          },
          this.$k ? { ...options, zone: false } : options,
          this.$r.cal,
          moved.length,
          skipped.length > 1e3
        );
      }
    }

    // NOTE: How `console.log` and `util.inspect` print rules in Node.js (`Recurrence<DTSTART:…
    // RRULE:FREQ=DAILY>`, its RFC 5545 text), assigned here since the key isn't a `unique symbol`
    // TypeScript can declare.

    // Development only, production builds drop it (`console.log` shows the raw object).
    try {
      if (
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        process.env.NODE_ENV !== "production"
      )
        (<Recurrence & Record<symbol, () => string>>Recurrence.prototype)[
          Symbol.for("nodejs.util.inspect.custom")
        ] = function (this: Recurrence) {
          return `Recurrence<${this.toString()}>`;
        };
    } catch {}

    /**
     * The rule the normalized options describe, with RFC 5545's defaults: the parts the options
     * leave out are the start's (the time, the day of the month of a monthly rule, the weekday of a
     * weekly one…).
     */
    const compile = (options: Options, f: number): Compiled => {
      const { start, byWeekNumber, byYearDay, byMonthDay, byDay, byHour, byMinute, bySecond } =
        options;
      // NOTE: The start of a rule without a time zone read in one (see `$z`): the pattern keeps its
      // clock, also when that zone skips the start.
      const clock = (<{ $wall?: yugaType.Yuga<Id> }>options).$wall ?? start;
      const [y, M, D] = wallFields(clock);
      const d = clock.dayOfWeek % 7;
      // NOTE: An all-day rule is at midnight, even when its start moved forward (a time zone that skips
      // midnight).
      const [h, m, s] = options.allDay ? [0, 0, 0] : [clock.hour, clock.minute, clock.second];
      const day = dayNumber(y, M, D);
      // NOTE: A start that zone skips moves forward, past clocks of the pattern after it (a skipped
      // day): the rule begins where the skip ends.
      const begins =
        start.hour === h && start.day === D && start.minute === m
          ? start
          : start.startOf(start.day === D ? "hour" : "day");
      const weekStart = weekdays.indexOf(options.weekStart);
      const dates = !byWeekNumber && !byYearDay && !byMonthDay && !byDay;
      // NOTE: The options as they are (`interval`, `count`, the parts…), and in numbers.
      const rule = <Compiled>(<Partial<Compiled>>{
        ...options,
        f,
        zone: start.$z,
        locale: start.$l,
        start: (clock === start ? start : begins).$e,
        // NOTE: `conflicts` generates such a rule, its calculation reads the start as its pattern's.
        skipped: clock !== start && begins !== start,
        // NOTE: RFC 5545 writes the years up to 9999, the rule ends there.
        until: mathMin(options.until?.$e ?? Infinity, 253402300799999),
        year: y,
        month: M,
        day,
        week: weekOf(day, weekStart),
        period: periodOf(f, day, h, m, s),
        weekStart,
        // NOTE: `skip` moves dates a yearly or monthly rule expands, weekly and faster rules limit to
        // the days the calendar has (rrule-temporal's reading).
        skip: f > 1 ? 0 : options.skip === "backward" ? -1 : options.skip === "forward" ? 1 : 0,
        calYear: 0,
        calMonth: 0,
        byMonth: <number[] | null>(options.byMonth ?? (f || !dates ? null : [M + 1])),
        byMonthDay: byMonthDay ?? (f < 2 && dates ? [D] : null),
        // NOTE: A yearly rule with only `byWeekNumber` is on the start's weekday (rrule-temporal's reading).
        weekdays:
          (f === 2 && dates) || (!f && byWeekNumber && !byYearDay && !byMonthDay && !byDay)
            ? [d]
            : undefined,
        startInstance: start,
        exclude: new Set(exactOf(options.exclude).map((date) => date.$e)),
        gaps: skipsOf(options.exclude, start.$z),
      });

      // NOTE: In a calendar (RFC 7529) the months and the day of the month the start's are the
      // calendar's, `byMonth` is read in it (see `imageOf`).
      const cal = options.calendar
        ? calendarOf(options.calendar, Yuga, factory.$.daysInMonth)
        : undefined;

      if (cal) {
        const [year, month, date] = cal.of(day);
        const own = cal.year(year) ?? fail();
        const { num, leap } = own.months[month]!;

        rule.cal = cal;
        rule.calYear = year;
        rule.calMonth = month;
        rule.calMonths = options.byMonth
          ? options.byMonth.map((item) =>
              typeof item === "object" ? [item.month, true] : [item, false]
            )
          : f || !dates
            ? null
            : [[num, leap]];
        rule.byMonth = null;
        rule.byMonthDay = byMonthDay ?? (f < 2 && dates ? [date] : null);
      }

      // NOTE: The nth weekday is of the month or the year, faster rules read it as any weekday.
      for (const item of byDay ?? []) {
        const object = typeof item === "object";
        const n = f < 2 && object ? item.nth : 0;
        const weekday = weekdays.indexOf(object ? item.weekday : item);

        if (n) (rule.ordinals ??= []).push([weekday, n]);
        else (rule.weekdays ??= []).push(weekday);
      }

      // NOTE: perf, a rule no day matches (`BYMONTH=2;BYMONTHDAY=30`) has no occurrences: its search
      // ends at once (`maximumIterations` is -1) rather than at its safety caps (a million days of a
      // secondly rule, each query). Read from the start's day up to the first day that matches, for at
      // most a 400-year cycle of 146,097 days (after which the calendar and the weekdays repeat, it's a
      // whole number of weeks), or to the day after `until` (its day in any time zone) when sooner.
      // NOTE: perf, the last 100 rules no day matches are kept by the parts `matches` reads (and the
      // days read, for one that ends sooner than a cycle), so a copy (`with`, `tz`, `locale`) isn't read
      // again.
      const span = mathMin(146097, mathFloor(rule.until / 864e5) - day + 2);
      const keyOf = () =>
        JSON.stringify([
          f === 1,
          rule.byMonth,
          byWeekNumber,
          byYearDay,
          rule.byMonthDay,
          rule.weekdays,
          rule.ordinals,
          weekStart,
          span < 146097 && [day, span],
        ]);
      let key: string | undefined;
      let ahead = 0;

      // NOTE: A rule in a calendar has no cycle of days to read (its years are read as it expands).
      // NOTE: perf, the key is made only when a rule was kept (none is, nearly always).
      if (!rule.cal) {
        if (never.size && never.has((key = keyOf()))) ahead = span;

        while (ahead < span && !matches(rule, day + ahead)) ahead++;
      }

      if (!rule.cal && ahead >= span) {
        rule.maximumIterations = -1;
        // NOTE: The last 100 kept, the oldest goes past them.
        if (never.size > 99) never.delete(never.values().next().value!);
        never.add((key ??= keyOf()));
      }

      // NOTE: A Gregorian rule repeats after 400 years (146,097 days, a whole number of weeks): its
      // periods repeat every `cycle` of them, so a search that read that many periods without an
      // occurrence is decided, and the caps are only a guard (the work of a few cycles). The cycle of a
      // rule in a calendar isn't read.
      rule.cycle = Infinity;

      if (!rule.cal) {
        const size = [400, 4800, 20871, 146097, 146097 * 24, 146097 * 1440, 146097 * 86400][f]!;

        rule.cycle = size / gcdOf(size, rule.interval);
      }

      // NOTE: perf, from each weekday the days to the next one a day can be on (0 when it can, or when
      // any can). Faster than weekly, `matches` rules a day out.
      const days =
        f < 3 ? [...(rule.weekdays ?? []), ...(rule.ordinals ?? []).map(([nth]) => nth)] : [];

      rule.skips = weekdays.map((_, weekday) => {
        let skip = 0;

        while (skip < (days.length && 7) && !days.includes((weekday + skip) % 7)) skip++;

        return skip % 7;
      });

      // NOTE: The hours, minutes and seconds of the time of a day are expanded up to the frequency,
      // the period sets the others (`-1`).
      rule.times = [];

      for (const hour of f > 3 ? [-1] : (byHour ?? [h])) {
        for (const minute of f > 4 ? [-1] : (byMinute ?? [m])) {
          for (const second of f > 5 ? [-1] : (bySecond ?? [s])) {
            rule.times.push([hour, minute, second]);
          }
        }
      }

      // NOTE: perf, a period of an hourly or faster rule has at most `times.length` moments (the day parts
      // and the time parts are filters), so a position past that one (`BYSETPOS=2` of a secondly rule)
      // is never one of a period's moments: the rule has no occurrences, as one no day matches.
      if (f > 3 && rule.byPosition?.every((at) => mathAbs(at) > rule.times.length)) {
        rule.maximumIterations = -1;
      }

      return rule;
    };

    /**
     * The occurrences of a rule with a `count`: the start first with `includeStart`, then the
     * rule's own, `count` of them in all.
     *
     * @yields The occurrences, in order.
     */
    function* counted(rule: Compiled): Generator<yugaType.Yuga<Id>, void, undefined> {
      const occurrences = expand(rule, 0);
      // NOTE: The occurrences are cached (see `cachedAt`), `maximumOccurrences` at most.
      let left = mathMin(rule.count!, rule.maximumOccurrences);
      let last = -Infinity;

      if (rule.includeStart) {
        left--;
        last = rule.start;

        yield rule.startInstance;
      }

      while (left > 0) {
        const { done, value } = occurrences.next();

        if (done) return;
        if (value.$e > last) {
          left--;
          last = value.$e;

          yield value;
        }
      }
    }

    // NOTE: What queries compute on a rule is kept beside it, not on it: a rule can be frozen, and
    // querying it doesn't make it unequal (deep equality) to an equal one. `rest` is what's left to
    // expand of a rule with a `count`, `capped` whether the expansion ended at a safety cap.
    const expansions = new WeakMap<
      Recurrence,
      {
        cache: yugaType.Yuga<Id>[];
        rest: Iterator<yugaType.Yuga<Id>, void> | undefined;
        capped: boolean;
      }
    >();
    const uncappedRules = new WeakMap<Recurrence, Recurrence>();
    // NOTE: The overrides that move their occurrence. In another time zone the start of one can be
    // the moment of its date, it is moved all the same.
    // NOTE: A compiled rule's options. `exclude` is typed as its dates, `isExact` tells the intervals
    // apart.
    // NOTE: Options to change, with a list of `exclude` as the rule has it.
    type Changes = Omit<Partial<yugaType.RecurrenceOptions>, "exclude"> & {
      exclude?: readonly (yugaType.RecurrenceDate<Id> | Skipped)[];
    };
    // NOTE: A skipped day (`YYYY-MM-DD`) or an interval: its text, or the object given.
    type Skipped = string | { start: yugaType.Yuga<Id>; end: yugaType.Yuga<Id> };
    type Options = Omit<yugaType.RecurrenceRule<Id>, "exclude"> & {
      readonly exclude: readonly (yugaType.Yuga<Id> | Skipped)[];
    };

    // NOTE: Text of a date alone.
    const dateOnly = /^\s*\d{4}-\d\d?-\d\d?(\[u-ca=.*\])?\s*$/;
    const movers = new WeakSet<object>();
    // NOTE: The `start/end` text of an interval, a `/` of a zone's name is in brackets.
    const intervalText = /^([+-]?\d{4,}-(?:\[[^\]]*\]|[^/[])*)\/([+-]?\d{4,}-.*)$/;

    // NOTE: Not an interval or a whole day: a moment `exclude` removes.
    const isExact = (date: yugaType.Yuga<Id> | Skipped): date is yugaType.Yuga<Id> =>
      typeof date !== "string" && !("end" in date);
    const exactOf = (list: Options["exclude"]) => list.filter(isExact);

    const nextDay = (date: yugaType.Yuga<Id>): yugaType.Yuga<Id> =>
      date.add(<0>1, "d").startOf("day");

    // NOTE: The moments a skipped day or interval starts and ends at, in a zone.
    const boundsOf = (item: Skipped, zone: string | undefined): number[] => {
      let ends: (string | yugaType.Yuga<Id> | undefined)[];

      if (typeof item === "string") {
        const parts = intervalText.exec(item);

        if (!parts) {
          // NOTE: Midnight to midnight, nothing for a day the zone skipped.
          const [y, M, D] = wallFields(<yugaType.Yuga<Id>>(<object>readIn(item, "UTC")));

          return [D, D + 1].map((day) => factory.$.fromWall([y, M, day, 0, 0, 0, 0], zone));
        }

        ends = [parts[1], parts[2]];
      } else ends = [item.start, item.end];

      return ends.map((value) => {
        const plain = typeof value === "string" || (<{ $plain?: string }>value).$plain;
        const moment = <yugaType.Yuga<Id>>(plain ? readIn(String(value), zone) : value);

        return moment.$e + (moment.$n ? 1 : 0);
      });
    };

    const skipsOf = (
      exclude: Options["exclude"],
      zone: string | undefined
    ): [from: number, to: number][] | undefined => {
      const spans = exclude
        .filter((item) => !isExact(item))
        .map((item) => <[number, number]>boundsOf(<Skipped>item, zone));

      const merged: [number, number][] = [];

      for (const [from, to] of spans.toSorted((a, b) => a[0] - b[0])) {
        const last = merged.at(-1);

        if (from >= to) continue;

        if (last && from <= last[1]) last[1] = mathMax(last[1], to);
        else merged.push([from, to]);
      }

      return merged.length ? merged : undefined;
    };

    // NOTE: The end of the skipped span an occurrence at `at` is in, `undefined` when it isn't
    // skipped. One an override puts there takes place, as at an excluded date.
    const spanOf = (rule: Compiled, at: number): [from: number, to: number] | undefined => {
      const { gaps: skips } = rule;

      if (!skips || rule.targets?.has(at)) return;

      let low = 0;
      let high = skips.length;

      // NOTE: perf, the last span that starts at or before `at`.
      while (low < high) {
        const middle = (low + high) >> 1;

        if (skips[middle]![0] <= at) low = middle + 1;
        else high = middle;
      }

      return low && at < skips[low - 1]![1] ? skips[low - 1] : undefined;
    };

    // NOTE: The start of the span `at` is in.
    const isExcluded = (rule: Compiled, at: number): boolean =>
      rule.exclude.has(at) || !!spanOf(rule, at);

    /**
     * The occurrence of a rule with a `count` at an index, `undefined` past the last one.
     *
     * NOTE: perf, expanded once and cached on the rule as far as a query needs.
     */
    const cachedAt = (recurrence: Recurrence, at: number): yugaType.Yuga<Id> | undefined => {
      let expansion = expansions.get(recurrence);

      if (!expansion) {
        expansion = { cache: [], rest: counted(recurrence.$r), capped: false };
        expansions.set(recurrence, expansion);
      }

      const { cache } = expansion;

      while (cache.length <= at && expansion.rest) {
        cut = false;

        const { done, value } = expansion.rest.next();

        if (done) {
          expansion.rest = undefined;
          // NOTE: A `count` past `maximumOccurrences` is cut there too.
          expansion.capped =
            cut ||
            (cache.length >= recurrence.$r.maximumOccurrences &&
              recurrence.$r.count! > cache.length);
        } else cache.push(value);
      }

      // NOTE: The search read to the end of a rule that was cut.
      if (cache.length <= at && expansion.capped) cut = true;

      return cache[at];
    };

    /**
     * The rule's own occurrences (with the start of `includeStart`, without `dates` and `exclude`)
     * at or after an epoch.
     *
     * NOTE: perf, a rule without a `count` starts at the period of the epoch, not at its start.
     *
     * @yields The occurrences, in order.
     */
    function* ruleFrom(
      recurrence: Recurrence,
      from: number
    ): Generator<yugaType.Yuga<Id>, void, undefined> {
      const rule = recurrence.$r;

      if (rule.count !== null) {
        for (let at = 0, instance; (instance = cachedAt(recurrence, at)); at++) {
          if (instance.$e >= from) yield instance;
        }

        return;
      }

      let last = -Infinity;

      if (rule.includeStart && rule.start >= from) {
        last = rule.start;

        yield rule.startInstance;
      }

      for (const instance of expand(rule, indexAt(rule, from, true), Infinity, undefined, from)) {
        if (instance.$e >= from && instance.$e > last) yield instance;
      }
    }

    /**
     * Whether a valid rule makes an occurrence at an epoch from its frequency and parts, without
     * `dates` and `exclude`.
     */
    const makes = (recurrence: Recurrence, epoch: number): boolean => {
      for (const instance of ruleFrom(uncapped(recurrence), epoch)) return instance.$e === epoch;

      return false;
    };

    // NOTE: Development only: says an excluded time that is no occurrence, on a day that has one.
    // Only the periods of that day are read.
    const warnTimes = (recurrence: Recurrence): void => {
      const rule = recurrence.$r;

      if (!rule) return;

      // NOTE: perf, a list of thousands (a rule read from its own text) is checked in part.
      for (const date of exactOf(recurrence.$i.exclude).slice(0, 500)) {
        const at = date.$e;

        // NOTE: Its day or interval is skipped anyway.
        if (spanOf(rule, at)) continue;

        if (recurrence.$i.overrides.some((own) => own.date.$e === at || own.start.$e === at))
          continue;

        const from = date.startOf("day").$e;
        const to = nextDay(date.startOf("day")).$e;
        let found = rule.dates.some((own) => own.$e >= from && own.$e < to);
        let named = rule.dates.some((own) => own.$e === at);

        for (const instance of rule.count === null
          ? expand(rule, indexAt(rule, from, true), indexAt(rule, to, false) + 1, undefined, from)
          : ruleFrom(recurrence, from)) {
          if (instance.$e >= to || named) break;
          if (instance.$e === at) named = true;
          if (instance.$e >= from) found = true;
        }

        if (found && !named) {
          // NOTE: Not `console.warn(`, the built code has no logging call of its own.
          const { warn } = console;

          warn(
            `yugajs: exclude has "${date.format()}", which is no occurrence, so it removes none. Its day has one: give the date without a time to skip the whole day.`
          );

          return;
        }
      }
    };

    /**
     * Whether a valid rule has an occurrence at an epoch.
     */
    const occurs = (recurrence: Recurrence, epoch: number): boolean =>
      !isExcluded(recurrence.$r, epoch) &&
      (recurrence.$r.dates.some((date) => date.$e === epoch) || makes(recurrence, epoch));

    /**
     * Every occurrence at or after an epoch, in order: the rule's and `dates`, without duplicates
     * and `exclude`.
     *
     * @yields The occurrences, in order.
     */
    function* stream(
      recurrence: Recurrence,
      from: number
    ): Generator<yugaType.Yuga<Id>, void, undefined> {
      // NOTE: An invalid rule or date (`NaN`) has none.
      if (!recurrence.$r || from !== from) return;

      const rule = recurrence.$r;
      const { dates } = rule;
      let at = 0;
      let last = -Infinity;

      while (at < dates.length && dates[at]!.$e < from) at++;

      // NOTE: perf, a long skipped span isn't read through: past a few occurrences of it the pattern
      // is read again from its end (a restart costs more than a short span).
      let passed = 0;

      for (let next: number | undefined = from; next !== undefined;) {
        const begin: number = next;

        next = undefined;

        for (const instance of ruleFrom(recurrence, begin)) {
          // NOTE: The dates before the rule's next occurrence, the rule's wins a tie.
          while (at < dates.length && dates[at]!.$e < instance.$e) {
            const date = dates[at++]!;

            if (!isExcluded(rule, date.$e) && date.$e > last) yield date;
          }

          const end = spanOf(rule, instance.$e)?.[1];

          if (end !== undefined) {
            if (++passed <= 32) continue;

            next = end;
            passed = 0;
            break;
          }

          passed = 0;

          if (!rule.exclude.has(instance.$e)) {
            last = instance.$e;

            yield instance;
          }
        }
      }

      for (; at < dates.length; at++) {
        if (!isExcluded(rule, dates[at]!.$e) && dates[at]!.$e > last) yield dates[at]!;
      }
    }

    /**
     * The first occurrence of `stream` at or after an epoch, `null` for none.
     *
     * NOTE: perf, a rule with no `count`, `dates`, `exclude` or start to include is its own stream:
     * the generators of `stream` and `ruleFrom` add nothing.
     */
    const firstFrom = (recurrence: Recurrence, from: number): yugaType.Yuga<Id> | null => {
      const rule = recurrence.$r;

      if (
        rule &&
        from === from &&
        rule.count === null &&
        !rule.dates.length &&
        !rule.exclude.size &&
        !rule.gaps &&
        !(rule.includeStart && rule.start >= from)
      ) {
        for (const instance of expand(rule, indexAt(rule, from, true), Infinity, undefined, from)) {
          if (instance.$e >= from) return instance;
        }

        return null;
      }

      for (const found of stream(recurrence, from)) return found;

      return null;
    };

    // NOTE: Test hooks (`yuga.recurrence.$x`, `force` and `work` are `recurrenceConflicts`'s):
    // `force` makes `conflicts` generate (the oracle of the tests), `work` counts the occurrences it generated, `cap` is the work
    // a calculation does before it gives up (tests lower it to reach the cap), `effort` the work so far
    // (days, periods, moments and wall clocks read, an offset lookup of a time zone counting several):
    // past `cap` a calculation gives up (undecided), so none can take unbounded work.
    const hooks = { force: false, work: 0, cap: 1.5e6, effort: 0 };

    const calcCache = new WeakMap<Compiled, Calc>();
    const profileCache = new WeakMap<Recurrence, Profile>();

    const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);

    /**
     * The wall clocks of a rule as arithmetic progressions (`[base, step]`, in milliseconds of wall
     * clock since the Unix Epoch, from the first one at or after the start), or `null` for a shape
     * that isn't calculated (it is generated): a time zone's offset turns each into one of epochs.
     *
     * NOTE: Generated: `BYSETPOS`, and a rule no day matches. A calendar rule (`wallsOf`) is a
     * daily or slower one with a date part, an all-day rule is one at midnight.
     */
    const progressions = (recurrence: Recurrence): Progressions | null => {
      const rule = recurrence.$r;
      const { f, interval, times, weekdays: byDay } = rule;
      // NOTE: An hourly or faster rule's day and time parts filter its progression (a daily or slower
      // one's are a calendar rule's, see `wallsOf`).
      const dayParts =
        rule.byMonth || rule.byWeekNumber || rule.byYearDay || rule.byMonthDay || rule.ordinals;
      const filtered =
        f > 3 &&
        !!(
          dayParts ||
          byDay ||
          rule.byHour ||
          (f > 4 && rule.byMinute) ||
          (f > 5 && rule.bySecond)
        );

      if (
        rule.allDay ||
        rule.byPosition ||
        f < 2 ||
        (f < 4 && dayParts) ||
        rule.maximumIterations < 0 ||
        (rule.count !== null && rule.until < 253402300799999)
      )
        return null;

      const naive = rule.start + windowOf(rule, rule.start)[2];
      const unit = [0, 0, 6048e5, 864e5, 36e5, 6e4, 1e3][f]!;
      const step = interval * unit;
      const list: Progressions = [];

      if (filtered) list.rule = rule;

      // NOTE: From the first one at or after the start's wall clock, or for an hourly or faster rule
      // at or after the start of the start's period: the generator reads the whole period, and a gap
      // moves a wall clock of it before the start to an instant at or after it. The ones that stay
      // before the start are no occurrence (`patternIn` leaves them out, and the searches begin at it).
      const from = f > 3 ? rule.period * unit : naive;
      const add = (base: number, by: number) =>
        list.push([base + mathMax(0, mathCeil((from - base) / by)) * by, by]);

      for (const [h, m, s] of times) {
        const time =
          (h! >= 0 ? h! * 36e5 : 0) + (m! >= 0 ? m! * 6e4 : 0) + (s! >= 0 ? s! * 1e3 : 0);

        if (f > 3) add(rule.period * unit + time, step);
        else if (f === 2) {
          for (const weekday of byDay!) {
            add((rule.week + mod(weekday - rule.weekStart, 7)) * 864e5 + time, step);
          }
        } else if (!byDay) add(rule.day * 864e5 + time, step);
        // NOTE: A weekday filter on days: the same weekday every 7 intervals (all days of the week
        // are met in 7 steps, or the weekday never changes when 7 divides the interval).
        else if (interval % 7 === 0) {
          if (byDay.includes(mod(rule.day + 4, 7))) add(rule.day * 864e5 + time, step);
        } else {
          for (let n = 0; n < 7; n++) {
            const day = rule.day + n * interval;

            if (byDay.includes(weekdayOf(day))) add(day * 864e5 + time, 7 * step);
          }
        }
      }

      return list;
    };

    const farthest = 8.64e15 + 1;

    /**
     * The windows around the transitions of time zones in a range (`reach`, and the size of the
     * transition's shift, 5 minutes more on both sides), merged: where a wall clock may be moved by
     * a gap or repeated, so the offsets are constant, and each wall clock has one epoch, outside
     * them. Paired with the end of what they cover: `to`, or for a range with too many (they stop
     * at the limit, shared by the zones) 8 cycles of 400 years after `from`, `reach` included.
     *
     * NOTE: A wall clock further than the shift from a transition has the offset of its side of it
     * (the generator reads 2 days, `margin`, as the safe distance for any zone), so the windows of
     * a 1-hour shift are a few hours, not days, and a fast rule generates far fewer occurrences in
     * them.
     */
    const windowsOf = (
      zones: string[],
      from: number,
      to: number,
      reach: number
    ): [windows: number[][], end: number] => {
      const found: number[][] = [];
      let covered = to;

      for (const zone of zones) {
        let window = offsetWindow(from - margin, zone);

        while (window[1] <= to + margin) {
          const next = offsetWindow(window[1], zone);
          const near = mathAbs(next[2] - window[2]) + 3e5 + reach;

          if (found.push([window[1] - near, window[1] + near]) > 20000) {
            covered = mathMin(covered, from + reach + 8 * 146097 * 864e5);
            break;
          }

          window = next;
        }
      }

      const merged: number[][] = [];

      for (const [start, end] of found.toSorted((x, y) => x[0]! - y[0]!)) {
        const last = merged.at(-1);

        if (last && start! <= last[1]!) last[1] = mathMax(last[1]!, end!);
        else merged.push([start!, end!]);
      }

      return [merged, covered];
    };

    /**
     * The pieces of a range, `[from, to, near]` (half-open, `near` for a window of `windowsOf`).
     */
    const piecesOf = (
      windows: number[][],
      from: number,
      to: number
    ): [number, number, boolean][] => {
      const pieces: [number, number, boolean][] = [];
      let at = from;

      for (const [start, end] of windows) {
        // NOTE: `windowsOf` reads the transitions up to `margin` after `to` and from `margin` before
        // `from`: a window past the range ends it, and one before it is skipped (a piece reaching
        // past `to` counts what the next range counts again, and `at` never goes back).
        if (start! >= to) break;
        if (end! <= at) continue;

        if (start! > at) pieces.push([at, start!, false]);

        pieces.push([mathMax(at, start!), mathMin(end!, to), true]);
        at = mathMin(end!, to);
      }

      if (at < to) pieces.push([at, to, false]);

      return pieces;
    };

    const isList = (shape: Shape): shape is Progressions => Array.isArray(shape);

    /**
     * The index of the first period of a calendar rule that can have a day at or after `low`.
     */
    const periodStart = (rule: Compiled, low: number): number => {
      const { f, interval } = rule;
      const [year, month] = dateOf(low);
      // NOTE: The first period that can have a day at or after `low` (one back for a week across a
      // year).
      const first =
        f === 0
          ? (year - 1 - rule.year) / interval
          : f === 1
            ? ((year - rule.year) * 12 + month - rule.month) / interval
            : f === 2
              ? (low - 7 - rule.week) / (7 * interval)
              : (low - rule.day) / interval;

      return mathMax(0, mathCeil(first));
    };

    /**
     * The first and last day (since the Unix Epoch) of a period of a rule, by its index.
     */
    const periodDays = (rule: Compiled, index: number): [number, number] => {
      const { f, interval } = rule;

      if (f < 2) {
        const y = rule.year + (f ? 0 : index * interval);
        const m = f ? rule.month + index * interval : 0;

        return [dayNumber(y, m, 1), dayNumber(y, m + (f ? 1 : 12), 0)];
      }

      if (f === 2) {
        const start = rule.week + index * interval * 7;

        return [start, start + 6];
      }

      const day = rule.day + index * interval;

      return [day, day];
    };

    /**
     * The derived data of a rule that `conflicts` reuses (see `Calc`).
     */
    const calcOf = (rule: Compiled): Calc => {
      let calc = calcCache.get(rule);

      if (!calc) {
        calc = {
          times: rule.times.map(([h, m, s]) => h! * 36e5 + m! * 6e4 + s! * 1e3).toSorted(ascending),
          years: new Map(),
          from: 0,
          to: 0,
          table: new Uint8Array(0),
        };
        calcCache.set(rule, calc);
      }

      return calc;
    };

    /**
     * Whether a day (since the Unix Epoch) matches the date parts of a rule, `matches` by table:
     * the days of a year that match depend on the rule, the weekday of January 1st and whether the
     * year is a leap one (with `BYWEEKNO`, the years around it: a week belongs to the year of its
     * 4th day), so the 14 types of year (112 with `BYWEEKNO`) are read once, and a day is a
     * lookup.
     */
    const dayMatch = (rule: Compiled, day: number, calc: Calc): boolean => {
      // NOTE: Negated, a day that isn't a number (it has no year, the cursor is left empty) loads.
      if (!(day >= calc.from && day < calc.to)) {
        const year = dateOf(day)[0];
        const first = dayNumber(year, 0, 1);
        const next = dayNumber(year + 1, 0, 1);

        // NOTE: A week's year is one of the neighbors of the year of its days, it needs their length.
        const type = rule.byWeekNumber
          ? ((mod(first + 4, 7) * 2 + leap(year)) * 2 + leap(year - 1)) * 2 + leap(year + 1)
          : mod(first + 4, 7) * 2 + leap(year);
        let table = calc.years.get(type);

        if (!table) {
          table = new Uint8Array(next - first);

          for (let at = 0; at < table.length; at++) table[at] = +matches(rule, first + at);

          calc.years.set(type, table);
        }

        calc.from = first;
        calc.to = next;
        calc.table = table;
      }

      return calc.table[day - calc.from] === 1;
    };

    /**
     * The wall clocks of a calendar rule (see `Shape`) in `[from, to)`, as UTC epoch milliseconds
     * in order: the days of its periods (years, months, weeks, or days, every `interval`) that
     * `matches`, at the rule's times. The days are read, never the instances (no time zone, no
     * `Yuga`): a month or a year is walked by one lookup per day (`dayMatch`), far cheaper than
     * expanding occurrences.
     */
    const wallsOf = (rule: Compiled, from: number, to: number): number[] => {
      const list: number[] = [];
      const low = mathFloor(from / 864e5) - 1;
      const calc = calcOf(rule);
      const { times } = calc;

      for (let index = periodStart(rule, low); ; index++) {
        const [start, end] = periodDays(rule, index);

        if (start * 864e5 >= to) return list;

        for (let day = mathMax(start, low); day <= end; day++) {
          hooks.effort++;

          // NOTE: A day on a weekday the rule can't be on jumps to the next one it can.
          const skip = rule.skips[weekdayOf(day)]!;

          if (skip) {
            day += skip - 1;
            continue;
          }

          if (dayMatch(rule, day, calc)) {
            for (const time of times) {
              const wall = day * 864e5 + time;

              if (wall >= from && wall < to) list.push(wall);
            }
          }
        }
      }
    };

    /**
     * Whether a day matches a filtered rule (`dayMatch`, a weekday filter first: the cheapest).
     */
    const dayOk = (rule: Compiled, day: number, calc = calcOf(rule)): boolean =>
      !(rule.weekdays && !rule.ordinals && !rule.weekdays.includes(weekdayOf(day))) &&
      dayMatch(rule, day, calc);

    /**
     * The first moment of progressions (in epochs of an offset) in `[low, high)` that passes their
     * filter (see `Progressions`), `Infinity` for none.
     *
     * NOTE: Arithmetic: a moment of a day that doesn't match jumps to the next day that does, one
     * in an hour, minute or second the rule leaves out to the next one it keeps (as `expand`
     * does).
     */
    const nextOk = (list: Progressions, offset: number, low: number, high: number): number => {
      const rule = list.rule;
      const calc = rule && calcOf(rule);
      const { f } = rule ?? { f: 0 };

      for (let from = low + offset; ;) {
        let wall = Infinity;

        for (const [base, step] of list) {
          wall = mathMin(wall, base + mathMax(0, mathCeil((from - base) / step)) * step);
        }

        if (!(wall - offset < high)) return Infinity;
        if (!rule) return wall - offset;

        const day = mathFloor(wall / 864e5);
        const into = wall - day * 864e5;

        if (!dayOk(rule, day, calc)) {
          let next = day + 1;

          while (!dayOk(rule, next, calc) && next * 864e5 - offset < high) next++;

          from = next * 864e5;
        } else if (rule.byHour && !rule.byHour.includes(mathFloor(into / 36e5))) {
          from = wall - (into % 36e5) + 36e5;
        } else if (f > 4 && rule.byMinute && !rule.byMinute.includes(mathFloor(into / 6e4) % 60)) {
          from = wall - (into % 6e4) + 6e4;
        } else if (f > 5 && rule.bySecond && !rule.bySecond.includes(mathFloor(into / 1e3) % 60)) {
          from = wall - (into % 1e3) + 1e3;
        } else return wall - offset;
      }
    };

    /**
     * The number of moments of progressions passing the hour, minute and second parts of their
     * filter in the wall clocks `[low, high)` of one day (the day is known to match), by arithmetic
     * on the ranges of the hours, minutes or seconds the parts keep.
     */
    const countDay = (list: Progressions, day: number, low: number, high: number): number => {
      const rule = list.rule!;
      // NOTE: The ranges of a day (start, size) are the same each day: read once.
      const slots = (list.slots ??= ((): [number, number][] => {
        const [hours, minutes, seconds] = [
          rule.byHour,
          rule.f > 4 ? rule.byMinute : null,
          rule.f > 5 ? rule.bySecond : null,
        ];
        const found: [number, number][] = [];

        // NOTE: The levels a part keeps are walked, the ones below them are whole.
        for (const h of hours ?? (minutes || seconds ? [...Array(24).keys()] : [-1])) {
          for (const m of minutes ?? (seconds ? [...Array(60).keys()] : [-1])) {
            for (const sec of seconds ?? [-1]) {
              found.push([
                (h < 0 ? 0 : h * 36e5) + (m < 0 ? 0 : m * 6e4) + (sec < 0 ? 0 : sec * 1e3),
                sec >= 0 ? 1e3 : m >= 0 ? 6e4 : h >= 0 ? 36e5 : 864e5,
              ]);
            }
          }
        }

        return found;
      })());
      const first = day * 864e5;
      let count = 0;

      for (const [offset, size] of slots) {
        const from = mathMax(low, first + offset);
        const to = mathMin(high, first + offset + size);

        if (from < to) {
          for (const [base, step] of list) {
            count += mathMax(
              0,
              mathCeil((to - base) / step) - mathMax(0, mathCeil((from - base) / step))
            );
          }
        }
      }

      return count;
    };

    /**
     * Whether no moment of progressions passes the hour, minute and second parts of their filter:
     * the times of a day they have repeat every `864e5 / gcd(step, 864e5)` steps (an hourly rule of
     * every 2 hours from 23:00 is never at 12).
     */
    const neverOk = (list: Progressions): boolean => {
      const rule = list.rule;
      const divide = (x: number, y: number): number => (y ? divide(y, x % y) : x);

      return (
        !!rule &&
        list.every(([base, step]) => {
          for (let k = 0, n = 864e5 / divide(step, 864e5); k < n; k++) {
            const into = mod(mod(base, 864e5) + k * step, 864e5);

            if (
              (!rule.byHour || rule.byHour.includes(mathFloor(into / 36e5))) &&
              !(
                rule.f > 4 &&
                rule.byMinute &&
                !rule.byMinute.includes(mathFloor(into / 6e4) % 60)
              ) &&
              !(rule.f > 5 && rule.bySecond && !rule.bySecond.includes(mathFloor(into / 1e3) % 60))
            )
              return false;
          }

          return true;
        })
      );
    };

    /**
     * The epochs of the occurrences of a rule with `BYSETPOS` (see `Shape`) in `[from, to)`: for
     * each of its periods, the picks of `positionsOf` (the generator's own, so a repeated hour or a
     * gap shifts the positions as `all()` does). The periods are walked, not the instances.
     */
    const picksIn = (rule: Compiled, from: number, to: number): number[] => {
      const zone = rule.zone ?? factory.tz.guess();
      const list: number[] = [];
      let yielded = -Infinity;
      const calc = calcOf(rule);

      for (let index = periodStart(rule, mathFloor(from / 864e5) - 2); ; index++) {
        const [first, last] = periodDays(rule, index);

        // NOTE: A period costs several offset lookups (`positionsOf` resolves its wall clocks).
        hooks.effort += 3;

        // NOTE: A day starts within a day of its epoch in any time zone.
        if (first * 864e5 - 864e5 >= to || first * 864e5 - 864e5 > rule.until) return list;
        if (last * 864e5 + 1.728e8 < from) continue;
        // NOTE: A daily period is one day, `positionsOf` leaves its match to the caller.
        if (rule.f > 2 && !dayMatch(rule, first, calc)) continue;

        for (const epoch of positionsOf(rule, zone, first, last, 0, 0, 0)[0]) {
          if (epoch < rule.start || epoch <= yielded) continue;
          if (epoch > rule.until) return list;

          yielded = epoch;

          if (epoch >= from && epoch < to) list.push(epoch);
        }
      }
    };

    /**
     * The calendar rule's (`true` or `"periods"`) moments in `[from, to)` as epochs, in an offset
     * of its wall clocks (`"periods"` are epochs already).
     */
    const calendarIn = (
      shape: Shape,
      rule: Compiled,
      offset: number,
      from: number,
      to: number
    ): number[] =>
      shape === "periods"
        ? picksIn(rule, from, to)
        : wallsOf(rule, from + offset, to + offset).map((wall) => wall - offset);

    /**
     * The epochs in `[from, to)` of the occurrences of a rule's own pattern (not its `dates`,
     * `exclude` or `count`), read from its wall clocks, resolved by a time zone's transitions
     * exactly as the generator does (`instancesOf`: a gap's wall clocks move forward, a repeated
     * hour's earlier one stays, a moved one that is out of order is passed). Arithmetic on numbers,
     * no `Yuga`: this is how the hours around a clock change, and the occurrences next to an extra
     * date, are computed.
     */
    const patternIn = (
      recurrence: Recurrence,
      shape: Shape,
      from: number,
      to: number
    ): number[] => {
      const rule = recurrence.$r;

      if (shape === "periods") return picksIn(rule, from, to);

      const zone = rule.zone ?? factory.tz.guess();
      let [low, high] = [Infinity, -Infinity];

      // NOTE: The offsets of the range, and of 2 days around it (a gap moves a wall clock by the
      // offset before it), say which wall clocks can be in it.
      for (
        let window = offsetWindow(from - 1.728e8, zone);
        ;
        window = offsetWindow(window[1], zone)
      ) {
        low = mathMin(low, window[2]);
        high = mathMax(high, window[2]);

        if (!(window[1] < to + 1.728e8)) break;
      }

      const [lowWall, highWall] = [from + low - 1, to + high + 1];
      let walls: number[];

      if (shape === true) walls = wallsOf(rule, lowWall, highWall);
      else if (shape.rule) {
        walls = [];

        for (let at = lowWall; (at = nextOk(shape, 0, at, highWall)) < Infinity; at++)
          walls.push(at);
      } else {
        walls = [];

        for (const [base, step] of shape) {
          // NOTE: A weekly rule's day of the start's week before the start (the progression begins at
          // the first at or after it) is still one when a skipped day moves its wall clock forward to
          // or past the start: it is read, and the epochs before the start are dropped below.
          if (rule.f === 2 && base - step >= rule.week * 864e5 && base - step >= lowWall) {
            walls.push(base - step);
          }

          for (
            let at = base + mathMax(0, mathCeil((lowWall - base) / step)) * step;
            at < highWall;
          ) {
            walls.push(at);
            at += step;
          }
        }

        walls.sort(ascending);
      }

      // NOTE: Each wall clock is resolved by offset lookups.
      hooks.effort += walls.length * 4;

      // NOTE: The wall clocks of a period are put in order together (a gap moves some out of order, as
      // the generator does): a day or a longer period has them all, an hourly or faster rule the ones of
      // its hour, minute or second (`BYMINUTE` and `BYSECOND` give an hour several).
      const epochs: number[] = [];
      let yielded = -Infinity;
      const unit = [0, 0, 0, 0, 36e5, 6e4, 1e3][rule.f]!;
      const periods: number[][] = [];

      if (unit) {
        for (const wall of walls) {
          const last = periods.at(-1);

          if (last && mathFloor(last[0]! / unit) === mathFloor(wall / unit)) last.push(wall);
          else periods.push([wall]);
        }
      }

      for (const epoch of unit
        ? periods.flatMap((period) => instancesOf(rule, period, from))
        : instancesOf(rule, walls, from)) {
        if (epoch < rule.start || epoch <= yielded) continue;
        if (epoch > rule.until) break;

        yielded = epoch;

        if (epoch >= from && epoch < to) epochs.push(epoch);
      }

      return epochs;
    };

    /**
     * The period of a rule's wall clocks in milliseconds (progressions repeat every step, and the
     * Gregorian calendar every 400 years: 146097 days, exactly 20871 weeks, 4800 months), a
     * multiple of 400 years for a calendar rule or a time zone's transitions.
     */
    const cycleOf = (shape: Shape, rule: Compiled): bigint => {
      const cycle = 146097n * 864n * 100000n;
      const lcm = (x: bigint, y: bigint) => (x / gcd(x, y)) * y;

      if (isList(shape)) return shape.reduce((sum, [, step]) => lcm(sum, BigInt(step)), cycle);

      const every = BigInt(rule.interval);
      // NOTE: Every `interval` periods, of the 4800 months, the 400 years, the 20871 weeks or the days
      // of a cycle.
      const whole = [400n, 4800n, 20871n, 146097n][rule.f]!;

      return (cycle * every) / gcd(every, whole);
    };

    /**
     * The number of the moments of a rule's wall clocks in `[from, to)`, in epochs of an offset.
     */
    const countIn = (shape: Progressions, offset: number, from: number, to: number): number =>
      shape.reduce(
        (sum, [base, step]) =>
          sum +
          mathMax(
            0,
            mathCeil((to - base + offset) / step) -
              mathMax(0, mathCeil((from - base + offset) / step))
          ),
        0
      );

    /**
     * What the occurrences of progressions in `[from, to)` depend on: the offsets of the zone in
     * the range and 2 days around it (relative to `from`) and where the progressions are against
     * `from`.
     */
    const sizeKey = (zone: string, shape: Progressions, from: number, to: number): string => {
      const parts: number[] = [to - from];

      for (
        let window = offsetWindow(from - 1.728e8, zone);
        ;
        window = offsetWindow(window[1], zone)
      ) {
        parts.push(window[1] - from, window[2]);

        if (!(window[1] < to + 1.728e8)) break;
      }

      for (const [base, step] of shape) parts.push(mod(from - base, step), step);

      return parts.join();
    };

    /**
     * The epoch of the last occurrence of a rule with a `count`, by counting its wall clocks in
     * each piece between the windows of its time zone's transitions, and generating in the windows.
     * `-Infinity` for a rule that never has an occurrence, `Infinity` for one whose last occurrence
     * is after the last date (it bounds nothing, as a rule without an end, including one that ends
     * after the year 9999), `false` for a calculation that takes more work than `hooks.cap`.
     *
     * NOTE: Counted up to 2100 (`stationary`), then one cycle of 400 years or more (`cycleOf`: wall
     * clocks and a time zone's rules repeat), and the whole cycles that `count` has left are
     * skipped, in any time zone, then the last one is counted. A cycle of 1e15 milliseconds or more
     * isn't skipped: the count goes on in pieces of 50 years (400 of them, counted from 2100 or
     * from the start if later).
     */
    const lastOf = (recurrence: Recurrence, shape: Shape): number | false => {
      const rule = recurrence.$r;
      const zone = rule.zone ?? factory.tz.guess();
      const years = 50 * 365.25 * 864e5;
      // NOTE: `includeStart` counts the start first, then the occurrences after it.
      let left = rule.count! - +rule.includeStart;
      let base = rule.start;

      if (left <= 0) return rule.start;

      // NOTE: Counted from the start, less the start when it is an occurrence itself.
      if (rule.includeStart) {
        left += patternIn(recurrence, shape, rule.start, rule.start + 1).length;
      }

      const whole = Number(cycleOf(shape, rule));
      const begin = hooks.effort;
      const sizes = new Map<string, number>();
      // NOTE: Counts the occurrences of `[first, stop)` off `left`, in pieces of 50 years: the epoch of
      // the one `left` reaches, `null` when it has fewer, `false` for too much work.
      const walk = (first: number, stop: number): number | null | false => {
        // NOTE: Nothing is counted past the last date (8.64e15), a `from` outside the range ends it.
        for (let from = first; from < stop && from >= -8.64e15 && from <= 8.64e15; from += years) {
          if (hooks.effort - begin > hooks.cap) return false;

          const to = mathMin(from + years, stop, farthest);
          // NOTE: 50 years have a few transitions, never too many.
          const windows = windowsOf([zone], from, to, 0)[0];

          for (const [start, end, near] of piecesOf(windows, from, to)) {
            if (near) {
              // NOTE: A sparse calendar rule has no wall clock around most transitions (2 days: any
              // offset).
              if (shape === true && !wallsOf(rule, start - 1.728e8, end + 1.728e8).length) continue;

              // NOTE: What a window around a transition has depends on the offsets around it and the
              // wall clocks of the progressions against it, the same in each year of a fast rule, so its
              // size is kept (only the window that reaches `left` is read).
              const key =
                isList(shape) && !shape.rule && rule.f > 2 ? sizeKey(zone, shape, start, end) : "";
              const size = key ? sizes.get(key) : undefined;

              if (size !== undefined && left > size) {
                left -= size;
                continue;
              }

              const found = patternIn(recurrence, shape, start, end);

              if (key) sizes.set(key, found.length);

              if (left <= found.length) return found[left - 1]!;

              left -= found.length;
            } else {
              const offset = offsetWindow((start + end) / 2, zone)[2];

              if (!isList(shape)) {
                const found = calendarIn(shape, rule, offset, start, end);

                if (left <= found.length) return found[left - 1]!;

                left -= found.length;
              } else if (shape.rule) {
                // NOTE: A filtered rule is counted by the days that match (the moments of a day by
                // arithmetic, `countDay`), then the moments of the day that reaches the count.
                const [lowWall, highWall] = [start + offset, end + offset];
                const calc = calcOf(shape.rule);

                for (let day = mathFloor(lowWall / 864e5); day * 864e5 < highWall; day++) {
                  hooks.effort++;
                  if (!dayOk(shape.rule, day, calc)) continue;
                  hooks.effort += 7;

                  const here = countDay(shape, day, lowWall, highWall);

                  if (left > here) left -= here;
                  else {
                    for (
                      let at = mathMax(start, day * 864e5 - offset);
                      (at = nextOk(shape, offset, at, end)) < Infinity;
                      at++
                    ) {
                      if (--left === 0) return at;
                    }
                  }
                }
              } else {
                const here = countIn(shape, offset, start, end);

                if (left <= here) {
                  let [low, high] = [start, end - 1];

                  // NOTE: The first moment with `left` of them up to it.
                  while (low < high) {
                    const middle = low + mathFloor((high - low) / 2);

                    if (countIn(shape, offset, start, middle + 1) >= left) high = middle;
                    else low = middle + 1;
                  }

                  return low;
                }

                left -= here;
              }
            }
          }
        }

        return null;
      };

      // NOTE: The rules of a time zone and the Gregorian calendar repeat every `whole` (see `cycleOf`)
      // from 2100 (`stationary`), so the occurrences of one cycle are counted, and whole cycles skipped.
      let reached = base < stationary ? walk(base, stationary) : null;

      if (reached !== null) return reached;

      base = mathMax(base, stationary);

      // NOTE: A cycle of 1e15 milliseconds (31,700 years) or more is too long to skip: the count goes on
      // in pieces of 50 years, 400 of them at most (20,000 years from 2100, or from the start if
      // later; about 60 ms at the slowest), so a last occurrence farther than that is too far to tell (`false`).
      if (whole >= 1e15) {
        const stop = base + 400 * years;

        // NOTE: A start is in 9999 at the latest, so `stop` is before the last date.
        return walk(base, stop) ?? false;
      }

      const before = left;

      reached = walk(base, base + whole);

      if (reached !== null) return reached;

      // NOTE: A rule that has none in a cycle never has one (an interval that skips its months).
      if (left === before) return -Infinity;

      const skipped = mathFloor((left - 1) / (before - left));

      base += whole * (1 + skipped);
      left -= skipped * (before - left);

      // NOTE: A last occurrence after the last date bounds nothing in the range: the rule is read as
      // one without an end (`Infinity`).
      if (!(base <= 8.64e15)) return Infinity;

      return walk(base, base + whole) ?? Infinity;
    };

    /**
     * How a rule is calculated: its progressions, `true` for a calendar rule (`wallsOf`), `null`
     * for a rule that is generated.
     *
     * NOTE: Generated: an hourly or faster rule with `BYSETPOS`, a day part (`BYDAY`, `BYMONTH`,
     * `BYMONTHDAY`…) or an hour set that isn't a progression, and a rule no day matches.
     */
    const shapeOf = (recurrence: Recurrence): Shape | null => {
      const rule = recurrence.$r;

      // NOTE: The cycles of the calculation are Gregorian: a rule in another calendar is generated.
      if (rule.cal) return null;

      return (
        progressions(recurrence) ??
        (rule.f > 3 ||
        rule.maximumIterations < 0 ||
        (rule.count !== null && rule.until < 253402300799999)
          ? null
          : rule.byPosition
            ? "periods"
            : true)
      );
    };

    // NOTE: A time zone's rules are read as the same after this epoch (2100), so a search of one cycle
    // (see `cycleOf`) from it covers every later year of a rule without an end.
    const stationary = Date.UTC(2100, 0, 1);

    /**
     * The profile of a rule, kept on it (a rule is immutable, and the system's time zone is read
     * once).
     */
    const profileOf = (recurrence: Recurrence): Profile => {
      const known = profileCache.get(recurrence);

      if (known) return known;

      const shape = shapeOf(recurrence);
      const profile: Profile = {
        shape,
        nothing: !!shape && isList(shape) && neverOk(shape),
        end: undefined,
        arcs: undefined,
      };

      profileCache.set(recurrence, profile);

      return profile;
    };

    /**
     * The epoch of the last occurrence of a rule (`-Infinity` for none, `Infinity` for a rule
     * without an end), `false` for a `count` that took too much work to count.
     */
    const endOf = (recurrence: Recurrence, profile: Profile): number | false => {
      const rule = recurrence.$r;

      if (profile.nothing) return -Infinity;
      if (rule.count === null) return rule.until < 253402300799999 ? rule.until : Infinity;
      if (profile.end !== undefined) return profile.end;

      // NOTE: Kept too when it is `false` (too much work): a pair of a list of rules doesn't count it again.
      profile.end = lastOf(recurrence, profile.shape!);

      return profile.end;
    };

    /**
     * The rule without the cap of `maximumOccurrences` on its `count`: `contains` answers by the
     * rule, not by the occurrences `all()` lists. A rule that is calculated (see `shapeOf`) is read
     * as one that ends at its last occurrence (`endOf` counts them in any time zone, whole cycles
     * at once, without generating). Only a rule that can't be calculated is generated, up to
     * 200,000 occurrences, the most `maximumOccurrences` can be: one with `BYSETPOS` or a day part
     * (`BYDAY`, `BYMONTH`…) or an hour set at an hourly or faster rate, one no day matches, and one
     * whose calculation takes more work than `hooks.cap`. One whose last occurrence is after the
     * last date is read as one without an end.
     *
     * NOTE: perf, a rule whose `count` is within the cap is its own. Kept on the rule.
     */
    const uncapped = (rule: Recurrence): Recurrence => {
      const { count, maximumOccurrences } = rule.$r;

      if (count === null || count <= maximumOccurrences) return rule;

      let own = uncappedRules.get(rule);

      if (!own) {
        const profile = profileOf(rule);
        const end = profile.shape ? endOf(rule, profile) : false;

        own = <Recurrence>Object.assign(Object.create(rule), {
          $r:
            typeof end === "number"
              ? { ...rule.$r, count: null, until: mathMin(end, rule.$r.until) }
              : { ...rule.$r, maximumOccurrences: 2e5 },
        });
        uncappedRules.set(rule, own);
      }

      return own;
    };

    /**
     * A search of a rule, read again by the rule's last occurrence (`uncapped`) when it ended at
     * the cut of a `count` past `maximumOccurrences` (`run` says so): only a query that came to the
     * end of the occurrences the cache holds pays for the calculation.
     */
    const retry = (rule: Recurrence, run: (rule: Recurrence) => boolean): void => {
      if (run(rule)) {
        const last = uncapped(rule);

        if (last !== rule) run(last);
      }
    };

    /**
     * Whether a year is a leap one, as 1 or 0.
     */
    const leap = (year: number): number =>
      +(dayNumber(year + 1, 0, 1) - dayNumber(year, 0, 1) === 366);

    /**
     * The rule's own last occurrence before an epoch (excluded), with the start of `includeStart`.
     *
     * NOTE: perf, a rule without a `count` expands the periods before the epoch's, back from it in
     * windows 4 times as long each time (up to `maximumIterations`), rather than from its start. A
     * daily or faster one steps back over the days that don't match, and its windows stay within a
     * day.
     */
    const rulePrevious = (recurrence: Recurrence, to: number): yugaType.Yuga<Id> | undefined => {
      const rule = recurrence.$r;
      const { f, interval } = rule;
      let result: yugaType.Yuga<Id> | undefined;

      if (rule.count !== null) {
        // NOTE: perf, the excluded ones are passed over here, a search again for each would take
        // quadratic time.
        for (
          let at = 0, instance;
          (instance = cachedAt(recurrence, at)) && instance.$e < to;
          at++
        ) {
          if (!isExcluded(rule, instance.$e)) result = instance;
        }

        return result;
      }

      if (to > rule.start) {
        let end = indexAt(rule, mathMin(to, rule.until + 1), false) + 1;
        const top = end;
        // NOTE: The periods and candidates scanned back, the safety caps end the search. A window is at
        // most `maximumIterations` periods, so its own scan doesn't stop before its last occurrence.
        const scanned: [number, number] = [0, 0];
        let size = 1;

        while (
          !result &&
          end > 0 &&
          scanned[0] <= rule.maximumIterations &&
          scanned[1] <= rule.maximumCandidates &&
          top - end <= rule.cycle + 1
        ) {
          // NOTE: A rule with time parts goes back to the last period that fits (the time of day and the
          // date together, solved), none is the rule's start (a rule whose steps never land on its times).
          if (timed(rule) && (scanned[1] > 2e3 || !reaches(rule)))
            end = jump(rule, end - 1, 0, true) + 1;
          if (end <= 0) break;

          let index = mathMax(0, end - size);

          if (f > 2) {
            // NOTE: The day of the window's last period, and its first period.
            const day = mathFloor((rule.period + (end - 1) * interval) / perDay[f]!);
            const first = mathMax(0, mathCeil((day * perDay[f]! - rule.period) / interval));

            if (!matches(rule, day)) {
              scanned[1]++;
              end = first;
              size = 1;
              continue;
            }

            index = mathMax(index, first);
          }

          const window: [number, number] = [0, 0];

          for (const instance of expand(rule, index, end, window)) {
            if (instance.$e >= to) break;
            result = instance;
          }

          scanned[0] += window[0];
          scanned[1] += window[1];
          size = mathMin(size * 4, rule.maximumIterations);
          end = index;
        }

        // NOTE: Not found within the caps, there may be one further back, unless a whole cycle of periods (the
        // last of the first window may be partial) was read.
        if (!result && end > 0 && scanned[0] + scanned[1] > 0 && top - end <= rule.cycle + 1)
          cut = true;
        if (!result && rule.includeStart) result = rule.startInstance;
      }

      // NOTE: A window read alone doesn't know the occurrence a gap moved past a later wall clock of its
      // own, which the list leaves out, or one it moved before `to` past the result: the list from the
      // result has the result first and the next at or after `to`, or else it is read again, from the
      // start of the result's offset, where the list is the one the rule has.
      if (result && f > 3) {
        const list = ruleFrom(recurrence, result.$e);
        const [first, second] = [list.next().value, list.next().value];

        if (first?.$e !== result.$e || (second && second.$e < to)) {
          const start = windowOf(rule, result.$e)[0];

          result = undefined;

          for (const instance of ruleFrom(recurrence, start)) {
            if (instance.$e >= to) break;
            result = instance;
          }

          return result ?? rulePrevious(recurrence, start);
        }
      }

      return result;
    };

    /**
     * The RRULE parts of RFC 5545 that aren't lists, by name.
     */
    const parts: Record<string, string> = {
      FREQ: "frequency",
      INTERVAL: "interval",
      COUNT: "count",
      UNTIL: "until",
      RSCALE: "calendar",
      SKIP: "skip",
    };

    /**
     * The name and the value of text such as `FREQ=DAILY`, up to a second `=`.
     */
    const pair = (text: string): [name: string, value: string] => {
      const equals = text.indexOf("=");
      const rest = text.slice(equals + 1);
      const next = rest.indexOf("=");

      return equals < 0
        ? [text, ""]
        : [text.slice(0, equals), next < 0 ? rest : rest.slice(0, next)];
    };

    /**
     * The content line of a line (RFC 5545 3.1): its name, its parameters as text (`;TZID=…`) and
     * its value. A line with no name is a bare `RRULE` value.
     */
    const contentLine = (line: string): [name: string, params: string, value: string] => {
      const trimmed = line.trim();
      let at = 0;

      // NOTE: The name is letters and `-`, then `;` or `:`.
      for (
        let code;
        (((code = trimmed.charCodeAt(at)) | 32) > 96 && (code | 32) < 123) || code === 45;
      ) {
        at++;
      }

      // NOTE: The first colon outside quotes, a quoted parameter can have colons of its own
      // (RFC 5545 3.1). A quote that isn't closed is a character like any other.
      let colon = trimmed.match(/("[^"]*"|[^:])*/)![0].length;

      // NOTE: The colon of an offset time zone, as `toString` writes it (`TZID=+03:00:…`). RFC 5545
      // has no such zone, its `TZID` has no colon.
      if (/;TZID="?[+-]\d\d$/i.test(trimmed.slice(at, colon)))
        colon = trimmed.indexOf(":", colon + 1);

      const params = trimmed.slice(at, colon);
      const value = trimmed.slice(colon + 1);

      // NOTE: A name, parameters that aren't empty, and a value of one line.
      return at &&
        trimmed[colon] === ":" &&
        (!params || (params[0] === ";" && !params.includes(";;") && !params.endsWith(";"))) &&
        !/[\n\r\u2028\u2029]/.test(value)
        ? [trimmed.slice(0, at).toUpperCase(), params, value]
        : ["RRULE", "", line];
    };

    /**
     * The `TZID` and the `VALUE` in the text of the parameters (`;TZID="…"`), `undefined` for the
     * ones it has none. The last one wins, the names are in any case, the values are without their
     * quotes.
     */
    const paramsOf = (params: string): [tzid?: string, kind?: string] => {
      const result: [string?, string?] = [];

      // NOTE: A `;` in quotes is the value's.
      for (const param of params.match(/("[^"]*"|[^;])*/g)!) {
        const [key, value] = pair(param);
        const at = ["TZID", "VALUE"].indexOf(key.toUpperCase());

        if (at >= 0) {
          result[at] = value.replace(/^"|"$/g, "");
        }
      }

      return result;
    };

    /**
     * Whether an RFC 5545 date or date-time of the right form (`readDate` reads it) is a date that
     * exists, with a time of day that does (no leap second, yugajs has none): `20240230` doesn't.
     */
    const exists = (text: string): boolean => {
      const y = digitsAt(text, 0, 4);
      const M = digitsAt(text, 4, 2);
      const D = digitsAt(text, 6, 2);
      return (
        M > 0 &&
        M < 13 &&
        D > 0 &&
        D <= (M === 2 ? 28 + leapDay(y) : 30 + ((M + +(M > 7)) % 2)) &&
        (text.length === 8 ||
          // NOTE: A leap second (60) reads as it does leniently, as the next minute.
          (digitsAt(text, 9, 2) < 24 && digitsAt(text, 11, 2) < 60 && digitsAt(text, 13, 2) < 61))
      );
    };

    /**
     * The lines of iCalendar text, without the blank ones.
     */
    const unfold = (text: string): string[] => {
      const lines: string[] = [];
      let line = "";

      // NOTE: A folded line (RFC 5545 3.1) goes on after a line break and a space or a tab. The lines
      // end with `\n` or `\r\n`.
      for (let at = 0, last = false; !last;) {
        let end = text.indexOf("\n", at);

        last = end < 0;
        if (last) end = text.length;

        line += text.slice(at, end - +(!last && end > at && text.charCodeAt(end - 1) === 13));
        at = end + 1;

        const fold = text.charCodeAt(at);

        if (!last && (fold === 32 || fold === 9)) {
          at++;
          continue;
        }

        if (line.trim()) lines.push(line);

        line = "";
      }

      return lines;
    };

    /**
     * An event of iCalendar text: the lines the rule is read from, and the line of each other
     * property that concerns it, by name (the last one of a repeated property).
     */
    type Event = { lines: string[]; props: Map<string, string> };

    // NOTE: The properties of an event that concern its rule (`""` is a bare `RRULE` value), all
    // others are left out. `DTEND`, `RECURRENCE-ID`, `STATUS`, `UID` and `SEQUENCE` are read apart.
    const ruleLines = new Set(["", "DTSTART", "RRULE", "RDATE", "EXDATE", "EXRULE", "DURATION"]);
    const ownLines = new Set(["DTEND", "RECURRENCE-ID", "STATUS", "UID", "SEQUENCE"]);

    /**
     * The name of the property of a line, `""` for a line that has none.
     */
    const nameOf = (line: string): string => {
      const trimmed = line.trim();
      let at = 0;

      // NOTE: A name is a letter, then letters, digits and `-`, then `;` or `:`.
      for (
        let code;
        (((code = trimmed.charCodeAt(at)) | 32) > 96 && (code | 32) < 123) ||
        (at && ((code > 47 && code < 58) || code === 45));
      ) {
        at++;
      }

      return trimmed[at] === ";" || trimmed[at] === ":" ? trimmed.slice(0, at).toUpperCase() : "";
    };

    /**
     * The events of the lines of iCalendar text: each `VEVENT`, on its own or in one `VCALENDAR`,
     * or the lines themselves as one when there is none. Other components are left out with their
     * lines.
     *
     * @throws { RangeError } When the components don't nest, a line of the rule is outside them, or
     *   there is no `VEVENT` in text with a `VCALENDAR` or a component other than an alarm.
     */
    const eventsOf = (lines: readonly string[]): Event[] => {
      const events: Event[] = [];
      const loose: Event = { lines: [], props: new Map() };
      // NOTE: The components left out that are open.
      const skipped: string[] = [];
      let event: Event | undefined;
      // NOTE: `1` in a `VCALENDAR`, `2` after it.
      let calendar = 0;
      let other = false;

      for (const line of lines) {
        const name = nameOf(line);
        const boundary = name === "BEGIN" || name === "END";
        const component = boundary
          ? line
              .slice(line.indexOf(":") + 1)
              .trim()
              .toUpperCase()
          : "";

        if (skipped.length) {
          if (name === "BEGIN") skipped.push(component);
          else if (name === "END" && skipped.pop() !== component) fail();
        } else if (calendar === 2) {
          fail();
        } else if (name === "BEGIN") {
          if (component === "VEVENT") {
            if (event) fail();

            events.push((event = { lines: [], props: new Map() }));
          } else if (component === "VCALENDAR") {
            if (calendar || event || events.length) fail();

            calendar = 1;
          } else {
            other ||= component !== "VALARM";
            skipped.push(component);
          }
        } else if (name === "END") {
          if (component === "VEVENT" && event) event = undefined;
          else if (component === "VCALENDAR" && calendar && !event) calendar = 2;
          else fail();
        } else {
          const own = ownLines.has(name);
          const rule = ruleLines.has(name);

          // NOTE: In a calendar, outside its events, a line of a rule is out of place, its other
          // properties aren't the rule's.
          if (calendar && !event) {
            if (rule || name === "DTEND" || name === "RECURRENCE-ID") fail();
          } else if (rule || name.startsWith("X-YUGA-")) {
            (event ?? loose).lines.push(line);
          } else if (own) {
            const { props } = event ?? loose;

            if (props.has(name) && (name === "DTEND" || name === "RECURRENCE-ID")) fail();

            props.set(name, line);
          }
        }
      }

      if (skipped.length || event || calendar === 1) fail();

      if (!events.length) {
        if (calendar || other) fail();

        return [loose];
      }

      // NOTE: Lines of a rule next to the events are no event's.
      if (loose.props.size || loose.lines.some((line) => !nameOf(line).startsWith("X-"))) fail();

      return events;
    };

    /**
     * The value of a property's line, trimmed.
     */
    const valueOf = (line: string | undefined): string =>
      line === undefined ? "" : line.slice(line.indexOf(":") + 1).trim();

    /**
     * The value of a date's line, its `TZID` (`undefined` without one) and whether it is a date
     * alone.
     *
     * @throws { RangeError } When it has a `RANGE`, is a `PERIOD` or its time zone is unknown.
     */
    const dateLine = (line: string): [value: string, zone: string | undefined, day: boolean] => {
      const [, params, value] = contentLine(line);
      const [tzid, kind] = paramsOf(params);

      // NOTE: `RANGE=THISANDFUTURE` changes every later occurrence, a rule has no such change.
      if (kind?.toUpperCase() === "PERIOD" || /;RANGE(=|;|$)/i.test(params)) fail();

      return [
        value.trim(),
        tzid === undefined ? undefined : zoneOfId(tzid),
        value.trim().length === 8,
      ];
    };

    /**
     * The moment of a date of an event in `zone`, or the one of its own `TZID`.
     *
     * @throws { RangeError } When it isn't a date of the form of the start (`day`).
     */
    const momentOf = (line: string, zone: string | undefined, day: boolean): number => {
      const [value, own, date] = dateLine(line);

      return date === day ? readDate(value, own ?? zone) : fail();
    };

    /**
     * What an event with a `RECURRENCE-ID` says about the occurrence it names: the start it has and
     * its length, the moment it ends at or days and milliseconds, `null` for the ones it doesn't
     * give.
     */
    type Change = {
      id: number;
      sequence: number;
      cancelled: boolean;
      start: number | null;
      length: number | [number, number] | null;
    };

    /**
     * The start and end of an event's `DTSTART` and `DTEND`, as the length between them: the exact
     * time, whole days for dates. `null` for dates on the same day, which RFC 5545 has no length
     * for: such an event is read as one without a `DTEND`.
     *
     * @throws { RangeError } When they aren't dates of the same form, or the end is before.
     */
    const span = (
      start: string,
      end: string,
      zone: string | undefined
    ): number | [number, number] | null => {
      const [value, own, day] = dateLine(start);
      const zoneIn = own ?? zone;
      // NOTE: Days are counted in UTC, where each has the same length.
      const from = readDate(value, day ? "UTC" : zoneIn);
      const length = momentOf(end, day ? "UTC" : zoneIn, day) - from;

      if (!(length >= 0)) fail();

      return day ? (length ? [mathRound(length / 864e5), 0] : null) : length;
    };

    /**
     * The change of an event with a `RECURRENCE-ID`, its floating times in the rule's time zone.
     *
     * @throws { RangeError } When it can't be read, or has a rule of its own.
     */
    const changeOf = ({ lines, props }: Event, zone: string | undefined, day: boolean): Change => {
      let start: string | undefined;
      let duration: string | undefined;

      for (const line of lines) {
        const name = nameOf(line);

        if (name === "DTSTART") start ??= line;
        else if (name === "DURATION" && duration === undefined) duration = valueOf(line);
        // NOTE: `X-YUGA-` lines are the master's.
        else if (!name.startsWith("X-")) fail();
      }

      const end = props.get("DTEND");
      const cancelled = valueOf(props.get("STATUS")).toUpperCase() === "CANCELLED";
      const sequence = integer(valueOf(props.get("SEQUENCE")) || "0");

      if (
        (end !== undefined && duration !== undefined) ||
        (start === undefined && (!cancelled || end !== undefined)) ||
        sequence !== sequence
      )
        fail();

      const at = start === undefined ? null : momentOf(start, zone, day);
      let length: Change["length"] = null;

      if (end !== undefined) {
        const between = span(start!, end, zone);

        length = typeof between === "number" ? at! + between : between;
      } else if (duration !== undefined) {
        length = unpack(durationOf(<yugaType.RecurrenceIsoDuration>duration));
      }

      return {
        id: momentOf(props.get("RECURRENCE-ID")!, zone, day),
        sequence,
        cancelled,
        start: at,
        length,
      };
    };

    /**
     * The start of a period of `RDATE` and its length, days and milliseconds.
     */
    type Period = [start: number, length: [number, number]];

    // NOTE: RFC 5545 3.3.6, weeks alone, or days and a time of hours, minutes and seconds, each of
    // them only after the one before it.
    const durationForm =
      /^[+-]?P(?:\d+W|(?=\d|T\d)(?:\d+D)?(?:T(?:\d+H(?:\d+M(?:\d+S)?)?|\d+M(?:\d+S)?|\d+S))?)$/i;

    /**
     * The options of iCalendar text, its dates read once the rule's time zone is known (the
     * start's), and the changes its events with a `RECURRENCE-ID` make. Strictly (`strict`), text
     * that deviates from RFC 5545 isn't read, events among it.
     *
     * @throws { RangeError } When a line, a part or a date can't be read.
     */
    const parse = (
      text: string,
      start?: yugaType.Parsable<Id>,
      strict?: boolean
    ): [options: yugaType.RecurrenceOptions, changes: Change[], periods: Period[]] => {
      type Option =
        | yugaType.RecurrenceOptions[keyof yugaType.RecurrenceOptions]
        | (number | { month: number; leap: true })[]
        | yugaType.RecurrenceDay[];
      const options: Record<string, Option> = {};
      // NOTE: The dates of `DTSTART`, `RDATE` and `EXDATE` with the `TZID` of their line.
      const lines: [name: string, value: string, zone: string | undefined][] = [];
      // NOTE: The periods of `RDATE` as `[start, end or duration]`, with the `TZID` of their line.
      const spans: [start: string, end: string, zone: string | undefined][] = [];
      let until: string | undefined;
      let alarm = false;
      let starts = 0;
      let allDayZone: string | undefined;
      const ours = new Set<string>();
      let source = unfold(text);
      let dtend: string | undefined;
      let changed: Event[] = [];

      if (!strict) {
        const events = eventsOf(source);
        // NOTE: One event without a `RECURRENCE-ID` is the rule, the others change its occurrences.
        const masters = events.filter(({ props }) => !props.has("RECURRENCE-ID"));
        const [master] = masters;
        const uid = valueOf(events[0]!.props.get("UID"));

        if (
          masters.length !== 1 ||
          events.some(({ props }) => valueOf(props.get("UID")) !== uid) ||
          valueOf(master!.props.get("STATUS")).toUpperCase() === "CANCELLED"
        )
          fail();

        source = master!.lines;
        dtend = master!.props.get("DTEND");
        changed = events.filter((event) => event !== master);
      }

      for (const own of source) {
        const [name, paramText, value] = contentLine(own);

        // NOTE: `toString` writes `includeStart` as `X-YUGA-INCLUDE-START:TRUE` (RFC 5545 has no property
        // for it), any other value is `false`. The other experimental lines (`X-…`) are left out, the
        // same as experimental parts.
        if (name.startsWith("X-")) {
          // NOTE: Strict: our lines once, with no whitespace (`X-YUGA-TZID` is the time zone of an all-day
          // rule, as `toString` writes it, RFC 5545 has no `TZID` on a date).
          if (
            strict &&
            name.startsWith("X-YUGA-") &&
            (/[ \t]/.test(own) || ours.size === ours.add(name).size)
          )
            fail();

          if (name === "X-YUGA-INCLUDE-START") {
            const flag = value.trim().toUpperCase();

            if (strict && flag !== "TRUE" && flag !== "FALSE") fail();

            options["includeStart"] = flag === "TRUE";
          } else if (name === "X-YUGA-TZID") {
            allDayZone = value.trim();
          }

          continue;
        }

        // NOTE: The lines of an alarm (`BEGIN:VALARM` to `END:VALARM`) are its own, a `DURATION` there
        // is the alarm's, not the event's. Any other component is a line it can't read.
        if (alarm || (name === "BEGIN" && value.trim().toUpperCase() === "VALARM")) {
          alarm = !(name === "END" && value.trim().toUpperCase() === "VALARM");
          continue;
        }

        // NOTE: Strict: RFC 5545 has no whitespace around or in the lines it reads (a folded line has
        // none left once it is joined), a zone's name apart (below).
        const dated = name === "DTSTART" || name === "RDATE" || name === "EXDATE";
        const [tzid, kind] = dated ? paramsOf(paramText) : [];

        // NOTE: A `TZID` can be a name with spaces (`define({ zones })`), RFC 5545 allows them there.
        if (strict && /[ \t]/.test(own.replace(tzid!, ""))) fail();

        if (name === "RRULE") {
          if ("frequency" in options) fail();

          const seen = strict ? new Set<string>() : null;

          for (const part of value.split(";")) {
            const [key, item] = pair(part);
            const upper = key.trim().toUpperCase();
            const list = lists.find((entry) => entry[1] === upper);

            // NOTE: Strict: no empty part, no `=` in a value, and each part once (X- parts too).
            if (
              strict &&
              (!upper || part.split("=").length > 2 || seen!.size === seen!.add(upper).size)
            )
              fail();

            if (!upper || upper.startsWith("X-")) continue;
            if (upper === "UNTIL") until = item;
            else if (list) {
              // NOTE: Strict: the lists of numbers that RFC 5545 doesn't sign have no `+`.
              if (strict && !list[4] && upper !== "BYDAY" && item.includes("+")) fail();

              options[list[0]] =
                upper === "BYDAY"
                  ? item.split(",").map(textDay)
                  : item.split(",").map((number) => {
                      // NOTE: RFC 7529's leap month, `5L`.
                      const flagged =
                        upper === "BYMONTH" && (strict ? /^\d+L$/ : /^\d+L$/i).test(number);

                      return flagged
                        ? { month: integer(number.slice(0, -1)), leap: true }
                        : integer(number);
                    });
            } else if (upper === "WKST") {
              options["weekStart"] = textDay(item);
            } else if (parts[upper]) {
              const number = integer(item, Infinity, true);

              options[parts[upper]] = number === number ? number : item;
            } else fail();
          }

          // NOTE: Strict: RFC 7529's `SKIP` goes with an `RSCALE`.
          if (strict && "skip" in options && !("calendar" in options)) fail();
        } else if (name === "DURATION") {
          if ("duration" in options) fail();

          if (strict && !durationForm.test(value)) fail();

          options["duration"] = value;
        } else if (dated && kind?.toUpperCase() !== "PERIOD") {
          if (name === "DTSTART") {
            const day = value.trim();

            // NOTE: Strict: a start once.
            if (strict && starts++) fail();

            if (day.length === 8 && digitsAt(day, 0, 8) >= 0) options["allDay"] = true;
          }

          for (const date of strict ? value.split(",") : []) {
            // NOTE: Strict: the dates exist, and `TZID` is for a local time (RFC 5545 3.2.19), not a UTC
            // time (`Z`) or a date.
            // NOTE: A `VALUE` is the form of the value, a date-time (RFC 5545's default) without one.
            const type = kind?.toUpperCase();

            if (
              !((date.length === 8 || date.length === 15 || date.length === 16) && exists(date)) ||
              (tzid !== undefined && (date.length !== 15 || type === "DATE")) ||
              (date.length === 8) !== (type === "DATE")
            )
              fail();
          }

          lines.push([
            name,
            value,
            // NOTE: An unknown time zone is `""`, the rule is invalid.
            tzid === undefined ? undefined : zoneOfId(tzid),
          ]);
        } else if (name === "RDATE") {
          const zoneIn = tzid === undefined ? undefined : zoneOfId(tzid);

          for (const item of value.split(",")) {
            const [from = "", to = "", more] = item.trim().split("/");

            if (more !== undefined) fail();

            // NOTE: Strict: date-times that exist, `TZID` for local ones only, or a `dur-value`.
            for (const date of strict ? [from, to] : []) {
              if (date === to && /^[+-]?P/i.test(date)) {
                if (!durationForm.test(date)) fail();
              } else if (
                !((date.length === 15 || date.length === 16) && exists(date)) ||
                (tzid !== undefined && date.length !== 15)
              )
                fail();
            }

            spans.push([from, to, zoneIn]);
          }
        } else fail();
      }

      // NOTE: An alarm that never ends would swallow the rest of the lines.
      if (alarm || !("frequency" in options)) fail();

      // NOTE: Strict: RFC 5545 3.8.2.4 has a start, and 3.3.10 has `UNTIL` in the form of the start:
      // a date for a date, otherwise a date-time, in UTC when the start is (`Z`) or has a `TZID`, local
      // when it is floating. A `start` argument is a date-time of any zone, `UNTIL` is one too.
      // NOTE: Strict: `X-YUGA-TZID` is the zone of an all-day rule, `toString` writes no other. Leniently
      // it is left out of any other (the `TZID` of the start wins), as `X-` lines are.
      if (strict && allDayZone !== undefined && !options["allDay"]) fail();

      if (strict) {
        const first = lines.find(([name]) => name === "DTSTART");
        const sample = first?.[1].trim() ?? "";

        if (start === undefined && !first) fail();

        if (until !== undefined) {
          const day = until.length === 8;
          const utc = until.length === 16;
          // NOTE: A start in UTC or with a `TZID` ends in UTC, a floating start in local time.
          const zoned = sample.length === 16 || first?.[2] !== undefined;

          // NOTE: A date ends a rule with a time after its day, as `until` does.
          if (
            !((day || utc || until.length === 15) && exists(until)) ||
            (!day && first && start === undefined && (sample.length === 8 || utc !== zoned))
          )
            fail();
        }
      }

      // NOTE: Floating times are in the default time zone, the same as strings without an offset.
      const floating = factory.$.zone({});
      const startLine = lines.find(([name]) => name === "DTSTART");
      const utc = (startLine?.[1].trim().slice(-1) ?? "").toLowerCase() === "z";
      // NOTE: A date (whatever `TZID` it has), and a floating time, have no time zone, whatever a
      // `start` argument of a date rule is in.
      const floatingTime = !!startLine && startLine[2] === undefined && !utc;
      const plain =
        !!options["allDay"] || (start === undefined ? floatingTime : !!(<Given>start)?.$plain);
      const zone = plain
        ? "UTC"
        : start !== undefined
          ? (<yugaType.Yuga>factory(start)).$z
          : startLine?.[2] !== undefined
            ? startLine[2]
            : utc
              ? "UTC"
              : floating;
      const read = (wanted: string) =>
        lines
          .filter(([name]) => name === wanted)
          .flatMap(([, value, own]) =>
            value.split(",").map((date) => {
              const at = readDate(date, own ?? zone);
              const day = date.trim();

              // NOTE: A date without a time excludes its day.
              return wanted === "EXDATE" && day.length === 8 && !options["allDay"]
                ? `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`
                : Yuga.create(at, own ?? zone);
            })
          );

      const startZone = plain ? zone : (startLine?.[2] ?? zone);

      options["start"] =
        start ??
        (startLine
          ? plain
            ? wrap("date-time", Yuga.create(readDate(startLine[1], startZone), startZone))
            : Yuga.create(readDate(startLine[1], startZone), startZone)
          : undefined);
      options["dates"] = read("RDATE");
      options["exclude"] = read("EXDATE");
      if (until !== undefined) {
        const at = readDate(until, zone, true);

        options["until"] = plain ? Yuga.create(at, "UTC") : at;
      }

      if (dtend !== undefined) {
        const first = source.find((own) => nameOf(own) === "DTSTART") ?? fail();

        if ("duration" in options) fail();

        // NOTE: In the time zone of the text's start, a `start` argument keeps this length. Floating
        // times are counted by the clock (in UTC), the same length whatever the system's zone.
        const length = span(
          first,
          dtend,
          floatingTime ? "UTC" : (startLine![2] ?? (utc ? "UTC" : floating))
        );

        if (length !== null)
          options["duration"] = typeof length === "number" ? length : `P${length[0]}D`;
      }

      const allDay = !!options["allDay"];
      // NOTE: A period is of date-times. Its end is the exact time, between the midnights of an
      // all-day rule whole days.
      const periods = spans.map(([from, to, own]): Period => {
        const zoneIn = own ?? zone;
        const momentIn = (date: string, at = zoneIn) =>
          date.trim().length === 8 ? fail() : readDate(date, at);
        const at = momentIn(from);

        if (/^[+-]?P/i.test(to))
          return [at, unpack(durationOf(<yugaType.RecurrenceIsoDuration>to))];

        const end = momentIn(to);

        if (!(end >= at)) fail();

        const days = allDay && [from, to].every((date) => date.slice(9, 15) === "000000");

        return [
          at,
          days
            ? [mathRound((momentIn(to, "UTC") - momentIn(from, "UTC")) / 864e5), 0]
            : [0, end - at],
        ];
      });

      return [
        <typeof options & yugaType.RecurrenceOptions>options,
        changed.map((event) => changeOf(event, zone, allDay)),
        periods,
      ];
    };

    /**
     * The moments, among some in order, that a valid rule makes from its frequency and parts, in
     * one pass.
     *
     * @throws { RangeError } At the first moment of `required` it doesn't make, unless `lenient`.
     */
    const madeAmong = (
      recurrence: Recurrence,
      moments: readonly number[],
      required: ReadonlySet<number>,
      lenient?: boolean
    ): Set<number> => {
      // NOTE: A search from no moment would walk the whole rule.
      if (!moments.length) return new Set();

      const rule = uncapped(recurrence);
      // NOTE: A rule with a `count` expands from its start, each moment further on in one reading.
      const jumps = rule.$r.count === null;
      const made = new Set<number>();
      let instances = ruleFrom(rule, moments[0]!);
      let instance = instances.next().value;
      // NOTE: Whether a search from a moment found no occurrence after it.
      let over = false;

      for (const moment of moments) {
        for (let steps = 0; instance && instance.$e < moment; steps++) {
          // NOTE: perf, a moment far ahead is read from its own period.
          if (jumps && steps === 32) instances = ruleFrom(rule, moment);

          instance = instances.next().value;
        }

        // NOTE: A search can end at a safety cap, a moment that has to be there is read on its own.
        if (!instance && jumps && (!over || required.has(moment))) {
          instances = ruleFrom(rule, moment);
          instance = instances.next().value;
          over = !instance;
        }

        if (instance?.$e === moment) made.add(moment);
        else if (!lenient && required.has(moment)) fail();
      }

      return made;
    };

    /**
     * The rule of a text with its periods, and with the changes of its events: its occurrences
     * without the ones they cancel, the moved and resized ones as overrides. A period at an
     * occurrence is its length, another is a date of its own. A change names an occurrence of the
     * rule as it is written (without `exclude`), so their order doesn't matter.
     *
     * @throws { RangeError } When one names no occurrence, or two of the same `SEQUENCE` for one
     *   occurrence differ, or two periods of one start.
     */
    const changedBy = (
      master: Recurrence,
      changes: readonly Change[],
      periods: readonly Period[]
    ): Recurrence => {
      const { start, dates, exclude, allDay } = master.$i;
      const length = master.$a ?? [0, 0];
      // NOTE: Where a length ends from a moment, for dates the length itself.
      const after = (from: number, [d, time]: readonly [number, number]) =>
        allDay
          ? d * 864e5 + time
          : (d ? Yuga.create(from, start.$z, start.$l, "iso8601").add(<0>d, "d").$e : from) + time;
      // NOTE: The text of a length from a moment, `null` for one that ends where the rule's does.
      const own = (from: number, other: [number, number]) =>
        after(from, other) === after(from, length) ? null : writeDuration(other);
      // NOTE: A period is the length it says in an all-day rule without a duration too, whose own
      // day is a default.
      const rules = master.$u ?? (allDay ? null : length);
      const named = new Map<
        number,
        {
          sequence: number;
          cancelled: boolean;
          to: number;
          duration: string | null;
          end: number;
          clash: boolean;
        }
      >();

      for (const change of changes) {
        const { id, sequence, cancelled } = change;
        const to = change.start ?? id;
        let duration: string | null = null;

        // NOTE: An end is a moment (a timed event's `DTEND`).
        if (typeof change.length === "number") {
          if (change.length !== after(to, length))
            duration = writeDuration([0, change.length - to]);
        } else if (change.length) duration = own(to, change.length);

        const other = named.get(id);
        // NOTE: Lengths of one end are the same, however they are written.
        const end =
          typeof change.length === "number" ? change.length : after(to, change.length ?? length);

        if (!other || sequence > other.sequence) {
          named.set(id, { sequence, cancelled, to, duration, end, clash: false });
        } else if (sequence === other.sequence) {
          other.clash ||= cancelled !== other.cancelled || to !== other.to || end !== other.end;
        }
      }

      const gone = new Set(exactOf(exclude).map((date) => date.$e));
      const lengths = new Map<number, string | null>();
      const ends = new Map<number, number>();

      // NOTE: A period that `EXDATE` excludes is none (RFC 5545 3.8.5). The start of one is a day
      // in an all-day rule, as its other dates are.
      for (const [from, period] of periods) {
        const at = allDay
          ? Yuga.create(from, start.$z, start.$l, "iso8601").startOf("day").$e
          : from;

        // NOTE: One a changed event names is that event's, `EXDATE` or not.
        if (isExcluded(master.$r, at) && !named.has(at)) continue;

        const end = after(at, period);

        if (ends.has(at) && ends.get(at) !== end) fail();

        ends.set(at, end);
        lengths.set(at, rules && end === after(at, rules) ? null : writeDuration(period));
      }

      const moments = [...lengths.keys(), ...[...named].flatMap(([id, { to }]) => [id, to])];
      const extra = new Set(dates.map((date) => date.$e));
      // NOTE: Each event names an occurrence, of `dates`, of a period or of the pattern.
      const made = madeAmong(
        master,
        moments.toSorted(ascending),
        new Set([...named.keys()].filter((id) => !extra.has(id) && !lengths.has(id)))
      );
      const added = [...lengths.keys()].filter((at) => !extra.has(at) && !made.has(at));
      const overrides = new Map<
        number,
        { date: number; start?: number; duration: yugaType.RecurrenceDurationInput | null }
      >();
      const removed = new Set<number>();
      const stay = new Set<number>();

      for (const [at, duration] of lengths) {
        if (duration !== null)
          overrides.set(at, { date: at, duration: <yugaType.RecurrenceIsoDuration>duration });
      }

      for (const [id, { cancelled, to, duration, clash }] of named) {
        if (clash) fail();

        // NOTE: A changed event replaces the period of its occurrence.
        overrides.delete(id);

        if (cancelled) {
          removed.add(id);
          continue;
        }

        // NOTE: An event at an occurrence means it takes place, `EXDATE` or not.
        gone.delete(id);

        // NOTE: One on a day `EXDATE` skips takes place too, as an override that stays put.
        const skipped = !!spanOf(master.$r, id);

        if (skipped) stay.add(id);

        if (to !== id || duration !== null || skipped)
          overrides.set(id, {
            date: id,
            start: to,
            duration: <yugaType.RecurrenceIsoDuration>duration,
          });
      }

      // NOTE: A plain rule reads a number as a moment: its own are wall clocks, in UTC.
      const out = (at: number) => (master.$k ? Yuga.create(at, "UTC") : at);

      return master.with(
        {
          dates: [...dates.map((date) => date.$e), ...added]
            .filter((at) => !removed.has(at))
            .map(out),
          exclude: [
            ...[...gone, ...[...removed].filter((id) => made.has(id))].map(out),
            ...exclude.filter((date) => !isExact(date)),
          ],
          overrides: [...overrides.values()].map(({ date, start: moved, duration }) => {
            const entry = {
              date: out(date),
              start: moved === undefined ? undefined : out(moved),
              duration,
            };

            if (stay.has(date)) movers.add(entry);

            return entry;
          }),
        },
        true
      );
    };

    /**
     * Reads the overrides of a compiled rule into it: `exclude` and `dates` as the rule's
     * occurrences have them, with the lengths of their own.
     *
     * @throws { RangeError } When a date isn't an occurrence, unless the overrides are `carried`
     *   from another rule: it is dropped then.
     */
    const override = (recurrence: Recurrence, carried?: boolean): void => {
      const rule = recurrence.$r;
      const { dates } = recurrence.$i;
      const exclude = exactOf(recurrence.$i.exclude);
      let { overrides } = recurrence.$i;
      const extra = new Set(dates.map((date) => date.$e));
      const made = madeAmong(
        recurrence,
        overrides.flatMap(({ date, start }) => [date.$e, start.$e]).toSorted(ascending),
        new Set(overrides.map(({ date }) => date.$e).filter((at) => !extra.has(at))),
        carried
      );

      if (carried) {
        overrides = overrides.filter(({ date }) => extra.has(date.$e) || made.has(date.$e));
        (<Mutable<Options>>recurrence.$i).overrides = overrides;
      }

      const moved = new Set<number>();
      // NOTE: The override of each occurrence that has one, by its start: of two, a moved one wins,
      // then the later date (they are sorted).
      const targets = new Map<number, yugaType.RecurrenceRuleOverride<Id>>();

      for (const own of overrides) {
        const { date, start, duration } = own;
        const shifted = movers.has(own);

        if (shifted) moved.add(date.$e);

        if (shifted || duration !== null) {
          const other = targets.get(start.$e);

          if (!other || shifted || !movers.has(other)) targets.set(start.$e, own);
        }
      }

      const lengths = new Map<number, [number, number]>();

      for (const [at, { duration }] of targets) {
        if (duration !== null) lengths.set(at, unpack(duration));
      }

      // NOTE: The copy of the rule without its cap (`uncapped`) has the lists as they were.
      uncappedRules.delete(recurrence);
      rule.targets = targets;
      rule.made = made;
      rule.lengths = lengths.size ? lengths : undefined;
      rule.dates = sortDates([
        ...dates.filter((date) => !moved.has(date.$e) && !targets.has(date.$e)),
        ...[...targets.values()].map(({ start }) => start),
      ]);
      rule.exclude = new Set(
        [...exclude.map((date) => date.$e), ...moved].filter((at) => !targets.has(at))
      );
    };

    /**
     * `dates` and `exclude` lists with the same occurrences as the rule's with its overrides, which
     * `toString` writes (and `humanize`, but for the moved ones): a moved one is an excluded date
     * and an extra one.
     */
    const flat = ({
      $r: rule,
      $i: options,
    }: Recurrence): {
      dates: readonly yugaType.Yuga<Id>[];
      exclude: readonly yugaType.Yuga<Id>[];
    } => {
      const { targets, made } = rule;

      if (!targets) return { dates: options.dates, exclude: exactOf(options.exclude) };

      const { dates, overrides } = options;
      const exclude = exactOf(options.exclude);
      const moved = new Map(
        overrides
          .filter(({ date, start }) => date.$e !== start.$e)
          .map(({ date }) => [date.$e, date])
      );
      const kept = dates.filter((date) => !moved.has(date.$e));
      const listed = new Set(kept.map((date) => date.$e));
      const excluded = new Set(exclude.map((date) => date.$e));

      return {
        dates: sortDates([
          ...kept,
          ...[...targets.values()]
            .map(({ start }) => start)
            .filter((date) => !listed.has(date.$e) && !made!.has(date.$e)),
        ]),
        exclude: sortDates(
          [
            ...exclude,
            ...[...moved.values()].filter((date) => made!.has(date.$e) && !excluded.has(date.$e)),
          ].filter((date) => !targets.has(date.$e))
        ),
      };
    };

    /**
     * The moments, among some in any order, that a valid rule makes from its frequency and parts.
     */
    const madeOf = (recurrence: Recurrence, moments: number[]): Set<number> =>
      madeAmong(recurrence, moments.toSorted(ascending), new Set(moments), true);

    /**
     * The `exclude`, `overrides` and `dates` of a rule that moves to another zone (`to`): a date
     * that names an occurrence of the pattern names that occurrence of the new zone's pattern, by
     * the change of the start's wall clock. Extra dates and moved starts keep their moment (their
     * wall clock with `keep`). An override whose occurrence the new pattern doesn't have (it
     * repeats by days of the month or the week that the change crosses) becomes an extra date with
     * its length, the moment of its date left out when it moved.
     */
    const rezoned = (
      recurrence: Recurrence,
      changed: Pick<yugaType.RecurrenceOptions, "start" | "until"> & {
        dates: yugaType.Yuga<Id>[];
      },
      to: (date: yugaType.Yuga<Id>, keepLocalTime: boolean) => yugaType.Yuga<Id>,
      keep: boolean,
      bind?: boolean
    ): Pick<yugaType.RecurrenceOptions, "dates" | "exclude" | "overrides"> => {
      const { start, dates, overrides } = recurrence.$i;
      // NOTE: `$m` moves the days and intervals.
      const exclude = exactOf(recurrence.$i.exclude);
      const move = (date: yugaType.Yuga<Id>) => to(date, keep);
      // NOTE: The pattern in the new zone.
      const pattern = new Recurrence(
        {
          ...recurrence.$i,
          // NOTE: A rule given a zone by `$z` is read there the same way.
          ...(bind && recurrence.$bd()),
          ...changed,
          exclude: [],
          overrides: [],
        },
        undefined,
        recurrence.$s
      );

      // NOTE: The rule will be invalid, and so are its lists.
      if (!pattern.$r) return { dates: changed.dates, exclude: [], overrides: [] };

      const wall = (date: yugaType.Yuga<Id>) => date.utc(true).valueOf();
      const shift = bind ? 0 : wall(<yugaType.Yuga<Id>>changed.start) - wall(start);
      // NOTE: The date of the new zone at a wall clock of the old one, moved along with the start.
      const shifted = (date: yugaType.Yuga<Id>, at: number) =>
        to(Yuga.create(at + shift, "UTC", date.$l, "iso8601"), true);
      const extra = new Set(dates.map((date) => date.$e));
      // NOTE: The moments of the extra dates and of the moved starts, which never change.
      const extras = new Set(changed.dates.map((date) => date.$e));
      const starts = new Set<number>();
      const excluded = new Set(exclude.map((date) => date.$e));
      // NOTE: One entry for each date with something of its own: its override (one that changes
      // nothing is dropped), or else its `exclude`.
      const byDate = new Map<number, Partial<yugaType.RecurrenceRuleOverride<Id>>>(
        exclude.map((date) => [date.$e, { date }])
      );

      for (const own of overrides) {
        if (movers.has(own)) starts.add(move(own.start).$e);
        else if (own.duration === null) continue;

        byDate.set(own.date.$e, own);
      }

      const entries = [...byDate.values()].toSorted((a, b) => a.date!.$e - b.date!.$e);
      const made = madeOf(
        recurrence,
        entries.map(({ date }) => date!.$e).filter((at) => !extra.has(at) || excluded.has(at))
      );
      const named = new Map<number, yugaType.Yuga<Id>>();
      // NOTE: The occurrences of the new pattern that have their entry, one at most.
      const taken = new Set(extras);
      // NOTE: An excluded moment that names no occurrence has no other place, none lands on it.
      for (const date of exclude) {
        if (!made.has(date.$e) && !extra.has(date.$e)) taken.add(move(date).$e);
      }

      // NOTE: An hourly or faster rule keeps the moment where the new pattern has it, the wall clock
      // decides otherwise. With `byHour` its hours aren't the converted ones, so it doesn't.
      const dense = !keep && recurrence.$r.f > 3;
      const byWall = [
        (date: yugaType.Yuga<Id>) => [shifted(date, wall(date))],
        // NOTE: A wall clock a gap skips is read past it: the pattern has the skipped one.
        (date: yugaType.Yuga<Id>) =>
          [36e5, 18e5, 72e5, 864e5]
            .filter(
              (gap) => factory.$.fromWall(wallOf(wall(date) - gap), recurrence.$r.zone) === date.$e
            )
            .map((gap) => shifted(date, wall(date) - gap)),
      ];

      for (const candidates of [
        ...(dense ? [(date: yugaType.Yuga<Id>) => [move(date)]] : []),
        ...(dense && recurrence.$i.byHour ? [] : byWall),
      ]) {
        const pending = entries
          .filter(({ date }) => made.has(date!.$e) && !named.has(date!.$e))
          .flatMap((own) =>
            candidates(own.date!).map((there) => ({
              own,
              there,
              // NOTE: One that a gap of the new zone doesn't push goes first.
              pushed: +(wall(there) !== wall(own.date!) + shift),
            }))
          )
          .toSorted((a, b) => a.pushed - b.pushed);
        const inNew = madeOf(
          pattern,
          pending.map(({ there }) => there.$e)
        );

        for (const { own, there: date } of pending) {
          const at = date.$e;
          // NOTE: A length of its own would be lost on a moved start, which wins.
          const covered = own.duration && !movers.has(own) && starts.has(at);

          if (inNew.has(at) && !named.has(own.date!.$e) && !taken.has(at) && !covered) {
            named.set(own.date!.$e, date);
            taken.add(at);
          }
        }
      }

      const kept = new Map<number, yugaType.RecurrenceOverride<Id>>();
      const out: yugaType.Yuga<Id>[] = [];
      const lost: [yugaType.Yuga<Id>, Partial<yugaType.RecurrenceRuleOverride<Id>>][] = [];
      // NOTE: The dates that are gone from the new rule: the excluded and the moved ones.
      const gone = new Set<number>();

      for (const own of entries) {
        const date = own.date!;
        const there = named.get(date.$e);
        const missing = !there && made.has(date.$e);
        const day = there ?? move(date);
        const moved = movers.has(own);

        // NOTE: The date of one that is lost stays out, unless its moment is another's. One with a
        // length of its own takes place, also when it's excluded.
        if (missing ? (moved || !own.start) && !taken.has(day.$e) : excluded.has(date.$e)) {
          out.push(day);
          gone.add(day.$e);
        }

        if (!own.start) continue;

        if (moved) gone.add(day.$e);

        if (missing) lost.push([moved ? move(own.start) : day, own]);
        else {
          const entry = {
            date: day,
            start: moved ? move(own.start) : day,
            duration: own.duration!,
          };

          if (moved) movers.add(entry);

          kept.set(day.$e, entry);
        }
      }

      // NOTE: An excluded extra date keeps its moment, which stays out: its occurrence of the
      // pattern, if it has one, is excluded above.
      for (const date of exclude) {
        if (extra.has(date.$e)) out.push(move(date));
      }

      const added: yugaType.Yuga<Id>[] = [];

      for (const [target, own] of lost) {
        // NOTE: A moved start stays whatever else is there, a length alone doesn't bring a date back.
        if (!movers.has(own) && gone.has(target.$e)) continue;

        // NOTE: Another entry has its occurrence: it moves there from its old moment instead.
        if (movers.has(own) && (kept.has(target.$e) || gone.has(target.$e))) {
          const from = move(own.date!);

          if (!kept.has(from.$e) && !extras.has(from.$e)) {
            const entry = { date: from, start: target, duration: own.duration! };

            movers.add(entry);
            kept.set(from.$e, entry);
            added.push(from);
            continue;
          }
        }

        added.push(target);

        const other = kept.get(target.$e);

        // NOTE: A moved one wins over one in place, which it had hidden.
        if (own.duration && (!other || (movers.has(own) && !movers.has(other))))
          kept.set(target.$e, { date: target, duration: own.duration });
      }

      const alone = new Set(added.map((date) => date.$e));

      return {
        dates: [...changed.dates, ...added],
        exclude: out.filter((date) => !alone.has(date.$e)),
        overrides: [...kept.values()],
      };
    };

    Recurrence.prototype.or = <
      yugaType.ContractOr<Recurrence, yugaType.Recurrence, yugaType.Recurrence.Reason>
    >function (this: Recurrence, fallback: Recurrence | null): Recurrence | null {
      return this.$r ? this : fallback;
    };

    // NOTE: `$p` is what the code of other addons for a rule is added to (`when`, conflicts).
    // `$e` is for `recurrenceConflicts`, which reads the engine from it.
    factory.recurrence = <yugaType.Factory<Id>["recurrence"]>(<object>Object.assign(
      (
        input: string | yugaType.RecurrenceOptions,
        start?: yugaType.RecurrenceDate<Id>,
        strict?: boolean
      ) => {
        const rule = new Recurrence(input, <yugaType.Parsable<Id>>start, !!strict);

        try {
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          if (process.env.NODE_ENV !== "production") warnTimes(rule);
        } catch {}

        return rule;
      },
      {
        $p: Recurrence.prototype,
        $x: hooks,
        // NOTE: The engine's functions take the class, while `Engine` types the rule as the members it
        // shares with `recurrenceConflicts`: a function of the class is no function of that, because
        // the parameters differ.
        $e: <Engine<Recurrence>>[
          Recurrence,
          stream,
          endless,
          dateIn,
          () => cut,
          () => (cut = false),
          [
            hooks,
            endOf,
            profileOf,
            dayOk,
            patternIn,
            nextOk,
            calendarIn,
            calcOf,
            windowsOf,
            piecesOf,
            wallsOf,
            cycleOf,
            gcd,
            isList,
            ascending,
            mod,
          ],
        ],
      }
    ));
    // NOTE: A rule of any factory, the same as `isDuration` and `isInterval`.
    factory.isRecurrence = (value): value is yugaType.Recurrence<Id> => {
      try {
        return typeof value === "object" && (<RuleBase | null>value)?.$isRecurrenceClass === true;
      } catch {
        return false;
      }
    };
  },
});

export { addon as recurrence };
