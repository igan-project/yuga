import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { cldrText, intlLocales } from "../locales/intl-name.js";
import {
  relativeWords,
  wordsOptions,
  unitWords,
  type RelativeTimeNumeric,
} from "../../shared/relative-words.js";
import { moveParts, msOf, roundOut } from "../../shared/move-parts.js";
import { type MoveByDuration, getPlainDuration } from "../../shared/plain-duration.js";

/**
 * The increments `until` and `since` take for a smallest unit.
 */
type Increments<U> = U extends "hour" | "hours"
  ? 1 | 2 | 3 | 4 | 6 | 8 | 12
  : U extends "minute" | "second" | "minutes" | "seconds"
    ? 1 | 2 | 3 | 4 | 5 | 6 | 10 | 12 | 15 | 20 | 30
    : U extends "year" | "month" | "week" | "day" | "years" | "months" | "weeks" | "days"
      ? number
      : 1 | 2 | 4 | 5 | 8 | 10 | 20 | 25 | 40 | 50 | 100 | 125 | 200 | 250 | 500;

type Option<O, K extends string> = K extends keyof O ? O[K] : undefined;

/**
 * A `string` is accepted, a text written in the code isn't.
 */
type Wide<V> = V extends string ? (string extends V ? V : never) : never;

/**
 * The numbers no unit takes as an increment: below 1.
 */
type BelowOne = "0" | `-${string}` | `0.${string}`;

/**
 * What `options` must be: an error for a text or a number written in the code that isn't allowed.
 *
 * NOTE: Unions, not a conditional type of the whole value, so a `U extends yuga.DifferenceUnit` of
 * a generic function is accepted.
 */
type CheckedOptions<O> = {
  largestUnit?: yugaType.DifferenceUnit | "auto" | Wide<Option<O, "largestUnit">> | undefined;
  smallestUnit?: yugaType.DifferenceUnit | Wide<Option<O, "smallestUnit">> | undefined;
  roundingMode?: yugaType.DifferenceRoundingMode | Wide<Option<O, "roundingMode">> | undefined;
  roundingIncrement?:
    // NOTE: Every unit takes these, so a generic smallest unit does.
    | 1
    | 2
    | 4
    | (number extends Option<O, "roundingIncrement">
        ? number
        : `${Option<O, "roundingIncrement"> & number}` extends BelowOne
          ? never
          : string extends Option<O, "smallestUnit">
            ? number
            : Increments<Option<O, "smallestUnit">>)
    | undefined;
} & { [K in Exclude<keyof O, keyof yugaType.DifferenceOptions>]: never };

/**
 * The increments every one of the units takes.
 */
type EveryIncrement<U> = (
  U extends string | undefined ? (increment: Increments<U>) => void : never
) extends (increment: infer N) => void
  ? N
  : never;

/**
 * The increments of `V` one of the units refuses.
 */
type Refused<V, U> = V extends number
  ? `${V}` extends BelowOne
    ? V
    : V extends EveryIncrement<U>
      ? never
      : V
  : never;

/**
 * Whether no option is from a `string` or `number` variable, and the increment is one every
 * smallest unit takes (with a union of units it's one of them).
 */
type IsWritten<O> = string extends
  | Option<O, "largestUnit">
  | Option<O, "smallestUnit">
  | Option<O, "roundingMode">
  ? false
  : number extends Option<O, "roundingIncrement">
    ? false
    : [Refused<Option<O, "roundingIncrement">, Option<O, "smallestUnit">>] extends [never]
      ? true
      : false;

/**
 * The duration between two dates: valid from a date (or a `Temporal` value) and options written in
 * the code.
 */
