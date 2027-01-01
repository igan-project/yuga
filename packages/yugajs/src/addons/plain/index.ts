// cspell:ignore Hhmsk гараг
import { defineAddon, type yuga, type Addon } from "yugajs";
import { offsetMinutes, shortUnit, toNumber, wallEpoch } from "../../internal.js";
import { timeOptions } from "../../shared/time-options.js";
import { getPlainInterval } from "../../shared/plain-interval.js";
import { getMonthCode } from "../../shared/plain-month-code.js";
import { getPlainCalendar } from "../../shared/plain-calendar.js";
import type { Disambiguation } from "../disambiguation/index.js";
import type { RelativeTimeOptions } from "../../shared/relative-words.js";
import type { PlainDateMarks, PlainMarks } from "../../shared/plain-marks.js";

// NOTE: Every spelling of a unit shorter than a day. An upper case "M" is the month.
type TimeName = "nanosecond" | "microsecond" | "millisecond" | "second" | "minute" | "hour";
type TimeShort = "ns" | "us" | "ms" | "s" | "m" | "h";
type TimeUnit =
  | TimeShort
  | Uppercase<Exclude<TimeShort, "m">>
  | TimeName
  | `${TimeName}s`
  | Capitalize<TimeName | `${TimeName}s`>
  | Uppercase<TimeName | `${TimeName}s`>;

