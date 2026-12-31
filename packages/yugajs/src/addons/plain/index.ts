// cspell:ignore Hhmsk гараг
import { defineAddon, type yuga, type Addon } from "yugajs";
import { offsetMinutes, shortUnit, toNumber, wallEpoch } from "../../internal.js";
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
     * Relative time between plain values (`yugajs/addons/relative-time`). There is no `fromNow`,
     * "now" depends on a zone: `date.from(yuga.plainDate(yuga.tz("Asia/Tokyo")).toString())`.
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
    }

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
      ("chronology" extends Ids ? { readonly monthCode: string } : object);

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
      ("chronology" extends Ids ? { readonly monthCode: string } : object);

    export namespace PlainDateTime {
      export type Reason = "unreadable" | "out-of-range" | "unknown-calendar";
      export interface Invalid extends InvalidValue<PlainDateTime, Reason> {}
      export type Unchecked<Ids extends string = never> = OrInvalid<
        yuga.PlainDateTime<Ids>,
        Invalid
      >;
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
              | null
              | Yuga.Unchecked<Ids>
              | PlainDate.Unchecked<Ids>
              | PlainDateTime.Unchecked<Ids>
          ): PlainDateTime.Unchecked<Ids>;
        };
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
const timeOptions = [
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "hour12",
  "hourCycle",
];

type Kind = "date" | "date-time";

// NOTE: An instance with the methods of the addons a plain value forwards to, when installed.
type Dated = yuga.Yuga<"bounds" | "diff" | "duration" | "setters">;