type Difference<T, O, Ids extends string> = [T] extends [
  yugaType.Yuga | Temporal.ZonedDateTime | Temporal.Instant,
]
  ? IsWritten<O> extends true
    ? yugaType.Duration<Ids>
    : yugaType.Duration.Unchecked<Ids>
  : yugaType.Duration.Unchecked<Ids>;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The units of a duration's parts, what `get` takes: every unit `yuga.Unit` spells but the
     * quarter, which a duration has no part for. The constructor, `add`, `subtract` and `as` take
     * any `yuga.Unit`, a quarter is three months there.
     */
    export type DurationUnit = Exclude<
      yuga.Unit,
      | "q"
      | "Q"
      | "quarter"
      | "quarters"
      | Capitalize<"quarter" | "quarters">
      | Uppercase<"quarter" | "quarters">
    >;

    export namespace DurationUnit {
      export type Short = Exclude<yuga.Unit.Short, "q">;

      export type Long = yuga.Unit.Map[Short];

      export type Plural = `${Long}s`;
    }

    /**
     * The options of a duration's `humanize`.
     */
    export interface HumanizeOptions {
      /**
       * Add the "in" / "ago" (`"in 2 hours"`, `"2 hours ago"` when negative).
       */
      withSuffix?: boolean | undefined;
      /**
       * Words or counts (`"a minute"`, `"1 minute"` or `"minutes"`), the one `relativeTime` was
       * installed with when omitted (see `RelativeTimeNumeric`).
       */
      numeric?: RelativeTimeNumeric | undefined;
      /**
       * `false` skips the thresholds of `relativeTime`: the largest whole unit of the duration,
       * `"45 minutes"` rather than `"an hour"` (`{ hours: 1, minutes: 30 }` is `"an hour"`). Under
       * a second is `"a few seconds"` (`Intl` locales count it, `"0 seconds"`). `true` by default.
       */
      round?: boolean | undefined;
    }

    /**
     * What `until` and `since` count in, `Temporal`'s spellings.
     */
    export type DifferenceUnit = `${
      | "year"
      | "month"
      | "week"
      | "day"
      | "hour"
      | "minute"
      | "second"
      | "millisecond"
      | "microsecond"
      | "nanosecond"}${"" | "s"}`;

    /**
     * The rounding modes of `until` and `since`, `Temporal`'s.
     */
    export type DifferenceRoundingMode =
      | "ceil"
      | "floor"
      | "expand"
      | "trunc"
      | "halfCeil"
      | "halfFloor"
      | "halfExpand"
      | "halfTrunc"
      | "halfEven";

    /**
     * The options of `until` and `since`, those of `Temporal.ZonedDateTime`'s. With a `string` or a
     * `number` variable in one, the duration may be invalid.
     *
     * NOTE: A function of your own takes them as `yuga.DifferenceOptions`, `until` doesn't take a
     * type parameter of the whole object (`<O extends yuga.DifferenceOptions>`).
     */
    export interface DifferenceOptions {
      /**
       * The largest unit of the result, `"hour"` by default (`"auto"` too, and then the
       * `smallestUnit` when it is larger).
       */
      largestUnit?: DifferenceUnit | "auto" | (string & {}) | undefined;
      /**
       * The smallest unit of the result, what it is rounded to. `"nanosecond"` by default.
       */
      smallestUnit?: DifferenceUnit | (string & {}) | undefined;
      /**
       * `"trunc"` by default.
       */
      roundingMode?: DifferenceRoundingMode | (string & {}) | undefined;
      /**
       * The increment of `smallestUnit` to round to, 1 by default. Of a unit shorter than a day it
       * divides the next larger unit evenly.
       */
      roundingIncrement?: number | undefined;
    }

    /**
     * The parts of a duration by unit (`{ hours: 1, minutes: 30 }`), any spelling of a unit
     * (`hours`, `hour`, `h`) the same as Day.js.
     *
     * NOTE: Without the quarter and the date spellings (`quarters`, `q`, `date`, `D`), a duration
     * with one is `NaN` milliseconds at runtime, the same as Day.js (see `DurationUnit`).
     */
    export type DurationObject<N extends number = number> = {
      [K in yuga.Unit]?: N | undefined;
    };

    /**
     * What `yuga.duration` and `duration.add` take: a number (of milliseconds, or of a unit), an
     * object, an ISO 8601 string (`"P1DT2H"`), a `Temporal.Duration` or another duration.
     */
    export type DurationInput<Ids extends string = never> =
      | number
      | string
      | DurationObject
      | Temporal.Duration
      | Duration;

    /**
     * An amount of time, immutable. Lengths are fixed (a week is 7 days, a year 365 days and a
     * month 365 / 12 days), the same as Day.js.
     */
    /**
     * What is a duration without a check: a number (of milliseconds, or of the unit given), an
     * object of units, a duration or a `Temporal.Duration`. A `NaN` in one is still invalid.
     */
    export type DurationValue = number | DurationObject | Temporal.Duration | Duration;

    export interface DurationMembers<
      Ids extends string = never,
    > extends yugaType.Checkable<yuga.Duration> {
      /**
       * In types only, the ids of the factory (see `IdsOf`): a duration of a factory with fewer
       * addons isn't assignable to the type of one with more.
       */
      readonly $ids?: { [Key in Ids]: true };

      /**
       * A part of the duration: `milliseconds` is the total modulo 1000, `weeks` the total divided
       * by 7 days (truncated), others are the part (balanced for a number, as given for an object).
       * `NaN` for an unknown unit, 0 for the quarter and the date (Day.js's).
       */
      get(unit: DurationUnit): number;
      /**
       * The milliseconds within the second, then the microseconds and nanoseconds below them, 0 to
       * 999 (negative in a negative duration): 1.5 milliseconds are 1 and 500 microseconds, as
       * Temporal's.
       */
      readonly milliseconds: number;
      readonly microseconds: number;
      readonly nanoseconds: number;
      readonly seconds: number;
      readonly minutes: number;
      readonly hours: number;
      readonly days: number;
      readonly weeks: number;
      readonly months: number;
      readonly years: number;

      /**
       * The whole duration in a unit (`duration(90, "minutes").as("hours")` is 1.5), `NaN` for an
       * unknown unit and when invalid.
       */
      as(unit: yuga.Unit): number;
      asMilliseconds(): number;
      asSeconds(): number;
      asMinutes(): number;
      asHours(): number;
      asDays(): number;
      asWeeks(): number;
      asMonths(): number;
      asYears(): number;
      /**
       * The milliseconds, so durations compare and subtract. `NaN` when invalid.
       */
      valueOf(): number;

      /**
       * A new duration with a value added (a number of the unit, an object, a string or a
       * duration), balanced like a number. An unknown unit is an invalid duration.
       */
      add(value: Temporal.Duration | Duration, unit?: yuga.Unit): Duration<Ids>;
      add<const N extends number = never>(
        value: (N | DurationObject<N>) & yugaType.WrittenOnly<N>,
        unit?: yuga.Unit
      ): Duration<Ids>;
      add(
        value: number | DurationObject | Temporal.Duration | Duration,
        unit?: yuga.Unit
      ): yuga.Duration.Unchecked<Ids>;
      add(value: DurationInput<Ids>, unit?: yuga.Unit): yuga.Duration.Unchecked<Ids>;
      add<U extends string>(
        value: DurationInput<Ids>,
        unit: string extends U ? U : never
      ): yuga.Duration.Unchecked<Ids>;
      subtract(value: Temporal.Duration | Duration, unit?: yuga.Unit): Duration<Ids>;
      subtract<const N extends number = never>(
        value: (N | DurationObject<N>) & yugaType.WrittenOnly<N>,
        unit?: yuga.Unit
      ): Duration<Ids>;
      subtract(
        value: number | DurationObject | Temporal.Duration | Duration,
        unit?: yuga.Unit
      ): yuga.Duration.Unchecked<Ids>;
      subtract(value: DurationInput<Ids>, unit?: yuga.Unit): yuga.Duration.Unchecked<Ids>;
      subtract<U extends string>(
        value: DurationInput<Ids>,
        unit: string extends U ? U : never
      ): yuga.Duration.Unchecked<Ids>;

      /**
       * The duration with tokens `Y YY YYYY M MM D DD H HH m mm s ss SSS` and `[escaped text]`,
       * `"YYYY-MM-DDTHH:mm:ss"` by default.
       *
       * `"Invalid Duration"` when invalid.
       *
       * NOTE: A part the duration doesn't have is `0` (Day.js prints "undefined"). Installing the
       * `duration-format` addon replaces this method for every duration with
       * moment-duration-format's templates (`y M w d h m s S`, no `YYYY`, `HH`, `SSS`...):
       * `"HH:mm:ss"` is `"30"` of 30 seconds there, not `"00:00:30"`.
       */
      format(template?: string): string;
      /**
       * ISO 8601 (`"P1DT2H"`), weeks become days, `"P0D"` when empty, `"Invalid Duration"` when
       * invalid. The sign leads when no part is positive (`"-P1M2D"`), parts of different signs
       * have their own (`"P1M-1D"`).
       */
      toISOString(): string;
      /**
       * `toISOString()`, so `String(duration)` and template literals print it. `+duration` and
       * `duration + 1` are still the milliseconds.
       */
      toString(): string;
      /**
       * `toISOString()` (`JSON.stringify` gets `null` for an invalid duration).
       */
      toJSON(): string;
      /**
       * The duration in a locale's words, `Temporal.Duration#toLocaleString`
       * (`Intl.DurationFormat`), "Invalid Duration" when invalid. `toISOString()` for a locale or
       * options that are refused, and for parts `Temporal` can't hold (`{ days: 1.5 }`), which the
       * duration-format addon balances.
       *
       * @example
       *   yuga.duration({ hours: 1, minutes: 30 }).toLocaleString("de", { style: "long" });
       *
       * @param locales - The duration's locale by default.
       */
      toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DurationFormatOptions): string;
      /**
       * Whether the duration is valid: its input could be read and is finite. Only a value that may
       * be invalid needs the check (text, a unit from a `string` variable). An invalid duration has
       * `NaN` getters and totals, `"Invalid Duration"` as its text, `null` as its JSON and
       * `Temporal`, and an invalid result when added to or subtracted from (also by a date's
       * `add`).
       */
      isValid(): this is Duration<Ids>;
      /**
       * The duration in words (`"2 hours"`, `"in 2 hours"`), Day.js's `humanize` with the
       * thresholds of `relativeTime`.
       *
       * NOTE: Months and years use the fixed lengths, Day.js measures them from today.
       *
       * @param withSuffix - Add the "in" / "ago" (`"in 2 hours"`, `"2 hours ago"` when negative),
       *   or the options (`{ withSuffix, numeric, round }`).
       */
      humanize(withSuffix?: boolean | HumanizeOptions): string;
      /**
       * The name of the duration's locale (`humanize` uses it), the factory's locale when it was
       * created. `null` when invalid.
       */
      readonly localeName: string;
      /**
       * The duration in another locale. An unknown locale keeps the current one.
       */
      locale(preset: string | yugaType.Locale<Ids>): Duration<Ids>;
      clone(): Duration<Ids>;
      /**
       * A `Temporal.Duration` with the same parts. A number's balanced parts are all of the same
       * sign.
       *
       * NOTE: Temporal needs whole years, months, weeks and days, parts of one sign and in its
       * range: `null` otherwise (Temporal throws a `RangeError`), and when invalid. Fractions of
       * hours, minutes and seconds go to the smaller parts.
       */
      toTemporal(): Temporal.Duration | null;
    }

    /**
     * An amount of time, immutable (see `DurationMembers`), with what the addons `Ids` add to it.
     */
    export type Duration<Ids extends string = never> = DurationMembers<Ids> &
      yugaType.Kinds<Ids, "Duration">;

    export namespace Duration {
      /**
       * Why a duration is invalid: it can't be read, or it's too large to count.
       */
      export type Reason = "unreadable" | "out-of-range";

      /**
       * A duration that can't be used until it's checked: `yuga.duration(text)` gives a `Duration |
       * Duration.Invalid`. It's the same for every factory.
       */
      export interface Invalid extends yugaType.InvalidValue<yuga.Duration, Reason> {}

      /**
       * A duration that is valid or not, what reading gives: check it with `isValid()` or `or()`.
       */
      export type Unchecked<Ids extends string = never> = yugaType.OrInvalid<
        yuga.Duration<Ids>,
        Invalid
      >;

      /**
       * What `yuga.duration` and `yuga.interval` read as a length, an unchecked duration too.
       */
      export type Readable<Ids extends string = never> = yugaType.DurationInput<Ids> | Invalid;
    }

    /**
     * What the duration addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      duration: {
        Requires: Id;
        /**
         * A duration of the factory, what a rule reads its `duration` as.
         */
        Value: Duration<Ids>;
        Factory: {
          /**
           * A duration of a number of a unit (milliseconds by default), an object, an ISO 8601
           * string, a `Temporal.Duration` or another duration, Day.js's `duration` plugin.
           *
           * A number is balanced into parts (`duration(90, "minutes")` is 1 hour 30 minutes), an
           * object or string keeps its parts as given (`duration({ minutes: 90 }).minutes` is 90).
           *
           * Amounts written in the code give a `Duration`; an amount typed `number`, or text, gives
           * `Duration | Duration.Invalid`. Keep an object of yours literal with `as const`.
           *
           * @example
           *   ```ts
           *   const step = { minutes: 15 } as const;
           *
           *   yuga.duration(step).asSeconds(); // 900
           *   yuga.duration(text).or(null)?.humanize() ?? "No length"; // text: string
           *   ```;
           *
           *   NOTE: Passing a duration is a yugajs addition (Day.js gives `NaN`). An unknown unit, or
           *   a value that can't be read (text that isn't ISO 8601, a number that isn't one, an
           *   object with a key that isn't a unit, a `NaN` part), is an invalid duration (see
           *   `isValid`): `NaN` milliseconds, and `"Invalid Duration"` as its text. Day.js gives a
           *   zero duration for `duration("x")`, yugajs keeps a typo from becoming zero.
           *
           * @example
           *   yuga.duration({ hours: 1, minutes: 30 }).asMinutes(); // 90
           */
          duration(value?: Temporal.Duration | yuga.Duration): Duration<Ids>;
          // NOTE: A number and an object apart, and not one `T`: an object written in the call keeps
          // its excess property errors.
          duration<const N extends number>(
            value: N | undefined,
            unit?: yuga.Unit
          ): yugaType.Written<N, Duration<Ids>, yuga.Duration.Unchecked<Ids>>;
          duration<const N extends number>(
            value: DurationObject<N> & yugaType.WrittenOnly<N>
          ): Duration<Ids>;
          duration(value: DurationObject): yuga.Duration.Unchecked<Ids>;
          /**
           * Text, and a `number` that isn't written in the code, may be no duration, so the result
           * may be invalid.
           */
          duration(
            value?: yuga.Duration.Readable<Ids>,
            unit?: yuga.Unit
          ): yuga.Duration.Unchecked<Ids>;
          duration<U extends string>(
            value: DurationInput<Ids>,
            unit: string extends U ? U : never
          ): yuga.Duration.Unchecked<Ids>;

          /**
           * Whether a value is a duration.
           */
          // oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
          isDuration(value: unknown): value is yuga.Duration.Unchecked<Ids>;
        };
        Yuga: {
          /**
           * The time from this date to another, as `Temporal.ZonedDateTime#until`: positive when
           * the other is later, hours and smaller by default. Years, months, weeks and days are
           * calendar units, counted in the time zone and calendar of the date.
           *
           * `diff` gives a number of one unit and takes the other sign (`a.diff(b)` is positive
           * when `a` is later): use it for "how many days", `until` and `since` for the parts of
           * the time between.
           *
           * Invalid, where `Temporal` throws: two calendars, two time zones with a calendar unit,
           * options that aren't allowed (a `largestUnit` smaller than the `smallestUnit`), and
           * years or months of a calendar of `custom-chronology` (one that replaces a built-in id
           * too). An invalid date too.
           *
           * NOTE: With a `largestUnit` below a second, the text, `toTemporal()` and `as()` are
           * Temporal's, the `milliseconds` getter is the total modulo 1000, as in every duration.
           * At the very ends of the range of dates, `a.add(a.until(b))` can be invalid, or a
           * millisecond short of `b`.
           *
           * @example
           *   yuga("2024-01-01").or(null)?.until(yuga(), { largestUnit: "year" }).toISOString();
           *
           * @param other - A date or a `Temporal.ZonedDateTime` has its own time zone and calendar.
           *   Anything else (`yuga()` reads it) is a moment, counted in this date's, and a
           *   `Temporal.ZonedDateTime` in the ISO calendar is counted in this date's calendar.
           */
          until<
            const T extends yugaType.Parsable<Ids>,
            const O extends yugaType.DifferenceOptions | undefined = {},
          >(
            other: T,
            options?: (O & CheckedOptions<O>) | undefined
          ): Difference<T, O, Ids>;
          /**
           * The time from another date to this one, as `Temporal.ZonedDateTime#since`: positive
           * when this date is later (`a.since(b)` has the sign of `a.diff(b)`). Otherwise as
           * `until`, with the calendar units counted from this date.
           *
           * @example
           *   const now = yuga();
           *
           *   now.or(null)?.since(now.subtract(90, "minute")).toISOString(); // "PT1H30M"
           */
          since<
            const T extends yugaType.Parsable<Ids>,
            const O extends yugaType.DifferenceOptions | undefined = {},
          >(
            other: T,
            options?: (O & CheckedOptions<O>) | undefined
          ): Difference<T, O, Ids>;
          /**
           * Adds a duration the same as Temporal: years and months (the end of a month clamped
           * once, after both), then weeks and days move the date, the wall clock is resolved once
           * at the new date (a time the time zone skips moves forward, a repeated one is the
           * earlier), then the time is added as absolute time. A date on the way that a DST gap
           * skips doesn't move the result: Santiago's 1971-01-30 00:00 plus 2 years 8 months and 28
           * days is 1973-10-28 00:00, though 1973-09-30 00:00 was skipped.
           *
           * A fraction of a year, month, week or day is added with the time, after the whole parts
           * (half a day is 12 hours, a month 30 days, a year 365), the same as Luxon and
           * `yugajs/addons/interval`, where Temporal throws. Such a fraction is to the nearest
           * millisecond, the time is exact to the nanosecond.
           *
           * NOTE: Day.js drops a duration's weeks, yugajs adds them. Day.js also clamps after the
           * years and again after the months: February 29, 2020 plus 1 year and 1 month is March
           * 28, 2021 there, March 29 here.
           */
          // NOTE: `number | Duration` rather than a second overload, the class's own `add` takes a number
          // (parameters of methods are bivariant) and would stop being assignable to this interface.
          add<N extends number = never>(
            duration: yugaType.Literal<N> | Duration
          ): yugaType.Yuga<Ids>;
          add(duration: number | Duration): yugaType.Yuga.Unchecked<Ids>;
          /**
           * Subtracts a duration, `add` with every part negated.
           */
          subtract<N extends number = never>(
            duration: yugaType.Literal<N> | Duration
          ): yugaType.Yuga<Ids>;
          subtract(duration: number | Duration): yugaType.Yuga.Unchecked<Ids>;
        };
      };
    }
  }
}

