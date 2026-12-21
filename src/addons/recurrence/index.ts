// cspell:ignore VALARM
import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { setters } from "yugajs/addons/setters";
import { zoneNames } from "yugajs/addons/zone-names";
import { format } from "yugajs/addons/format";
import { type Calendar, calendarOf } from "./calendar.js";
import { dateOf, dayNumber, mod } from "./days.js";
import { humanize, weekdayNames as weekdays } from "./humanize.js";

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
     * The words `rule.humanize()` joins, each a string (a function for `every`). A locale supplies
     * the ones it translates in its `recurrence`, English's are used for the rest.
     */
    export interface RecurrenceWords {
      /**
       * Before the unit (`"every day"`, `"every 2 weeks"`). A function gets the interval and the
       * unit's letter (`"y"`, `"M"`, `"w"`, `"d"`, `"h"`, `"m"`, `"s"`), for words that agree with
       * the unit.
       */
      every: string | ((interval: number, unit: string) => string);
      /**
       * "every weekday", Monday to Friday.
       */
      weekday: string;
      /**
       * Before weekdays (`"on Monday"`).
       */
      on: string;
      /**
       * Before months (`"in March"`).
       */
      in: string;
      /**
       * Before the days of the month or year (`"on the 1st and last day of the month"`).
       */
      onThe: string;
      dayOfMonth: string;
      dayOfYear: string;
      /**
       * Before the weeks of the year (`"in week 2"`).
       */
      inWeek: string;
      /**
       * Before the times (`"at 9:30 AM"`).
       */
      at: string;
      atMinute: string;
      atSecond: string;
      /**
       * Before the first date, with `start`.
       */
      startingFrom: string;
      until: string;
      /**
       * Before the count (`"for 10 times"`).
       */
      for: string;
      time: string;
      times: string;
      /**
       * After the positions (`"on the 1st instance"`).
       */
      instance: string;
      weekStartsOn: string;
      with: string;
      additionalDate: string;
      additionalDates: string;
      excluding: string;
      date: string;
      dates: string;
      /**
       * Joins the last two items of a list.
       */
      and: string;
      /**
       * The last (`"last Friday"`).
       */
      last: string;
      /**
       * After the ordinal of a position from the end (`"2nd to last Friday"`).
       */
      toLast: string;
    }

    /**
     * The options of a rule's `humanize`.
     */
    export interface RecurrenceHumanizeOptions {
      /**
       * Add the date of the start (`"starting from January 6, 2025"`), `false` by default.
       */
      start?: boolean;
      /**
       * Add the time zone's abbreviation after the times (`"at 9:30 AM EST"`), `true` by default.
       */
      zone?: boolean;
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
      leap?: boolean;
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
    export type RecurrenceRanged<N extends number, Range extends number> = number extends N
      ? number
      : N extends Range
        ? N
        : Range;

    /**
     * A day of `byDay`: a weekday (`"monday"`), or the nth one of the month or year (`{ weekday:
     * "monday", nth: 1 }` is the first Monday, `{ weekday: "friday", nth: -1 }` the last Friday).
     * In an object, `weekday` is the weekday and `nth` the nth one.
     */
    export type RecurrenceDay = RecurrenceWeekday | { weekday: RecurrenceWeekday; nth?: number };

    /**
     * A day of `byDay` as a rule reads it: a weekday, or the nth one.
     */
    export type RecurrenceNormalDay =
      | RecurrenceWeekday
      | { weekday: RecurrenceWeekday; nth: number };

    /**
     * The options of a recurrence rule, RFC 5545's `RRULE` parts and its `DTSTART`, `RDATE` and
     * `EXDATE`. A list of numbers can be a single number.
     *
     * The type parameters are the types of `byMonth`, `byHour`, `byMinute` and `bySecond`
     * (together, both are 0 to 59). They are `number` (any number) by default,
     * `yuga.recurrence(options)` infers them from a literal, so that one out of range (`byHour:
     * 24`) is a type error. A wide `number` (a variable) is fine, and an invalid value is an
     * invalid rule at runtime.
     */
    export interface RecurrenceOptions<
      M extends number = number,
      H extends number = number,
      I extends number = number,
      S extends number = number,
    > {
      /**
       * How often the rule repeats: a frequency (`"weekly"`, `"WEEKLY"`) or a unit (`"week"`,
       * `"w"`), any spelling `yuga.$.unit` reads.
       */
      frequency: RecurrenceFrequency | yugaType.Unit;
      /**
       * The first occurrence, if it matches the rule (see `includeStart`). It sets the time zone
       * and the locale of the occurrences, and the parts the rule leaves out (the time, the day of
       * the month of a monthly rule…). Read to the second, now by default.
       */
      start?: yugaType.Parsable;
      /**
       * Every how many periods (`2` with `"weekly"` is every other week), 1 by default.
       */
      interval?: number;
      /**
       * How many occurrences the rule has, RFC 5545's `COUNT` (`null` is none, the same as unset).
       */
      count?: number | null;
      /**
       * The last moment an occurrence can be at (inclusive), RFC 5545's `UNTIL` (`null` is none,
       * the same as unset). A string without an offset (or any wall-clock value) is read in the
       * start's time zone, not the system's; an instance, `Date`, number or string with an offset
       * keeps its moment.
       */
      until?: yugaType.Parsable;
      /**
       * The months (1 to 12, 13 in a calendar that has it, a leap month is an object).
       */
      byMonth?:
        | RecurrenceRanged<M, RecurrenceMonth>
        | readonly RecurrenceRanged<M, RecurrenceMonth>[]
        | RecurrenceLeapMonth
        | readonly (RecurrenceMonth | 13 | RecurrenceLeapMonth)[]
        | null;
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
      calendar?: string | null;
      /**
       * What to do with a date the `calendar` doesn't have (see `RecurrenceSkip`), `"omit"` by
       * default. Without `calendar` it is ignored, and invalid in a strict rule.
       */
      skip?: RecurrenceSkip | null;
      /**
       * The weeks of the year (1 to 53, -1 is the last one), weeks starting on `weekStart` whose
       * first week has at least 4 days of the year (ISO weeks with `"monday"`).
       */
      byWeekNumber?: number | readonly number[] | null;
      /**
       * The days of the year (1 to 366, -1 is the last one).
       */
      byYearDay?: number | readonly number[] | null;
      /**
       * The days of the month (1 to 31, -1 is the last one).
       */
      byMonthDay?: number | readonly number[] | null;
      /**
       * The days of the week (`["monday", { weekday: "friday", nth: -1 }]`). The nth weekday is of
       * the month in a monthly rule (and in a yearly one with `byMonth`), of the year in a yearly
       * one, faster rules ignore the n.
       */
      byDay?: RecurrenceDay | readonly RecurrenceDay[] | null;
      /**
       * The hours (0 to 23).
       */
      byHour?:
        | RecurrenceRanged<H, RecurrenceHour>
        | readonly RecurrenceRanged<H, RecurrenceHour>[]
        | null;
      /**
       * The minutes (0 to 59).
       */
      byMinute?:
        | RecurrenceRanged<I, RecurrenceSixty>
        | readonly RecurrenceRanged<I, RecurrenceSixty>[]
        | null;
      /**
       * The seconds (0 to 59).
       */
      bySecond?:
        | RecurrenceRanged<S, RecurrenceSixty>
        | readonly RecurrenceRanged<S, RecurrenceSixty>[]
        | null;
      /**
       * The occurrences to keep within each period, once the other parts are applied (1 is the
       * first, -1 the last).
       */
      byPosition?: number | readonly number[] | null;
      /**
       * The first day of the week, `"monday"` by default (RFC 5545's, not the locale's).
       */
      weekStart?: RecurrenceWeekday;
      /**
       * Dates added to the rule's, RFC 5545's `RDATE`. A string without an offset (or any
       * wall-clock value) is read in the start's time zone, not the system's; an instance, `Date`,
       * number or string with an offset keeps its moment.
       */
      dates?: readonly yugaType.Parsable[];
      /**
       * Dates removed from the rule's (at the same moment), RFC 5545's `EXDATE`. Read like `dates`:
       * a string without an offset is in the start's time zone.
       */
      except?: readonly yugaType.Parsable[];
      /**
       * The start is an occurrence even when it doesn't match the rule (it counts toward `count`),
       * rrule-temporal's `includeDtstart`. RFC 5545 has no part for it: `toString` writes it as the
       * experimental line `X-YUGA-INCLUDE-START:TRUE` (nothing when `false`): `yuga.recurrence`
       * reads it back, and other readers skip it.
       */
      includeStart?: boolean;
      /**
       * The dates are all-day ones (RFC 5545's `VALUE=DATE`): each one is its start of day (later
       * where the time zone skips midnight), and `toString` writes them without a time. Set when
       * the text has `VALUE=DATE`.
       *
       * NOTE: RFC 5545 (3.2.19) has no `TZID` on a date: `toString` writes the time zone of the
       * days as the experimental line `X-YUGA-TZID:…` (UTC too, a date has no `Z`, so they aren't
       * read in the system's zone), and reads it back. `DTSTART;VALUE=DATE;TZID=…` is read
       * leniently, strictly it is invalid.
       */
      allDay?: boolean;
      /**
       * How many periods in a row a query scans without an occurrence before it stops, 10,000 by
       * default (rrule-temporal's `maxIterations`). A rule whose next occurrence is further away
       * than that (in periods: years of a yearly rule, days of a daily one) reads as if it had no
       * more: `next()` is `null` and iteration ends. Raise `maximumIterations` for such a sparse
       * rule.
       */
      maximumIterations?: number;
      /**
       * How many days and times in a row a query evaluates without an occurrence before it stops,
       * 1,000,000 by default (rrule-temporal's `maxCandidateEvaluations`).
       */
      maximumCandidates?: number;
      /**
       * How many occurrences `all()` and `count()` list at most, 100,000 by default: they stop
       * there, rather than running out of memory (`FREQ=SECONDLY;COUNT=999999999` counts 100,000).
       * `all()` of a rule without an end is its first `maximumOccurrences`.
       */
      maximumOccurrences?: number;
      /**
       * How long each occurrence lasts (`null` is none, the same as unset): milliseconds, an ISO
       * 8601 string (`"PT1H30M"`, `"P1DT2H"`, `"P2W"`) or a duration (`yuga.duration()` of the
       * duration addon, read by its weeks, days, hours, minutes, seconds and milliseconds). RFC
       * 5545's `DURATION`, which `toString` writes as a line of its own, and `rule.duration` reads
       * as its normal ISO 8601 string.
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
       * addon, `intervals()` reads the occurrences as `Interval`s of this duration (an all-day rule
       * without one has days).
       */
      duration?:
        | number
        | string
        | { asMilliseconds(): number }
        | Readonly<Record<string, number>>
        | null;
    }

    /**
     * The normalized options of a rule: lists sorted and without duplicates (`byDay` as weekdays
     * and `{ weekday, nth }` objects), every date an instance in the rule's time zone and locale,
     * `null` for an option that is unset.
     */
    export interface RecurrenceRule<Ids extends string = never> {
      readonly frequency: RecurrenceFrequency;
      readonly start: yugaType.Yuga<Ids>;
      readonly interval: number;
      readonly count: number | null;
      readonly until: yugaType.Yuga<Ids> | null;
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
      readonly dates: readonly yugaType.Yuga<Ids>[];
      readonly except: readonly yugaType.Yuga<Ids>[];
      readonly includeStart: boolean;
      readonly allDay: boolean;
      readonly maximumIterations: number;
      readonly maximumCandidates: number;
      readonly maximumOccurrences: number;
      readonly duration: string | null;
    }

    /**
     * The type of a rule's `duration`: a duration of the factory with the duration addon (it
     * registers it as the `Duration` of its entry), the text of the rule's `DURATION` without it.
     */
    export type RuleDuration<Ids extends string> = "duration" extends Ids
      ? "duration" extends keyof yuga.AddonKinds<Ids>
        ? yuga.AddonKinds<Ids>["duration"] extends { Value: infer Value }
          ? Value
          : never
        : never
      : string;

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
     *   once. The safety caps (`maximumIterations`, `maximumCandidates`, `maximumOccurrences`, each
     *   twice its default at most) stop a query rather than hang on a rule that never reaches a day
     *   it matches (`FREQ=DAILY;INTERVAL=7;BYDAY=TU` from a Monday) or run out of memory: it ends,
     *   as if the rule had no more occurrences. The same query on the same rule always ends at the
     *   same place. A rule whose next occurrence is more than `maximumIterations` periods away
     *   reads as finished, raise it for a sparse rule.
     * - Text or options it can't read make an invalid rule (`isValid()` is `false`, `toString()` is
     *   `"Invalid Recurrence"`), the same as an invalid date: it has no occurrences, and a rule
     *   from it (`with`, `tz`, `locale`) is invalid too. Nothing throws.
     */
    export interface RecurrenceMembers<Ids extends string = never> extends Iterable<
      yugaType.Yuga<Ids>
    > {
      /**
       * The normalized options, `with` takes them. An invalid rule's are the options as given (as
       * read from text, none when it can't be read).
       */
      readonly options: RecurrenceRule<Ids>;

      /**
       * How long each occurrence lasts (`options.duration`, whole milliseconds):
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
      readonly duration: RuleDuration<Ids> | null;

      /**
       * Whether the text or the options are valid, opposite of "Invalid Recurrence". A type guard:
       * after it, `toJSON` isn't `null` (see `Recurrence.Valid`).
       */
      isValid(): this is Recurrence.Valid<Ids>;

      /**
       * The first occurrence after a date (now by default), `null` when there is none (or the date
       * is invalid).
       *
       * @param inclusive - An occurrence at the date itself counts.
       */
      next(after?: yugaType.Parsable<Ids>, inclusive?: boolean): yugaType.Yuga<Ids> | null;
      /**
       * The last occurrence before a date (now by default), `null` when there is none (or the date
       * is invalid).
       *
       * @param inclusive - An occurrence at the date itself counts.
       */
      previous(before?: yugaType.Parsable<Ids>, inclusive?: boolean): yugaType.Yuga<Ids> | null;
      /**
       * The occurrences between two dates, `maximumOccurrences` at most. None for a date it can't
       * read.
       *
       * @param inclusive - Occurrences at either date count.
       */
      between(
        from: yugaType.Parsable<Ids>,
        to: yugaType.Parsable<Ids>,
        inclusive?: boolean
      ): yugaType.Yuga<Ids>[];
      /**
       * Every occurrence, or the first `limit` ones, `maximumOccurrences` at most (100,000 by
       * default): a rule without `count` or `until` gives its first `maximumOccurrences`.
       */
      all(limit?: number): yugaType.Yuga<Ids>[];
      /**
       * The occurrences at or after a date (all of them by default), lazily: a loop can stop
       * anywhere, even in a rule without an end.
       */
      iterate(from?: yugaType.Parsable<Ids>): Generator<yugaType.Yuga<Ids>, void, undefined>;
      /**
       * Every occurrence, lazily (`for (const date of rule)`).
       */
      [Symbol.iterator](): Generator<yugaType.Yuga<Ids>, void, undefined>;
      /**
       * Whether a date is an occurrence, at the same moment. With a unit, whether an occurrence is
       * in the same unit as the date, in the rule's time zone (`"day"` is whether the rule occurs
       * on that day), `"week"` from the locale's first day of the week. With a `duration` an
       * occurrence is a window, `[start, start + duration)`: a date inside it counts, and so does a
       * window that overlaps the unit (one that ends where the unit starts doesn't), even if it
       * started before. An all-day occurrence without a `duration` lasts one calendar day (RFC
       * 5545). The answer is the rule's own (`count`, `until`, `dates` and `except`): it isn't cut
       * at `maximumOccurrences`, as `all()` is. `false` for a date or a unit it can't read.
       */
      contains(date: yugaType.Parsable<Ids>, unit?: yugaType.Unit | "isoWeek"): boolean;
      /**
       * The number of occurrences, `all().length`: `maximumOccurrences` at most (`COUNT=999999999`
       * counts 100,000 by default). `Infinity` for a rule without `count` or `until`, it has no
       * end, unless no day matches it (`BYMONTH=2;BYMONTHDAY=30`): it counts 0, and the start of
       * `includeStart` and `dates`.
       */
      count(): number;
      /**
       * Whether this rule and another share an instant, to the millisecond. It needs no other addon
       * and works across time zones.
       *
       * With a `duration` on a rule its occurrences are windows, `[start, start + duration)`, and
       * two conflict when their windows overlap (one that ends exactly where the other starts
       * doesn't, as `Interval#overlaps` of the interval addon) or start together. A rule without a
       * `duration` has occurrences of no length: they conflict with a window that holds them (at
       * its start, not at its end) and with an occurrence at the same moment. An all-day rule
       * without a `duration` lasts one calendar day (RFC 5545), from the start of the day to the
       * start of the next, as in `contains` and `intervals`.
       *
       * The result tells how it was found, `method`. `"calculated"`: by arithmetic on the rules,
       * without generating their occurrences (the steps of two rules meet where a linear congruence
       * has a solution), so the cost doesn't grow with the distance to the conflict or the `count`
       * of a rule, and an endless rule that never meets the other is `decided`. Calculated: yearly,
       * monthly, weekly, daily, hourly, minutely and secondly rules with `INTERVAL`, `BYDAY` (nth
       * weekdays too), `BYMONTH`, `BYMONTHDAY` (negative too), `BYYEARDAY`, `BYWEEKNO`, `BYHOUR`,
       * `BYMINUTE` and `BYSECOND` (an hourly or faster rule's are filters of its steps), `until`,
       * `count` (with `includeStart` too), `BYSETPOS` (by the picks of each period), all-day rules,
       * `dates` and `except`, durations (of days too), in any time zone. The calendar's days are
       * walked (a month or a year at a time, not occurrence by occurrence), and the hours around
       * each clock change of a time zone, and around each extra date, are resolved by arithmetic on
       * the wall clocks, a gap and a repeated hour exactly as `all()` does. A calculation has a
       * work cap: a pair that needs more (a count too long to walk within the cap, a cycle with too
       * many moments to meet, a range with too many clock changes) gives up, with `decided` `false`
       * and `method` `"calculated"`; it is never generated instead, so the cost of a call is
       * bounded. `"generated"`: a pair of finite rules of at most 32 occurrences together
       * (generating is as fast), and what a calculation doesn't cover (an hourly or faster rule
       * with `BYSETPOS`, a rule with `COUNT` and `UNTIL`), by generating both rules and merging
       * them, up to the safety caps.
       *
       * `decided` is `false` when a calculation stopped at its work cap, or a generation at the
       * safety caps (`maximumOccurrences`, or the end of the rule's search at `maximumIterations`)
       * before it reached the end of both rules, e.g. two generated rules without an end that never
       * meet: then `conflict` is `false` and `at` is `null`, the rules may still conflict later. A
       * calculation ignores the safety caps of the rules (it can find a conflict later than `all()`
       * would reach). It is also `false` for an invalid rule, or an argument that isn't a rule.
       *
       * @returns `at` is the first shared instant, or the start of the first overlap (the later
       *   start of the two windows), `null` without a conflict.
       */
      conflicts(other: AnyRecurrence): RecurrenceConflict<Ids>;
      /**
       * Whether this rule conflicts with each of a list of rules: an array of the same length as
       * the list, `results[i]` the same as `conflicts(rules[i])` (the single form), a result for
       * each rule, conflicts or not. An entry that isn't a rule gives what the single form gives
       * for an argument that isn't one (`decided` is `false`).
       *
       * Faster than calling the single form in a loop when the rules are many: what a rule is
       * calculated from is read once, and a rule that is on other times of the day than this one is
       * decided without a search.
       */
      conflicts(rules: readonly AnyRecurrence[]): RecurrenceConflict<Ids>[];

      /**
       * A new rule with some options changed (`undefined` or `null` removes one).
       */
      with<
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: Partial<RecurrenceOptions<M, H, I, S>>
      ): Recurrence<Ids>;
      /**
       * The same rule in another time zone: the same moments (`start.tz(zone)`), so a 09:00 rule in
       * New York is a 15:00 rule in Paris. An all-day rule keeps its dates.
       *
       * @param keepLocalTime - Keep the wall clock of every date (a 09:00 rule stays at 09:00).
       */
      tz(zone: string, keepLocalTime?: boolean): Recurrence<Ids>;
      /**
       * The name of the locale of the occurrences.
       */
      locale(): string;
      /**
       * The same rule with occurrences in another locale.
       */
      locale(preset: string | yugaType.Locale<Ids>): Recurrence<Ids>;

      /**
       * The iCalendar lines (`DTSTART`, `RRULE`, `RDATE`, `EXDATE` and `DURATION`, as `PT1H30M`,
       * and `X-YUGA-INCLUDE-START:TRUE` with `includeStart`), which `yuga.recurrence` reads back. A
       * time zone is a `TZID` (none for the system's, `Z` for UTC, but `TZID=UTC` for all-day
       * dates, which have no `Z`). `"Invalid Recurrence"` for an invalid rule.
       */
      toString(): string;
      /**
       * The same as `toString`, `null` for an invalid rule (the same as an invalid date).
       */
      toJSON(): string | null;
      /**
       * The rule in words (`"every 2 weeks on Monday and Wednesday at 9:30 AM EST for 10 times"`),
       * rrule-temporal's `toText`, in the rule's locale: names, ordinals, units and times come from
       * the locale, the connecting words from its `recurrence` (English's for the ones it lacks).
       * `"Invalid Recurrence"` for an invalid rule.
       */
      humanize(options?: yugaType.RecurrenceHumanizeOptions): string;
    }

    /**
     * The result of `conflicts`, see `Recurrence#conflicts`.
     */
    export interface RecurrenceConflict<Ids extends string = never> {
      /**
       * Whether the two rules share an instant, or their windows overlap.
       */
      conflict: boolean;
      /**
       * Whether the search reached an answer: `false` when a calculation or a generation stopped at
       * its caps, `conflict` is then `false` but the rules may conflict.
       */
      decided: boolean;
      /**
       * The first shared instant, or the start of the first overlap, `null` without a conflict.
       */
      at: yugaType.Yuga<Ids> | null;
      /**
       * How the result was found: by arithmetic on the rules, or by generating their occurrences.
       */
      method: "calculated" | "generated";
    }

    /**
     * A pair of rules of `yuga.recurrence.conflicts` with their result.
     */
    export interface RecurrencePair<Ids extends string = never> extends RecurrenceConflict<Ids> {
      /**
       * The rule that comes first in the list.
       */
      a: Recurrence<Ids>;
      /**
       * The rule that comes after `a` in the list.
       */
      b: Recurrence<Ids>;
    }

    /**
     * `yuga.recurrence`: a function that makes a rule, with the functions that are about many.
     */
    export interface RecurrenceFactory<Ids extends string = never> {
      /**
       * A recurrence rule from iCalendar text: `DTSTART`, `RRULE`, `RDATE` and `EXDATE` lines
       * (`"DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE"`), or a bare
       * `RRULE` value (`"FREQ=WEEKLY;BYDAY=MO,WE"`). Times without a `TZID` or a `Z` are in the
       * default time zone, the same as strings without an offset.
       *
       * @example
       *   yuga.recurrence("FREQ=MONTHLY;BYDAY=-1FR;COUNT=3", "2024-01-01 09:00").all();
       *
       *   An invalid rule (`isValid()` is `false`) when the text or an option isn't valid: an
       *   unknown line or part, a `RSCALE` (RFC 7529) the chronology addon doesn't have, a `PERIOD`, a
       *   second `RRULE`…
       *
       * @param start - The start, in place of the text's `DTSTART`.
       * @param strict - `true` makes text that deviates from RFC 5545 invalid, as it does for
       *   `yuga(text, format, strict)` (`yugajs/addons/custom-parse-format`): a date `UNTIL` with a
       *   `DTSTART` that has a time, an `UNTIL` that isn't in UTC when the `DTSTART` has a `TZID`,
       *   `BYWEEKNO`, `BYYEARDAY`, `BYMONTHDAY`, nth weekdays or `BYSETPOS` with a frequency or
       *   parts that RFC 5545 3.3.10 doesn't allow, a part twice, whitespace, an empty part, no
       *   `DTSTART` (and no `start`), a `TZID` on a UTC time or a date, a `VALUE` that isn't the
       *   form of its value, a date that doesn't exist, a `DURATION` that isn't an RFC 5545 one.
       *   Lowercase names, `X-` parts and lines, folded lines and `LF` line breaks are still read.
       *   By default the text is read leniently. A strict rule stays strict: `with`, `tz` and
       *   `locale` check the same. `X-YUGA-` lines are checked too (once each, no whitespace,
       *   `X-YUGA-TZID` only on an all-day rule), and a leap second (60) is read as the next
       *   minute.
       */
      (text: string, start?: yugaType.Parsable<Ids>, strict?: boolean): Recurrence<Ids>;
      /**
       * A recurrence rule from options.
       *
       * @example
       *   yuga.recurrence({ frequency: "weekly", byDay: ["monday", "wednesday"] }, "2024-01-01 09:00").next();
       *
       *   An invalid rule (`isValid()` is `false`) when an option isn't valid.
       *
       * @param start - The start, in place of `options.start`.
       * @param strict - `true` makes options that RFC 5545 3.3.10 doesn't allow invalid:
       *   `byWeekNumber` with a frequency other than `yearly`, `byYearDay` with `daily`, `weekly`
       *   or `monthly`, `byMonthDay` with `weekly`, an nth weekday in `byDay` with a frequency
       *   other than `monthly` or `yearly`, `byPosition` with no other `by…` option (an empty list
       *   is none). A strict rule stays strict through `with`, `tz` and `locale`.
       */
      <
        M extends number = RecurrenceMonth,
        H extends number = RecurrenceHour,
        I extends number = RecurrenceSixty,
        S extends number = RecurrenceSixty,
      >(
        options: RecurrenceOptions<M, H, I, S>,
        start?: yugaType.Parsable<Ids>,
        strict?: boolean
      ): Recurrence<Ids>;
      /**
       * Every pair of a list of rules that conflicts, or whose conflict is undecided (`decided` is
       * `false`), with the result of `a.conflicts(b)`: `a` is the rule that comes first in the
       * list, `b` one after it. The pairs that are decided not to conflict are left out. In order:
       * by the position of `a`, then of `b`. The rules themselves are in the pairs, not their
       * positions.
       *
       * An entry that isn't a rule pairs with every other with `decided` `false`, as the single
       * form gives for an argument that isn't a rule. Not a list: no pairs.
       *
       * Faster than calling `conflicts` on every pair: what a rule is calculated from is read once,
       * and the pairs that are on other times of the day are decided without a search (a sweep of
       * the times of the day finds the ones that meet).
       *
       * @example
       *   yuga.recurrence.conflicts([standup, review, lunch]).map(({ a, b, at }) => [a, b, at]);
       */
      conflicts(rules: readonly AnyRecurrence[]): RecurrencePair<Ids>[];
    }

    /**
     * What the recurrence addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      recurrence: {
        Factory: {
          recurrence: RecurrenceFactory<Ids>;
          /**
           * Whether a value is a recurrence rule.
           */
          isRecurrence(value: unknown): value is Recurrence<Ids>;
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
     * A rule of any factory, what a method that reads another rule takes.
     */
    export type AnyRecurrence = RecurrenceMembers<any>;

    /**
     * A rule of a factory with the addons `Ids`: its occurrences are that factory's instances, and
     * the rules made from it its own. Without addons it is `Recurrence`.
     */
    export type Recurrence<Ids extends string = never> = RecurrenceMembers<Ids> &
      yugaType.Kinds<Ids, "Recurrence">;

    export namespace Recurrence {
      /**
       * A valid rule (`isValid()` narrows to it).
       */
      export type Valid<Ids extends string = never> = {
        toJSON(): string;
        // NOTE: The override first: it is the overload a call tries first.
      } & Recurrence<Ids>;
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
 * are generated by `conflicts` (no calculation).
 */
// NOTE: The engine is the install function's body, a class and its caches per factory (a rule
// reaches its factory and its class without any factory-wide state): its helpers that read nothing
// of the factory are in it too.
/* oxlint-disable unicorn/consistent-function-scoping */
/**
 * What every factory's `Recurrence` extends (each has its own class), so `isRecurrence` is true for
 * a rule of any factory, the same as `isDuration` and `isInterval`.
 */
// oxlint-disable-next-line typescript/no-extraneous-class
class RuleBase {}

type Id = "recurrence" | "zoneNames" | "bounds" | "format" | "locales" | "setters";

const addon: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (__, Yuga, factory) => {
    // NOTE: The duration addon's part of the factory, when it is installed (in either order).
    const durations = (): Partial<yugaType.Factory<"duration">> =>
      <Partial<yugaType.Factory<"duration">>>(<unknown>factory);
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

    /**
     * The nominal days and the total milliseconds of a duration: a duration of the duration addon
     * (its `$n` and `$ms`), a number of milliseconds, an ISO 8601 string or an object of parts
     * (with or without the addon). `NaN` for anything else, and for years and months.
     */
    const split = (input: unknown): [number, number] => {
      if (typeof input === "number") return [0, input];

      if (typeof input === "string") return readDuration(input) ?? [NaN, NaN];

      if (durations().isDuration?.(input)) {
        const { $n, $ms } = <{ $n: number; $ms: number }>(<unknown>input);

        return [$n, $ms];
      }

      const prototype = typeof input === "object" && input ? Object.getPrototypeOf(input) : 0;

      if (prototype !== Object.prototype && prototype !== null) return [NaN, NaN];

      const entries = Object.entries(<Record<string, unknown>>input);
      let days = 0;
      let total = entries.length ? 0 : NaN;

      for (const [key, value] of entries) {
        const unit = <string>factory.$.unit(key);

        if (typeof value !== "number") return [NaN, NaN];

        total += value * (partLengths[unit] ?? NaN);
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
    const durationOf = (input: unknown): string => {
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

    /**
     * A rule ready to expand: the normalized options with the defaults RFC 5545 takes from the
     * start, as numbers.
     */
    type Compiled = {
      f: number;
      interval: number;
      zone: string | undefined;
      locale: string;
      start: number;
      until: number;
      count: number | null;
      // NOTE: The start's year, month, day (since the Unix Epoch), the first day of its week and its
      // period in a frequency faster than daily (hours, minutes or seconds since the Unix Epoch).
      year: number;
      month: number;
      day: number;
      week: number;
      period: number;
      weekStart: number;
      byMonth: readonly number[] | null;
      byWeekNumber: readonly number[] | null;
      byYearDay: readonly number[] | null;
      byMonthDay: readonly number[] | null;
      // NOTE: `calendar`: the calendar of the date parts (see `calendar.ts`), the months of `byMonth` as
      // `[number, leap]` (the start's by default), `skip` (0 omit, -1 backward, 1 forward), the
      // start's year and ordinal month in it, and what the expansion read so far (the days a year
      // expands to, the last month `monthAt` found).
      cal?: Calendar;
      calMonths?: [number, boolean][] | null;
      skip: number;
      calYear: number;
      calMonth: number;
      images?: Map<string, [number[], Set<number>]>;
      cursor?: [number, number, number];
      // NOTE: `byDay`, the weekdays (0 is Sunday) and the nth ones (`[weekday, n]`).
      weekdays: number[] | undefined;
      ordinals: number[][] | undefined;
      skips: number[];
      byHour: readonly number[] | null;
      byMinute: readonly number[] | null;
      bySecond: readonly number[] | null;
      byPosition: readonly number[] | null;
      // NOTE: The times of a day `[h, m, s]`, `-1` where the period sets it (the hour of an hourly
      // rule).
      times: number[][];
      includeStart: boolean;
      allDay: boolean;
      maximumIterations: number;
      maximumCandidates: number;
      maximumOccurrences: number;
      startInstance: yugaType.Yuga<Id>;
      dates: yugaType.Yuga<Id>[];
      except: Set<number>;
      // NOTE: What `conflicts` derives from the rule once (`calcOf`), and reuses in each call.
      calc?: Calc;
    };

    /**
     * What `conflicts` reads from a compiled rule again and again: the sorted times of its day (a
     * calendar rule's wall clocks), the tables of its matching days by type of year (`dayMatch`),
     * and the cursor of the last year read.
     */
    type Calc = {
      times: number[];
      years: Map<number, Uint8Array>;
      from: number;
      to: number;
      table: Uint8Array;
    };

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
     *
     * @param ymd - The day's year, month and date, when the caller has them.
     */
    const matches = (rule: Compiled, day: number, [year, month, date] = dateOf(day)): boolean => {
      if (rule.cal) return calMatches(rule, day);

      const { byMonth, byWeekNumber, byYearDay, byMonthDay, weekdays: plain, ordinals } = rule;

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
        const weekday = mod(day + 4, 7);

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

          const weekday = mod(day + 4, 7);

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
     * whatever the global chronology of `yugajs/addons/chronology`).
     */
    const dateIn = (rule: Compiled, epoch: number): yugaType.Yuga<Id> =>
      Yuga.create(epoch, rule.zone, rule.locale, "iso8601");

    /**
     * The window of one offset of the rule's time zone at an epoch (core's `offsetWindow`).
     */
    const windowOf = (rule: Compiled, epoch: number) =>
      factory.$.offsetWindow(epoch, rule.zone ?? factory.tz.guess());

    /**
     * The index of the period (from the start's, 0) whose wall clock has an epoch, 0 before the
     * start.
     */
    const indexAt = (rule: Compiled, epoch: number, forward: boolean): number => {
      if (!(epoch > rule.start)) return 0;

      const { f, interval } = rule;
      const { y, M, D } = dateIn(rule, epoch);
      const offset = (at: number) => windowOf(rule, at)[2]!;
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
          ? (rule.byWeekNumber ? dateOf(weekOf(day, rule.weekStart) + 3)[0] : y) - rule.year
          : f === 1
            ? (y - rule.year) * 12 + M - rule.month
            : f === 2
              ? (weekOf(day, rule.weekStart) - rule.week) / 7
              : // NOTE: A wall clock in a gap is the same time past it (`02:15` is `02:45` in a 30-minute
                // gap), so for the first `shift` after it its period is before the epoch's: a search
                // forward starts that much earlier. The wall clocks of the first pass of a repeated hour
                // are after the epoch's: a search back (`forward` false) ends that much later.
                mathFloor((epoch + offset(epoch) - moved) / (864e5 / perDay[f]!)) - rule.period;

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
    const sameWall = ({ y, M, D, h, m, s }: yugaType.Yuga<Id>, wall: Wall): boolean =>
      y === wall[0] &&
      M === wall[1] &&
      D === wall[2] &&
      h === wall[3] &&
      m === wall[4] &&
      s === wall[5];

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
          window = factory.$.offsetWindow(naive, zone);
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
        let window = factory.$.offsetWindow(first * 864e5 - margin, zone);
        window[1] < last * 864e5 + 864e5 + margin;
        window = factory.$.offsetWindow(window[1], zone)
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

    // NOTE: Whether the last `expand` ended at a safety cap (`conflicts` tells it from the end of a rule).
    let cut = false;

    /**
     * The rule's occurrences in its periods `index` to `end` (excluded), from its start and up to
     * its `until`, without `count`, `dates` and `except`.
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

      while (index < end) {
        // NOTE: The safety caps end a search that finds nothing (a rule that never matches).
        if (scanned[0] > rule.maximumIterations || scanned[1] > rule.maximumCandidates) {
          cut = true;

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

          const [days, set] = imageOf(rule, at![0]!, f ? at![1] : undefined);
          const month = calendarYear.months[at![1]!]!;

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
            const skip = rule.skips[mod(day + 4, 7)]!;

            if (skip) {
              day += skip - 1;
              continue;
            }

            const ymd = dateOf(day);

            if (f > 2 || (image ? image.has(day) : matches(rule, day, ymd))) {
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
    const fail = (): never => {
      throw new RangeError("Invalid Recurrence");
    };

    /**
     * The epoch milliseconds of a parsable, read the same as `isBefore` reads its argument.
     *
     * @throws { RangeError } When it is invalid.
     */
    const epochOf = (parsable: yugaType.Parsable<Id>): number => {
      const epoch = factory.$.epoch(parsable);

      return epoch === epoch ? epoch : fail();
    };

    /**
     * A list option as sorted numbers without duplicates, `null` when unset (`undefined` or `null`)
     * or empty.
     *
     * @throws { RangeError } For a value that isn't an integer between `min` and `max` (or its
     *   negative, when `signed`).
     */
    const numbers = (
      value: number | readonly number[] | null | undefined,
      min: number,
      max: number,
      signed: boolean
    ): number[] | null => {
      const list = value == null ? [] : [value].flat();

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
     * regular one), without duplicates, `null` when unset or empty. Months go to 13 (Ethiopic's)
     * and leap months are for a rule with a calendar.
     *
     * @throws { RangeError } For a month that isn't an integer in range, a leap month without
     *   `calendar`.
     */
    const monthKey = (item: number | { month: number }) =>
      typeof item === "number" ? item * 2 : item.month * 2 + 1;

    const months = (
      value: yugaType.RecurrenceOptions["byMonth"],
      calendar: Calendar | undefined,
      start: yugaType.Yuga<Id>
    ): (number | { month: number; leap: true })[] | null => {
      const list = value == null ? [] : [value].flat();
      const normal: (number | { month: number; leap: true })[] = [];

      for (const item of list) {
        const object = typeof item === "object" && item !== null;
        const month = object ? item.month : item;
        // NOTE: `{ month: 5, leap: false }` is the plain 5, `leap` is a boolean or unset.
        const leap = object && item.leap === true;

        if (
          !Number.isInteger(month) ||
          (object && item.leap !== undefined && typeof item.leap !== "boolean") ||
          !(calendar
            ? calendar.has(month, leap, calendar.of(dayNumber(start.y, start.M, start.D))[0])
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
        !weekdays.includes(<never>name) ||
        (nth !== undefined && (!Number.isInteger(nth) || !nth || mathAbs(nth) > 53)) ||
        // NOTE: An unknown key, such as the old `n`, is an invalid rule, not every weekday.
        (object && Object.keys(item).some((key) => key !== "weekday" && key !== "nth"))
      ) {
        fail();
      }

      return nth === undefined ? name! : { weekday: name!, nth };
    };

    /**
     * A weekday of RRULE text (`"MO"`, `"-1FR"`) as a `byDay` item, one that isn't a weekday is
     * left for `normalDay` to fail.
     */
    const textDay = (text: string): yugaType.RecurrenceDay => {
      const code = text.slice(-2);
      const prefix = text.slice(0, -2);
      // NOTE: Letters of ASCII only (`ſ` is an `S` in upper case).
      const weekday = weekdays.find(
        (name) =>
          code.charCodeAt(0) < 128 &&
          code.charCodeAt(1) < 128 &&
          name.slice(0, 2).toUpperCase() === code.toUpperCase()
      )!;

      return prefix ? { weekday, nth: integer(prefix, 2) } : weekday;
    };

    /**
     * The RFC 5545 code of a `byDay` item (`"-1FR"`).
     */
    const dayCode = (day: yugaType.RecurrenceNormalDay): string =>
      typeof day === "object"
        ? `${day.nth}${day.weekday.slice(0, 2).toUpperCase()}`
        : day.slice(0, 2).toUpperCase();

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

    const pad = (value: number, length = 2) => String(value).padStart(length, "0");

    /**
     * An instance as an RFC 5545 date (`20240101`) or date-time (`20240101T090000`, UTC ones with a
     * `Z`), with its wall clock.
     */
    const icsDate = (instance: yugaType.Yuga<Id>, date?: boolean): string =>
      pad(instance.y, 4) +
      pad(instance.M + 1) +
      pad(instance.D) +
      (date
        ? ""
        : `T${pad(instance.h)}${pad(instance.m)}${pad(instance.s)}${instance.$z === "UTC" ? "Z" : ""}`);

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
      strict?: boolean
    ): [options: yugaType.RecurrenceRule<Id>, f: number] => {
      // NOTE: Not read through a `TypeError` (caught, slow to make) when there are no options.
      const { frequency } = input ?? {};
      const name = typeof frequency === "string" ? frequency.toLowerCase() : "";
      let f = frequencies.indexOf(<never>name);

      if (f < 0) f = frequencyUnits.indexOf(<string>factory.$.unit(<string>frequency));
      if (f < 0) fail();

      const base = factory.isYuga(input.start) ? input.start : factory(input.start);

      if (!base.isValid()) fail();

      const { $z: zone } = base;
      const locale = base.$l;
      // NOTE: Every date is in the rule's time zone and locale, to the second (at its start of day in an
      // all-day rule).
      const instance = (parsable: yugaType.Parsable<Id>, read = epochOf) => {
        // NOTE: RFC 5545's calendar is the ISO one, the chronology of the start is dropped
        // (`yugajs/addons/chronology`).
        const date = Yuga.create(toSecond(read(parsable)), zone, locale, "iso8601");

        // NOTE: RFC 5545 writes the years 0000 to 9999.
        if (date.y < 0 || date.y > 9999) fail();

        return input.allDay ? date.startOf("day") : date;
      };
      // NOTE: RFC 5545 reads `RDATE`, `EXDATE` and `UNTIL` in the start's time zone: a wall clock (a string
      // without an offset) is read in it, as `yuga.tz(parsable, zone)` does (a gap or overlap resolves
      // the same), a moment keeps its own.
      const inZone = (parsable: yugaType.Parsable<Id>) => epochOf(factory.tz(parsable, zone));

      const start = instance(base);
      const options = <Mutable<yugaType.RecurrenceRule<Id>>>{
        frequency: frequencies[f],
        start,
        interval: positive(input.interval, 1),
        count: positive(input.count),
        until: input.until == null ? null : instance(input.until, inZone),
      };

      // NOTE: RFC 7529: the calendar of the date parts, and what to do with a date it doesn't have.
      // Without a calendar, `skip` is ignored, and invalid in a strict rule.
      const calendar =
        input.calendar == null
          ? undefined
          : (calendarOf(input.calendar, Yuga, factory.$.daysInMonth) ?? fail());
      const skip = typeof input.skip === "string" ? input.skip.toLowerCase() : input.skip;

      if (
        (input.skip != null && skip !== "omit" && skip !== "backward" && skip !== "forward") ||
        (strict && !calendar && skip !== "omit" && input.skip != null)
      ) {
        fail();
      }

      options.calendar = calendar?.id ?? null;
      options.skip = calendar && skip ? <yugaType.RecurrenceSkip>skip : "omit";

      for (const [key, , min, max, signed] of lists) {
        options[key] = <never>(key === "byDay"
          ? // NOTE: An empty list is no list, as with the other keys.
            [input.byDay ?? []].flat().length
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
            ? months(input.byMonth, calendar, start)
            : numbers(
                <number[]>input[key],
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

      // NOTE: A list that isn't one fails here, not through a caught `TypeError` (slow to make).
      const dates = (list?: readonly yugaType.Parsable[]) =>
        sortDates(
          (list == null ? [] : Array.isArray(list) ? list : fail()).map((date) =>
            instance(date, inZone)
          )
        );

      options.dates = dates(input.dates);
      options.except = dates(input.except);
      options.includeStart = !!input.includeStart;
      options.allDay = !!input.allDay;
      // NOTE: Each cap at most twice its default, so a query ends within a second (and fits in memory)
      // however high it is set.
      options.maximumIterations = mathMin(positive(input.maximumIterations, 1e4)!, 2e4);
      options.maximumCandidates = mathMin(positive(input.maximumCandidates, 1e6)!, 2e6);
      options.maximumOccurrences = mathMin(positive(input.maximumOccurrences, 1e5)!, 2e5);

      options.duration = input.duration == null ? null : durationOf(input.duration);

      return [options, f];
    };

    /**
     * Whether a valid rule has no end: no `count`, no `until`, and a day it matches (a rule no day
     * matches has no occurrences, see `compile`).
     */
    const endless = ({ $r, options }: Recurrence): boolean =>
      $r?.maximumIterations >= 0 && !options.count && !options.until;

    // oxlint-disable-next-line typescript/no-unsafe-declaration-merging
    interface Recurrence extends yugaType.RecurrenceMembers<Id> {}
    // oxlint-disable-next-line typescript/no-unsafe-declaration-merging
    class Recurrence extends RuleBase {
      declare readonly options: yugaType.RecurrenceRule<Id>;
      // NOTE: The days and milliseconds of the duration, for the interval addon.
      declare $u: [number, number] | null;
      // NOTE: The window of an occurrence, `$u` or one calendar day for an all-day rule without a
      // duration (RFC 5545), which ends at the start of the next day (a day whose midnight is skipped by a
      // DST change starts later than 00:00, and is shorter than 24 hours). `conflicts` reads it too.
      declare $a: [number, number] | null;
      // NOTE: The compiled rule (`undefined` when invalid), and the occurrences of a rule with a `count`
      // (from its start, expanded as far as a query needs them, `$g` is what's left to expand).
      declare $r: Compiled;
      declare $f: Recurrence | undefined;
      declare $c: yugaType.Yuga<Id>[] | undefined;
      declare $g: Iterator<yugaType.Yuga<Id>, void> | undefined;
      // NOTE: Whether the expansion of `$g` ended at a safety cap.
      declare $k: boolean | undefined;
      // NOTE: What `conflicts` reads from the rule once (see `profileOf`).
      declare $q: Profile | undefined;
      // NOTE: Whether the rule was made strict: `with` (so `tz` and `locale`) checks the same.
      declare $s: boolean;

      constructor(
        text: string | yugaType.RecurrenceOptions,
        at?: yugaType.Parsable<Id>,
        strict?: boolean
      ) {
        super();

        // NOTE: An invalid rule (RFC 5545 text or options it can't read) has the options as given and
        // no compiled rule, the same as an invalid date: every query finds nothing.
        let input = <yugaType.RecurrenceOptions>(
          (typeof text === "string" ? {} : at === undefined ? text : { ...text, start: at })
        );

        this.$u = this.$a = null;
        this.$s = !!strict;

        try {
          if (typeof text === "string") input = parse(text, at, strict);

          const [options, f] = normalize(input, strict);

          this.options = options;
          this.$u = options.duration ? unpack(options.duration) : null;
          this.$a = this.$u ?? (options.allDay ? [1, 0] : null);
          this.$r = compile(options, f);
        } catch {
          // NOTE: An object, so reading an option of an invalid rule doesn't throw.
          this.options = <never>(input ?? {});
        }
      }

      get duration(): yugaType.Recurrence<Id>["duration"] {
        const text = this.$r && this.$u ? this.options.duration! : null;

        // NOTE: Checked at the read, not when installed, so the order of the addons doesn't matter.
        return <never>(text && durations().duration ? durations().duration!(text) : text);
      }

      isValid(): this is yugaType.Recurrence.Valid<Id> {
        return !!this.$r;
      }

      next(after?: yugaType.Parsable<Id>, inclusive?: boolean): yugaType.Yuga<Id> | null {
        const from = factory.$.epoch(after);

        for (const instance of stream(this, inclusive ? from : from + 1)) return instance;

        return null;
      }

      previous(before?: yugaType.Parsable<Id>, inclusive?: boolean): yugaType.Yuga<Id> | null {
        // NOTE: The last occurrence before `to` (excluded).
        const to = factory.$.epoch(before) + +!!inclusive;

        if (!this.$r || to !== to) return null;

        const { dates, except } = this.$r;
        let result = rulePrevious(this, to);

        while (result && except.has(result.$e)) result = rulePrevious(this, result.$e);

        // NOTE: perf, dates are sorted, the last one before `to` that isn't excluded.
        for (let at = dates.length - 1; at >= 0; at--) {
          const date = dates[at]!;

          if (date.$e < to && !except.has(date.$e)) {
            if (!result || date.$e > result.$e) result = date;
            break;
          }
        }

        return result ?? null;
      }

      // NOTE: The types of `from` and `to` are open for the interval addon's range.
      between(from: unknown, to?: unknown, inclusive?: boolean): yugaType.Yuga<Id>[] {
        return this.$b(from, to, !!inclusive, !!inclusive);
      }

      // NOTE: For the interval addon (see `wire` in it), which reads an interval as the range of
      // `between` (its start in, its end out) and adds `intervals`.
      $b(
        from: unknown,
        to: unknown,
        startIncluded: boolean,
        endIncluded: boolean
      ): yugaType.Yuga<Id>[] {
        const start = factory.$.epoch(<yugaType.Parsable<Id>>from);
        const end = factory.$.epoch(<yugaType.Parsable<Id>>to);
        const result: yugaType.Yuga<Id>[] = [];

        // NOTE: A number the stream only compares, never read as a date (one past the latest is fine).
        for (const instance of stream(this, startIncluded ? start : start + 1)) {
          // NOTE: An invalid `to` (`NaN`) ends it too, and so does `maximumOccurrences` (the same as `all`).
          if (
            !(instance.$e < end || (endIncluded && instance.$e === end)) ||
            result.push(instance) >= this.$r.maximumOccurrences
          )
            break;
        }

        return result;
      }

      all(limit?: number): yugaType.Yuga<Id>[] {
        const result: yugaType.Yuga<Id>[] = [];
        // NOTE: `NaN` for an invalid rule, and for a limit that isn't a number.
        const most = mathMin(factory.$.number(limit ?? Infinity), this.$r?.maximumOccurrences);

        if (!(most > 0)) return result;

        for (const instance of stream(this, -Infinity)) {
          if (result.push(instance) >= most) break;
        }

        return result;
      }

      iterate(from?: yugaType.Parsable<Id>): Generator<yugaType.Yuga<Id>, void, undefined> {
        return stream(this, from === undefined ? -Infinity : factory.$.epoch(from));
      }

      [Symbol.iterator](): Generator<yugaType.Yuga<Id>, void, undefined> {
        return stream(this, -Infinity);
      }

      contains(date: yugaType.Parsable<Id>, unit?: yugaType.Unit | "isoWeek"): boolean {
        if (!this.$r) return false;

        // NOTE: A wall clock (a plain date, a string without an offset) is read in the rule's time zone,
        // as its `dates` are, a moment keeps its own.
        const { $z, $l } = this.options.start;
        const epoch = factory.$.epoch(factory.tz(date, $z));

        if (epoch !== epoch) return false;

        let first = epoch;
        let last = epoch;

        if (unit != null) {
          // NOTE: The unit of the date in the rule's time zone and locale (`NaN` for a unit it can't
          // read).
          const day = Yuga.create(epoch, $z, $l, "iso8601");

          first = day.startOf(unit).$e;
          last = day.endOf(unit).$e;

          if (first !== first || last !== last) return false;
        }

        const [days, ms] = this.$a || [0, 0];
        const rule = uncapped(this);

        // NOTE: Occurrences of no length: the first one at or after the start of the unit is in it
        // when it isn't after its end (or at the date itself, without a unit).
        if (!days && !ms) {
          for (const instance of stream(rule, first)) return instance.$e <= last;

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
              Yuga.create(latest, $z, $l, "iso8601").subtract(days, "d").$e,
              latest - days * 864e5
            )
          : latest;

        for (const instance of stream(
          rule,
          mathMax(-8.64e15, (back === back ? back : latest - days * 864e5) - 36e5)
        )) {
          if (instance.$e > last) break;

          const next = days ? instance.add(days, "d") : instance;
          const shifted = (this.$u ? next : next.startOf("day")).$e;
          const finish = (shifted === shifted ? shifted : instance.$e + days * 864e5) + ms;

          if (finish > first) return true;
        }

        return false;
      }

      count(): number {
        return endless(this) ? Infinity : this.all().length;
      }

      conflicts(other: yugaType.AnyRecurrence): Conflict;
      conflicts(rules: readonly yugaType.AnyRecurrence[]): Conflict[];
      conflicts(other: unknown): Conflict | Conflict[] {
        // NOTE: A list: each rule's result (`Array.from` also reads the holes of a sparse list, as
        // invalid entries). A list longer than `listCap` (a sparse one of 2^32 - 1 holes) is none.
        if (Array.isArray(other)) {
          return other.length > listCap ? [] : Array.from(other, (rule) => this.conflicts(rule));
        }

        const result: Conflict = { conflict: false, decided: false, at: null, method: "generated" };

        const peer = ownRule(other);

        if (!this.$r || !(peer instanceof Recurrence) || !peer.$r) return result;

        if (!hooks.force && sizeOf(this) + sizeOf(peer) > tiny) {
          const calculated = calculate(this, peer);

          if (calculated) return calculated;
        }

        // NOTE: A rule without a duration has windows of no length (instants), an all-day one a day.
        const sides = [this, peer].map((rule) => {
          const { maximumOccurrences } = rule.$r;
          const iterator = stream(rule, -Infinity);
          let seen = 0;
          // NOTE: `capped` is a rule that stopped before its end.
          const side = {
            capped: false,
            // NOTE: Whether a search ended at a cap, the extra dates after it don't clear it.
            cut: false,
            at: undefined as yugaType.Yuga<Id> | undefined,
            end: 0,
            next() {
              cut = false;

              const { done, value } = iterator.next();

              hooks.work++;
              side.cut ||= cut;

              if (done || ++seen > maximumOccurrences) {
                // NOTE: Or a search that ended at `maximumIterations` or `maximumCandidates` (of a rule with
                // a `count`, the one that ended its occurrences).
                side.capped =
                  !done ||
                  endless(rule) ||
                  (rule.$r.count ?? 0) > maximumOccurrences ||
                  (rule.$r.maximumIterations >= 0 &&
                    (rule.$r.count === null ? side.cut : !!rule.$k));
                side.at = undefined;
              } else {
                side.at = value;
                side.end = spanOf(rule, value)[1];
              }
            },
          };

          side.next();

          return side;
        });
        const [a, b] = sides as [(typeof sides)[0], (typeof sides)[0]];

        while (a.at && b.at) {
          if ((a.at.$e < b.end && b.at.$e < a.end) || a.at.$e === b.at.$e) {
            result.conflict = result.decided = true;
            result.at = a.at.$e > b.at.$e ? a.at : b.at;

            return result;
          }

          // NOTE: The one that ends first can't meet a later one of the other (at a tie, the longer
          // window, an instant at its end meets the next ones).
          (a.end < b.end || (a.end === b.end && a.at.$e < b.at.$e) ? a : b).next();
        }

        result.decided = !a.capped && !b.capped;

        return result;
      }

      with(options: Partial<yugaType.RecurrenceOptions>): Recurrence {
        // NOTE: An invalid rule stays invalid, the same as an invalid date.
        return this.$r
          ? new Recurrence(
              <yugaType.RecurrenceOptions>{ ...this.options, ...options },
              undefined,
              this.$s
            )
          : this;
      }

      tz(zone: string, keepLocalTime?: boolean): Recurrence {
        if (!this.$r) return this;

        const { start, until, dates, except, allDay } = this.options;
        // NOTE: An all-day rule keeps its dates.
        const move = (date: yugaType.Yuga<Id>) => date.tz(zone, keepLocalTime || allDay);

        return this.with({
          start: move(start),
          until: until && move(until),
          dates: dates.map(move),
          except: except.map(move),
        });
      }

      locale(): string;
      locale(preset: string | yugaType.Locale): Recurrence;
      locale(preset?: string | yugaType.Locale): string | Recurrence {
        const { start } = this.options;

        if (!this.$r) return preset ? this : factory.locale();

        return preset ? this.with({ start: start.locale(preset) }) : start.$l;
      }

      toString(): string {
        if (!this.$r) return "Invalid Recurrence";

        const { options } = this;
        const {
          start,
          until,
          allDay,
          frequency,
          interval,
          count,
          weekStart,
          dates,
          except,
          duration,
        } = options;
        const zone = start.$z;
        // NOTE: A time zone is a `TZID`, except UTC (a `Z`) and the system's (floating times). A day has
        // no `TZID` (RFC 5545 3.2.19) and no `Z`: the zone of the days is `X-YUGA-TZID`, UTC too, without
        // it they are read in the system's zone.
        const params = allDay ? ";VALUE=DATE" : zone && zone !== "UTC" ? `;TZID=${zone}` : "";
        const line = (name: string, list: readonly yugaType.Yuga<Id>[]) =>
          list.length
            ? `\n${name}${params}:${list.map((date) => icsDate(date, allDay)).join(",")}`
            : "";
        const { calendar, skip } = options;
        let rule = `${calendar ? `RSCALE=${calendar === "gregory" ? "GREGORIAN" : calendar.toUpperCase()};` : ""}FREQ=${frequency.toUpperCase()}`;

        if (interval > 1) rule += `;INTERVAL=${interval}`;
        if (count) rule += `;COUNT=${count}`;
        // NOTE: `UNTIL` is in UTC when the start has a time zone (RFC 5545), floating otherwise.
        if (until) rule += `;UNTIL=${icsDate(zone && !allDay ? until.utc() : until, allDay)}`;

        for (const [key, part] of lists) {
          if (options[key]) {
            rule += `;${part}=${options[key]!.map((item) =>
              key === "byDay"
                ? dayCode(<yugaType.RecurrenceNormalDay>item)
                : typeof item === "object"
                  ? `${(<yugaType.RecurrenceLeapMonth>item).month}L`
                  : item
            ).join(",")}`;
          }
        }

        if (skip !== "omit") rule += `;SKIP=${skip.toUpperCase()}`;

        if (weekStart !== "monday") rule += `;WKST=${dayCode(weekStart)}`;

        return `${line("DTSTART", [start]).slice(1)}\nRRULE:${rule}${line("RDATE", dates)}${line("EXDATE", except)}${duration === null ? "" : `\nDURATION:${duration}`}${allDay && zone ? `\nX-YUGA-TZID:${zone}` : ""}${options.includeStart ? "\nX-YUGA-INCLUDE-START:TRUE" : ""}`;
      }

      toJSON(): string | null {
        return this.$r ? this.toString() : null;
      }

      humanize(options?: yugaType.RecurrenceHumanizeOptions): string {
        if (!this.$r) return "Invalid Recurrence";

        try {
          return humanize(this.options, options);
        } catch {
          return "Invalid Recurrence";
        }
      }
    }

    // NOTE: How `console.log` and `util.inspect` print rules in Node.js (`Recurrence<DTSTART:…
    // RRULE:FREQ=DAILY>`, its RFC 5545 text), assigned here since the key isn't a `unique symbol`
    // TypeScript can declare.
    (<Record<symbol, unknown>>(<unknown>Recurrence.prototype))[
      Symbol.for("nodejs.util.inspect.custom")
    ] = function (this: Recurrence) {
      return `Recurrence<${this.toString()}>`;
    };

    /**
     * The rule the normalized options describe, with RFC 5545's defaults: the parts the options
     * leave out are the start's (the time, the day of the month of a monthly rule, the weekday of a
     * weekly one…).
     */
    const compile = (options: yugaType.RecurrenceRule<Id>, f: number): Compiled => {
      const { start, byWeekNumber, byYearDay, byMonthDay, byDay, byHour, byMinute, bySecond } =
        options;
      const { y, M, D, d } = start;
      // NOTE: An all-day rule is at midnight, even when its start moved forward (a time zone that skips
      // midnight).
      const [h, m, s] = options.allDay ? [0, 0, 0] : [start.h, start.m, start.s];
      const day = dayNumber(y, M, D);
      const weekStart = weekdays.indexOf(options.weekStart);
      const dates = !byWeekNumber && !byYearDay && !byMonthDay && !byDay;
      // NOTE: The options as they are (`interval`, `count`, the parts…), and in numbers.
      const rule = <Compiled>(<unknown>{
        ...options,
        f,
        zone: start.$z,
        locale: start.$l,
        start: start.$e,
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
        except: new Set(options.except.map((date) => date.$e)),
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
      const key = JSON.stringify([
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
      let ahead = never.has(key) ? span : 0;

      // NOTE: A rule in a calendar has no cycle of days to read (its years are read as it expands).
      while (!rule.cal && ahead < span && !matches(rule, day + ahead)) ahead++;

      if (!rule.cal && ahead >= span) {
        rule.maximumIterations = -1;
        // NOTE: The last 100 kept, the oldest goes past them.
        if (never.size > 99) never.delete(never.values().next().value!);
        never.add(key);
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

    /**
     * The occurrence of a rule with a `count` at an index, `undefined` past the last one.
     *
     * NOTE: perf, expanded once and cached on the rule as far as a query needs.
     */
    const cachedAt = (recurrence: Recurrence, at: number): yugaType.Yuga<Id> | undefined => {
      let cache = recurrence.$c;

      if (!cache) {
        cache = recurrence.$c = [];
        recurrence.$g = counted(recurrence.$r);
      }

      while (cache.length <= at && recurrence.$g) {
        cut = false;

        const { done, value } = recurrence.$g.next();

        if (done) {
          recurrence.$g = undefined;
          recurrence.$k = cut;
        } else cache.push(value);
      }

      return cache[at];
    };

    /**
     * The rule's own occurrences (with the start of `includeStart`, without `dates` and `except`)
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
     * Every occurrence at or after an epoch, in order: the rule's and `dates`, without duplicates
     * and `except`.
     *
     * @yields The occurrences, in order.
     */
    function* stream(
      recurrence: Recurrence,
      from: number
    ): Generator<yugaType.Yuga<Id>, void, undefined> {
      // NOTE: An invalid rule or date (`NaN`) has none.
      if (!recurrence.$r || from !== from) return;

      const { dates, except } = recurrence.$r;
      let at = 0;
      let last = -Infinity;

      while (at < dates.length && dates[at]!.$e < from) at++;

      for (const instance of ruleFrom(recurrence, from)) {
        // NOTE: The dates before the rule's next occurrence, the rule's wins a tie.
        while (at < dates.length && dates[at]!.$e < instance.$e) {
          const date = dates[at++]!;

          if (!except.has(date.$e) && date.$e > last) yield date;
        }

        if (!except.has(instance.$e)) {
          last = instance.$e;

          yield instance;
        }
      }

      for (; at < dates.length; at++) {
        if (!except.has(dates[at]!.$e) && dates[at]!.$e > last) yield dates[at]!;
      }
    }

    // NOTE: Test hooks (`yuga.recurrence.$x`): `force` makes `conflicts` generate (the oracle of the
    // tests), `work` counts the occurrences it generated, `cap` is the work a calculation does before
    // it gives up (`maxEffort` of the calculation; tests lower it to reach the cap).
    // NOTE: The longest list `conflicts` reads (a longer one, such as a sparse array of 2^32 - 1 holes,
    // would take unbounded time and memory): it gives no results.
    const listCap = 1e5;
    const hooks = { force: false, work: 0, cap: 1.5e6 };

    type Progression = [base: number, step: number];
    /**
     * The progressions of an hourly or faster rule with a day or an hour part: `rule` is the filter
     * (the days that `matches`, and the hours, minutes and seconds the parts set) its moments
     * pass.
     */
    type Progressions = Progression[] & { rule?: Compiled; slots?: [number, number][] };
    type Conflict = yugaType.RecurrenceConflict<Id>;

    const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a);
    const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;
    const mod2 = (a: bigint, b: bigint): bigint => ((a % b) + b) % b;
    const inverse = (a: bigint, m: bigint): bigint => {
      let [oldR, r, oldS, s] = [mod2(a, m), m, 1n, 0n];

      while (r) {
        const q = oldR / r;

        [oldR, r, oldS, s] = [r, oldR - q * r, s, oldS - q * s];
      }

      return mod2(oldS, m);
    };

    /**
     * The wall clocks of a rule as arithmetic progressions (`[base, step]`, in milliseconds of wall
     * clock since the Unix Epoch, from the first one at or after the start), or `null` for a shape
     * that isn't calculated (it is generated): a time zone's offset turns each into one of epochs.
     *
     * NOTE: Generated: `BYSETPOS`, a `COUNT` with an `UNTIL`, and a rule no day matches. A calendar
     * rule (`wallsOf`) is a daily or slower one with a date part, an all-day rule is one at
     * midnight.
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

      const naive = rule.start + windowOf(rule, rule.start)[2]!;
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

            if (byDay.includes(mod(day + 4, 7))) add(day * 864e5 + time, 7 * step);
          }
        }
      }

      return list;
    };

    const horizon = 146097 * 864e5;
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
        let window = factory.$.offsetWindow(from - margin, zone);

        while (window[1]! <= to + margin) {
          const next = factory.$.offsetWindow(window[1]!, zone);
          const near = mathAbs(next[2]! - window[2]!) + 3e5 + reach;

          if (found.push([window[1]! - near, window[1]! + near]) > 20000) {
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

    type Span = [start: number, end: number];
    /**
     * How a rule's moments are read: progressions (`[base, step]`, see `progressions`), `true` for
     * a calendar rule, whose days `wallsOf` walks, or `"periods"` for a rule with `BYSETPOS`, whose
     * periods `picksIn` walks (a pick depends on the instances of its period, so on the time
     * zone).
     */
    type Shape = Progressions | true | "periods";
    const isList = (shape: Shape): shape is Progressions => Array.isArray(shape);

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

      if (!rule.$f) {
        const profile = profileOf(rule);
        const end = profile.shape ? endOf(rule, profile) : false;

        rule.$f = Object.assign(Object.create(rule), {
          $r:
            typeof end === "number"
              ? { ...rule.$r, count: null, until: end === Infinity ? rule.$r.until : end }
              : { ...rule.$r, maximumOccurrences: 2e5 },
          $c: undefined,
          $g: undefined,
          $k: undefined,
        });
      }

      return rule.$f!;
    };

    /**
     * The end of the window of an occurrence of a rule (its duration's days are calendar days,
     * `$a`: one day for an all-day rule without a duration, which ends at the start of the next
     * day).
     */
    const endOf$ = (rule: Recurrence, instance: yugaType.Yuga<Id>): number => {
      const [days, ms] = rule.$a || [0, 0];

      if (!days) return instance.$e + ms;

      const next = instance.add(days, "d");

      return (rule.$u ? next : next.startOf("day")).$e + ms;
    };

    /**
     * The window of an occurrence of a rule.
     */
    const spanOf = (rule: Recurrence, instance: yugaType.Yuga<Id>): Span => [
      instance.$e,
      endOf$(rule, instance),
    ];

    /**
     * The first two windows, one of each list, that conflict (the same moment, or overlapping
     * windows), whose later start is at or after `from`.
     */
    const meet = (
      listA: readonly Span[],
      listB: readonly Span[],
      from = -Infinity
    ): [Span, Span] | null => {
      for (let i = 0, j = 0; i < listA.length && j < listB.length;) {
        const [x, ex] = listA[i]!;
        const [y, ey] = listB[j]!;

        if (((x < ey && y < ex) || x === y) && mathMax(x, y) >= from) return [listA[i]!, listB[j]!];

        // NOTE: At a tie the longer window (the earlier start) goes on, an instant at its end meets the
        // next ones.
        if (ex < ey || (ex === ey && x < y)) i++;
        else j++;
      }

      return null;
    };

    /**
     * The first moments `a` and `b` of two sets of progressions (in epochs, of their time zones'
     * offsets in a piece) that conflict, in the ranges `[pa, qa)` and `[pb, qb)`, as `[at, a, b]`:
     * `a - b` is 0, or in `(-la, lb)` (windows of the lengths `la` and `lb`). `false` for too many
     * differences to try, `null` for none.
     *
     * NOTE: Arithmetic only: the moments of two progressions meet where `a = base + i * step` and
     * `b = base' + j * step'` differ by `d`, a linear congruence in `i` (Chinese remainder theorem,
     * `d` is a multiple of the gcd of the steps from the difference of the bases).
     */
    const solve = (
      listA: Progression[],
      listB: Progression[],
      offsets: [number, number],
      lengths: [number, number],
      [pa, qa]: [number, number],
      [pb, qb]: [number, number],
      [from, to]: [number, number]
    ): [number, number, number] | null | false => {
      let best: [number, number, number] | null = null;
      const [la, lb] = lengths.map(BigInt) as [bigint, bigint];

      for (const [baseA, stepA] of listA) {
        for (const [baseB, stepB] of listB) {
          const sa = BigInt(stepA);
          const sb = BigInt(stepB);
          const ba = BigInt(baseA - offsets[0]);
          const bb = BigInt(baseB - offsets[1]);
          const g = gcd(sa, sb);
          const period = sb / g;
          const inverseA = inverse(sa / g, period);
          const differences: bigint[] = [];
          const lowest = 1n - la;

          // NOTE: The differences in the windows that fit the bases (a multiple of g apart), and 0.
          for (let d = lowest + mod2(ba - bb - lowest, g); d < lb; d += g) {
            if (differences.push(d) > 256) return false;
          }

          if (!differences.includes(0n) && (ba - bb) % g === 0n) differences.push(0n);

          for (const d of differences) {
            // NOTE: Both in their ranges, the later one in `[from, to)`, so the earlier at least
            // `from` less (the lengths of the windows of the reach).
            const dd = Number(d);
            const low = BigInt(mathMax(pa, pb + dd, Number(bb + d), from - mathMax(0, -dd)));
            const high = BigInt(mathMin(qa, qb + dd, to, to + dd));

            if (low >= high) continue;

            // NOTE: i * sa = d + bb - ba (period sb).
            const first = mod2(((d + bb - ba) / g) * inverseA, period);
            const least = low > ba ? ceilDiv(low - ba, sa) : 0n;
            const i = least + mod2(first - least, period);
            const a = ba + i * sa;

            if (a < high) {
              const at = Number(a > a - d ? a : a - d);

              if (!best || at < best[0]) best = [at, Number(a), Number(a - d)];
            }
          }
        }
      }

      return best;
    };

    /**
     * The work of a `calculate` so far (days, periods, moments and wall clocks read, an offset
     * lookup of a time zone counting several): at `effort` past `hooks.cap` a calculation gives up
     * (undecided), so no pair can take unbounded work, about a second at most.
     */
    let effort = 0;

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
    const calcOf = (rule: Compiled): Calc =>
      (rule.calc ??= {
        times: rule.times.map(([h, m, s]) => h! * 36e5 + m! * 6e4 + s! * 1e3).toSorted(ascending),
        years: new Map(),
        from: 0,
        to: 0,
        table: new Uint8Array(0),
      });

    /**
     * Whether a year is a leap one, as 1 or 0.
     */
    const leap = (year: number): number =>
      +(dayNumber(year + 1, 0, 1) - dayNumber(year, 0, 1) === 366);

    /**
     * Whether a day (since the Unix Epoch) matches the date parts of a rule, `matches` by table:
     * the days of a year that match depend on the rule, the weekday of January 1st and whether the
     * year is a leap one (with `BYWEEKNO`, the years around it: a week belongs to the year of its
     * 4th day), so the 14 types of year (112 with `BYWEEKNO`) are read once, and a day is a
     * lookup.
     */
    const dayMatch = (rule: Compiled, day: number): boolean => {
      const calc = calcOf(rule);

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
      const { times } = calcOf(rule);

      for (let index = periodStart(rule, low); ; index++) {
        const [start, end] = periodDays(rule, index);

        if (start * 864e5 >= to) return list;

        for (let day = mathMax(start, low); day <= end; day++) {
          effort++;

          // NOTE: A day on a weekday the rule can't be on jumps to the next one it can.
          const skip = rule.skips[mod(day + 4, 7)]!;

          if (skip) {
            day += skip - 1;
            continue;
          }

          if (dayMatch(rule, day)) {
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
    const dayOk = (rule: Compiled, day: number): boolean =>
      !(rule.weekdays && !rule.ordinals && !rule.weekdays.includes(mod(day + 4, 7))) &&
      dayMatch(rule, day);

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

        if (!dayOk(rule, day)) {
          let next = day + 1;

          while (!dayOk(rule, next) && next * 864e5 - offset < high) next++;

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
     * About how many moments a shape has in a millisecond: its steps, less the share its hour,
     * minute and second parts keep (a calendar rule is the sparsest).
     */
    const rateOf = (shape: Shape): number => {
      if (!isList(shape)) return 0;

      const rule = shape.rule;
      const share =
        (rule?.byHour ? rule.byHour.length / 24 : 1) *
        (rule && rule.f > 4 && rule.byMinute ? rule.byMinute.length / 60 : 1) *
        (rule && rule.f > 5 && rule.bySecond ? rule.bySecond.length / 60 : 1);

      return shape.reduce((sum, [, step]) => sum + 1 / step, 0) * share;
    };

    /**
     * The offsets of a time zone from `from` to `to`.
     */
    const offsetsIn = (zone: string, from: number, to: number): number[] => {
      const offsets: number[] = [];

      for (
        let window = factory.$.offsetWindow(from, zone);
        ;
        window = factory.$.offsetWindow(window[1]!, zone)
      ) {
        offsets.push(window[2]!);

        if (!(window[1]! < to)) return offsets;
      }
    };

    /**
     * Whether a time of day (milliseconds into it) passes the hour, minute and second parts of a
     * filtered rule.
     */
    const todOk = (rule: Compiled, into: number): boolean =>
      (!rule.byHour || rule.byHour.includes(mathFloor(into / 36e5))) &&
      !(rule.f > 4 && rule.byMinute && !rule.byMinute.includes(mathFloor(into / 6e4) % 60)) &&
      !(rule.f > 5 && rule.bySecond && !rule.bySecond.includes(mathFloor(into / 1e3) % 60));

    /**
     * The moments two rules' progressions share, as `[t0, step, classes, valid]`: from the first of
     * them `t0` every `step`, the times of a day they have repeat every `classes` of them, and
     * `valid` are the ones (from 0) that pass the hour, minute and second parts of the filters (see
     * `solveFiltered`). `null` for none (or none within the ranges).
     */
    const sharedOf = (
      both: Progressions[],
      [progA, progB]: [Progression, Progression],
      offsets: [number, number],
      ranges: [number, number][],
      window: [number, number],
      memo: Map<string, number[]>
    ): [number, number, number, number[]] | null | false => {
      const meeting = solve([progA], [progB], offsets, [0, 0], ranges[0]!, ranges[1]!, window);

      if (!meeting) return meeting;

      const t0 = meeting[0];
      const common =
        (BigInt(progA[1]) / gcd(BigInt(progA[1]), BigInt(progB[1]))) * BigInt(progB[1]);
      const step = Number(common);
      const classes = 864e5 / Number(gcd(common, 86400000n));

      // NOTE: Moments more than 2^52 ms apart are too far to tell: generated.
      if (!(step < 2 ** 52)) return false;

      // NOTE: The classes that pass depend on the time of day of `t0` and the offsets only, the same
      // in most periods of a time zone: kept for the search.
      const key = `${mod(t0, 864e5)}|${offsets}|${step}|${progA}|${progB}`;
      let valid = memo.get(key);

      if (!valid) {
        valid = [];
        effort += classes;

        for (let k = 0; k < classes; k++) {
          if (
            both.every(
              (list, side) =>
                !list.rule || todOk(list.rule, mod(t0 + k * step + offsets[side]!, 864e5))
            )
          ) {
            valid.push(k);
          }
        }

        memo.set(key, valid);
      }

      return [t0, step, classes, valid];
    };

    /**
     * Whether windows of lengths over many steps of two progressions need many differences to meet
     * (`solveFiltered` tries each): over 64 are walked instead (`solveWalls`).
     */
    const manyDifferences = (
      listA: Progressions,
      listB: Progressions,
      [la, lb]: [number, number]
    ) =>
      // NOTE: A list without progressions has no moments, nothing to try.
      !!listA.length &&
      !!listB.length &&
      (la + lb) /
        Number(
          gcd(
            BigInt(mathMin(...listA.map(([, step]) => step))),
            BigInt(mathMin(...listB.map(([, step]) => step)))
          )
        ) >
        64;

    /**
     * The first moment `t` of two rules that conflict (instants), when one of them is an hourly or
     * faster rule with a filter, as `[t, t, t]`; `null` for none, `false` for too much work.
     *
     * NOTE: Per pair of progressions the common moments are one progression (`t0 + n * step`, the
     * Chinese remainder theorem, see `solve`). The times of a day it has repeat every `classes` of
     * them, so the hour, minute and second parts are tested once for each of the `classes` (at most
     * 86,400), the moments of a class are `step * classes` apart (whole days), and only the days
     * they fall on are tested by the day parts. Nothing is walked moment by moment.
     */
    const solveFiltered = (
      listA: Progressions,
      listB: Progressions,
      offsets: [number, number],
      [la, lb]: [number, number],
      rangeA: [number, number],
      rangeB: [number, number],
      [from, to]: [number, number],
      memo: Map<string, number[]>
    ): [number, number, number] | null | false => {
      const pair = [listA, listB];
      let found: [number, number, number] | null = null;
      let best = Infinity;

      for (const progA of listA) {
        for (const progB of listB) {
          // NOTE: With windows, `a - b` is a difference `d` in `(-la, lb)` (or 0) that the bases and
          // steps allow (as in `solve`): for each, `b + d` is a progression met as instants, `a` at
          // a moment `t` and `b` at `t - d`.
          const gap = Number(gcd(BigInt(progA[1]), BigInt(progB[1])));
          const base = progA[0] - offsets[0] - (progB[0] - offsets[1]);
          const lowest = 1 - la;
          const differences: number[] = [];

          for (let d = lowest + mod(base - lowest, gap); d < lb; d += gap) {
            differences.push(d);
            if (++effort > hooks.cap) return false;
          }

          if (!differences.includes(0) && mod(base, gap) === 0) differences.push(0);

          for (const d of differences) {
            if (++effort > hooks.cap) return false;

            const shifted: [number, number] = [offsets[0], offsets[1] - d];
            const range: [number, number] = [rangeB[0] + d, rangeB[1] + d];
            // NOTE: The later of the two is in `[from, to)`.
            const window: [number, number] = d < 0 ? [from + d, to + d] : [from, to];
            const shared = sharedOf(pair, [progA, progB], shifted, [rangeA, range], window, memo);

            if (shared === false) return false;
            if (!shared) continue;

            const [t0, step, classes, valid] = shared;
            const high = mathMin(window[1], rangeA[1], range[1]);

            for (const k of valid) {
              // NOTE: The same time of each of the days (every `step * classes` moments).
              for (
                let t = t0 + k * step;
                t < high && t - mathMin(d, 0) < best;
                t += step * classes
              ) {
                if (++effort > hooks.cap) return false;
                if (both(pair, shifted, t)) {
                  best = t - mathMin(d, 0);
                  found = [best, t, t - d];

                  break;
                }
              }
            }
          }
        }
      }

      return found;
    };

    /**
     * Whether a moment is on a day that both rules' day parts keep.
     */
    const both = (rules: Progressions[], offsets: [number, number], t: number): boolean =>
      rules.every(
        (list, side) => !list.rule || dayOk(list.rule, mathFloor((t + offsets[side]!) / 864e5))
      );

    /**
     * The epochs of the occurrences of a rule with `BYSETPOS` (see `Shape`) in `[from, to)`: for
     * each of its periods, the picks of `positionsOf` (the generator's own, so a repeated hour or a
     * gap shifts the positions as `all()` does). The periods are walked, not the instances.
     */
    const picksIn = (rule: Compiled, from: number, to: number): number[] => {
      const zone = rule.zone ?? factory.tz.guess();
      const list: number[] = [];
      let yielded = -Infinity;

      for (let index = periodStart(rule, mathFloor(from / 864e5) - 2); ; index++) {
        const [first, last] = periodDays(rule, index);

        // NOTE: A period costs several offset lookups (`positionsOf` resolves its wall clocks).
        effort += 3;

        // NOTE: A day starts within a day of its epoch in any time zone.
        if (first * 864e5 - 864e5 >= to || first * 864e5 - 864e5 > rule.until) return list;
        if (last * 864e5 + 1.728e8 < from) continue;
        // NOTE: A daily period is one day, `positionsOf` leaves its match to the caller.
        if (rule.f > 2 && !dayMatch(rule, first)) continue;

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
     * `except` or `count`), read from its wall clocks, resolved by a time zone's transitions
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
        let window = factory.$.offsetWindow(from - 1.728e8, zone);
        ;
        window = factory.$.offsetWindow(window[1]!, zone)
      ) {
        low = mathMin(low, window[2]!);
        high = mathMax(high, window[2]!);

        if (!(window[1]! < to + 1.728e8)) break;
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
      effort += walls.length * 4;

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
     * The windows `[start, end]` of a rule's occurrences in `[from, to)`: its pattern (`patternIn`,
     * to its last one `last`) and its extra dates, less its `except`.
     */
    const spansOf = (
      recurrence: Recurrence,
      shape: Shape,
      last: number,
      from: number,
      to: number
    ): Span[] => {
      const rule = recurrence.$r;
      // NOTE: A rule with no moments (`last` is `-Infinity`) still has its extra dates and its start.
      const epochs = new Set(
        last === -Infinity
          ? []
          : patternIn(recurrence, shape, from, to).filter((epoch) => epoch <= last)
      );

      for (const { $e } of [...rule.dates, ...(rule.includeStart ? [rule.startInstance] : [])]) {
        if ($e >= from && $e < to) epochs.add($e);
      }

      return [...epochs]
        .filter((epoch) => !rule.except.has(epoch))
        .toSorted(ascending)
        .map((epoch) => [epoch, endOf$(recurrence, dateIn(rule, epoch))]);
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
     * The first moments `a` and `b` of two rules that conflict (`solve` for progressions), when one
     * of them is a calendar rule: its wall clocks are walked (in chunks) and each is looked up in
     * the other, by arithmetic when it is a progression, or by merging the walked wall clocks of
     * both.
     */
    const solveWalls = (
      shapes: Shape[],
      rules: Compiled[],
      offsets: [number, number],
      [la, lb]: [number, number],
      [pa, qa]: [number, number],
      [pb, qb]: [number, number],
      [from, to]: [number, number]
    ): [number, number, number] | null | false => {
      // NOTE: The one walked is the sparser: a calendar rule (a `BYSETPOS` one first), then, of two
      // lists of moments, the one with the fewer in a millisecond (`rateOf`), whatever its filter. The
      // other is looked up.
      const rank = (shape: Shape) => (shape === "periods" ? 3 : shape === true ? 2 : 0);
      const [rankA, rankB] = [rank(shapes[0]!), rank(shapes[1]!)];

      if (rankA < rankB || (rankA === rankB && !rankA && rateOf(shapes[0]!) > rateOf(shapes[1]!))) {
        const flipped = solveWalls(
          [shapes[1]!, shapes[0]!],
          [rules[1]!, rules[0]!],
          [offsets[1], offsets[0]],
          [lb, la],
          [pb, qb],
          [pa, qa],
          [from, to]
        );

        return flipped && [flipped[0], flipped[2], flipped[1]];
      }

      const [offA, offB] = offsets;
      // NOTE: The later one is at or after `from`, so `a` is less than a window before it.
      const lowA = mathMax(pa, from - mathMax(la, 1) + 1);
      const highA = mathMin(qa, to);
      const chunk = 3.2e11;
      // NOTE: The pairs found, and the earliest moment of them (the walk stops past it).
      const found: [number, number, number][] = [];
      let limit = Infinity;
      // NOTE: The earliest moment of the other list near a moment `a` of the one walked, as a pair.
      const lookUp = (a: number, limited: number): number => {
        const low = mathMax(a - mathMax(lb, 1) + 1, pb, a < from ? from : -Infinity);
        const earliest = nextOk(
          shapes[1] as Progressions,
          offB,
          low,
          mathMin(qb, to, a + mathMax(la, 1))
        );

        if (earliest < Infinity) {
          const at = mathMax(a, earliest);

          found.push([at, a, earliest]);

          return mathMin(limited, at);
        }

        return limited;
      };

      for (let c = lowA; c < highA && c < limit; c += chunk) {
        const stop = mathMin(c + chunk, highA);

        if (!isList(shapes[0]!)) {
          const walls = calendarIn(shapes[0]!, rules[0]!, offA, c, stop);

          effort += walls.length;

          if (!isList(shapes[1]!)) {
            const others = calendarIn(
              shapes[1]!,
              rules[1]!,
              offB,
              c - mathMax(lb, 1) + 1,
              mathMin(stop + la, qb, to)
            ).filter((wall) => wall >= pb);
            const pair = meet(
              walls.map((wall) => [wall, wall + la]),
              others.map((wall) => [wall, wall + lb]),
              from
            );

            if (pair) {
              const at = mathMax(pair[0][0], pair[1][0]);

              found.push([at, pair[0][0], pair[1][0]]);
              limit = mathMin(limit, at);
            }

            continue;
          }

          for (const a of walls) {
            if (a >= limit) break;
            if (++effort > hooks.cap) return false;

            limit = lookUp(a, limit);
          }

          continue;
        }

        // NOTE: The moments of a filtered rule, each passed by arithmetic (`nextOk`) and looked up at
        // once: a walk ends at the first pair, not at the end of the chunk.
        for (let a = c; (a = nextOk(shapes[0], offA, a, stop)) < Infinity; a++) {
          if (a >= limit) break;

          effort += 2;

          if (effort > hooks.cap) return false;

          limit = lookUp(a, limit);
        }
      }

      return found.toSorted((x, y) => x[0] - y[0])[0] ?? null;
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
        let window = factory.$.offsetWindow(from - 1.728e8, zone);
        ;
        window = factory.$.offsetWindow(window[1]!, zone)
      ) {
        parts.push(window[1]! - from, window[2]!);

        if (!(window[1]! < to + 1.728e8)) break;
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
      const begin = effort;
      const sizes = new Map<string, number>();
      // NOTE: Counts the occurrences of `[first, stop)` off `left`, in pieces of 50 years: the epoch of
      // the one `left` reaches, `null` when it has fewer, `false` for too much work.
      const walk = (first: number, stop: number): number | null | false => {
        // NOTE: Nothing is counted past the last date (8.64e15), a `from` outside the range ends it.
        for (let from = first; from < stop && from >= -8.64e15 && from <= 8.64e15; from += years) {
          if (effort - begin > hooks.cap) return false;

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
              const offset = factory.$.offsetWindow((start + end) / 2, zone)[2]!;

              if (!isList(shape)) {
                const found = calendarIn(shape, rule, offset, start, end);

                if (left <= found.length) return found[left - 1]!;

                left -= found.length;
              } else if (shape.rule) {
                // NOTE: A filtered rule is counted by the days that match (the moments of a day by
                // arithmetic, `countDay`), then the moments of the day that reaches the count.
                const [lowWall, highWall] = [start + offset, end + offset];

                for (let day = mathFloor(lowWall / 864e5); day * 864e5 < highWall; day++) {
                  effort++;
                  if (!dayOk(shape.rule, day)) continue;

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
     * An upper bound of the number of occurrences of a rule: its `count`, or the periods up to its
     * `until` (with the days of a period, and its times), `Infinity` for a rule without an end.
     */
    const sizeOf = (recurrence: Recurrence): number => {
      const rule = recurrence.$r;
      const extra = rule.dates.length + +rule.includeStart;

      if (rule.count !== null) return rule.count + extra;
      if (!(rule.until < 253402300799999)) return Infinity;

      const unit = [366 * 864e5, 31 * 864e5, 6048e5, 864e5, 36e5, 6e4, 1e3][rule.f]!;
      const days = [366, 31, 7, 1, 1, 1, 1][rule.f]!;

      return (
        ((rule.until - rule.start) / (rule.interval * unit) + 1) * days * rule.times.length + extra
      );
    };

    /**
     * The most occurrences of two finite rules together that `conflicts` generates rather than
     * calculates. Measured (daily rules with a `COUNT`, warm): generating a pair costs about 0.03
     * us an occurrence, a calculation 1.6 us in UTC and 15 us in a time zone with transitions, so
     * up to about 32 occurrences (the break-even in UTC, the least) generating is as fast, and the
     * pair is read in full (`benchmarks/recurrence.bench.ts` has the rows).
     */
    const tiny = 32;

    // NOTE: A pair that took too much work (see `hooks.cap`), is too far to tell, or has no conflict
    // in a cycle it can't search is undecided, as a generated search that stopped at its caps. It is
    // never generated (the generator could take minutes on it).
    const giveUp = (): Conflict => ({
      conflict: false,
      decided: false,
      at: null,
      method: "calculated",
    });

    /**
     * What `conflicts` reads from a rule once, and reuses in every pair: how it is calculated
     * (`shape`, `null` for a rule that is generated), whether none of its moments pass its filters
     * (`nothing`), the epoch of its last occurrence (`end`, once found, see `endOf`) and the times
     * of its day (`arcs`, see `arcsOf`).
     */
    type Profile = {
      shape: Shape | null;
      nothing: boolean;
      end: number | false | undefined;
      arcs: [number, number][] | null | undefined;
    };

    /**
     * The profile of a rule, kept on it (a rule is immutable, and the system's time zone is read
     * once).
     */
    const profileOf = (recurrence: Recurrence): Profile => {
      if (recurrence.$q) return recurrence.$q;

      const shape = shapeOf(recurrence);
      const profile: Profile = {
        shape,
        nothing: !!shape && isList(shape) && neverOk(shape),
        end: undefined,
        arcs: undefined,
      };

      recurrence.$q = profile;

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
     * The times of the day (UTC, in milliseconds, as arcs `[start, end)` of the circle of a day,
     * merged and in order) at which the occurrences of a rule are, an instant is an arc of 1
     * millisecond. `null` where they aren't known: a rule with a filter on its moments (hourly or
     * faster), extra dates, or a time zone with a clock change after its start, whose offsets
     * differ.
     *
     * NOTE: Two rules whose arcs don't meet never conflict, whatever the days: the windows of their
     * occurrences are on different times of the day (`conflicts` is decided without a search).
     */
    const arcsOf = (recurrence: Recurrence, profile: Profile): [number, number][] | null => {
      if (profile.arcs !== undefined) return profile.arcs;

      const rule = recurrence.$r;
      const { shape } = profile;
      const [days, ms] = recurrence.$a || [0, 0];
      const length = days * 864e5 + ms;
      let times: number[] | undefined;

      if (shape === true || shape === "periods") times = calcOf(rule).times;
      else if (shape && !shape.rule && shape.every(([, step]) => step % 864e5 === 0)) {
        times = shape.map(([base]) => mod(base, 864e5));
      }

      // NOTE: A window of a day or more is on all times of the day.
      const window =
        times && !profile.nothing && !rule.dates.length && !rule.includeStart && length >= 0
          ? factory.$.offsetWindow(rule.start, rule.zone ?? factory.tz.guess())
          : null;
      const arcs: [number, number][] = [];

      // NOTE: An offset that isn't a number (unknown) gives no arcs.
      if (times && window && window[1] === Infinity && !Number.isNaN(window[2])) {
        for (const time of times) {
          const start = mod(time - window[2]!, 864e5);
          const end = start + mathMax(length, 1);

          if (length >= 864e5) arcs.push([0, 864e5]);
          else if (end > 864e5) arcs.push([start, 864e5], [0, end - 864e5]);
          else arcs.push([start, end]);
        }

        const merged: [number, number][] = [];

        for (const arc of arcs.toSorted((x, y) => x[0] - y[0])) {
          const last = merged.at(-1);

          if (last && arc[0] <= last[1]) last[1] = mathMax(last[1], arc[1]);
          else merged.push(arc);
        }

        profile.arcs = merged;
      } else profile.arcs = null;

      return profile.arcs;
    };

    /**
     * Whether two sets of arcs of the circle of a day (`arcsOf`) share a time.
     */
    const arcsMeet = (listA: [number, number][], listB: [number, number][]): boolean => {
      for (let i = 0, j = 0; i < listA.length && j < listB.length;) {
        const [x, ex] = listA[i]!;
        const [y, ey] = listB[j]!;

        if (x < ey && y < ex) return true;
        if (ex <= ey) i++;
        else j++;
      }

      return false;
    };

    /**
     * The clock changes of a zone up to the year 2100, `[epoch, shift]` (the offset before less the
     * one after: positive where the clock goes back), by zone.
     */
    const changes = new Map<string, [number, number][]>();

    const changesOf = (zone: string): [number, number][] => {
      let list = changes.get(zone);

      if (!list) {
        list = [];
        changes.set(zone, list);

        let window = factory.$.offsetWindow(-8.64e15, zone);

        while (window[1]! < 4.1e12) {
          const next = factory.$.offsetWindow(window[1]!, zone);

          list.push([window[1]!, window[2]! - next[2]!]);
          window = next;
        }
      }

      return list;
    };

    /**
     * The most that a window of `days` calendar days in a zone is longer than the days in time: the
     * clock changes back within it (and a day after it, to be sure), the most of any start.
     */
    const dropOf = (zone: string, days: number): number => {
      const list = changesOf(zone);
      let most = 0;

      for (let i = 0, j = 0, sum = 0; i < list.length; i++) {
        for (; j < list.length && list[j]![0] - list[i]![0] <= (days + 1) * 864e5; j++) {
          sum += mathMax(0, list[j]![1]);
        }

        most = mathMax(most, sum);
        sum -= mathMax(0, list[i]![1]);
      }

      return most;
    };

    /**
     * The first conflict of two rules by calculation (see `shapeOf`), `null` when it can't (the
     * rules are generated).
     */
    const calculate = (a: Recurrence, b: Recurrence): Conflict | null => {
      effort = 0;

      const rules = [a, b];
      const profiles = rules.map(profileOf);
      const shapes = profiles.map(({ shape }) => shape);

      if (shapes.includes(null)) return null;

      const sets = <Shape[]>shapes;
      const [[daysA, la], [daysB, lb]] = [a.$a || [0, 0], b.$a || [0, 0]];
      // NOTE: A window's length where the offsets don't change: its days are 24 hours.
      const totals: [number, number] = [daysA * 864e5 + la, daysB * 864e5 + lb];
      const exceptions = a.$r.except.size + b.$r.except.size;
      const [arcsA, arcsB] = rules.map((rule, at) => arcsOf(rule, profiles[at]!));

      // NOTE: Rules on different times of the day never meet.
      if (arcsA && arcsB && !arcsMeet(arcsA, arcsB)) {
        return { conflict: false, decided: true, at: null, method: "calculated" };
      }

      const ends = rules.map((rule, at) => endOf(rule, profiles[at]!));

      if (ends.includes(false)) return giveUp();

      // NOTE: The windows of a rule's occurrences in a range (its pattern to its last, and its dates).
      const spans = (side: number, from: number, to: number) =>
        spansOf(rules[side]!, sets[side]!, <number>ends[side], from, to);
      const cyclic = (shape: Shape) => !isList(shape) || !!shape.rule;
      const memo = new Map<string, number[]>();
      const zones = rules.map(({ $r }) => $r.zone ?? factory.tz.guess());
      const result: Conflict = { conflict: false, decided: true, at: null, method: "calculated" };
      const found: [number, yugaType.Yuga<Id>][] = [];
      // NOTE: A window of days is longer than its total by the clock changes in it (a day added in a
      // time zone, a 25-hour day, a 32-hour day where the clock went back 8 hours), so the reads that
      // look for it read that further.
      const grown: [number, number] = [
        totals[0] + (daysA ? dropOf(zones[0]!, daysA) : 0),
        totals[1] + (daysB ? dropOf(zones[1]!, daysB) : 0),
      ];
      const reach = mathMax(...grown);

      // NOTE: Windows of over a year are read for too many moments: generated.
      if (mathMax(...totals) > 366 * 864e5) return giveUp();

      const lo = mathMax(a.$r.start, b.$r.start);
      // NOTE: The later one of a pair is at most `reach` after the end of the shorter rule.
      const hi = mathMin(<number>ends[0], <number>ends[1]) + reach;
      const pick = (x: number, y: number): [number, yugaType.Yuga<Id>] => [
        mathMax(x, y),
        x > y ? dateIn(a.$r, x) : dateIn(b.$r, y),
      ];

      // NOTE: The extra dates (and the start of `includeStart`) of each rule against the other's,
      // one by one: whether an occurrence of the other is at the date, or in its window, by
      // arithmetic on its wall clocks (`patternIn`).
      for (const side of [0, 1]) {
        const own = side ? b : a;
        const [reachMine, reachTheirs] = side ? [grown[1], grown[0]] : grown;

        for (const date of [
          ...own.$r.dates,
          ...(own.$r.includeStart ? [own.$r.startInstance] : []),
        ]) {
          if (own.$r.except.has(date.$e)) continue;

          const near = spans(1 - side, date.$e - reachTheirs, date.$e + reachMine + 1);
          const pair = meet([spanOf(own, date)], near);

          if (pair) found.push(side ? pick(pair[1][0], date.$e) : pick(date.$e, pair[1][0]));
        }
      }

      // NOTE: Whether a search of a rule without an end covered one cycle, `searched` the epoch it ends.
      let proved = true;
      let searched = Infinity;

      if (lo <= hi) {
        const open = hi === Infinity;
        let stop = open ? lo + horizon : hi + 1;
        // NOTE: A zone with a transition within 400 years of the start.
        // NOTE: A window of an occurrence from before `lo` reaches it, so the transitions of `reach`
        // before count too (the occurrence's wall clock is of the offset it had).
        const moving = zones.some(
          (zone) => factory.$.offsetWindow(lo - reach, zone)[1]! < lo + horizon
        );

        // NOTE: A rule without an end is searched for one cycle of both (`cycleOf`: at a calendar rule,
        // and after the first transition of a time zone, the wall clocks and the offsets repeat), so
        // no conflict in it is none at all. The progressions alone in a zone without transitions
        // have their conflict by arithmetic, wherever it is.
        if (open && (moving || sets.some(cyclic))) {
          const cycle = sets.reduce((sum, shape, at) => {
            const part = cycleOf(shape, rules[at]!.$r);

            return (sum / gcd(sum, part)) * part;
          }, 1n);

          // NOTE: A cycle longer than 8 of 400 years is searched as far, so a conflict in it is the
          // first, and none in it is not proved (generated).
          const most = 8n * 146097n * 864n * 100000n;

          proved = cycle <= most;
          stop = (moving ? mathMax(lo, stationary) : lo) + Number(proved ? cycle : most);
          searched = stop;
        }

        const searchedWindows = (): ReturnType<typeof windowsOf> =>
          open && !moving && !sets.some(cyclic)
            ? [[], stop]
            : windowsOf(zones, lo - reach, stop, reach);
        let [windows, covered] = searchedWindows();

        // NOTE: A range with too many transitions (a long end in a time zone with a clock change each
        // year) is searched as far as 8 cycles of 400 years (or the transitions found, if they end
        // sooner): a conflict in it is the first, and none in it is not proved (generated).
        if (covered < stop) {
          stop = mathMin(covered, lo + 8 * 146097 * 864e5);
          proved = false;
          searched = stop;
          [windows] = searchedWindows();
        }

        // NOTE: Each window is a few offset lookups.
        effort += windows.length * 4;

        for (const [start, end, near] of piecesOf(
          windows,
          lo,
          open && !windows.length && !sets.some(cyclic) ? farthest : stop
        )) {
          let at: [number, number, number] | null | false = null;

          if (near) {
            // NOTE: The hours around a clock change: the wall clocks of both are resolved by the
            // transitions arithmetically (`patternIn`), not generated.
            const instants = !(totals[0] || totals[1]) && isList(sets[0]!) && isList(sets[1]!);
            const noDates = !(
              a.$r.dates.length ||
              b.$r.dates.length ||
              a.$r.includeStart ||
              b.$r.includeStart
            );

            // NOTE: Instants whose steps and filters can't meet under any offset of the window (a gap
            // or a repeated hour moves a wall clock to the other offset): no pair, whatever the
            // times in it.
            if (instants && noDates) {
              const listA = <Progressions>sets[0];
              const listB = <Progressions>sets[1];
              const [offsetsA, offsetsB] = zones.map((zone) =>
                offsetsIn(zone, start - 1.728e8, end + 1.728e8)
              );
              const unbounded: [number, number] = [-farthest, farthest];

              if (
                !offsetsA!.some((offA) =>
                  offsetsB!.some((offB) =>
                    listA.some((progA) =>
                      listB.some((progB) => {
                        const shared = sharedOf(
                          [listA, listB],
                          [progA, progB],
                          [offA, offB],
                          [unbounded, unbounded],
                          unbounded,
                          memo
                        );

                        return shared === false || (shared && shared[3].length);
                      })
                    )
                  )
                )
              ) {
                continue;
              }
            }

            const empty = sets.some(
              (shape, side) =>
                shape === true &&
                !wallsOf(rules[side]!.$r, start - reach - 1.728e8, end + 1.728e8).length
            );
            // NOTE: The sparser rule first: without an occurrence in the window there is no pair, and
            // the other is read only where the first's windows are.
            const [one, two] = sets.map(rateOf) as [number, number];
            const sparse = one <= two ? 0 : 1;
            // NOTE: A window of days is longer or shorter than `totals` by the shifts of the clock
            // changes in it (a day added in a time zone), so the reads go `margin` further back.
            const early = empty ? [] : spans(sparse, start - reach - margin, end);
            const late = early.length
              ? spans(
                  1 - sparse,
                  early[0]![0] - totals[1 - sparse]! - margin,
                  mathMax(...early.map(([, last]) => last)) + 1
                )
              : [];
            const pair = sparse ? meet(late, early) : meet(early, late);

            if (pair) at = [mathMax(pair[0][0], pair[1][0]), pair[0][0], pair[1][0]];
          } else {
            // NOTE: Outside the windows of the transitions the offsets are constant, so the start has them
            // (a midpoint of a range to the end of time is one of another era).
            const offsets = zones.map((zone) => factory.$.offsetWindow(start, zone)[2]!) as [
              number,
              number,
            ];
            let from = start;

            // NOTE: An excluded moment of instants goes on past it.
            for (let tries = 0; tries <= exceptions; tries++) {
              const range: [number, number] = [from, mathMin(end, farthest)];
              const ranges: [number, number][] = [
                [a.$r.start, mathMin(<number>ends[0] + 1, farthest)],
                [b.$r.start, mathMin(<number>ends[1] + 1, farthest)],
              ];
              const [listA, listB] = sets;

              if (
                !isList(listA!) ||
                !isList(listB!) ||
                ((listA.rule || listB.rule) && manyDifferences(listA, listB, totals))
              ) {
                at = solveWalls(sets, [a.$r, b.$r], offsets, totals, ranges[0]!, ranges[1]!, range);
              } else if (listA.rule || listB.rule) {
                at = solveFiltered(
                  listA,
                  listB,
                  offsets,
                  totals,
                  ranges[0]!,
                  ranges[1]!,
                  range,
                  memo
                );
              } else at = solve(listA, listB, offsets, totals, ranges[0]!, ranges[1]!, range);

              if (at === false) return giveUp();
              if (!at || !(a.$r.except.has(at[1]) || b.$r.except.has(at[2]))) break;

              // NOTE: An excluded pair: the pairs at most `reach` after it are read (the other
              // occurrences of the windows), and the search goes on past them.
              const pair = meet(
                spans(0, at[0] - reach, at[0] + reach + 1),
                spans(1, at[0] - reach, at[0] + reach + 1)
              );

              if (pair) {
                at = [mathMax(pair[0][0], pair[1][0]), pair[0][0], pair[1][0]];

                break;
              }

              from = at[0] + reach + 1;
              at = null;
            }
          }

          if (effort > hooks.cap) return giveUp();

          if (at) {
            found.push(pick(at[1], at[2]));

            break;
          }
        }
      }

      if (!found.length && !proved) return giveUp();

      if (found.length) {
        const [at, instance] = found.toSorted((x, y) => x[0] - y[0])[0]!;

        if (!proved && at > searched) return giveUp();

        result.conflict = true;
        result.at = instance;
      }

      return result;
    };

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
        for (
          let at = 0, instance;
          (instance = cachedAt(recurrence, at)) && instance.$e < to;
          at++
        ) {
          result = instance;
        }

        return result;
      }

      if (to > rule.start) {
        let end = indexAt(rule, mathMin(to, rule.until + 1), false) + 1;
        // NOTE: The periods and candidates scanned back, the safety caps end the search. A window is at
        // most `maximumIterations` periods, so its own scan doesn't stop before its last occurrence.
        const scanned: [number, number] = [0, 0];
        let size = 1;

        while (
          !result &&
          end > 0 &&
          scanned[0] <= rule.maximumIterations &&
          scanned[1] <= rule.maximumCandidates
        ) {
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
          const start = windowOf(rule, result.$e)[0]!;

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

      const colon = trimmed.indexOf(":", at);
      const params = trimmed.slice(at, colon);
      const value = trimmed.slice(colon + 1);

      // NOTE: A name, parameters that aren't empty, and a value of one line.
      return at &&
        colon >= 0 &&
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

      for (const param of params.split(";")) {
        const [key, value] = pair(param);
        const at = ["TZID", "VALUE"].indexOf(key.toUpperCase());

        if (at >= 0) {
          result[at] = value.charCodeAt(0) === 34 ? value.slice(1) : value;

          if (result[at].charCodeAt(result[at].length - 1) === 34)
            result[at] = result[at].slice(0, -1);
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
      const leapYear = !(y % 4) && (y % 100 > 0 || !(y % 400));

      return (
        M > 0 &&
        M < 13 &&
        D > 0 &&
        D <= (M === 2 ? 28 + +leapYear : 30 + ((M + +(M > 7)) % 2)) &&
        (text.length === 8 ||
          // NOTE: A leap second (60) reads as it does leniently, as the next minute.
          (digitsAt(text, 9, 2) < 24 && digitsAt(text, 11, 2) < 60 && digitsAt(text, 13, 2) < 61))
      );
    };

    /**
     * The options of iCalendar text, its dates read once the rule's time zone is known (the
     * start's). Strictly (`strict`), text that deviates from RFC 5545 isn't read.
     *
     * @throws { RangeError } When a line, a part or a date can't be read.
     */
    const parse = (
      text: string,
      start?: yugaType.Parsable<Id>,
      strict?: boolean
    ): yugaType.RecurrenceOptions => {
      const options: Record<string, unknown> = {};
      // NOTE: The dates of `DTSTART`, `RDATE` and `EXDATE` with the `TZID` of their line.
      const lines: [name: string, value: string, zone: string | undefined][] = [];
      let until: string | undefined;
      let line = "";
      let alarm = false;
      let starts = 0;
      let allDayZone: string | undefined;
      const ours = new Set<string>();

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

        const own = line;

        line = "";

        if (!own.trim()) continue;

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
        // none left once it is joined).
        if (strict && /[ \t]/.test(own)) fail();

        const dated = name === "DTSTART" || name === "RDATE" || name === "EXDATE";
        const [tzid, kind] = dated ? paramsOf(paramText) : [];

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

          // NOTE: Strict: RFC 5545 3.3.6, weeks alone, or days and a time of hours, minutes and seconds,
          // each of them only after the one before it.
          if (
            strict &&
            !/^[+-]?P(?:\d+W|(?=\d|T\d)(?:\d+D)?(?:T(?:\d+H(?:\d+M(?:\d+S)?)?|\d+M(?:\d+S)?|\d+S))?)$/i.test(
              value
            )
          )
            fail();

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
            tzid === undefined ? undefined : factory.$.zone({ zone: tzid }) || fail(),
          ]);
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

          if (
            !((day || utc || until.length === 15) && exists(until)) ||
            (first && start === undefined
              ? day !== (sample.length === 8) || (!day && utc !== zoned)
              : day)
          )
            fail();
        }
      }

      // NOTE: Floating times are in the default time zone, the same as strings without an offset.
      const floating = factory.$.zone({});
      const startLine = lines.find(([name]) => name === "DTSTART");
      // NOTE: The rule's time zone is the start's: its `TZID`, UTC for a `Z`, or floating.
      const zone =
        start === undefined
          ? (startLine?.[2] ??
            (options["allDay"] && allDayZone !== undefined
              ? // NOTE: An unknown time zone is `""`, the rule is invalid.
                factory.$.zone({ zone: allDayZone }) || fail()
              : (startLine?.[1].trim().slice(-1) ?? "").toLowerCase() === "z"
                ? "UTC"
                : floating))
          : factory(start).$z;
      const read = (wanted: string) =>
        lines
          .filter(([name]) => name === wanted)
          .flatMap(([, value, own]) =>
            value.split(",").map((date) => Yuga.create(readDate(date, own ?? zone), own ?? zone))
          );

      options["start"] =
        start ??
        (startLine
          ? Yuga.create(readDate(startLine[1], startLine[2] ?? zone), startLine[2] ?? zone)
          : undefined);
      options["dates"] = read("RDATE");
      options["except"] = read("EXDATE");
      if (until !== undefined) options["until"] = readDate(until, zone, true);

      return <yugaType.RecurrenceOptions>(<unknown>options);
    };

    /**
     * A rule of this factory: a rule of another factory (its options hold the dates, a rule's class
     * is the factory's own) is made again in this one, anything else is as it is.
     */
    const ownRule = (rule: unknown): unknown =>
      typeof rule === "object" && rule && !(rule instanceof Recurrence) && "$s" in rule
        ? new Recurrence(
            <yugaType.RecurrenceOptions>(<Recurrence>rule).options,
            undefined,
            (<Recurrence>rule).$s
          )
        : rule;

    /**
     * The pairs of rules, in the order of the list, that conflict or are undecided (`conflicts` of
     * `yuga.recurrence`): the pairs that can conflict are found first, and only they are
     * calculated.
     *
     * NOTE: A pair that isn't calculated is one whose result is `decided` with no conflict whatever
     * the calculation does: both rules are calculated (not generated), their times of the day
     * (`arcsOf`) don't meet, and they aren't two rules of so few occurrences together that
     * `conflicts` generates them. A sweep along the circle of a day finds the pairs whose times do
     * meet.
     */
    const pairsOf = (rules: readonly yugaType.AnyRecurrence[]): yugaType.RecurrencePair<Id>[] => {
      if (!Array.isArray(rules) || rules.length > listCap) return [];

      const list = <Recurrence[]>Array.from(rules, ownRule);
      const { length } = list;
      const pairs = new Set<number>();
      // NOTE: A pair by the position of the first rule and the second (`first * length + second`).
      const add = (x: number, y: number) => pairs.add(x < y ? x * length + y : y * length + x);
      // NOTE: Rules whose times of the day are known, with them; the others pair with every rule.
      const arcs: [number, number, number][] = [];
      const small: number[] = [];

      for (const [at, rule] of list.entries()) {
        const known =
          !hooks.force && rule instanceof Recurrence && rule.$r
            ? arcsOf(rule, profileOf(rule))
            : null;

        if (known) {
          for (const [start, end] of known) arcs.push([start, end, at]);

          if (sizeOf(rule) <= tiny) small.push(at);
        } else {
          for (let other = 0; other < length; other++) if (other !== at) add(at, other);
        }
      }

      // NOTE: The sweep: along the day by the start of the arcs, an arc meets the ones still open (of
      // other rules, the arcs of a rule are apart).
      let open: [number, number, number][] = [];

      for (const arc of arcs.toSorted((x, y) => x[0] - y[0])) {
        open = open.filter(([, end]) => end > arc[0]);

        for (const [, , at] of open) add(at, arc[2]);

        open.push(arc);
      }

      // NOTE: Two rules of so few occurrences together are generated, not calculated.
      for (const x of small) {
        for (const y of small) {
          if (x < y && sizeOf(list[x]!) + sizeOf(list[y]!) <= tiny) add(x, y);
        }
      }

      const found: yugaType.RecurrencePair<Id>[] = [];

      for (const key of [...pairs].toSorted(ascending)) {
        const [a, b] = [list[mathFloor(key / length)]!, list[key % length]!];
        const result =
          a instanceof Recurrence
            ? a.conflicts(<yugaType.AnyRecurrence>(<unknown>b))
            : conflictOf();

        if (result.conflict || !result.decided) found.push({ a, b, ...result });
      }

      return found;
    };

    /**
     * The result of `conflicts` for an argument that isn't a rule, or an invalid rule: undecided.
     */
    const conflictOf = (): Conflict => ({
      conflict: false,
      decided: false,
      at: null,
      method: "generated",
    });

    // NOTE: `$p` is for the interval addon, which adds to the rules when it is installed second.
    factory.recurrence = Object.assign(
      (
        input: string | yugaType.RecurrenceOptions,
        start?: yugaType.Parsable<Id>,
        strict?: boolean
      ) => new Recurrence(input, start, !!strict),
      { $p: Recurrence.prototype, $x: hooks, conflicts: pairsOf }
    );
    // NOTE: A rule of any factory, the same as `isDuration` and `isInterval`.
    factory.isRecurrence = (value): value is yugaType.Recurrence<Id> => value instanceof RuleBase;
    (<{ interval?: { $w?: (rule: object, factory: yugaType.Factory<Id>) => void } }>(
      (<unknown>factory)
    )).interval?.$w?.(Recurrence.prototype, factory);
  },
  [zoneNames, bounds, format, setters]
);

export { addon as recurrence };