interface Plain {
  readonly $plain: Kind;
  readonly $u: Dated;
}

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

    const readParts = (parts: yuga.PlainDateTimeParts, time: object = parts): yuga.Yuga => {
      const { year, month, day, calendar } = parts;

      if (year === undefined || month === undefined || day === undefined) return invalid(-1);

      // NOTE: In the factory's chronology, without a calendar in the parts.
      let base: yuga.Yuga = Class.create(0, "UTC");

      if (calendar !== undefined && calendar !== base.$k) base = inCalendar(base, calendar);
      if (!base.$v) return base;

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

    const read = (value: Source): yuga.Yuga => {
      // NOTE: As `yuga()` reads the date of another factory: without the chronology addon, ISO's.
      if (isPlain(value)) {
        const date = <yuga.Yuga>factory(value.$u);

        return at(date.$e, date);
      }

      // NOTE: A `String` object is read as its string, as `yuga()` reads it.
      if (typeof (<string | null | undefined>value)?.charAt === "function") {
        return readText(String(value));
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

      // NOTE: PROTOTYPE (#619): business days, the addon's own on the UTC instance.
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
        methods[name] = function (this: PlainValue, ...args: Source[]): unknown {
          const wrap = (result: unknown): unknown =>
            Array.isArray(result)
              ? result.map(wrap)
              : typeof result === "object"
                ? new (isDate ? PlainDate : PlainDateTime)(<yuga.Yuga>result)
                : result;

          if (name === "businessDiff") args = [<Source>this.$other(args[0]!), ...args.slice(1)];
          // NOTE: A date has no time to move by.
          else if (isDate && isTimeUnit(<yuga.Unit>args[1])) args = [NaN];

          return wrap(call(this.$u, name, ...args));
        };
      }

      // NOTE: PROTOTYPE (#619): Temporal's `withCalendar`, under the name a date has.
      methods["chronology"] = function (this: PlainValue, id: string): PlainValue {
        return new (isDate ? PlainDate : PlainDateTime)(inCalendar(this.$u, id));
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

    // NOTE: PROTOTYPE (#619): an interval of plain values is an ordinary interval of their UTC
    // instances (`$i`), so the interval addon has the logic. Ends are kept exclusive; text for
    // people (`format`, `formatRange`) names the last day of a date interval.
    type Inner = yuga.Interval<"interval">;
    const intervals = () =>
      <((a: unknown, b: unknown) => Inner) & Record<string, (list: Inner[]) => Inner[]>>(
        (<{ interval: object }>(<object>factory)).interval
      );
    const valueOf = (instance: yuga.Yuga, date: boolean): PlainLike =>
      <PlainLike>(<object>new (date ? PlainDate : PlainDateTime)(instance));
    type PlainLike = Plain & {
      $u: yuga.Yuga;
      $other(other: Source): yuga.Yuga;
      add(duration: object): PlainLike;
      subtract(value: number | object, unit?: yuga.Unit): PlainLike;
      until(other: PlainLike): yuga.Duration;
      format(template?: string): string;
      toString(): string;
      in(zone: string): yuga.Yuga;
    };

    class PlainInterval {
      readonly $i: Inner;
      readonly kind: "date" | "date-time";
      readonly start: PlainLike;
      readonly end: PlainLike;

      constructor(inner: Inner, date: boolean) {
        this.$i = inner;
        this.kind = date ? "date" : "date-time";
        this.start = valueOf(<yuga.Yuga>inner.start, date);
        this.end = valueOf(<yuga.Yuga>inner.end, date);
      }

      $wrap(inner: Inner): PlainInterval {
        return new PlainInterval(inner, this.kind === "date");
      }
      // NOTE: Another interval of the same kind, invalid for anything else.
      $of(other: unknown): Inner {
        const of = <Partial<PlainInterval> | null>other;

        return of?.kind === this.kind && of.$i ? of.$i : intervals()(null, null);
      }
      $date(value: Source): yuga.Yuga {
        return this.start.$other(value);
      }
      $time(unit: yuga.Unit | undefined): boolean {
        return this.kind === "date" && isTimeUnit(unit);
      }
      // NOTE: The last value contained, what text for people names.
      get $last(): PlainLike {
        return this.kind === "date" && !this.$i.isEmpty() && this.$i.isValid()
          ? this.end.subtract(1, "day")
          : this.end;
      }
      get reason(): string | null {
        return this.$i.reason;
      }
      get duration(): yuga.Duration {
        return this.start.until(this.end);
      }
      get localeName(): string {
        return this.$i.localeName;
      }
      locale(preset: string): PlainInterval {
        return this.$wrap(this.$i.locale(preset));
      }
      count(unit?: yuga.Unit): number {
        return this.$time(unit)
          ? NaN
          : this.$i.count(unit ?? (this.kind === "date" ? "d" : undefined));
      }
      contains(value: Source, unit?: yuga.Unit): boolean {
        return !this.$time(unit) && this.$i.contains(this.$date(value), unit);
      }
      intersection(other: unknown): PlainInterval | null {
        const result = this.$i.intersection(this.$of(other));

        return result && this.$wrap(result);
      }
      union(other: unknown): PlainInterval {
        return this.$wrap(this.$i.union(this.$of(other)));
      }
      difference(...others: unknown[]): PlainInterval[] {
        return this.$i
          .difference(...others.map((other) => this.$of(other)))
          .map((part) => this.$wrap(part));
      }
      splitBy(value: number | yuga.DurationInput, unit?: yuga.Unit): PlainInterval[] {
        return this.$i.splitBy(<number>value, unit).map((part) => this.$wrap(part));
      }
      splitAt(...dates: Source[]): PlainInterval[] {
        return this.$i
          .splitAt(...dates.map((date) => this.$date(date)))
          .map((part) => this.$wrap(part));
      }
      divideEqually(parts: number): PlainInterval[] {
        return this.$i.divideEqually(parts).map((part) => this.$wrap(part));
      }
      *iterate(value: number | yuga.DurationInput, unit?: yuga.Unit): Generator<PlainLike> {
        for (const date of this.$i.iterate(<number>value, unit)) {
          yield valueOf(<yuga.Yuga>date, this.kind === "date");
        }
      }
      [Symbol.iterator](): Generator<PlainLike> {
        return this.iterate(1, "day");
      }
      withStart(value: Source | ((start: PlainLike) => Source)): PlainInterval {
        const next = typeof value === "function" ? value(this.start) : value;

        return this.$wrap(this.$i.withStart(this.$date(next)));
      }
      withEnd(value: Source | ((end: PlainLike) => Source)): PlainInterval {
        const next = typeof value === "function" ? value(this.end) : value;

        return this.$wrap(this.$i.withEnd(this.$date(next)));
      }
      in(zone: string): Inner {
        return intervals()(this.start.in(zone), this.end.in(zone));
      }
      toString(): string {
        return this.isValid() ? `${this.start}/${this.end}` : "Invalid Interval";
      }
      toISOString(): string {
        return this.toString();
      }
      toJSON(): string | null {
        return this.isValid() ? this.toString() : null;
      }
      format(template?: string, separator?: string): string {
        return this.start.format(template) + (separator ?? " – ") + this.$last.format(template);
      }
      formatRange(options?: Intl.DateTimeFormatOptions): string {
        const settings = <Record<string, unknown> | undefined>(options && { ...options });

        // NOTE: A plain value has no zone, a date no time.
        for (const name of ["timeZone", "timeZoneName", ...(this.kind === "date" ? timeOptions : [])]) {
          delete settings?.[name];
        }

        return this.$i.withEnd(this.$last.$u).formatRange(settings);
      }
      isValid(): boolean {
        return this.$i.isValid();
      }
      isEmpty(): boolean {
        return this.$i.isEmpty();
      }
      or(fallback: PlainInterval | null): PlainInterval | null {
        return this.isValid() ? this : fallback;
      }
    }

    const range = <Record<string, Function>>(<object>PlainInterval.prototype);

    for (const name of ["isBefore", "isAfter"]) {
      range[name] = function (this: PlainInterval, value: Source): boolean {
        return call(this.$i, name, this.$date(value));
      };
    }

    for (const name of ["overlaps", "abuts", "engulfs", "isSame"]) {
      range[name] = function (this: PlainInterval, other: unknown, unit?: yuga.Unit): boolean {
        return !this.$time(unit) && call(this.$i, name, this.$of(other), <string>unit);
      };
    }

    // NOTE: Two of start, end, `last` and duration, or `"start/end"`.
    const plainInterval = (first: unknown, second?: Source, kind?: "date" | "date-time") => {
      let start = <Source>first;
      let end = second;
      let span: object | undefined;
      let last: Source | undefined;

      if (second === undefined && typeof first === "string") {
        [start, end] = first.split("/");
        if (/^-?P/i.test(String(start))) [start, span] = [undefined, <object>(<unknown>start)];
        else if (/^-?P/i.test(String(end))) [end, span] = [undefined, <object>(<unknown>end)];
      } else if (second === undefined && first && typeof first === "object") {
        ({ start, end, duration: span, last } = <
          { start: Source; end?: Source; duration?: object; last?: Source }
        >first);
      }

      if (span !== undefined) span = dates.duration(<yuga.DurationInput>(<unknown>span));

      const date =
        (kind ??
          [start, end, last].find((value): value is Plain => isPlain(<Source>value))?.$plain) ===
        "date";
      const Value = <PlainLike>(<object>valueOf(<yuga.Yuga>factory.utc(0), date));
      const read = (value: Source): PlainLike => valueOf(Value.$other(value), date);
      const to =
        last !== undefined ? read(last).add({ days: 1 }) : end !== undefined ? read(end) : null;
      const from = start !== undefined ? read(start) : to!.subtract(span!);
      const until = to ?? from.add(span!);

      return new PlainInterval(intervals()(from.$u, until.$u), date);
    };

    (<{ $pi: object }>(<object>factory)).$pi = plainInterval;

    const members = <Record<string, (value: Source) => object>>(<object>factory);

    // NOTE: For `recurrence`: a value of an instance in UTC, taken as it is.
    (<{ $plain: (of: yuga.Yuga, date: boolean) => object }>(<object>factory)).$plain = (of, date) =>
      date ? new PlainDate(of) : new PlainDateTime(of);

    members["plainDate"] = (value) => new PlainDate(read(value));
    members["plainDateTime"] = (value) => new PlainDateTime(read(value));

    for (const kind of <const>["date", "date-time"]) {
      const name = kind === "date" ? "plainDate" : "plainDateTime";

      (<{ interval: object }>(<object>members[name])).interval = (a: unknown, b?: Source) =>
        plainInterval(a, b, kind);
    }
  }
);