const day = 864e5;
const invalid = "Invalid Duration";
// NOTE: The short unit, the plural (the getters) and the length.
const units = <const>[
  ["y", "years", day * 365],
  ["M", "months", (day * 365) / 12],
  ["w", "weeks", day * 7],
  ["d", "days", day],
  ["h", "hours", 36e5],
  ["m", "minutes", 6e4],
  ["s", "seconds", 1e3],
  ["ms", "milliseconds", 1],
];
const lengths: Record<string, number> = {};
// NOTE: The width of each format token, `YYYY` and `SSS` are the longer ones.
const tokens: Record<string, [string, number]> = {
  YYYY: ["y", 4],
  SSS: ["ms", 3],
};

for (const [key, , length] of units) {
  lengths[key] = length;
}

// NOTE: Three months, which has no part of its own: `get` gives `NaN`, `as` and the input count it.
lengths["q"] = 3 * <number>lengths["M"];

for (const [key, letter] of <const>[
  ["y", "Y"],
  ["M", "M"],
  ["d", "D"],
  ["h", "H"],
  ["m", "m"],
  ["s", "s"],
]) {
  tokens[letter] = [key, 0];
  tokens[letter + letter] = [key, 2];
}

// NOTE: The same as Day.js's pattern, `P1Y2M3W4DT5H6M7S` with decimals and signs.
const isoPattern =
  /^(-|\+)?P(?:([-+]?[0-9,.]*)Y)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)W)?(?:([-+]?[0-9,.]*)D)?(?:T(?:([-+]?[0-9,.]*)H)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)S)?)?$/;