declare const plainKind: unique symbol;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The units of a `PlainDate`: a day and longer.
     */
    export type PlainDateUnit = Exclude<yuga.Unit, TimeUnit>;

    export interface PlainDateParts {
      year: number;
      /**
       * From 1.
       */
      month: number;
      day: number;
      /**
       * Temporal's id of the calendar the fields are in (`yugajs/addons/chronology`), the factory's
       * chronology by default.
       */
      calendar?: string | undefined;
      // NOTE: A date of yuga, valid or not, and a `Temporal.ZonedDateTime` have these: not parts.
      isValid?: never;
      timeZoneId?: never;
    }

    export interface PlainTimeParts<N extends number = number> {
      hour?: N | undefined;
      minute?: N | undefined;
      second?: N | undefined;
      millisecond?: N | undefined;
      microsecond?: N | undefined;
      nanosecond?: N | undefined;
    }

    export interface PlainDateTimeParts extends PlainDateParts, PlainTimeParts {}

    /**
     * Parts that name the month by its code (`yugajs/addons/chronology`), such as `"M05L"`.
     */
    export interface PlainMonthCodeParts extends Omit<PlainDateParts, "month"> {
      monthCode: string;
      month?: number;
    }

    /**
     * The options of `until` and `since` of a `PlainDate`, `Temporal.PlainDate`'s.
     */
    export type PlainDateDifferenceOptions = Omit<
      DifferenceOptions,
      "largestUnit" | "smallestUnit"
    > & {
      largestUnit?:
        | "year"
        | "years"
        | "month"
        | "months"
        | "week"
        | "weeks"
        | "day"
        | "days"
        | "auto";
      smallestUnit?: "year" | "years" | "month" | "months" | "week" | "weeks" | "day" | "days";
    };

    /**
     * What `plainDate` and `plainDateTime` both have. `Self` is the value, `Base` it with no
     * addons, `Other` what its comparisons take, `Unit` its units.
     */
    export interface PlainValue<
      Self,
      Base,
      Other,
      Unit,
      Ids extends string,
    > extends Checkable<Base> {
      /**
       * In types only: a value of a factory with more addons is assignable to the type of one with
       * fewer, and not the other way.
       */
      readonly $ids?: { [Key in Ids]: true };
      // NOTE: In types only: keeps a plain value from being read as an object of units (`inputs`).
      readonly YEARS?: { readonly [plainKind]: true };

      readonly year: number;
      /**
       * From 1.
       */
      readonly month: number;
      readonly day: number;
      /**
       * 1 is Monday, 7 is Sunday.
       */
      readonly dayOfWeek: number;
      readonly quarter: number;
      readonly daysInMonth: number;
      /**
       * `"iso8601"` without `yugajs/addons/chronology`.
       */
      readonly calendarId: string;

      isValid(): this is Self;

      /**
       * `add` and `subtract` move the value as Temporal does: the end of a month is clamped.
       */
      add<N extends number>(value: yuga.Literal<N>, unit: Unit): Self;
      add(value: number, unit: Unit): OrInvalid<Self, PlainInvalid<Self>>;
      subtract<N extends number>(value: yuga.Literal<N>, unit: Unit): Self;
      subtract(value: number, unit: Unit): OrInvalid<Self, PlainInvalid<Self>>;

      /**
       * Whether both are the same date (and time) in the same calendar.
       */
      equals(other: Other): boolean;

      /**
       * `Temporal.PlainDate#toLocaleString` and `Temporal.PlainDateTime#toLocaleString`, in the
       * value's locale by default. "Invalid Date" when invalid.
       */
      toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;

      /**
       * ISO 8601 without an offset or a zone, with the calendar when it isn't ISO's: `2024-05-10`,
       * `2024-12-31T23:59:00`. "Invalid Date" when invalid.
       */
      toString(): string;
      toJSON(): string;
    }

    // NOTE: The invalid type of a value, by its own `or`.
    export type PlainInvalid<Self> = Self extends { readonly $plain?: "date" }
      ? PlainDate.Invalid
      : PlainDateTime.Invalid;

    export interface PlainCompare<Other, Unit> {
      isBefore(other: Other, unit?: Unit): boolean;
      isAfter(other: Other, unit?: Unit): boolean;
      isSame(other: Other, unit?: Unit): boolean;
      isSameOrBefore(other: Other, unit?: Unit): boolean;
      isSameOrAfter(other: Other, unit?: Unit): boolean;
    }

    export interface PlainDiff<Other, Unit> {
      /**
       * The difference from `other` to this value, as a date's `diff`: in days by default for a
       * `PlainDate`, in milliseconds for a `PlainDateTime`.
       */
      diff(other: Other, unit?: Unit, options?: boolean | DiffOptions): number;
    }

    export interface PlainSet<Self, Unit extends string, Invalid> {
      /**
       * As a date's `set` (`yugajs/addons/setters`).
       */
      set<N extends number>(
        unit: Unit,
        value: yuga.Literal<N>,
        options?: { overflow?: "constrain" | undefined }
      ): Self;
      set(
        unit: Unit,
        value: number,
        options?: { overflow?: "constrain" | "reject" | undefined }
      ): Self | Invalid;
      set<const N extends number = never>(
        values: Partial<Record<Unit, N>> & yuga.WrittenOnly<N>,
        options?: { overflow?: "constrain" | undefined }
      ): Self;
      set(
        values: Partial<Record<Unit, number>>,
        options?: { overflow?: "constrain" | "reject" | undefined }
      ): Self | Invalid;
    }

    export interface PlainDuration<Self, Other, Invalid, Options, Ids extends string> {
      /**
       * A duration or an object of units (`yugajs/addons/duration`). A `PlainDate` takes the whole
       * days of the time in it, as Temporal.
       */
      add(duration: Duration<Ids> | Temporal.Duration): Self;
      add<const N extends number = never>(duration: DurationObject<N> & yuga.WrittenOnly<N>): Self;
      add(duration: DurationObject): Self | Invalid;
      subtract(duration: Duration<Ids> | Temporal.Duration): Self;
      subtract<const N extends number = never>(
        duration: DurationObject<N> & yuga.WrittenOnly<N>
      ): Self;
      subtract(duration: DurationObject): Self | Invalid;

      /**
       * The time from this value to another, as `Temporal.PlainDate#until` and
       * `Temporal.PlainDateTime#until`: days and smaller by default.
       */
      until(other: Self | Temporal.PlainDate): Duration<Ids>;
      until(other: Other, options?: Options): Duration.Unchecked<Ids>;
      since(other: Self | Temporal.PlainDate): Duration<Ids>;
      since(other: Other, options?: Options): Duration.Unchecked<Ids>;
    }

    /**
     * The business days of a plain value (`yugajs/addons/business-days`), as a date's. A holiday
     * may be a plain date. A function of `holidays` is given a date in UTC with the value's
     * fields.
     */
    export interface PlainBusinessDays<Self, Other, Unit, Invalid> {
      isBusinessDay(): boolean;
      isHoliday(): boolean;
      /**
       * As a date's `businessAdd`, a date and time keeps its time.
       */
      businessAdd<N extends number>(n: yuga.Literal<N>, unit?: Unit): Self;
      businessAdd(n: number, unit?: Unit): OrInvalid<Self, Invalid>;
      businessSubtract<N extends number>(n: yuga.Literal<N>, unit?: Unit): Self;
      businessSubtract(n: number, unit?: Unit): OrInvalid<Self, Invalid>;
      nextBusinessDay(): Self;
      previousBusinessDay(): Self;
      /**
       * As a date's `businessDiff`, from `other` to this value.
       */
      businessDiff(other: Other, float?: boolean): number;
      readonly businessDaysIntoMonth: number;
      monthBusinessDays(): Self[];
      monthBusinessWeeks(): Self[][];
    }

    /**
     * The calendar of a plain value (`yugajs/addons/chronology`).
     */
    export interface PlainCalendar<Self> {
      readonly monthCode: string;
      /**
       * The same date in another calendar, Temporal's `withCalendar`. As a date's, an unknown one
       * is ignored.
       */
      chronology(id: yuga.Chronology): Self;
    }

    /**
     * What a `PlainDate` compares with: another one, or input that is read as one.
     */
    export type PlainDateInput<Ids extends string = never> =
      | PlainDate
      | PlainDate<Ids>
      | string
      | PlainDateParts
      | Temporal.PlainDate;

    export type PlainDateTimeInput<Ids extends string = never> =
      | PlainDateTime
      | PlainDateTime<Ids>
      | string
      | PlainDateTimeParts
      | Temporal.PlainDateTime;

    export interface PlainDateMembers<Ids extends string = never> extends PlainValue<
      PlainDate<Ids>,
      yuga.PlainDate,
      PlainDateInput<Ids>,
      PlainDateUnit,
      Ids
    > {
      readonly $plain?: "date";

      /**
       * The same date at a time, midnight by default.
       */
      toPlainDateTime<const N extends number = never>(
        time?: PlainTimeParts<N> & yuga.WrittenOnly<N>
      ): PlainDateTime<Ids>;
      toPlainDateTime(time?: PlainTimeParts): PlainDateTime.Unchecked<Ids>;

      /**
       * The start of the date in a time zone, as `yuga.tz("2024-05-10", zone)`.
       */
      in<Zone extends string>(
        zone: Zone
      ): string extends Zone ? Yuga.Unchecked<Ids> : yuga.Yuga<Ids>;

      toTemporal(): Temporal.PlainDate;
    }

    /**
     * `in` of a factory with `yugajs/addons/disambiguation`, for a time the zone skips or has
     * twice, as `yuga(text, { zone, disambiguation })`. With `"reject"` the result is one to
     * check.
     */
    export interface PlainDisambiguation<Ids extends string> {
      in<Zone extends string>(
        zone: Zone,
        options: { disambiguation?: Exclude<Disambiguation, "reject"> | undefined }
      ): string extends Zone ? Yuga.Unchecked<Ids> : yuga.Yuga<Ids>;
      in(
        zone: string,
        options: { disambiguation?: Disambiguation | undefined }
      ): Yuga.Unchecked<Ids>;
    }

    /**
     * `format` of a plain value (`yugajs/addons/format`).
     */
    export interface PlainFormat {
      /**
       * As a date's `format`, with the same text for the same clock. A token the value has no
       * answer for is written as it is: the offset, zone and timestamp (`Z ZZ z zzz X x`), and for
       * a `PlainDate` the time (`H h k m s S A a LT LTS`). A `PlainDate`'s `LLL` and `LLLL` are its
       * date only. Without a template it is `toString`'s ISO 8601 without the fraction of a second,
       * as a date's `format()` drops it, and in the ISO calendar, or `yuga.$.format` when changed.
       */
      format(template?: string): string;
    }

    /**
     * Relative time of plain values (`yugajs/addons/relative-time`).
     */
    export interface PlainRelativeTime<Other> {
      /**
       * As a date's `from`, with the installed `thresholds` and `rounding`. A `PlainDate` counts in
       * days and longer, the thresholds of hours and shorter don't apply: "today", "tomorrow", "in
       * 3 days". With `withoutSuffix` the same day is "0 days", with `numeric: "always"` "in 0
       * days", and with `numeric: "never"` "today". A locale with its own `relativeTime` strings
       * uses them for every other distance.
       */
      from(other: Other, withoutSuffix?: boolean | RelativeTimeOptions): string;
      to(other: Other, withoutSuffix?: boolean | RelativeTimeOptions): string;
      /**
       * `from` and `to` of today in the system's time zone, a `PlainDateTime` of the clock now.
       */
      fromNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
      toNow(withoutSuffix?: boolean | RelativeTimeOptions): string;
    }

    /**
     * The other methods and numbers of plain values, as a date's. Each is there with the addon that
     * gives it to a date: `PlainMoreKeys` says which.
     */
    export interface PlainMore<Self, Other, Unit extends string, Ids extends string, Fields, List> {
      readonly dayOfYear: number;
      isLeapYear(): boolean;
      readonly weekOfYear: number;
      readonly yearOfWeek: number;
      readonly weeksInYear: number;
      readonly localeWeek: number;
      readonly localeWeekYear: number;
      readonly localeDayOfWeek: number;

      /**
       * `startOf` and `endOf` (`yugajs/addons/bounds`), weeks by the value's locale. A `PlainDate`
       * ends on its last day, a `PlainDateTime` at its last nanosecond.
       */
      startOf(unit: Unit | "isoWeek"): Self;
      endOf(unit: Unit | "isoWeek"): Self;

      /**
       * `yugajs/addons/is-between`.
       */
      isBetween(
        a: Other,
        b: Other,
        unit?: Unit | "isoWeek",
        inclusivity?: "()" | "[]" | "[)" | "(]"
      ): boolean;

      /**
       * `yugajs/addons/precise-diff`.
       */
      preciseDiff(other: Other, object: true): PreciseDiffObject;
      preciseDiff(other: Other, options?: PreciseDiffOptions): Duration.Unchecked<Ids>;

      /**
       * The same value in another language (`yugajs/addons/locales`).
       */
      locale(preset: string): Self;

      /**
       * Whether it is on today's date in the system's time zone (`yugajs/addons/is-today`).
       */
      isToday(): boolean;
      isTomorrow(): boolean;
      isYesterday(): boolean;

      /**
       * `yugajs/addons/round`, as `Temporal.PlainDateTime#round`. A `PlainDate` has none.
       */
      round(unit: yuga.Unit | "isoWeek"): Self;
      round(
        increment: number,
        unit: yuga.Unit | "isoWeek",
        direction?: "round" | "ceil" | "floor"
      ): OrInvalid<Self, PlainInvalid<Self>>;

      floor(unit: yuga.Unit | "isoWeek"): Self;
      floor(increment: number, unit: yuga.Unit | "isoWeek"): OrInvalid<Self, PlainInvalid<Self>>;

      ceil(unit: yuga.Unit | "isoWeek"): Self;
      ceil(increment: number, unit: yuga.Unit | "isoWeek"): OrInvalid<Self, PlainInvalid<Self>>;

      /**
       * The value in calendar words relative to another plain value, today in the system's time
       * zone by default. A date has no time: "Today", "Last Monday".
       */
      calendar(reference?: Other, formats?: PlainCalendarFormats<Self>): string;

      /**
       * `year`, `month` and `day`, and the time for a `PlainDateTime` (`yugajs/addons/to-object`).
       */
      toObject(): Fields;

      /**
       * `yugajs/addons/to-array`.
       */
      toArray(): List;
    }

    /**
     * The members of `PlainMore` each addon gives.
     */
    export interface PlainMoreKeys {
      dayOfYear: "dayOfYear";
      isLeapYear: "isLeapYear";
      periods: "weekOfYear";
      weeks:
        | "weekOfYear"
        | "yearOfWeek"
        | "weeksInYear"
        | "localeWeek"
        | "localeWeekYear"
        | "localeDayOfWeek";
      bounds: "startOf" | "endOf";
      isBetween: "isBetween";
      preciseDiff: "preciseDiff";
      locales: "locale";
      isToday: "isToday" | "isTomorrow" | "isYesterday";
      round: "round" | "floor" | "ceil";
      calendar: "calendar";
      toObject: "toObject";
      toArray: "toArray";
    }

    /**
     * The formats of a plain value's `calendar()`, see `yugajs/addons/calendar`. A function gets
     * today and has the value as `this`. A date prints the time tokens of a format as they are.
     */
    export type PlainCalendarFormats<Self> = Partial<
      Record<
        "lastDay" | "sameDay" | "nextDay" | "nextWeek" | "lastWeek" | "sameElse",
        string | ((this: Self, today: Self) => string) | undefined
      >
    >;

    export type PlainDateObject = { year: number; month: number; day: number };
    export type PlainDateTimeObject = PlainDateObject & {
      hour: number;
      minute: number;
      second: number;
      millisecond: number;
      microsecond: number;
      nanosecond: number;
    };

    /**
     * A date without a time or a zone (`yugajs/addons/plain`).
     */
    export type PlainDate<Ids extends string = never> = PlainDateMembers<Ids> &
      Kinds<Ids, "PlainDate"> &
      ("bounds" extends Ids ? PlainCompare<PlainDateInput<Ids>, PlainDateUnit> : object) &
      ("diff" extends Ids ? PlainDiff<PlainDateInput<Ids>, PlainDateUnit> : object) &
      ("disambiguation" extends Ids ? PlainDisambiguation<Ids> : object) &
      ("format" extends Ids ? PlainFormat : object) &
      ("relativeTime" extends Ids ? PlainRelativeTime<PlainDateInput<Ids>> : object) &
      Pick<
        PlainMore<
          PlainDate<Ids>,
          PlainDateInput<Ids>,
          PlainDateUnit,
          Ids,
          PlainDateObject,
          [number, number, number]
        >,
        Exclude<PlainMoreKeys[keyof PlainMoreKeys & Ids], "round" | "floor" | "ceil">
      > &
      ("setters" extends Ids
        ? PlainSet<PlainDate<Ids>, PlainDateUnit, PlainDate.Invalid>
        : object) &
      ("duration" extends Ids
        ? PlainDuration<
            PlainDate<Ids>,
            PlainDateInput<Ids>,
            PlainDate.Invalid,
            PlainDateDifferenceOptions,
            Ids
          >
        : object) &
      ("businessDays" extends Ids
        ? PlainBusinessDays<PlainDate<Ids>, PlainDateInput<Ids>, PlainDateUnit, PlainDate.Invalid>
        : object) &
      ("chronology" extends Ids ? PlainCalendar<PlainDate<Ids>> : object);

    export namespace PlainDate {
      export type Reason = "unreadable" | "out-of-range" | "unknown-calendar";
      export interface Invalid extends InvalidValue<PlainDate, Reason> {}
      export type Unchecked<Ids extends string = never> = OrInvalid<yuga.PlainDate<Ids>, Invalid>;
    }

    export interface PlainDateTimeMembers<Ids extends string = never> extends PlainValue<
      PlainDateTime<Ids>,
      yuga.PlainDateTime,
      PlainDateTimeInput<Ids>,
      yuga.Unit,
      Ids
    > {
      readonly $plain?: "date-time";
      readonly hour: number;
      readonly minute: number;
      readonly second: number;
      readonly millisecond: number;
      readonly microsecond: number;
      readonly nanosecond: number;

      toPlainDate(): PlainDate<Ids>;

      /**
       * The moment of this date and time in a time zone, as `yuga.tz(text, zone)`: a time the zone
       * skips moves forward, one it has twice is the earlier.
       */
      in<Zone extends string>(
        zone: Zone
      ): string extends Zone ? Yuga.Unchecked<Ids> : yuga.Yuga<Ids>;

      toTemporal(): Temporal.PlainDateTime;
    }

    /**
     * A date and time without a zone, the same clock everywhere (`yugajs/addons/plain`). `<` and
     * `>` compare to the microsecond (from about 1690 to 2250, further out close clocks are equal),
     * for exact nanoseconds use `isBefore` and `isAfter` (`yugajs/addons/bounds`), ordinary dates
     * compare whole milliseconds.
     */
    export type PlainDateTime<Ids extends string = never> = PlainDateTimeMembers<Ids> &
      Kinds<Ids, "PlainDateTime"> &
      ("bounds" extends Ids ? PlainCompare<PlainDateTimeInput<Ids>, yuga.Unit> : object) &
      ("diff" extends Ids ? PlainDiff<PlainDateTimeInput<Ids>, yuga.Unit> : object) &
      ("disambiguation" extends Ids ? PlainDisambiguation<Ids> : object) &
      ("format" extends Ids ? PlainFormat : object) &
      ("relativeTime" extends Ids ? PlainRelativeTime<PlainDateTimeInput<Ids>> : object) &
      Pick<
        PlainMore<
          PlainDateTime<Ids>,
          PlainDateTimeInput<Ids>,
          yuga.Unit,
          Ids,
          PlainDateTimeObject,
          [number, number, number, number, number, number, number]
        >,
        PlainMoreKeys[keyof PlainMoreKeys & Ids]
      > &
      ("setters" extends Ids
        ? PlainSet<PlainDateTime<Ids>, yuga.Unit, PlainDateTime.Invalid>
        : object) &
      ("duration" extends Ids
        ? PlainDuration<
            PlainDateTime<Ids>,
            PlainDateTimeInput<Ids>,
            PlainDateTime.Invalid,
            DifferenceOptions,
            Ids
          >
        : object) &
      ("businessDays" extends Ids
        ? PlainBusinessDays<
            PlainDateTime<Ids>,
            PlainDateTimeInput<Ids>,
            yuga.Unit,
            PlainDateTime.Invalid
          >
        : object) &
      ("chronology" extends Ids ? PlainCalendar<PlainDateTime<Ids>> : object);

    export namespace PlainDateTime {
      export type Reason = "unreadable" | "out-of-range" | "unknown-calendar";
      export interface Invalid extends InvalidValue<PlainDateTime, Reason> {}
      export type Unchecked<Ids extends string = never> = OrInvalid<
        yuga.PlainDateTime<Ids>,
        Invalid
      >;
    }

    /**
     * `yuga.min` and `yuga.max` of plain values of one kind (`yugajs/addons/min-max`): the earliest
     * or latest of them, or the first that is invalid, `null` of none.
     */
    export interface PlainMinMax<Ids extends string> {
      min(...values: PlainDate<Ids>[]): PlainDate<Ids> | null;
      min(...values: PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      min(...values: PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      min(...values: PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
      min(values: readonly PlainDate<Ids>[]): PlainDate<Ids> | null;
      min(values: readonly PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      min(values: readonly PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      min(values: readonly PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
      max(...values: PlainDate<Ids>[]): PlainDate<Ids> | null;
      max(...values: PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      max(...values: PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      max(...values: PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
      max(values: readonly PlainDate<Ids>[]): PlainDate<Ids> | null;
      max(values: readonly PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      max(values: readonly PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      max(values: readonly PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
      median(...values: PlainDate<Ids>[]): PlainDate<Ids> | null;
      median(...values: PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      median(...values: PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      median(...values: PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
      median(values: readonly PlainDate<Ids>[]): PlainDate<Ids> | null;
      median(values: readonly PlainDateTime<Ids>[]): PlainDateTime<Ids> | null;
      median(values: readonly PlainDate.Unchecked<Ids>[]): PlainDate.Unchecked<Ids> | null;
      median(values: readonly PlainDateTime.Unchecked<Ids>[]): PlainDateTime.Unchecked<Ids> | null;
    }

    export interface PlainPreciseDiff<Ids extends string> {
      preciseDiff(
        a: PlainDate<Ids> | PlainDate.Unchecked<Ids>,
        b: PlainDateInput<Ids> | PlainDate.Unchecked<Ids>
      ): string;
      preciseDiff(
        a: PlainDateTime<Ids> | PlainDateTime.Unchecked<Ids>,
        b: PlainDateTimeInput<Ids> | PlainDateTime.Unchecked<Ids>
      ): string;
    }

    /**
     * `plainDate` and `plainDateTime` reading text with a format, as `yuga(text, format)` does
     * (`yugajs/addons/custom-parse-format`): the clock the text shows, whatever the system's time
     * zone. An offset in the text is ignored, a `Z` or a timestamp gives an invalid value.
     */
    export interface PlainFormats<Ids extends string> {
      plainDate(
        text: string,
        format: string | readonly string[],
        locale?: string,
        strict?: boolean
      ): PlainDate.Unchecked<Ids>;
      plainDate(
        text: string,
        format: string | readonly string[],
        strict: boolean
      ): PlainDate.Unchecked<Ids>;
      plainDateTime(
        text: string,
        format: string | readonly string[],
        locale?: string,
        strict?: boolean
      ): PlainDateTime.Unchecked<Ids>;
      plainDateTime(
        text: string,
        format: string | readonly string[],
        strict: boolean
      ): PlainDateTime.Unchecked<Ids>;
    }

    export interface AddonKinds<Ids extends string> {
      plain: {
        Factory: {
          /**
           * A date without a time or a zone, such as a birthday or a holiday.
           *
           * Reads text (an offset or a zone in it is ignored, as `Temporal.PlainDate.from` does,
           * and text with a `Z` names a moment, so it is invalid), parts (months from 1, a month or
           * day past the end is the last one), a date of yuga (its date in its own time zone), a
           * `Temporal` value and another plain value. Invalid input gives an invalid value.
           *
           * @example
           *   yuga.plainDate("2024-05-10").or(null)?.add(1, "month").toString(); // "2024-06-10"
           */
          plainDate(
            value:
              | yuga.Yuga<Ids>
              | yuga.Yuga
              | PlainDate
              | PlainDateTime
              | PlainDate<Ids>
              | PlainDateTime<Ids>
              | Temporal.PlainDate
              | Temporal.PlainDateTime
              | Temporal.ZonedDateTime
          ): PlainDate<Ids>;
          plainDate(
            value:
              | string
              | PlainDateParts
              | PlainMonthCodeParts
              | null
              | Yuga.Unchecked<Ids>
              | PlainDate.Unchecked<Ids>
              | PlainDateTime.Unchecked<Ids>
          ): PlainDate.Unchecked<Ids>;
          /**
           * A date and time without a zone, such as "Dec 31, 23:59". Reads the same as `plainDate`,
           * a date is at midnight.
           *
           * @example
           *   yuga.plainDateTime("2024-12-31 23:59").or(null)?.in("Asia/Tokyo").toString();
           *   // "2024-12-31T23:59:00+09:00[Asia/Tokyo]"
           */
          plainDateTime(
            value:
              | yuga.Yuga<Ids>
              | yuga.Yuga
              | PlainDate
              | PlainDateTime
              | PlainDate<Ids>
              | PlainDateTime<Ids>
              | Temporal.PlainDate
              | Temporal.PlainDateTime
              | Temporal.ZonedDateTime
          ): PlainDateTime<Ids>;
          plainDateTime(
            value:
              | string
              | PlainDateTimeParts
              | (PlainMonthCodeParts & PlainTimeParts)
              | null
              | Yuga.Unchecked<Ids>
              | PlainDate.Unchecked<Ids>
              | PlainDateTime.Unchecked<Ids>
          ): PlainDateTime.Unchecked<Ids>;
        } & ("minMax" extends Ids ? PlainMinMax<Ids> : object) &
          ("preciseDiff" extends Ids ? PlainPreciseDiff<Ids> : object) &
          ("customParseFormat" extends Ids ? PlainFormats<Ids> : object);
      };
    }
  }
}

// NOTE: The units of a date and, for a fraction of one, its days (Luxon's lengths, as core's).
const dateUnits: Record<string, number> = { y: 365, q: 90, M: 30, w: 7, d: 1 };

// NOTE: What a value forwards to its instance, by the addon that adds it.
const getters = [
  "businessDaysIntoMonth",
  "year",
  "month",
  "day",
  "dayOfWeek",
  "quarter",
  "daysInMonth",
  "calendarId",
  "monthCode",
  "dayOfYear",
  "weekOfYear",
  "yearOfWeek",
  "weeksInYear",
  "localeWeek",
  "localeWeekYear",
  "localeDayOfWeek",
];
const timeGetters = ["hour", "minute", "second", "millisecond", "microsecond", "nanosecond"];
// NOTE: A unit a date has none of, an unknown one too. None is the default.
const isTimeUnit = (unit: yuga.Unit | undefined): boolean =>
  unit != null && dateUnits[shortUnit(unit) ?? ""] === undefined;

const comparisons = ["isBefore", "isAfter", "isSame", "isSameOrBefore", "isSameOrAfter"];

type Setting = Intl.DateTimeFormatOptions[keyof Intl.DateTimeFormatOptions];

// NOTE: The options that pick the fields of `toLocaleString`, and those a date has none of.
const fieldOptions = [
  "weekday",
  "year",
  "month",
  "day",
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "dateStyle",
  "timeStyle",
];

type Kind = "date" | "date-time";

// NOTE: An instance with the methods of the addons a plain value forwards to, when installed.
type Dated = yuga.Yuga<"bounds" | "diff" | "duration" | "setters">;

interface Plain {
  readonly $plain: Kind;
  readonly $u: Dated;
}

// NOTE: What the business days give: a count, a flag, a value or a list of them.
type Answer = object | number | boolean;

// NOTE: What is read: what `yuga()` reads, plain values, parts and `Temporal`'s plain types.
type Source =
  | yuga.Parsable
  | Plain
  | yuga.PlainDateTimeParts
  | Temporal.PlainDate
  | Temporal.PlainDateTime;

type Parts = Partial<Record<string, number>>;

const isPlain = (value: Source): value is Plain =>
  (<Partial<Plain> | null | undefined>value)?.$plain !== undefined;

const tagOf = (value: Source): string | undefined =>
  (<{ [Symbol.toStringTag]?: string } | null | undefined>value)?.[Symbol.toStringTag];

// NOTE: Calls a method of an instance with arguments as they were given, typed for no overload.
const call = <Result>(on: object, name: string, ...args: (Source | object | string | number)[]) =>
  <Result>Reflect.apply((<Record<string, () => Result>>on)[name]!, on, args);

// NOTE: The tokens a plain value has no answer to: the offset, zone and timestamp, and the time of
// a date. The first group is what is left as it is: bracketed text, and `LL` to `LLLL`, not `LT`.
const noZone = /(\[[^\]]{1,256}]|L{2,4})|\[|ZZ?|z|X|x/g;
const noTime = /(\[[^\]]{1,256}]|L{2,4})|\[|ZZ?|z|X|x|HH?|hh?|kk?|mm?|ss?|S+|A|a|LTS?/g;

// NOTE: Each is bracketed, so is a "[" on its own, which would take the next one's "]".
const writer =
  (tokens: RegExp) =>
  (template: string): string =>
    template.replace(tokens, (token: string, kept?: string) => kept ?? `[${token}]`);

// NOTE: The units of a step shorter than a day, by their short names: how many are in a day.
const perDay: Record<string, number> = { h: 24, m: 1440, s: 86400, ms: 864e5, us: 864e8 };

// NOTE: The time tokens, bracketed text is taken out first.
const REGEX_TIME = /LTS?|[Hhmsk]/;

const dateMarks: PlainDateMarks = {
  // NOTE: The localized formats with a time are the date: `LLL` is `LL`, `LLLL` is the date part of
  // the locale's, its `LL` and weekday, or `Intl`'s full date when it can't be taken out (no `LL` in
  // it, or a time between them).
  template(templateFor, locale, token) {
    if (!/^(lll|LLL)/.test(token)) return templateFor(locale, token);
    if (token.length === 3) return templateFor(locale, token.slice(1));

    const full = templateFor(locale, token);
    const date = templateFor(locale, token.slice(2));
    const fallback = templateFor(locale, token === "LLLL" ? "FULL" : "full");
    const at = full.indexOf(date);
    // NOTE: Bracketed text blanked, so the positions stay.
    const bare = full.replace(/\[[^\]]*]/g, (text) => " ".repeat(text.length));
    const weekday = bare.indexOf("ddd");
    // NOTE: Many locales have the weekday after the date.
    let end = Math.max(
      at + date.length,
      ...Array.from(bare.matchAll(/ddd+/g), (m) => m.index + m[0].length)
    );
    // NOTE: A word of the weekday after it (Mongolian's "гараг"), as `Intl`'s full date has it.
    const after = fallback.split(/ddd+/)[1];

    if (after && full.startsWith(after, end)) end += after.length;

    // NOTE: A time before the date is left out, with what separates them.
    const start = REGEX_TIME.test(bare.slice(0, at)) ? Math.min(at, weekday < 0 ? at : weekday) : 0;

    return at < 0 || REGEX_TIME.test(bare.slice(start, end)) ? fallback : full.slice(start, end);
  },
  // NOTE: The days next to each other have names.
  words(days, locale, withoutSuffix, numeric, [unitWords, rtfOf, intlNameOf, intlTag, dayWord]) {
    if (!(Math.abs(days) <= 1)) return undefined;

    const of = <yuga.Locale & { relativeTime?: object; relativeWords?: yuga.RelativeWords }>locale;

    // NOTE: An explicit `numeric` wins over the words, on the same day "auto" asks for them, and
    // "never" has no other. A locale with its own `relativeTime` strings has no such words, its
    // strings are used.
    if (
      !withoutSuffix &&
      ((!days && numeric === "never") ||
        (!of.relativeTime && (!numeric || (!days && numeric === "auto"))))
    ) {
      const name = intlNameOf(intlTag(of));

      return (
        of.relativeWords?.day?.named?.[<"0">`${days}`] ??
        dayWord(rtfOf(name, true).format(days, "day"), name, days < 0)
      );
    }

    // NOTE: The same day is a count of 0 days ("in 0 days", as `Intl` writes it), never "a day".
    // Without a suffix "never" would leave only "days".
    return days
      ? undefined
      : unitWords("dd", 0, true, locale, withoutSuffix, numeric === "never" ? undefined : numeric);
  },
  // NOTE: A date counts in days and longer: the thresholds of hours and shorter are dropped, and a
  // day or longer one measured in them (`"d"`'s 35 hours) is measured in days.
  steps(thresholds) {
    let unit: yuga.Unit | undefined;

    return thresholds.flatMap((step) => {
      unit = step.d ?? unit;

      // NOTE: The labels of seconds, minutes and hours, an upper case "M" is the month.
      if (/^[smh]/.test(step.l)) return [];

      const per = unit && perDay[shortUnit(unit) ?? ""];

      return per ? [{ l: step.l, r: step.r && step.r / per, d: "day" }] : [step];
    });
  },
};

/**
 * - `yugajs/addons/plain`.
 */
export const plain: Addon<undefined, "plain"> = defineAddon<undefined, "plain">(
  (_, Class, factory) => {
    const { $ } = factory;
    // NOTE: `duration` is there with its addon, and `utc`, `tz` and `isYuga` are core's.
    const dates = <yuga.Factory<"duration">>(<object>factory);

    // NOTE: A plain value is kept as an instance in UTC, which has no offsets or transitions: its
    // wall clock is the value's, so fields, calendars and arithmetic are a date's.
    const at = (epoch: number, of: yuga.Yuga, nanoseconds: number = of.$n): yuga.Yuga =>
      Class.create(epoch, "UTC", of.$l, of.$k, nanoseconds);

    // NOTE: `-1` is unreadable, `-3` an unknown calendar, `0` out of range (see `Yuga#reason`).
    const invalid = (reason: number): yuga.Yuga =>
      Class.create(NaN, "UTC", undefined, undefined, reason);

    /**
     * An instance in the calendar of an id, invalid for one this factory doesn't read.
     */
    const inCalendar = (instance: yuga.Yuga, id: string): yuga.Yuga => {
      // NOTE: As an instance given a calendar. An unknown one is ignored, so two instances of
      // different calendars stay different. Without the chronology addon there is only ISO's.
      const [first, second] = ["iso8601", "gregory"].map((own) => {
        const of = <yuga.Yuga & { chronology?(id: string): yuga.Yuga }>(
          Class.create(instance.$e, "UTC", instance.$l, own, instance.$n)
        );

        return /^iso8601$/i.test(id) ? "iso8601" : (of.chronology?.(id).$k ?? own);
      });

      return first === second
        ? Class.create(instance.$e, "UTC", instance.$l, first, instance.$n)
        : invalid(-3);
    };

    // NOTE: As `yuga.utc(text, format, locale, strict)`, so the system's time zone has no say.
    // `$wall` tells the format's reader that it reads a plain value.
    const readFormat = (...args: Parameters<yuga.Factory["utc"]>): yuga.Yuga => {
      const utils = <{ $wall?: number | undefined }>(<object>$);

      utils.$wall = now();

      try {
        return <yuga.Yuga>factory.utc(...args);
      } finally {
        utils.$wall = undefined;
      }
    };

    const readText = (text: string): yuga.Yuga => {
      const calendar = /\[!?u-ca=([^\]]*)\]/i.exec(text)?.[1];
      // NOTE: A zone annotation is ignored.
      const bare = text.replace(/(\[[^\]]*\])+$/, "");

      $.offset = undefined;

      let instance = <yuga.Yuga>factory.utc(bare);
      const offset = <string | undefined>$.offset;

      // NOTE: Temporal's first and last day: core's range is `Date`'s, which starts and ends at a
      // midnight inside them.
      if (!instance.$v && /^(\+275760-?09-?13|-271821-?04-?19)(?!\d)/.test(bare)) return invalid(0);

      if (instance.$v) {
        // NOTE: A `Z`, or the name of a zone, is a moment and no wall clock.
        if (offset === "Z" || /\d\s*z$|\b(gmt|utc|[ecmp][sd]t)\b/i.test(bare)) {
          return invalid(-1);
        }

        // NOTE: An offset is ignored: the clock as written. Without one (`""`), `Date` read it in
        // the system's time zone.
        if (offset) instance = instance.add(<0>offsetMinutes(offset), "minute");
        else if (offset === "") instance = instance.local().utc(true);
      }

      return calendar === undefined || !instance.$v ? instance : inCalendar(instance, calendar);
    };

    // NOTE: The last date of a unit without its end, which has the day after it before it:
    // from the same unit a week before, or from the length of the unit's last month.
    const lastDateOf = (u: yuga.Yuga, unit: yuga.Unit | "isoWeek"): yuga.Yuga | undefined => {
      const short = unit === "isoWeek" ? "w" : shortUnit(unit);

      if (short === "w" || short === "d") {
        const before = call<yuga.Yuga>(call<yuga.Yuga>(u, "subtract", 7, "d"), "endOf", unit);

        return call<yuga.Yuga>(call<yuga.Yuga>(before, "startOf", "d"), "add", 7, "d");
      }

      if (short !== "y" && short !== "q" && short !== "M") return;

      let months = 0;

      if (short === "q" && u.quarter < 4) months = 3 * u.quarter - u.month;
      // NOTE: A year has as many months as the one before. Only a calendar whose years differ
      // (a lunisolar one) could be wrong, its years don't end on the last date.
      else if (short !== "M") {
        const before = call<yuga.Yuga>(u, "subtract", 1, "y");

        months = call<yuga.Yuga>(before, "endOf", "y").month - u.month;
      }

      const month = call<yuga.Yuga>(u, "add", months, "M");

      return call<yuga.Yuga>(month, "add", month.daysInMonth - month.day, "d");
    };

    const readParts = (parts: yuga.PlainDateTimeParts, time: object = parts): yuga.Yuga => {
      const { year, day, calendar, monthCode } = <{ monthCode?: string } & yuga.PlainDateParts>(
        parts
      );
      let { month } = <Partial<yuga.PlainDateParts>>parts;

      // NOTE: In the factory's chronology, without a calendar in the parts.
      let base: yuga.Yuga = Class.create(0, "UTC");

      if (calendar !== undefined && calendar !== base.$k) base = inCalendar(base, calendar);
      if (!base.$v) return base;

      // NOTE: The chronology addon's reading of a `monthCode`, as `yuga()` reads parts: from the
      // year's first month, a leap month the year lacks is constrained as `Temporal` does.
      const byCode = monthCode !== undefined && "monthCode" in base ? getMonthCode() : undefined;

      if (byCode && year !== undefined) {
        // NOTE: The first year of the range starts before it, the months are walked back from its
        // last day to the first one in the range.
        const inYear = Math.trunc(toNumber(year));
        const dayOf = (fields: number[]): yuga.Yuga =>
          at(wallEpoch(base, [fields[0]!, fields[1]!, fields[2]!, 0, 0, 0, 0], "UTC"), base, 0);
        let first = dayOf([inYear, 0, 1]);

        if (!first.$v) {
          // NOTE: By the last day of each month before, which is in the range if any day of it is.
          let before = dayOf([inYear + 1, 0, 0]);

          while (before.$v && (!first.$v || before.year === first.year)) {
            first = before;
            before = call<yuga.Yuga>(first, "subtract", first.day, "d");
          }
        }

        if (!first.$v) return first;

        const found = byCode(first, <never>monthCode, { month }, false);

        if (!found) return invalid(0);

        month = found.month;
      }

      if (year === undefined || month === undefined || day === undefined) return invalid(-1);

      const fields = [
        year,
        month,
        day,
        ...timeGetters.map((name) => (<Record<string, number>>time)[name] ?? 0),
      ].map((value) => Math.trunc(toNumber(value)));
      const y = fields[0]!;
      const M = fields[1]!;
      const D = fields[2]!;
      // NOTE: Temporal's `"constrain"`: past the end is the last, before the first day or month is
      // invalid.
      const [h, m, s, ms, us, ns] = <[number, number, number, number, number, number]>(
        fields.slice(3).map((value, i) => Math.min(Math.max(value, 0), [23, 59, 59][i] ?? 999))
      );

      if (!(M >= 1 && D >= 1) || !fields.every(Number.isFinite)) return invalid(0);

      const on = (inYear: number, index: number, date: number, nanoseconds = 0): yuga.Yuga =>
        at(wallEpoch(base, [inYear, index, date, h, m, s, ms], "UTC"), base, nanoseconds);
      // NOTE: The day before the next year, or month, starts is the last one.
      // Past the end of core's range there is none to find (`NaN`), the date is out of it too.
      const last = Math.min(M, on(y + 1, 0, 0).month || M);

      return on(y, last - 1, Math.min(D, on(y, last, 0).day || D), us * 1e3 + ns);
    };

    const read = (
      value: Source,
      template?: string | readonly string[],
      locale?: string,
      strict?: boolean
    ): yuga.Yuga => {
      // NOTE: As `yuga()` reads the date of another factory: without the chronology addon, ISO's.
      if (isPlain(value)) {
        const date = <yuga.Yuga>factory(value.$u);

        return at(date.$e, date);
      }

      // NOTE: A `String` object is read as its string, as `yuga()` reads it.
      if (typeof (<string | null | undefined>value)?.charAt === "function") {
        // NOTE: A number is no format: `Array#map` passes the index.
        return template === undefined || typeof template === "number"
          ? readText(String(value))
          : readFormat(
              ...(<Parameters<yuga.Factory["utc"]>>(
                (<object>[String(value), template, locale, strict])
              ))
            );
      }

      const tag = tagOf(value);

      if (tag === "Temporal.PlainDate" || tag === "Temporal.PlainDateTime") {
        return readText(String(value));
      }

      // NOTE: The wall clock of a date in its own time zone.
      if (factory.isYuga(value) || tag === "Temporal.ZonedDateTime") {
        const date = <yuga.Yuga>factory(<yuga.Parsable>value);

        return at(date.utc(true).$e, date);
      }

      return value && typeof value === "object" && tag === undefined && !("getTime" in value)
        ? readParts(<yuga.PlainDateTimeParts>value)
        : invalid(-1);
    };

    // NOTE: The wall clock now in the system's time zone, the only thing about a plain value that
    // depends on it.
    const now = (): number => Class.create(Date.now(), undefined).local().utc(true).$e;

    const make = (kind: "date" | "date-time") => {
      const isDate = kind === "date";
      const write = writer(isDate ? noTime : noZone);
      const marks = isDate ? dateMarks : undefined;
      const mark = (instance: yuga.Yuga): void => {
        const marked = <PlainMarks>(<object>instance);

        marked.$write = write;
        marked.$date = marks;
      };

      class PlainValue implements Plain {
        declare or: yuga.ValueClass<yuga.PlainDate, yuga.PlainDate.Reason>["or"];
        declare readonly $plain: Kind;
        declare readonly $u: Dated;

        constructor(instance: yuga.Yuga) {
          // NOTE: A date is kept at midnight.
          this.$u = <Dated>(
            (isDate && instance.$v && (instance.$e % 864e5 || instance.$n)
              ? at(Math.floor(instance.$e / 864e5) * 864e5, instance, 0)
              : instance)
          );

          // NOTE: What the format, localizedFormat and relativeTime addons read of a plain value.
          mark(this.$u);
        }

        get reason(): yuga.PlainDate.Reason | null {
          return (<{ reason: yuga.PlainDate.Reason | null }>(<object>this.$u)).reason;
        }
        isValid(): boolean {
          return this.$u.$v;
        }
        add(value: number | object, unit?: yuga.Unit): PlainValue {
          return this.$move("add", value, unit);
        }
        subtract(value: number | object, unit?: yuga.Unit): PlainValue {
          return this.$move("subtract", value, unit);
        }
        $move(method: "add" | "subtract", value: number | object, unit?: yuga.Unit): PlainValue {
          const u = this.$u;
          const move = (on: yuga.Yuga, amount: number | object, of?: yuga.Unit): yuga.Yuga =>
            call(on, method, amount, of);

          if (typeof value === "object" && value !== null) {
            const duration = dates.duration?.(<yuga.DurationInput>value);

            if (!duration?.isValid()) return new PlainValue(move(u, NaN));
            if (!isDate) return new PlainValue(move(u, duration));

            // NOTE: As Temporal: the whole days of the time, and of a fraction, rounded toward zero.
            const { $d, $e } = <{ $d: Parts; $e?: Parts }>(<object>duration);
            const {
              y = 0,
              M = 0,
              w = 0,
              d = 0,
              h = 0,
              m = 0,
              s = 0,
              ms = 0,
              us = 0,
              ns = 0,
            } = $e ?? $d;
            const rest =
              (y % 1) * 365 +
              (M % 1) * 30 +
              (w % 1) * 7 +
              (d % 1) +
              (h * 36e5 + m * 6e4 + s * 1e3 + ms + us / 1e3 + ns / 1e6) / 864e5;
            const whole = dates.duration(<yuga.DurationObject>{
              y: Math.trunc(y),
              M: Math.trunc(M),
              w: Math.trunc(w),
              d: Math.trunc(d) + Math.trunc(rest),
            });

            return new PlainValue(move(u, whole));
          }

          if (!isDate) return new PlainValue(move(u, value, unit));

          let short = shortUnit(unit) ?? "";
          let amount = toNumber(value);

          if (dateUnits[short] === undefined) return new PlainValue(move(u, NaN));

          if (short === "q") {
            amount *= 3;
            short = "M";
          }

          const whole = Math.trunc(amount);
          const days = Math.trunc((amount - whole) * dateUnits[short]!);

          return new PlainValue(move(move(u, whole, <yuga.Unit>short), days, "d"));
        }
        set(first: string | object, ...rest: (number | object)[]): PlainValue {
          const units = typeof first === "string" ? [first] : Object.keys(Object(first));
          // NOTE: A date has no time to set.
          const isTime =
            isDate && units.some((unit) => /^(h|m|s|ms|us|ns)$/.test(shortUnit(unit) ?? ""));

          return new PlainValue(
            isTime ? call(this.$u, "add", NaN) : call(this.$u, "set", first, ...rest)
          );
        }
        // NOTE: What it's compared with, as an instance: an ordinary date, or a value of the other
        // kind, is invalid.
        $other(other: Source): yuga.Yuga {
          return (isPlain(other) && other.$plain !== kind) ||
            factory.isYuga(other) ||
            tagOf(other) === (isDate ? "Temporal.PlainDateTime" : "Temporal.PlainDate")
            ? invalid(-1)
            : new PlainValue(read(other)).$u;
        }
        equals(other: Source): boolean {
          const of = this.$other(other);

          return this.$u.$e === of.$e && this.$u.$n === of.$n && this.$u.$k === of.$k;
        }
        diff(other: Source, unit?: yuga.Unit, options?: yuga.DiffOptions): number {
          return isDate && isTimeUnit(unit)
            ? NaN
            : call(this.$u, "diff", this.$other(other), unit ?? (isDate ? "d" : "ms"), options);
        }
        $between(
          name: "until" | "since",
          other: Source,
          options?: yuga.DifferenceOptions
        ): yuga.Duration.Unchecked {
          let { largestUnit, smallestUnit = "" } = options ?? {};

          if (largestUnit === undefined || largestUnit === "auto") {
            largestUnit = /^(year|month|week)/.test(smallestUnit) ? smallestUnit : "day";
          }

          // NOTE: An invalid value's own reason, whatever the other one is.
          const of = this.$u.$v ? this.$other(other) : this.$u;

          return isDate && /(hour|min|sec|milli|micro|nano)/.test(largestUnit + smallestUnit)
            ? dates.duration(NaN)
            : call(this.$u, name, of, { ...options, largestUnit });
        }
        until(other: Source, options?: yuga.DifferenceOptions): yuga.Duration.Unchecked {
          return this.$between("until", other, options);
        }
        since(other: Source, options?: yuga.DifferenceOptions): yuga.Duration.Unchecked {
          return this.$between("since", other, options);
        }
        in(zone: string, options?: { disambiguation?: Disambiguation }): yuga.Yuga {
          const u = this.$u;

          if (!u.$v) return u;

          // NOTE: The wall clock without the `Z`. The option is the disambiguation addon's, read
          // as `yuga(text, { zone, disambiguation })` reads it.
          const text = u.toISOString().slice(0, -1);
          const date = <yuga.Yuga>(
            (options
              ? factory(text, <object>{ disambiguation: options.disambiguation, zone: zone ?? "" })
              : factory.tz(text, zone ?? ""))
          );

          return date.$v ? Class.create(date.$e, date.$z, u.$l, u.$k, date.$n) : date;
        }
        toTemporal(): Temporal.PlainDate | Temporal.PlainDateTime | null {
          const zoned = this.$u.$v ? this.$u.toTemporal() : null;

          return zoned && (isDate ? zoned.toPlainDate() : zoned.toPlainDateTime());
        }
        // NOTE: `Temporal`'s text of the plain value, through the same path as a date's (the
        // locales addon's too): a date in UTC whose `toTemporal` is the plain one.
        toLocaleString(locales?: Intl.LocalesArgument, options?: object): string {
          const u = this.$u;
          const temporal = this.toTemporal();

          if (!temporal) return call(u, "toLocaleString");

          const { calendarId } = temporal;
          let settings = <Record<string, Setting> | undefined>options;
          // NOTE: `Temporal`'s plain types write no zone in a long or full time, its medium one. The
          // `locales` addon formats the stand-in date below with `Intl`, which would name UTC.
          const zoneless = !isDate && /^(long|full)$/.test(<string>settings?.["timeStyle"]);
          // NOTE: Before 1582 Node.js's `Temporal` writes the Julian date.
          const isOld = u.$e < Date.UTC(1582, 9, 16);

          if (zoneless) settings = { ...settings, timeStyle: "medium" };

          if (settings || isOld) {
            try {
              // NOTE: What it refuses (a date's `timeStyle`, or only times) is `toString`'s text.
              temporal.toLocaleString(
                locales,
                calendarId === "iso8601" ? settings : { calendar: calendarId, ...settings }
              );
            } catch {
              return this.toString();
            }

            settings = { ...settings };

            for (const name of ["timeZone", "timeZoneName", ...(isDate ? timeOptions : [])]) {
              delete settings[name];
            }

            // NOTE: Named, a date in a zone would add the zone's name to the defaults.
            if (
              (isOld || ["hour12", "hourCycle", "era"].some((name) => name in settings!)) &&
              !fieldOptions.some((name) => settings![name] !== undefined)
            ) {
              for (const name of ["year", "month", "day", "hour", "minute", "second"]) {
                if (!isDate || !timeOptions.includes(name)) settings[name] = "numeric";
              }
            }
          }

          const on = <Record<string, Function>>Object.create(u);

          on["toString"] = () => this.toString();
          on["toTemporal"] = () => ({
            timeZoneId: "UTC",
            calendarId,
            toLocaleString: (of: Intl.LocalesArgument, as?: Intl.DateTimeFormatOptions) =>
              temporal.toLocaleString(of, as),
          });

          return Reflect.apply(u.toLocaleString, on, [locales, settings]);
        }
        toString(): string {
          return this.$u.toString().replace(isDate ? /T.*\[UTC\]/ : "+00:00[UTC]", "");
        }
        toJSON(): string | null {
          return this.$u.$v ? this.toString() : null;
        }
        toPlainDate(): PlainValue {
          return new PlainDate(at(this.$u.$e, this.$u));
        }
        toPlainDateTime(time?: object): PlainValue {
          const value = new PlainDateTime(at(this.$u.$e, this.$u));

          if (!time || !this.$u.$v) return value;

          const { year, month, day } = value.$u;

          return new PlainDateTime(readParts({ year, month, day, calendar: this.$u.$k }, time));
        }
      }

      // NOTE: One class for each kind, named for it.
      Object.defineProperty(PlainValue, "name", { value: isDate ? "PlainDate" : "PlainDateTime" });

      const prototype = <Record<string | symbol, Kind | Function>>(<object>PlainValue.prototype);

      prototype["$plain"] = kind;
      prototype["or"] = <yuga.ContractOr<PlainValue, yuga.PlainDate, yuga.PlainDate.Reason>>(
        (<object>function (this: PlainValue, fallback: PlainValue | null): PlainValue | null {
          return this.$u.$v ? this : fallback;
        })
      );
      // NOTE: `<` and `>` compare the wall clocks (`valueOf` isn't in the types), text is text. In
      // milliseconds with the rest as a fraction: a double holds microseconds until about 2248, and
      // further out rounds close clocks to equal, never the other way round. Invalid is `NaN`.
      prototype[Symbol.toPrimitive] = function (this: PlainValue, hint: string): number | string {
        return hint === "number" ? this.$u.$e + this.$u.$n / 1e6 : this.toString();
      };

      for (const name of isDate ? getters : [...getters, ...timeGetters]) {
        Object.defineProperty(prototype, name, {
          configurable: true,
          get(this: PlainValue): number | string {
            return (<Record<string, number | string>>(<object>this.$u))[name]!;
          },
        });
      }

      // NOTE: There with the addon that gives the method to a date, installed before or after.
      const methods: Record<string, Function> = {
        format(this: PlainValue, template?: string): string {
          let u: yuga.Yuga = this.$u;

          // NOTE: The default is the ISO 8601 of `toString`, without a fraction as a date's: in the
          // ISO calendar, and no offset.
          if (!template && u.$v) {
            const { format } = <{ format: string }>(<object>factory.$);

            u = Class.create(u.$e, "UTC", u.$l, "iso8601", u.$n);
            mark(u);
            template =
              format === "YYYY-MM-DDTHH:mm:ssZ"
                ? isDate
                  ? "YYYY-MM-DD"
                  : "YYYY-MM-DDTHH:mm:ss"
                : format;
          }

          return call(u, "format", template ?? "");
        },
      };

      // NOTE: No `"from"` as text: the bundle's imports are found by it.
      const relative = (words: (of: yuga.Yuga<"relativeTime">) => Function) =>
        function (this: PlainValue, other: Source, options?: boolean | object): string {
          const u = <yuga.Yuga<"relativeTime">>(<object>this.$u);

          return Reflect.apply(words(u), u, [this.$other(other), options]);
        };

      methods["from"] = relative((of) => of.from);
      methods["to"] = relative((of) => of.to);

      // NOTE: The business days of `businessDays`, its own methods on the instance.
      for (const name of [
        "isBusinessDay",
        "isHoliday",
        "businessAdd",
        "businessSubtract",
        "nextBusinessDay",
        "previousBusinessDay",
        "businessDiff",
        "monthBusinessDays",
        "monthBusinessWeeks",
      ]) {
        methods[name] = function (this: PlainValue, ...args: Source[]): Answer {
          const wrap = (result: Answer): Answer =>
            Array.isArray(result)
              ? result.map(wrap)
              : typeof result === "object"
                ? new (isDate ? PlainDate : PlainDateTime)(<yuga.Yuga>result)
                : result;

          if (name === "businessDiff") args = [this.$other(args[0]), ...args.slice(1)];
          // NOTE: A date has no time to move by.
          else if (isDate && isTimeUnit(<yuga.Unit>args[1])) args = [NaN];

          return wrap(call<Answer>(this.$u, name, ...args));
        };
      }

      // NOTE: A date's methods that answer about it or give another one, as the date gives them.
      for (const name of [
        "startOf",
        "endOf",
        "isBetween",
        "isLeapYear",
        "preciseDiff",
        "locale",
        "toObject",
        "toArray",
        // NOTE: `Temporal`'s dates have no `round`.
        ...(isDate ? [] : ["round", "floor", "ceil"]),
      ]) {
        methods[name] = function (this: PlainValue, ...args: Source[]): Answer {
          const u = this.$u;

          // NOTE: A date has no start of an hour: invalid, as `add` of hours leaves it.
          if (isDate && name.endsWith("Of") && isTimeUnit(<yuga.Unit>args[0])) {
            return this.add(NaN, "day");
          }

          if (name === "preciseDiff") args = [this.$other(args[0]), ...args.slice(1)];

          if (name === "isBetween") {
            if (isDate && isTimeUnit(<yuga.Unit>args[2])) return false;

            args = [this.$other(args[0]), this.$other(args[1]), ...args.slice(2)];
          }

          const result = call<Answer>(u, name, ...args);

          // NOTE: The end is the unit's last millisecond, past the range's last moment for a unit
          // that ends on the last date.
          if (isDate && name === "endOf" && u.$v && !(<yuga.Yuga>result).$v) {
            const last = lastDateOf(u, <yuga.Unit>args[0]);

            if (last?.$v) return new PlainDate(last);
          }

          if (isDate && name === "toArray") return (<number[]>result).slice(0, 3);

          if (isDate && name === "toObject") {
            const { year, month, day } = <yuga.PlainDateParts>result;

            return { year, month, day };
          }

          if (result === u) return this;

          return factory.isYuga(result)
            ? new (isDate ? PlainDate : PlainDateTime)(<yuga.Yuga>result)
            : result;
        };
      }

      for (const [name, offset] of <const>[
        ["isToday", 0],
        ["isTomorrow", 1],
        ["isYesterday", -1],
      ]) {
        methods[name] = function (this: PlainValue): boolean {
          return Math.floor(this.$u.$e / 864e5) - Math.floor(now() / 864e5) === offset;
        };
      }

      for (const [name, other] of <const>[
        ["fromNow", methods["from"]],
        ["toNow", methods["to"]],
      ]) {
        methods[name] = function (this: PlainValue, options?: boolean | object): string {
          const today = new (isDate ? PlainDate : PlainDateTime)(at(now(), this.$u, 0));

          return Reflect.apply(other, this, [today, options]);
        };
      }

      // NOTE: The `calendar` addon's, see `shared/plain-calendar.ts`.
      methods["calendar"] = function (
        this: PlainValue,
        other?: Source,
        formats?: Parameters<NonNullable<ReturnType<typeof getPlainCalendar>>>[4]
      ): string {
        const today = new (isDate ? PlainDate : PlainDateTime)(at(now(), this.$u, 0));
        const reference = other ? this.$other(other) : today.$u;

        return getPlainCalendar()!(factory, this, today, reference, formats);
      };

      // NOTE: As a date's, an unknown calendar is ignored.
      methods["chronology"] = function (this: PlainValue, id: string): PlainValue {
        const u = inCalendar(this.$u, id);

        return u.$v ? new (isDate ? PlainDate : PlainDateTime)(u) : this;
      };

      for (const [name, method] of Object.entries(methods)) {
        Object.defineProperty(prototype, name, {
          configurable: true,
          get(this: PlainValue): Function | undefined {
            return (<Record<string, Function> | undefined>(<object | undefined>this.$u))?.[name]
              ? method
              : undefined;
          },
        });
      }

      for (const name of comparisons) {
        prototype[name] = function (this: PlainValue, other: Source, unit?: yuga.Unit): boolean {
          return !(isDate && isTimeUnit(unit)) && call(this.$u, name, this.$other(other), unit);
        };
      }

      return PlainValue;
    };

    const PlainDate = make("date");
    const PlainDateTime = make("date-time");

    const members = <Record<string, (...args: Parameters<typeof read>) => object>>(<object>factory);

    // NOTE: For `recurrence`: a value of an instance in UTC, taken as it is.
    (<{ $plain: (of: yuga.Yuga, date: boolean) => object }>(<object>factory)).$plain = (of, date) =>
      date ? new PlainDate(of) : new PlainDateTime(of);

    members["plainDate"] = (...args: Parameters<typeof read>) => new PlainDate(read(...args));
    members["plainDateTime"] = (...args: Parameters<typeof read>) =>
      new PlainDateTime(read(...args));

    // NOTE: Plain intervals, when the factory has `interval` too: now, or when `interval` is
    // installed after this (it calls `$pi`). See `shared/plain-interval.ts`.
    const intervals = <{ interval?: object; $pi?: () => void }>(<object>factory);
    const plainIntervals = (): void => getPlainInterval()?.(factory);

    if (intervals.interval) plainIntervals();
    else intervals.$pi = plainIntervals;
  }
);