const formatPattern = /\[([^\]]{1,256})]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g;
/**
 * Rounds toward zero, `0` for `-0.5` (not `-0`).
 */
const truncate = (value: number): number => Math.trunc(value) + 0;

/**
 * A part of an ISO 8601 string (`"5H"`), nothing for zero.
 */
const isoPart = (value: number, suffix: string, flip: boolean): string =>
  value ? `${plain(flip ? -value : value)}${suffix}` : "";

// NOTE: A number in plain digits, `String` writes under 1e-6 and from 1e21 with an exponent.
const plain = (value: number | string): string =>
  String(value).replace(
    /(\d)(?:\.(\d+))?e([+-])(\d+)/,
    (_, first: string, rest: string = "", sign: string, exponent: string) =>
      sign === "-"
        ? `0.${"0".repeat(+exponent - 1)}${first}${rest}`
        : `${first}${rest}${"0".repeat(+exponent - rest.length)}`
  );

// NOTE: Parts by short unit (`y M w d h m s ms`), and `ns`: the nanoseconds below a millisecond of a
// duration given microseconds or nanoseconds. A sum with `ms` would lose them in a long one.
// A length below a millisecond is exact as whole milliseconds and nanoseconds (see `exactOf`), never
// as one number.
type Parts = Partial<Record<string, number>>;

// NOTE: The short unit of any spelling (`"Days"`).
const unitOf = (unit: string, factory: yugaType.Factory): string | null => {
  const short = factory.$.unit(unit);

  // NOTE: A duration has no microseconds or nanoseconds.
  return short === "us" || short === "ns" ? null : short;
};

// NOTE: The length of any spelling of a unit, normalized the same as the methods'.
const lengthOf = (unit: string, factory: yugaType.Factory): number => {
  const short = unitOf(unit, factory);

  return short ? lengths[short]! : NaN;
};

// NOTE: The whole `size`s of an amount, exact: the quotient of a long one (nanoseconds of centuries)
// can round up to the next whole number.
const quotient = (value: number, size: number): number =>
  Math.round((value - (value % size)) / size);

// NOTE: Milliseconds, microseconds and nanoseconds as milliseconds and the nanoseconds left (`ns`).
const split = (ms: number, us: number, ns: number): Parts => {
  const rest = (us % 1e3) * 1e3 + (ns % 1e6);
  const total = ms + quotient(us, 1e3) + quotient(ns, 1e6) + Math.trunc(rest / 1e6);
  const left = rest % 1e6;

  return left ? { ms: total, ns: left } : { ms: total };
};

// NOTE: Whole milliseconds and nanoseconds as `split`'s, both of one sign.
const normalized = (ms: number, ns: number): [ms: number, ns: number] => {
  let whole = ms + Math.trunc(ns / 1e6);
  let rest = ns % 1e6;

  if (whole * rest < 0) {
    const sign = Math.sign(whole);

    whole -= sign;
    rest += sign * 1e6;
  }

  return [whole, rest];
};

// NOTE: The length of a valid duration's parts as whole milliseconds and nanoseconds: one number
// loses the nanoseconds past 104 days.
const exactOf = (parts: Parts): [ms: number, ns: number] => {
  let ms = 0;
  let rest = 0;
  // NOTE: How far off the nanoseconds of the fractions can be, a number holds `82447.329377174`
  // seconds to a hundredth of a nanosecond.
  let noise = 1e-6;

  for (const key in parts) {
    if (key === "ns") continue;

    const value = msOf(parts[key] ?? 0, <number>lengths[key]);
    const whole = Math.trunc(value);

    ms += whole;
    rest += value - whole;
    if (value !== whole) noise += Math.abs(value) * Number.EPSILON * 1e6;
  }

  const ns = rest * 1e6;
  const near = Math.round(ns);

  // NOTE: A fraction of a nanosecond is kept, a third of a second has one.
  return normalized(ms, (Math.abs(ns - near) <= noise ? near : ns) + (parts["ns"] ?? 0));
};

// NOTE: The end of an ISO 8601 text with seconds of seven digits and more and a fraction, a number
// holds no nanoseconds of this many seconds.
const longSeconds = /(\d{7,})[,.](\d{1,9})S$/;

/**
 * The parts of such a text with its seconds' digits read apart, nothing for another one.
 */
const exactSeconds = (text: string, parts: Parts): Parts | undefined => {
  // NOTE: perf, a shorter text has no such seconds.
  const match = text.length > 11 && longSeconds.exec(text);

  if (!match) return;

  const sign = Math.sign(parts["s"]!);
  const digits = match[2]!.padEnd(9, "0");

  return {
    ...parts,
    s: sign * Number(match[1]),
    ...split(sign * Number(digits.slice(0, 3)), 0, sign * Number(digits.slice(3))),
  };
};

// NOTE: The number of an amount of a unit, `NaN` for what has none.
const amountOf = (value: yugaType.DurationInput | undefined, factory: yugaType.Factory): number =>
  typeof value === "number"
    ? value
    : // NOTE: `null` and a boolean aren't numbers here (core's `number` reads them as 0 and 1); a
      // `DurationObject` has no number, which `Number` reads as `NaN` too, but a
      // `Temporal.Duration`'s `valueOf` throws.
      value === null || typeof value === "boolean" || isTemporal(value)
      ? NaN
      : factory.$.number(<string | Duration | undefined>value);

/**
 * The milliseconds of a number of a unit (`NaN` for an unknown unit, `null` and a boolean, a bigint
 * is its number).
 *
 * NOTE: perf, out of the constructor, which stays small enough to inline, and it takes the unit as
 * `unitOf` reads it, once.
 */
const scaled = (
  value: yugaType.DurationInput | undefined,
  key: string | null,
  factory: yugaType.Factory
): number => msOf(amountOf(value, factory), key ? lengths[key]! : NaN);

/**
 * The nominal (calendar) days of milliseconds of a unit (by short unit): days and weeks have them,
 * years, months and quarters no fixed length (`NaN`), exact time none.
 */
const nominalOf = (key: string | null, ms: number): number =>
  key === "d" || key === "w" ? ms / day : key === "y" || key === "M" || key === "q" ? NaN : 0;

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
interface Duration extends yugaType.DurationMembers<"duration"> {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
class Duration {
  declare or: yugaType.ValueClass<yugaType.Duration, yugaType.Duration.Reason>["or"];

  // NOTE: perf, set once by `balance` or `assign` (no initial empty object).
  declare $ms: number;
  declare $d: Parts;
  // NOTE: The parts that are exact, of a duration given something below a millisecond: `$d`, or
  // `$d` with the digits of long seconds apart. `undefined` for whole milliseconds, then `$ms` is,
  // and for a number with a fraction, then `$d` is.
  declare $e: Parts | undefined;
  // NOTE: The nominal (calendar) days, for the recurrence addon: `d` and `w` of a unit, parts or
  // ISO text, 0 for exact time, `NaN` when years or months are involved (no fixed length).
  declare $n: number;

  // NOTE: The marker of the class (see `isDuration`), on the prototype, so instances keep their shape.
  declare $isDurationClass: true;
  $locale: string;
  // NOTE: The factory of the duration, set on the prototype of the factory's own class (not on the
  // instance: it stays plain data, `structuredClone` copies it).
  declare $f: yugaType.Factory<"locales">;

  constructor(
    input: yugaType.DurationInput | undefined,
    unit: string | undefined,
    locale: string,
    factory: yugaType.Factory
  ) {
    this.$locale = locale;

    let nominal = 0;
    // NOTE: A number of a unit is a number of milliseconds (`NaN` for an unknown unit), so is a
    // bigint.
    if (unit != null) {
      const key = unitOf(unit, factory);

      // NOTE: A duration has no microseconds or nanoseconds parts, they are milliseconds (and `read`
      // balances them).
      input = <number>(
        (key === null ? finer(input, factory, factory.$.unit(unit)) : scaled(input, key, factory))
      );
      nominal = nominalOf(key, input);
    }
    // NOTE: A copy (`clone`, `locale`) keeps every part (Day.js balances them again from the
    // milliseconds).
    else if (isDuration(input)) nominal = input.$n;
    else if (typeof input === "bigint") input = Number(input);

    // NOTE: perf, the other inputs are parsed and the exact amounts balanced outside, a small
    // constructor is inlined (and its object optimized away when unused).
    if (input === undefined || typeof input === "number")
      balance(this, input === undefined ? 0 : input);
    else nominal = read(this, input, factory);

    this.$n = nominal;
  }

  get(unit: yugaType.DurationUnit): number {
    const short = this.$f.$.unit(unit);

    if (short === "ms" || short === "us" || short === "ns")
      return short === "ms"
        ? this.milliseconds
        : short === "us"
          ? this.microseconds
          : this.nanoseconds;

    const key = unitOf(unit, this.$f);

    return key && key !== "q" ? part(this, key) : NaN;
  }

  as(unit: yugaType.Unit): number {
    const short = this.$f.$.unit(unit);

    // NOTE: From whole nanoseconds, 1.002003 milliseconds times 1000 is 1002.0029999999999.
    if (short === "us" || short === "ns")
      return roundOut(this.$ms * 1e6) / (short === "us" ? 1e3 : 1);

    return this.$ms / <number>lengths[short!];
  }

  valueOf(): number {
    return this.$ms;
  }

  add(input: yugaType.DurationInput, unit?: yugaType.Unit, isSubtract?: boolean): Duration {
    const Own = <typeof Duration>this.constructor;
    const sign = isSubtract ? -1 : 1;
    let ms: number;
    let nominal: number;
    // NOTE: The exact parts of the added amount, when it has something below a millisecond.
    let fine: Parts | undefined;
    let other: Duration | undefined;

    // NOTE: perf, the unit read once. `null` for microseconds, nanoseconds and an unknown one.
    const key = unit != null && unitOf(unit, this.$f);

    // NOTE: perf, a number of a unit (the common case) is read without the duration it makes. The
    // constructor reads the other units, as another input below.
    if (key) {
      const scale = scaled(input, key, this.$f);

      // NOTE: An infinite amount makes an infinite total, `balance` says it's out of range.
      ms = scale;
      nominal = nominalOf(key, scale);
      if (Math.trunc(ms) !== ms) fine = { ms };
    } else {
      other = new Own(input, unit, this.$locale, this.$f);

      ms = other.$ms;
      nominal = other.$n;
      // NOTE: A number with a fraction has no `$e`, its parts are exact.
      fine = other.$e ?? (Math.trunc(ms) !== ms ? other.$d : undefined);
    }

    let total = this.$ms + ms * sign;
    let below = 0;

    // NOTE: Whole milliseconds are exact as numbers, the rest is added apart.
    if ((this.$e || fine || Math.trunc(this.$ms) !== this.$ms) && Number.isFinite(total)) {
      const [own, rest] = exactOf(this.$e ?? this.$d);
      const [added, more] = exactOf(fine ?? { ms });

      [total, below] = normalized(own + added * sign, rest + more * sign);
    }

    const result = new Own(total, undefined, this.$locale, this.$f);

    if (below) addNanoseconds(result, total, below);

    result.$n = this.$n + nominal * sign;

    // NOTE: A result of an invalid duration keeps its reason.
    const source = this.isValid() ? other : this;

    if (source && !source.isValid()) keep(result, source);

    return result;
  }

  subtract(input: yugaType.DurationInput, unit?: yugaType.Unit): Duration {
    return this.add(input, unit, true);
  }

  get reason(): yugaType.Duration.Reason | null {
    return this.isValid() ? null : (reasons.get(this) ?? "unreadable");
  }

  isValid(): this is yugaType.Duration<"duration"> {
    return Number.isFinite(this.$ms);
  }

  format(template?: string): string {
    if (!this.isValid()) return invalid;

    return (template || "YYYY-MM-DDTHH:mm:ss").replace(formatPattern, (match, escaped?: string) => {
      if (escaped) return escaped;

      const [key, width] = tokens[match]!;

      return plain(this.$d[key] ?? 0).padStart(width, "0");
    });
  }

  toISOString(): string {
    if (!this.isValid()) return invalid;

    const parts = this.$e ?? this.$d;
    const { y = 0, M = 0, w = 0, h = 0, m = 0, ms = 0, ns = 0 } = parts;
    // NOTE: Day.js's rules: weeks are days, zero parts are left out, milliseconds are decimals of
    // the seconds (to the nanosecond, the same as Temporal; Day.js rounds to the millisecond), and the sign leads the text when no part is positive. Unlike Day.js, parts of
    // different signs keep their own, so the text reads back as the same duration.
    const d = (+parts["d"]! || 0) + w * 7;
    let s = parts["s"] || 0;
    // NOTE: The digits of the seconds without the sign, of those a number doesn't hold.
    let seconds: string | undefined;

    // NOTE: perf, whole milliseconds are one number.
    if (ms && !ns && (ms | 0) === ms && (s | 0) === s) {
      s = Math.round((s + ms / 1e3) * 1e3) / 1e3;
    } else if (ms || ns) {
      // NOTE: Whole seconds and nanoseconds apart, one number would lose the last digits.
      let whole = Math.trunc(s) + Math.trunc(ms / 1e3);
      let rest = roundOut((s % 1) * 1e9 + (ms % 1e3) * 1e6 + ns);

      whole += Math.trunc(rest / 1e9);
      rest %= 1e9;

      // NOTE: Parts of different signs.
      if (whole * rest < 0) {
        const sign = Math.sign(whole);

        whole -= sign;
        rest += sign * 1e9;
      }

      const digits = String(Math.abs(rest)).padStart(9, "0").replace(/0+$/, "");

      s = whole + rest / 1e9;
      seconds = s ? `${plain(Math.abs(whole))}${digits && "."}${digits}` : "";
    }

    const flip =
      (y < 0 || M < 0 || d < 0 || h < 0 || m < 0 || s < 0) &&
      !(y > 0 || M > 0 || d > 0 || h > 0 || m > 0 || s > 0);
    const time =
      isoPart(h, "H", flip) +
      isoPart(m, "M", flip) +
      (seconds === undefined
        ? isoPart(s, "S", flip)
        : seconds && `${s < 0 === flip ? "" : "-"}${seconds}S`);
    const result = `${flip ? "-" : ""}P${isoPart(y, "Y", flip)}${isoPart(M, "M", flip)}${isoPart(d, "D", flip)}${time && "T"}${time}`;

    return result === "P" ? "P0D" : result;
  }

  toString(): string {
    return this.toISOString();
  }

  toJSON(): string {
    // NOTE: `null` when invalid, which the type of an invalid duration doesn't show (the same for
    // `localeName`).
    return this.isValid() ? this.toISOString() : <never>null;
  }

  toLocaleString(tags?: Intl.LocalesArgument, options?: Intl.DurationFormatOptions): string {
    if (!this.isValid()) return invalid;

    try {
      // NOTE: The names of the other text (`intlName`), the native digits in every engine.
      const tag = intlLocales(tags ?? this.$f.$.intlOf!(this.$locale), Intl.DurationFormat);

      return cldrText(this.toTemporal()!.toLocaleString(tag, options), String(tag));
    } catch {
      return this.toISOString();
    }
  }

  humanize(withSuffix?: boolean | yugaType.HumanizeOptions): string {
    return humanized.call(this, withSuffix);
  }

  get localeName(): string {
    return this.isValid() ? this.$locale : <never>null;
  }

  locale(preset: string): Duration {
    if (!preset) return this;

    return new (<typeof Duration>this.constructor)(
      this,
      undefined,
      this.$f.$.localeName?.(preset) ?? this.$locale,
      this.$f
    );
  }

  clone(): Duration {
    return new (<typeof Duration>this.constructor)(this, undefined, this.$locale, this.$f);
  }

  toTemporal(): Temporal.Duration | null {
    if (!this.isValid()) return null;

    const d = this.$e ?? this.$d;
    // NOTE: Numbers, a string part (`{ hours: "1" }`) would be concatenated with the spill.
    const time = [d["h"], d["m"], d["s"], d["ms"]].map((value) => +value! || 0);
    // NOTE: A fraction of hours, minutes, seconds or milliseconds spills into the next smaller part
    // (a microsecond, then a nanosecond), rounded to kill floating point noise.
    const factors = [60, 60, 1e3];
    const result: number[] = [];
    let spill = 0;

    for (let index = 0; index < 3; index++) {
      const value = time[index]! + spill;
      const whole = truncate(value);

      result.push(whole);
      spill = Math.round((value - whole) * factors[index]! * 1e6) / 1e6;
    }

    // NOTE: The fraction of the milliseconds is rounded once to whole nanoseconds, then split by
    // integer division, so `369.999999...` microseconds carry instead of leaving 1000 nanoseconds.
    const milliseconds = time[3]! + spill;
    const wholeMs = truncate(milliseconds);
    const rest = roundOut((milliseconds - wholeMs) * 1e6 + (d["ns"] || 0));
    const carry = truncate(rest / 1e6);
    let dayAdd = 0;

    // NOTE: A carry that fills a part (`999.9999999` ms is a second) goes on up the parts, only
    // where the rounding filled it, a part given as it is (`{ minutes: 90 }`) is kept.
    const parts = [...result, wholeMs];
    const sizes = [24, 60, 60, 1e3];
    let up = 0;
    let index = 3;

    if (carry) {
      parts[3] = wholeMs + carry;
      up = carry;

      while (
        index > 0 &&
        Math.abs(parts[index]!) === sizes[index]! &&
        Math.abs(time[index]!) < sizes[index]!
      ) {
        parts[index] = 0;
        parts[--index]! += up;
      }
    }

    // NOTE: Hours that reach a day, when the hours were under one before the rounding.
    const hours = parts[0]!;
    const dayCarry = up && index === 0 && Math.abs(hours) === 24 && Math.abs(time[0]!) < 24;

    result.length = 0;
    result.push(
      dayCarry ? 0 : hours,
      parts[1]!,
      parts[2]!,
      parts[3]!,
      truncate((rest % 1e6) / 1e3),
      truncate(rest % 1e3)
    );
    dayAdd = dayCarry ? up : 0;

    // NOTE: Outside the `try`: without `Temporal` this throws, rather than giving `null`.
    const temporal = Temporal.Duration;

    try {
      return temporal.from({
        years: d["y"] || 0,
        months: d["M"] || 0,
        weeks: d["w"] || 0,
        days: dayAdd ? (+d["d"]! || 0) + dayAdd : d["d"] || 0,
        hours: result[0]!,
        minutes: result[1]!,
        seconds: result[2]!,
        milliseconds: result[3]!,
        microseconds: result[4]!,
        nanoseconds: result[5]!,
      });
    } catch {
      // NOTE: Fractions of days or longer, parts of different signs or past Temporal's range.
      return null;
    }
  }
}

Duration.prototype.$isDurationClass = true;

Duration.prototype.or = <
  yugaType.ContractOr<Duration, yugaType.Duration, yugaType.Duration.Reason>
>function (this: Duration, fallback: Duration | null): Duration | null {
  return this.isValid() ? this : fallback;
};

/**
 * Why an invalid duration is, `"unreadable"` without an entry.
 */
const reasons = new WeakMap<object, yugaType.Duration.Reason>();

const keep = (duration: Duration, source: Duration): void => {
  const reason = reasons.get(source);

  if (reason) reasons.set(duration, reason);
};

/**
 * Sets the milliseconds of a total, `NaN` when it isn't finite.
 */
const setTotal = (duration: Duration, ms: number): void => {
  if (ms - ms === 0) duration.$ms = ms;
  else {
    duration.$ms = NaN;
    if (ms === ms) reasons.set(duration, "out-of-range");
  }
};

/**
 * `Duration#humanize`, see `yuga.Duration`.
 */
const humanized = function (
  this: Duration,
  withSuffix?: boolean | yugaType.HumanizeOptions
): string {
  const ms = this.$ms;
  const options = typeof withSuffix === "object" && withSuffix ? withSuffix : undefined;
  const suffix = options ? options.withSuffix : withSuffix;
  const numeric = options?.numeric;

  // NOTE: An invalid duration is the locale's invalid text, the same as with the thresholds.
  if (options?.round === false && ms === ms) {
    const size = Math.abs(ms);

    // NOTE: The largest whole unit, the same as the balanced parts (weeks are days).
    for (const [key, , length] of units) {
      if (key === "w" || key === "ms" || size < length) continue;

      const count = Math.trunc(size / length);

      return unitWords(
        count === 1 ? key : key + key,
        count,
        ms > 0,
        this.$f.locales?.[this.$locale],
        !suffix,
        numeric,
        wordsOptions(this.$f)
      );
    }

    return unitWords(
      "s",
      0,
      ms > 0,
      this.$f.locales?.[this.$locale],
      !suffix,
      numeric,
      wordsOptions(this.$f)
    );
  }

  // NOTE: perf, the duration is the difference, fixed lengths need no instances. The thresholds
  // are `relativeTime`'s.
  return relativeWords(
    (unit) => ms / lengthOf(unit, this.$f),
    this.$f.locales?.[this.$locale],
    !suffix,
    numeric ? { numeric } : undefined,
    wordsOptions(this.$f)
  );
};

// NOTE: How `console.log` and `util.inspect` print durations in Node.js (`Duration<PT1H30M>`),
// assigned here since the key isn't a `unique symbol` TypeScript can declare.
// Development only, production builds drop it (`console.log` shows the raw object).
try {
  if (
    // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
    process.env.NODE_ENV !== "production"
  )
    (<Duration & Record<symbol, () => string>>Duration.prototype)[
      Symbol.for("nodejs.util.inspect.custom")
    ] = function (this: Duration) {
      return `Duration<${this.toISOString()}>`;
    };
} catch {}

// NOTE: From here (50 days) a number of milliseconds doesn't hold a nanosecond.
const long = 2 ** 32;

/**
 * Sets the parts as given, the total is each part's length (`NaN` for an unknown unit). No parts is
 * an invalid duration: `NaN` milliseconds.
 */
const assign = (duration: Duration, parts: Parts | undefined): void => {
  let total = parts ? 0 : NaN;

  // NOTE: A `NaN` part is an invalid duration, a missing one is 0.
  for (const key in parts)
    total += key === "ns" ? parts[key]! / 1e6 : msOf(parts[key] ?? 0, <number>lengths[key]);

  // NOTE: perf, `$ms`, `$d` and `$e` in the same order as `balance`, one shape for every duration.
  setTotal(duration, total);
  duration.$d = parts ?? {};
  // NOTE: perf, a short whole number of milliseconds has nothing below one, the parts aren't read
  // again.
  duration.$e =
    parts && (Math.trunc(total) !== total || Math.abs(total) >= long) && exactOf(parts)[1]
      ? parts
      : undefined;
};

/**
 * Splits milliseconds into years, months, days, hours, minutes, seconds and milliseconds, each
 * rounded toward zero.
 *
 * NOTE: perf, unrolled with one object shape. Functions, not methods: only numbers and parts reach
 * them.
 */
const balance = (duration: Duration, ms: number): void => {
  // NOTE: An infinite duration is invalid, the same as a date.
  setTotal(duration, ms);

  // NOTE: perf, below 24 days (a 32-bit integer, so no years or months) the parts are integer
  // arithmetic, a floating point `%` is slow. `-0` goes the long way: it stays `-0` in `ms`.
  const whole = ms | 0;

  if (whole === ms && (whole !== 0 || 1 / ms > 0)) {
    const rest = whole % day;

    duration.$d = {
      y: 0,
      M: 0,
      d: (whole / day) | 0,
      h: (rest / 36e5) | 0,
      m: ((rest % 36e5) / 6e4) | 0,
      s: ((rest % 6e4) / 1e3) | 0,
      ms: rest % 1e3,
    };
    duration.$e = undefined;

    return;
  }

  const y = truncate(ms / <number>lengths["y"]);
  ms %= <number>lengths["y"];
  const M = truncate(ms / <number>lengths["M"]);
  ms %= <number>lengths["M"];
  const d = truncate(ms / day);
  ms %= day;
  const h = truncate(ms / 36e5);
  ms %= 36e5;
  const m = truncate(ms / 6e4);
  ms %= 6e4;
  const s = truncate(ms / 1e3);

  duration.$d = { y, M, d, h, m, s, ms: ms % 1e3 };
  // NOTE: perf, a fraction of a millisecond isn't marked here, `balance` would be too big to inline:
  // its parts are exact as they are.
  duration.$e = undefined;
};

// NOTE: The nanoseconds of a balanced duration of `ms` whole milliseconds, in its `ms` part, which
// is under a second and so holds them.
const addNanoseconds = (duration: Duration, ms: number, ns: number): void => {
  const parts = duration.$d;

  parts["ms"] = (parts["ms"] ?? 0) + ns / 1e6;
  duration.$ms = ms + ns / 1e6;
  duration.$e = parts;
};

// NOTE: Balances the length of exact parts, one number of milliseconds can't hold it.
const balanceExact = (duration: Duration, parts: Parts): void => {
  const [ms, ns] = exactOf(parts);

  balance(duration, ms);
  if (ns) addNanoseconds(duration, ms, ns);
};

// NOTE: The exact parts of a number of microseconds or nanoseconds, for `read`.
class Finer {
  constructor(readonly parts: Parts) {}
}

// NOTE: `NaN` for an unknown unit.
const finer = (
  input: yugaType.DurationInput | undefined,
  factory: yugaType.Factory,
  unit: string | null | undefined
): Finer | number => {
  if (unit !== "us" && unit !== "ns") return NaN;

  const number = amountOf(input, factory);
  const per = unit === "us" ? 1e3 : 1e6;

  return new Finer({
    ms: Math.trunc(number / per),
    ns: roundOut((number % per) * (1e6 / per)),
  });
};

/**
 * Sets the parts of an object, a string or a `Temporal.Duration`, or balances the exact parts of a
 * duration or of microseconds and nanoseconds. Gives the nominal days.
 */
const read = (
  duration: Duration,
  input: yugaType.DurationInput | Finer,
  factory: yugaType.Factory
): number => {
  if (input instanceof Finer) {
    balanceExact(duration, input.parts);

    return 0;
  }

  if (isDuration(input)) {
    // NOTE: In the order of `balance`, one shape for every duration. The parts are never changed
    // once set, so they are shared. What has no parts (`Object.create(Duration.prototype)`) is
    // invalid.
    setTotal(duration, input.$d ? input.$ms : NaN);
    duration.$d = input.$d || {};
    duration.$e = input.$e;
    keep(duration, input);

    return input.$n;
  }

  const parts = partsOf(input, factory);

  assign(duration, parts);
  if (parts && typeof input === "string") duration.$e = exactSeconds(input, parts) ?? duration.$e;

  return parts && !parts["y"] && !parts["M"] ? (parts["w"] || 0) * 7 + (parts["d"] || 0) : NaN;
};

/**
 * Checks if a value is a duration of any factory.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
const isDuration = (value: unknown): value is Duration => {
  // NOTE: By the marker on the prototype, so a duration of another copy of yugajs is one. Read in a
  // `try`, so hostile input (a proxy, a getter that throws) is none.
  try {
    return typeof value === "object" && (<Duration | null>value)?.$isDurationClass === true;
  } catch {
    return false;
  }
};

/**
 * Checks if a value is a `Temporal.Duration`.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
const isTemporal = (value: unknown): value is Temporal.Duration =>
  value instanceof Temporal.Duration;

/**
 * The parts of an object, an ISO 8601 string or a `Temporal.Duration`, nothing for anything else.
 */
const partsOf = (
  input: yugaType.DurationInput | undefined,
  factory: yugaType.Factory
): Parts | undefined => {
  if (isTemporal(input)) {
    return {
      y: input.years,
      M: input.months,
      w: input.weeks,
      d: input.days,
      h: input.hours,
      m: input.minutes,
      s: input.seconds,
      ...split(input.milliseconds, input.microseconds, input.nanoseconds),
    };
  }

  if (typeof input === "object" && input) {
    const parts: Parts = {};
    let quarters: number | undefined;
    let us: number | undefined;
    let ns: number | undefined;

    // NOTE: Each value as a number (a bigint is its number). An `undefined` one is left out, the
    // parts are added up key by key (`yugajs/addons/interval`).
    for (const key of Object.keys(input)) {
      const value = (<Parts>input)[key];

      if (value === undefined) continue;

      const short = unitOf(key, factory);
      const number = factory.$.number(value);

      // NOTE: Microseconds and nanoseconds are counted apart (see `split`).
      const below = short === null && factory.$.unit(key);

      if (below === "us") us = (us ?? 0) + number;
      else if (below === "ns") ns = (ns ?? 0) + number;
      else if (short !== "q") parts[short ?? key] = number;
      else quarters = (quarters ?? 0) + number;
    }

    // NOTE: Added last, in whatever order the object names the months and the quarters.
    if (quarters !== undefined) parts["M"] = (parts["M"] ?? 0) + 3 * quarters;
    if (us !== undefined || ns !== undefined)
      Object.assign(parts, split(parts["ms"] ?? 0, us ?? 0, ns ?? 0));

    return parts;
  }

  // NOTE: perf, one match (not `test` then `exec`).
  const match = typeof input === "string" && isoPattern.exec(input);

  if (!match) return;

  // NOTE: A leading `-` negates every part (Day.js ignores it, `-P1D` is a day there).
  const sign = match[1] === "-" ? -1 : 1;
  // NOTE: ISO 8601's decimal comma is a point (Day.js reads `0,5` as `NaN`).
  const at = (index: number): number =>
    match[index] ? Number(match[index].replace(",", ".")) * sign + 0 : 0;

  // NOTE: perf, one object literal (one shape, no keyed stores).
  const parts: Parts = {
    y: at(2),
    M: at(3),
    w: at(4),
    d: at(5),
    h: at(6),
    m: at(7),
    s: at(8),
  };
  return parts;
};

/**
 * A part of a duration by short unit: `ms` is the total modulo 1000 and `w` the total's weeks
 * (truncated), `0` for a missing, `NaN` or unknown one.
 */
const part = (duration: Duration, key: string): number =>
  duration.isValid()
    ? (key === "ms"
        ? duration.$ms % 1e3
        : key === "w"
          ? truncate(duration.$ms / <number>lengths["w"])
          : duration.$d[key]) || 0
    : NaN;

/**
 * The milliseconds within the second and the nanoseconds below them, `NaN` when invalid.
 */
const fraction = (duration: Duration): [ms: number, ns: number] => {
  if (!duration.isValid()) return [NaN, NaN];
  // NOTE: perf, most are whole milliseconds, their parts aren't read.
  if (!duration.$e && Math.trunc(duration.$ms) === duration.$ms) return [duration.$ms % 1e3, 0];

  const [ms, ns] = exactOf(duration.$e ?? duration.$d);

  // NOTE: Whole nanoseconds, as `toTemporal` and the texts, never a millisecond more than the
  // truncated parts above.
  return [ms % 1e3, Math.max(-999_999, Math.min(999_999, Math.round(ns)))];
};

const getter = (name: string, get: (duration: Duration) => number): void => {
  Object.defineProperty(Duration.prototype, name, {
    configurable: true,
    get(this: Duration): number {
      return get(this);
    },
  });
};

// NOTE: `+ 0` turns `-0` into `0`.
getter("milliseconds", (duration) => fraction(duration)[0] + 0);
getter("microseconds", (duration) => Math.trunc(fraction(duration)[1] / 1e3) + 0);
getter("nanoseconds", (duration) => Math.trunc(fraction(duration)[1] % 1e3) + 0);

// NOTE: The other fields (`hours`) and the totals (`asHours()`) come from the list of units.
for (const [key, plural] of units) {
  const prototype = <Duration & Record<string, () => number>>Duration.prototype;

  if (key !== "ms") getter(plural, (duration) => part(duration, key));
  prototype[`as${plural[0]!.toUpperCase()}${plural.slice(1)}`] = function (this: Duration) {
    return this.$ms / <number>lengths[key];
  };
}

type Id = "duration" | "locales";

/**
 * Durations, Day.js's `duration` plugin: `yuga.duration()`, `yuga.isDuration()` and
 * `instance.add(duration)` / `instance.subtract(duration)`.
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { duration } from "yugajs/addons/duration";
 * const yuga = base.with(duration);
 * ```
 *
 * NOTE: A duration added to (or subtracted from) an instance of a factory without this addon moves
 * it by its total milliseconds, a month is not a calendar month there. With the addon, a duration
 * of any factory moves the instance by its years and months.
 *
 * NOTE: `humanize` uses the words and thresholds of `relativeTime` (`yugajs/addons/relative-time`).
 */
export const duration: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "duration",
  requires: [locales],
  when: {
    // NOTE: A plain value's `add` and `subtract` of a duration are the plain addon's code, see
    // `shared/plain-duration.ts`.
    plain({ yuga }) {
      (<{ $pm?: MoveByDuration | undefined }>(<object>yuga)).$pm = getPlainDuration();
    },
  },
  install({ Class, yuga }) {
    // NOTE: The class is shared by every factory, so each gets its own subclass: what another addon
    // (`duration-format`) sets on the durations of a factory stays with it. Its durations are built
    // as the class of the receiver (`add`, `locale`, `clone`).
    const Own = { Duration: class extends Duration {} }.Duration;

    Own.prototype.$f = yuga;
    // NOTE: A number is no unit: `Array#map` passes the index.
    yuga.duration = <never>((input?: yugaType.DurationInput, unit?: yugaType.Unit) => {
      const made = new Own(input, typeof unit === "number" ? undefined : unit, yuga.locale(), yuga);

      // NOTE: A `NaN` given as an amount is out of range, as it is for a date.
      if (input !== input || (!isDuration(input) && Object.values(Object(input)).includes(NaN)))
        reasons.set(made, "out-of-range");

      return made;
    });
    yuga.isDuration = <typeof yuga.isDuration>isDuration;

    // NOTE: A duration of another factory is copied with its parts as this factory's own before an
    // instance moves by it, the handler is the class's (see `handlers` below).
    // NOTE: Never throws: what is a Duration without its parts (`Object.create(Duration.prototype)`)
    // is invalid, `NaN`. The parts are read through the prototype, a value made from a duration has
    // them.
    // NOTE: perf, one `isDuration` only for a duration, a number or a unit skips the rest.
    const own = (value: yugaType.DurationInput | undefined): yugaType.DurationInput | undefined => {
      if (!isDuration(value)) return value;

      return !value.isValid() || typeof value.$d !== "object"
        ? NaN
        : value.constructor === Own
          ? value
          : Object.assign(Object.create(Own.prototype), {
              $ms: value.$ms,
              $d: value.$d,
              $e: value.$e,
              $n: value.$n,
              $locale: value.$locale,
            });
    };

    for (const name of ["add", "subtract"] as const) {
      const method = yuga.$.previous(name);

      Class.prototype[name] = function (
        this: yugaType.Yuga,
        value: yugaType.DurationInput | undefined,
        unit?: yugaType.Unit
      ) {
        return Reflect.apply(method.f!, this, [own(value), unit]);
      };
    }

    /**
     * `until` and `since`: `Temporal`'s, between the two dates as `Temporal` values.
     */
    const between = (name: "until" | "since") =>
      function (
        this: yugaType.Yuga,
        other: yugaType.Parsable,
        options?: yugaType.DifferenceOptions
      ): yugaType.Duration.Unchecked {
        const dated = yuga.isYuga(other);
        const date = <yugaType.Yuga>(<object>(dated ? other : yuga(other)));
        const failed = () => {
          const unreadable = [this, date].some(
            (of) => (<{ reason: string }>(<object>of)).reason === "unreadable"
          );

          // NOTE: What can't be read is `unreadable`, `NaN` is `out-of-range`.
          return yuga.duration(<never>(unreadable ? "?" : NaN));
        };

        try {
          const calendar = this.calendarId;
          const zoned = other instanceof Temporal.ZonedDateTime;
          // NOTE: `null` for an invalid date, `until` throws then.
          let from = this.toTemporal();
          let to = zoned ? other : date.toTemporal();

          if (dated) {
            if (date.calendarId !== calendar) return failed();
          } else if (!zoned) to = to.withTimeZone(from.timeZoneId);

          // NOTE: What `Temporal` counts in: ISO for a calendar it hasn't (one of
          // `custom-chronology`, or with periods) and for a custom one of a built-in id
          // (`"persian"`), days and shorter are the same in every calendar, years and months not.
          let counted = yuga.$.calendar.known?.(calendar) ? "iso8601" : calendar;

          try {
            from = from.withCalendar(counted);
          } catch {
            counted = "iso8601";
            from = from.withCalendar(counted);
          }

          if (counted !== calendar) {
            const { largestUnit, smallestUnit } = options ?? {};

            if (/^(year|month)/.test(`${largestUnit}`) || /^(year|month)/.test(`${smallestUnit}`))
              return failed();
          }

          // NOTE: A `Temporal` value of the ISO calendar is a moment, as text and a `Date`, one of
          // another calendar keeps its own, which `Temporal` refuses.
          if (!zoned || to.calendarId === "iso8601" || to.calendarId === calendar)
            to = to.withCalendar(counted);

          const made = yuga.duration(
            from[name](to, <Parameters<Temporal.ZonedDateTime["until"]>[1]>options)
          );

          (<Duration>(<object>made)).$locale = this.localeName;

          return made;
        } catch {
          return failed();
        }
      };

    Class.prototype.until = <never>between("until");
    Class.prototype.since = <never>between("since");

    yuga.$.handlers.set(Own, {
      add: (instance, { $d, $e }: Duration, sign) => moveParts(instance, $e ?? $d, sign),
    });
  },
});
