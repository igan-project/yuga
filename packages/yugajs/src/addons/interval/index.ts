import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

import { bounds as boundsAddon } from "yugajs/addons/bounds";
import { diff } from "yugajs/addons/diff";
import { duration } from "yugajs/addons/duration";
import { format as formatAddon } from "yugajs/addons/format";
import { cldrText, intlName } from "../locales/intl-name.js";
import { cached } from "../../shared/formatters.js";
import { takePacks } from "../../shared/packs.js";
import { difference, patternText, thinOf } from "./range.js";
import { utcOffsetOf } from "../../shared/utc-offset.js";
import { setPlainInterval } from "../../shared/plain-interval.js";
import { installPlain } from "./plain.js";

export type * from "./plain-types.js";

// NOTE: Only `plain` runs it (see `shared/plain-interval.ts`).
setPlainInterval(installPlain);

declare module "yugajs" {
  export namespace yuga {
    export interface RecurrenceSkipped {
      interval: yugaType.Interval | yugaType.PlainDateInterval | yugaType.PlainDateTimeInterval;
    }

    export interface RecurrenceExclusions<Ids extends string = never> {
      /**
       * Every occurrence that starts in it, its end excluded.
       */
      interval: "interval" extends Ids
        ? | yugaType.Interval<Ids>
          | yugaType.Interval
          | yugaType.Interval.Invalid
          | ("plain" extends Ids
              ? | yugaType.PlainDateInterval<Ids>
                | yugaType.PlainDateTimeInterval<Ids>
                | yugaType.PlainDateInterval
                | yugaType.PlainDateTimeInterval
                | yugaType.PlainDateInterval.Invalid
                | yugaType.PlainDateTimeInterval.Invalid
              : never)
        : never;
    }

    /**
     * An interval from two of its start, end and duration (see `yuga.interval`).
     */
    export type IntervalObject<Ids extends string = never> =
      | { start: yugaType.Readable<Ids>; end: yugaType.Readable<Ids> }
      | { start: yugaType.Readable<Ids>; duration: yugaType.Duration.Readable<Ids> }
      | { duration: yugaType.Duration.Readable<Ids>; end: yugaType.Readable<Ids> };

    /**
     * The time from a start up to an end, immutable. It contains its start but not its end
     * (`[start, end)`), the same as Luxon's `Interval`.
     *
     * Methods with a unit compare whole units in the interval's time zone and locale (see
     * `startOf`): the units it touches, from the one of its start up to the one before its end (or
     * the end's own when the end isn't at the start of one). An unknown unit is `NaN`, `false` or
     * none (see `yuga.Unit`).
     *
     * `Interval` is a valid interval. What `yuga.interval` makes may be invalid (`Interval |
     * Interval.Invalid`), check it with `isValid()` or `or()`.
     *
     * Methods that take another interval read anything else with `yuga.interval(value)` (an ISO
     * 8601 string, a parsable up to now), an invalid one is `false`, `null` or none.
     *
     * NOTE: `splitBy` and `divideEqually` make none past 100,000 parts (millions would take seconds
     * and as much memory), `iterate` is lazy. A step under a nanosecond is none.
     */
    export interface IntervalMembers<
      Ids extends string = never,
    > extends yugaType.Checkable<yuga.Interval> {
      /**
       * What tells an interval from a `PlainDateInterval` and a `PlainDateTimeInterval`.
       */
      readonly kind: "zoned";
      readonly start: yugaType.Yuga<Ids>;
      /**
       * The end, in the time zone, locale and chronology of the start.
       */
      readonly end: yugaType.Yuga<Ids>;

      /**
       * The length in milliseconds. In another unit: `end.diff(start, unit)`, or
       * `duration.as(unit)`.
       */
      readonly length: number;
      /**
       * The length as a duration of milliseconds (`{ ms }`, so it adds back exactly).
       */
      readonly duration: yugaType.Duration<Ids>;
      /**
       * Both ends are valid and the start isn't after the end. An empty interval is valid. Only a
       * value that may be invalid needs the check.
       */
      isValid(): this is Interval<Ids>;
      /**
       * The start and the end are the same moment.
       */
      isEmpty(): boolean;
      /**
       * The number of units the interval touches, Luxon's `count`: `[2024-01-31, 2024-02-01)` is 1
       * month (it ends before February). Milliseconds by default, `NaN` for an unknown unit.
       */
      count(unit?: yugaType.Unit | "isoWeek"): number;

      /**
       * The moment is inside, or with a unit inside one of the units the interval touches.
       */
      contains(date: yugaType.Parsable<Ids>, unit?: yugaType.Unit | "isoWeek"): boolean;
      /**
       * The interval ends before or at the moment (its end isn't in it).
       */
      isBefore(date: yugaType.Parsable<Ids>): boolean;
      /**
       * The interval starts after the moment.
       */
      isAfter(date: yugaType.Parsable<Ids>): boolean;
      /**
       * The intervals share some time, or with a unit some unit. An empty interval shares no time
       * (with a unit it touches the unit it is inside, and none at the unit's start).
       */
      overlaps(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean;
      /**
       * One ends where the other starts.
       */
      abuts(other: Interval): boolean;
      /**
       * The other one is inside this one, ends included.
       */
      engulfs(other: Interval): boolean;
      /**
       * The same start and end, or with a unit the same units.
       */
      isSame(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean;

      /**
       * The time in both, `null` when they don't overlap.
       */
      intersection(other: Interval): Interval<Ids> | null;
      /**
       * From the earliest start to the latest end, the time between them included.
       */
      union(other: Interval): Interval<Ids>;
      /**
       * The parts of this interval none of the others cover.
       */
      difference(...others: Interval[]): Interval<Ids>[];

      /**
       * Consecutive intervals of an amount of a unit (milliseconds by default), the last one cut at
       * the end. The n-th one starts at the start plus n times the amount, so months keep their end
       * (Jan 31, Feb 29, Mar 31), and a fraction of a calendar unit is time (half a day is 12
       * hours), the same as Luxon. A step that lands on the previous one (a day the time zone
       * skips) is left out. An amount that doesn't move forward is none.
       */
      splitBy(value: number, unit?: yugaType.Unit): Interval<Ids>[];
      /**
       * Consecutive intervals of a duration, each part multiplied (the n-th one starts at the start
       * plus n times the duration).
       */
      splitBy(duration: yugaType.DurationInput<Ids>): Interval<Ids>[];
      /**
       * The interval cut at the moments inside it.
       */
      splitAt(...dates: yugaType.Parsable<Ids>[]): Interval<Ids>[];
      /**
       * The interval cut into equal parts (to the millisecond, at most one per millisecond), none
       * when empty or invalid, for a count that isn't finite or past 100,000 parts.
       */
      divideEqually(parts: number): Interval<Ids>[];
      /**
       * The moments from the start at each step (n times the amount or the duration, see `splitBy`)
       * up to the end, without it. Lazy, for long intervals.
       */
      iterate(value: number, unit?: yugaType.Unit): Generator<yugaType.Yuga<Ids>, void>;
      iterate(duration: yugaType.DurationInput<Ids>): Generator<yugaType.Yuga<Ids>, void>;
      /**
       * Each day up to the end, `iterate(1, "day")`, lazily (`for (const day of interval)`), none
       * past 100,000 days (`[...interval]` would make millions of instances).
       */
      [Symbol.iterator](): Generator<yugaType.Yuga<Ids>, void, undefined>;

      /**
       * A new interval from another start, or a function of the current one. Invalid with a start
       * after the end.
       */
      withStart(
        value: yugaType.Parsable<Ids> | ((start: yugaType.Yuga<Ids>) => yugaType.Parsable<Ids>)
      ): yuga.Interval.Unchecked<Ids>;
      /**
       * A new interval to another end, or a function of the current one. Invalid with an end before
       * the start.
       */
      withEnd(
        value: yugaType.Parsable<Ids> | ((end: yugaType.Yuga<Ids>) => yugaType.Parsable<Ids>)
      ): yuga.Interval.Unchecked<Ids>;
      /**
       * The time zone of the start.
       */
      readonly timeZoneId: string;
      /**
       * The name of the start's locale.
       */
      readonly localeName: string;
      /**
       * Both ends in another time zone, see `Yuga#tz`. With `keepLocalTime` the end can land before
       * the start (a clock that repeats or skips an hour), so the result may be invalid.
       */
      tz<Zone extends string>(
        zone: string extends Zone ? never : Zone,
        keepLocalTime?: false
      ): Interval<Ids>;
      /**
       * A time zone from a `string` variable may be unknown, so the result may be invalid.
       */
      tz(zone: string, keepLocalTime?: boolean): yuga.Interval.Unchecked<Ids>;
      utc(keepLocalTime?: false): Interval<Ids>;
      utc(keepLocalTime?: boolean): yuga.Interval.Unchecked<Ids>;
      local(keepLocalTime?: false): Interval<Ids>;
      local(keepLocalTime?: boolean): yuga.Interval.Unchecked<Ids>;
      /**
       * The locale name of the start.
       */
      /**
       * Both ends in another locale, see `Yuga#locale`.
       */
      locale(preset: string | yugaType.Locale<Ids>): Interval<Ids>;

      /**
       * ISO 8601 in UTC, `"start/end"` with both ends' `toISOString()` (with a `Z`, no time zone or
       * calendar). `"Invalid Date"` for an invalid interval whose end is invalid, the same as
       * `Yuga#toISOString`.
       */
      toISOString(): string;
      /**
       * The text of `toString()` (used by `JSON.stringify`, which gets `null` for an invalid
       * interval).
       */
      toJSON(): string;
      /**
       * `"start/end"` with both ends' `toString()`: the offset, the time zone and the calendar,
       * such as
       * `2024-05-15T10:00:00-04:00[America/New_York]/2024-05-16T10:00:00-04:00[America/New_York]`.
       * `yuga.interval(text)` reads it back (a calendar other than ISO's needs `chronology`).
       * `"Invalid Interval"` when invalid.
       */
      toString(): string;
      /**
       * Both ends formatted with `Yuga#format` and joined with the separator.
       */
      format(template?: string, separator?: string): string;
      /**
       * A range in the interval's locale and time zone with `Intl.DateTimeFormat#formatRange`,
       * which writes the parts both ends share once ("May 15 – 17, 2024", "15–17 mai 2024"). `{
       * dateStyle: "medium" }` by default, `"Invalid Interval"` when invalid.
       *
       * The engine's own data is CLDR's in Chromium, Firefox and Node.js, and differs in Safari
       * (`"May 15, 2024 at 10:00 AM"` for `"May 15, 2024, 10:00 AM"`, German's missing `Uhr`,
       * Russian's em dash, Czech's and Korean's years, Catalan's `de`) and in older WebKit. A pack
       * of the language (`import de from "yugajs/locale/range/de"; yuga.define({ locales: { de }
       * })`, or `yuga.locale("de", [de])`) holds CLDR's interval patterns where they differ and
       * writes the range from them, the fields in the engine's own digits and names: the same text
       * in every engine; without one the text is the engine's own, in every locale. Arabic's
       * no-break spaces are plain ones either way.
       *
       * NOTE: A custom locale whose name isn't a BCP 47 tag formats in English. Invalid options
       * (`Intl` throws) are the default ones. Dates ICU can't write in the calendar (Chinese ones
       * past the year 80,000) are Gregorian. A registered custom calendar
       * (`yugajs/addons/custom-chronology`) isn't known to `Intl`: its range is
       * `format("YYYY-MM-DD")` in its dates, whatever the options.
       */
      formatRange(options?: Intl.DateTimeFormatOptions): string;
    }

    /**
     * What the interval addon adds to the types of a factory that has it (and the duration addon it
     * installs): with the recurrence addon too, a rule of that factory has `intervals()` and takes
     * an interval in `between()`.
     */
    export interface AddonKinds<Ids extends string> {
      interval: {
        Requires: Id;
        Locale: {
          /**
           * The patterns of `interval.formatRange()` in CLDR's words, from a pack
           * (`yugajs/locale/range/en`); without it, the engine's own text.
           */
          range?: RangeRules;
        };
        Factory: ("plain" extends Ids ? yuga.PlainIntervalCalls<Ids> : {}) & {
          /**
           * An interval, the time from a start up to an end (half-open: it contains its start but
           * not its end), the `interval` addon. Two parsables, an object with two of `start`, `end`
           * and `duration`, or an ISO 8601 interval (`"2024-05-15T10:00Z/2024-05-15T12:00Z"`,
           * `"2024-05-15T10:00Z/PT2H"`, `"PT2H/2024-05-15T12:00Z"`, or `"2024-05-15T10:00/12:00"`
           * where the end's missing parts come from the start). An end without an offset or a time
           * zone of its own is wall-clock time in the start's
           * (`"2024-05-15T10:00[Europe/Paris]/12:00"` ends at 12:00 in Paris, `"…/2024-05-17"` at
           * its midnight).
           *
           * A duration is added to the start (or subtracted from the end) the same as Luxon's
           * `plus`: whole years, months, weeks and days on the wall clock in its time zone,
           * resolved once at the new date, then the rest as time (half a day is 12 hours, a
           * fraction of a month counts 30 days), the same as `instance.add(duration)`. A number is
           * exact milliseconds.
           *
           * NOTE: The interval is in the time zone, locale and chronology of its start, the end is
           * moved into them.
           *
           * @example
           *   yuga.interval({ start: "2024-05-15", duration: { days: 2 } }).or(null)?.formatRange(); // "May 15 – 17, 2024"
           */
          interval: {
            (
              start: yugaType.Readable<Ids>,
              end: yugaType.Readable<Ids>
            ): yuga.Interval.Unchecked<Ids>;
            // NOTE: A valid date and a duration written in the code that isn't negative always
            // make a valid interval.
            <const N extends number = never>(
              object:
                | {
                    start: yugaType.Known<Ids>;
                    duration: N | yuga.DurationObject<N>;
                    end?: never;
                  }
                | {
                    duration: N | yuga.DurationObject<N>;
                    end: yugaType.Known<Ids>;
                    start?: never;
                  }
            ): [Extract<`${N}`, `-${string}`>] extends [never]
              ? yugaType.Written<N, yuga.Interval<Ids>, yuga.Interval.Unchecked<Ids>>
              : yuga.Interval.Unchecked<Ids>;
            (object: IntervalObject<Ids>): yuga.Interval.Unchecked<Ids>;
            (iso: string): yuga.Interval.Unchecked<Ids>;

            /**
             * The valid intervals sorted by start, the ones that overlap or abut joined into one.
             * Invalid intervals are left out, other values are read with `yuga.interval(value)`.
             */
            merge(intervals: readonly Interval[]): Interval<Ids>[];

            /**
             * The time covered by exactly one of the intervals, merged (see `merge`). Invalid
             * intervals are left out, the same values as `merge`.
             */
            xor(intervals: readonly Interval[]): Interval<Ids>[];
          };

          /**
           * Whether a value is an interval.
           */
          // oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
          isInterval(value: unknown): value is yuga.Interval.Unchecked<Ids>;
        } & ("plain" extends Ids ? yuga.PlainIntervalFactory<Ids> : {});

        ZonedRecurrence: "recurrence" extends Ids
          ? {
              /**
               * The occurrences in a range as intervals: each starts at the occurrence and lasts
               * the rule's `duration`, or its override's. None for an occurrence without one (a
               * rule without a `duration`, but for its overrides), and for a range it can't read. A
               * date without an offset is read in the rule's time zone, as by `next`.
               *
               * An occurrence is in when its interval overlaps the range, the same as
               * `Interval#overlaps` (half-open: one that ends exactly where the range starts, or
               * starts where it ends, is out), so a 2-hour occurrence that starts an hour before
               * the range counts. This is wider than `between()`, which takes the occurrences that
               * start in the range. `maximumOccurrences` at most. An empty range finds the
               * occurrences in progress at that moment.
               *
               * @param inclusive - The ends count too (an interval that only touches the range is
               *   in).
               */
              intervals(
                from: yugaType.Parsable<Ids>,
                to: yugaType.Parsable<Ids>,
                inclusive?: boolean
              ): Interval<Ids>[];
              /**
               * The same, in an interval (its start and end).
               */
              intervals(range: Interval, inclusive?: boolean): Interval<Ids>[];
              /**
               * The occurrences that start in an interval (its start and end), `inclusive` as for
               * two dates. Without it the interval is half-open, as `contains`: one at its start is
               * in, one at its end is out. An occurrence that starts before the range and lasts
               * into it isn't one, see `intervals()`.
               */
              between(range: Interval, inclusive?: boolean): yugaType.Yuga<Ids>[];
            }
          : {};

        DateRecurrence: "recurrence" extends Ids
          ? {
              /**
               * The occurrences that start in an interval (its start and end), `inclusive` as for
               * two dates. Without it the interval is half-open, as `contains`: one at its start is
               * in, one at its end is out. An occurrence that starts before the range and lasts
               * into it isn't one, see `intervals()`.
               */
              between(range: Interval, inclusive?: boolean): yugaType.PlainDate<Ids>[];
            } & yuga.PlainDateRuleIntervals<Ids>
          : {};

        DateTimeRecurrence: "recurrence" extends Ids
          ? {
              /**
               * The occurrences that start in an interval (its start and end), `inclusive` as for
               * two dates. Without it the interval is half-open, as `contains`: one at its start is
               * in, one at its end is out. An occurrence that starts before the range and lasts
               * into it isn't one, see `intervals()`.
               */
              between(range: Interval, inclusive?: boolean): yugaType.PlainDateTime<Ids>[];
            } & yuga.PlainDateTimeRuleIntervals<Ids>
          : {};
      };
    }

    /**
     * An interval of a factory with the addons `Ids`: its ends are that factory's instances, and
     * the intervals made from it its own. Without addons it is `Interval`.
     */
    export type Interval<Ids extends string = never> = IntervalMembers<Ids> &
      yugaType.Kinds<Ids, "Interval">;

    export namespace Interval {
      /**
       * Why an interval is invalid: an end that can't be read, an end before the start, or an
       * invalid date's own reason.
       */
      export type Reason = yugaType.Yuga.Reason | "end-before-start";

      /**
       * An interval that can't be used until it's checked: `yuga.interval(start, end)` gives an
       * `Interval | Interval.Invalid`. It's the same for every factory.
       */
      export interface Invalid extends yugaType.InvalidValue<yuga.Interval, Reason> {
        // NOTE: In types only, so that `kind` narrows an interval that may be invalid.
        readonly kind?: undefined;
      }

      /**
       * An interval that is valid or not, what reading gives: check it with `isValid()` or `or()`.
       */
      export type Unchecked<Ids extends string = never> = yugaType.OrInvalid<
        yuga.Interval<Ids>,
        Invalid
      >;
    }
  }
}

// NOTE: The ids of a factory with the addon: its own, and `duration` that it installs.
type Id = "interval" | "duration" | "diff" | "bounds" | "format" | "locales";

type Factory = yugaType.Factory<Id>;

/**
 * A moment: a date, or its two fields.
 */
type Moment = { readonly $e: number; readonly $n: number };

type Bounds = [start: Moment, end: Moment];

// NOTE: The parts of a duration by short unit (`y M w d h m s ms`).
type Parts = Record<string, number>;

/**
 * The factory of an instance (the interval class is shared by every factory, its methods reach the
 * factory through its start).
 */
const factoryOf = (instance: yugaType.Yuga<Id>): Factory => instance.constructor.f;

/**
 * An instance at an epoch in the time zone, locale and chronology of another.
 */
const at = (
  { $z, $l, $k, constructor }: yugaType.Yuga<Id>,
  epoch: number,
  nanoseconds?: number
): yugaType.Yuga<Id> => constructor.create(epoch, $z, $l, $k, nanoseconds);

/**
 * Negative, 0 or positive as `a` is before, at or after `b`, `NaN` with an invalid one.
 */
const order = (a: Moment, b: Moment): number => (a.$e === b.$e ? a.$n - b.$n : a.$e - b.$e);

const earlier = (a: Moment, b: Moment): Moment => {
  const apart = order(a, b);

  // NOTE: The invalid one when there is one, so its reason is kept.
  return apart <= 0 ? a : apart > 0 || a.$e === a.$e ? b : a;
};

const later = (a: Moment, b: Moment): Moment => {
  const apart = order(a, b);

  // NOTE: The invalid one when there is one, so its reason is kept.
  return apart >= 0 ? a : apart < 0 || a.$e === a.$e ? b : a;
};

const never: Moment = { $e: NaN, $n: 0 };

// NOTE: perf, a number isn't made into a date.
const momentOf = (factory: Factory, date: yugaType.Parsable<Id>): Moment =>
  // NOTE: An instance of an older copy of the library has no `$n`, the factory gives it one.
  factory.isYuga(date) && date.$n !== undefined
    ? date
    : typeof date === "number" || date instanceof Date
      ? { $e: factory.$.epoch(date), $n: 0 }
      : <yugaType.Yuga<Id>>factory(date);

/**
 * The instance in a factory: one of its own is kept, an instance of another factory (or anything
 * else) is moved into it, so what an interval stores always belongs to the factory that made it.
 */
const instanceOf = (value: yugaType.Readable<Id>, factory: Factory): yugaType.Yuga<Id> =>
  factory.isYuga(value) && factoryOf(<yugaType.Yuga<Id>>value) === factory
    ? <yugaType.Yuga<Id>>value
    : <yugaType.Yuga<Id>>factory(<yugaType.Parsable<Id>>value);

/**
 * A method called through the prototype of the instance, so an `observable` instance the caller
 * passed in isn't notified of values it never asked for.
 */
const through = (instance: yugaType.Yuga<Id>, key: string, ...args: Arg[]): yugaType.Yuga<Id> =>
  Object.getPrototypeOf(instance)[key].apply(instance, args);

/**
 * A method that moves an instance, called on a copy of it: the methods the prototype's own calls
 * use on `this` (a duration's `add` reads and moves the instance) would notify a subscribed one.
 */
const moved = (instance: yugaType.Yuga<Id>, key: string, ...args: Arg[]): yugaType.Yuga<Id> =>
  // NOTE: perf, only a subscribed instance has the method of its own (wrapped): the rest needs no copy.
  through(Object.hasOwn(instance, key) ? through(instance, "clone") : instance, key, ...args);

/**
 * What `through` and `moved` pass on to the methods they call.
 */
type Arg = number | string | boolean | yugaType.Locale | yugaType.Duration<Id> | undefined;

const day = 864e5;

/**
 * The number of hours an interval touches in a time zone with a transition off the hour (Chatham's
 * 45 minutes, Lord Howe's 30), `undefined` for the rest. An hour is a wall-clock hour at one
 * offset, so a transition bounds it, and the hour on both sides of it counts.
 */
const hoursOf = ({ start, end }: Interval): number | undefined => {
  const from = start.$e;
  // NOTE: An end with microseconds or nanoseconds is inside the millisecond, which counts.
  const to = end.$n ? end.$e + 1 : end.$e;

  // NOTE: Probes a day apart (more for a long interval, up to 1e4) find the transitions, no two
  // are less than two days apart. Past a week of stride (190 years) the count is the elapsed one.
  const step = Math.max(day, Math.ceil((to - from) / 1e4));
  if (step > 7 * day) return undefined;

  // NOTE: The exact offset in milliseconds (a local mean time has seconds), from the wall clock.
  const offsetAt = (epoch: number) => {
    const wall = at(start, epoch);
    const date = new Date(0);

    date.setUTCFullYear(wall.year, wall.month - 1, wall.day);
    date.setUTCHours(wall.hour, wall.minute, wall.second, wall.millisecond);

    return date.getTime() - epoch;
  };
  const probes: number[] = [];
  for (let epoch = from; epoch < to; epoch += step) probes.push(epoch);
  probes.push(Math.max(to - 1, from));
  const offsets = probes.map(offsetAt);

  // NOTE: The hour at each end may be bounded by a transition just past the interval.
  if (
    [...offsets, offsetAt(from - 36e5), offsetAt(to + 36e5)].every((offset) => offset % 36e5 === 0)
  )
    return undefined;

  let total = 0;
  let segment = from;
  const close = (until: number, offset: number) => {
    total += Math.floor((until - 1 + offset) / 36e5) - Math.floor((segment + offset) / 36e5) + 1;
  };

  for (let index = 1; index < probes.length; index++) {
    if (offsets[index] === offsets[index - 1]) continue;

    // NOTE: The first moment at the new offset.
    let low = probes[index - 1]!;
    let high = probes[index]!;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (offsetAt(middle) === offsets[index - 1]) low = middle;
      else high = middle;
    }
    close(high, offsets[index - 1]!);
    segment = high;
  }
  close(to, offsets[offsets.length - 1]!);

  return total;
};

/**
 * The most parts `splitBy` and `divideEqually` make (and days an interval iterates), beyond it none
 * (millions of instances would take seconds and as much memory).
 */
const maxParts = 1e5;

/**
 * Whether a value is an interval.
 */
// oxlint-disable-next-line typescript/no-restricted-types -- a type guard takes any value
const isInterval = (value: unknown): value is Interval => {
  // NOTE: The same as `isDuration`, an interval of another copy of yugajs is one.
  try {
    return typeof value === "object" && (<Interval | null>value)?.$isIntervalClass === true;
  } catch {
    return false;
  }
};

/**
 * An interval of any value `yuga.interval(value)` reads (an ISO 8601 string, a parsable up to
 * now…), so the methods that take another interval never fail on one.
 */
const intervalOf = (value: Interval, factory: Factory): Interval =>
  isInterval(value)
    ? // NOTE: An interval of another factory is moved into this one, what it makes belongs to it.
      factoryOf(value.start) === factory
      ? value
      : new Interval(instanceOf(value.start, factory), instanceOf(value.end, factory))
    : <Interval>factory.interval(value);

/**
 * The intervals of a list (see `intervalOf`).
 */
const listOf = (values: readonly Interval[], factory: Factory): Interval[] =>
  values.map((value) => intervalOf(value, factory));

/**
 * The length of each part of a duration, in the order they're added. A fraction of a year, a month,
 * a week or a day is time with Luxon's lengths (365 days, 30 days, 7 days, 24 hours).
 */
const lengths: Parts = {
  y: day * 365,
  M: day * 30,
  w: day * 7,
  d: day,
  h: 36e5,
  m: 6e4,
  s: 1e3,
  ms: 1,
  us: 1e-3,
  ns: 1e-6,
};

/**
 * The parts of an amount of a unit (milliseconds by default) or of a duration (any input of
 * `yuga.duration`, a number is milliseconds), `undefined` when unreadable or missing and `null` for
 * a duration out of range.
 *
 * NOTE: A duration is kept as is, `yuga.duration(number)` would rebalance it from its milliseconds
 * (a month would be 30.4 days).
 */
const partsOf = (
  value: yugaType.Duration.Readable<Id> | undefined,
  unit: yugaType.Unit | undefined,
  factory: Factory
): Parts | null | undefined => {
  if (typeof value === "number" || typeof value === "bigint") {
    const key = unit == null ? "ms" : factory.$.unit(unit);
    const number = factory.$.number(value);

    // NOTE: A quarter is 3 months, a date a day (Day.js's `add`). An unknown unit is none.
    // NOTE: A duration has no microseconds or nanoseconds, they are unknown here.
    return key ? (key === "q" ? { M: number * 3 } : { [key]: number }) : undefined;
  }
  if (value === undefined) return;

  const span = factory.isDuration(value) ? value : factory.duration(value);

  // NOTE: `NaN` is the only value not equal to itself. The raw parts of the duration addon
  // (`yuga.Duration` doesn't expose them).
  if (+span !== +span)
    return (<{ reason?: yugaType.Duration.Reason }>(<object>span)).reason === "out-of-range"
      ? null
      : undefined;

  // NOTE: `$e` are the exact parts of a duration with something below a millisecond.
  const { $d, $e } = <{ $d?: Parts; $e?: Parts }>span;

  return $e ?? $d;
};

/**
 * An instance moved by n times the parts (`-1` subtracts them), a duration's `add`: the whole
 * years, months, weeks and days on the wall clock, resolved once at the new date, then the rest as
 * time, Luxon's `plus`. Invalid without parts.
 */
const shift = (
  instance: yugaType.Yuga<Id>,
  parts: Parts | null | undefined,
  n: number
): yugaType.Yuga<Id> => {
  // NOTE: Parts it can't read are unreadable (`$n` -1, see `Yuga#reason`), ones past the range are
  // out of it, and an invalid instance keeps its own reason.
  if (!parts) return instance.isValid() ? at(instance, NaN, parts === null ? 0 : -1) : instance;

  let time = 0;
  let fraction = 0;
  // NOTE: Amounts under a millisecond, the sum of the milliseconds can't hold them.
  let finer = false;
  let span: Parts | undefined;

  for (const key in lengths) {
    const value = (parts[key] ?? 0) * n;

    // NOTE: perf, most parts are missing or zero.
    if (value === 0) continue;

    (span ??= {})[key] = value;

    if (lengths[key]! < day) {
      time += value * lengths[key]!;
      finer ||= key === "us" || key === "ns" || !Number.isInteger(value * lengths[key]!);
    } else fraction ||= value % 1 || 2;
  }

  // NOTE: perf, whole milliseconds of time alone need no duration, and nothing at all is the
  // instance itself. The rest is added as its duration, exact to the nanosecond.
  if (!fraction && !finer) return time === 0 ? instance : moved(instance, "add", time);

  return moved(instance, "add", <yugaType.Duration<Id>>factoryOf(instance).duration(span));
};

/**
 * The interval of an end and the other two (any of them `undefined`), see `IntervalObject`.
 */
const fromParts = (
  factory: Factory,
  start: yugaType.Readable<Id> | undefined,
  end: yugaType.Readable<Id> | undefined,
  span?: yugaType.Duration.Readable<Id>
): Interval => {
  if (start === undefined) {
    // NOTE: A duration alone is invalid (`yuga(undefined)` would be now).
    const last = instanceOf(end ?? null, factory);

    return new Interval(shift(last, partsOf(span, undefined, factory), -1), last);
  }

  const first = instanceOf(start, factory);

  return new Interval(
    first,
    end === undefined
      ? shift(first, partsOf(span, undefined, factory), 1)
      : instanceOf(end, factory)
  );
};

// NOTE: The offset at the end of an ISO 8601 time (`+02`, `-05:00`), and a date with its year. `Z` is
// not wall-clock time (`10:00Z[Europe/Paris]` is 12:00 there), so an end that has it from the start
// keeps it.
const offsetPattern = /[+-]\d\d(?::?\d\d)?$/;
const fullPattern = /^(?:[+-]\d{6}|\d{4})/;

/**
 * A date or time, and its RFC 9557 annotations (`[America/Toronto][u-ca=hebrew]`, `""` without). A
 * zone's name is not searched for a `T`, a `:` or an offset.
 */
const annotated = (text: string): [local: string, annotations: string] => {
  const open = text.indexOf("[");

  return open < 0 ? [text, ""] : [text.slice(0, open), text.slice(open)];
};

// NOTE: The date and the time are apart by a `T` or a space, the same as core's parsing.
const dateAndTime = (text: string): [date: string, time?: string] =>
  <[string, string?]>text.split(/[t ]/i);

/**
 * The text of the end of an ISO 8601 interval, a short one with its missing parts from the start:
 * the date's from the left (`2024-05-15/17` is the 17th), and the time when it has none, without
 * its offset (not `Z`) when the end is read in the start's time zone (`zoned`).
 */
const complete = (start: string, end: string, zoned: boolean): string => {
  if (fullPattern.test(end)) return end;

  const [date, time] = dateAndTime(annotated(start)[0]);
  const [clock, note] = annotated(end);
  // NOTE: A time alone (`12:00`) has no date, a date alone (`17`, `05-17`) has the start's time.
  const [endDate, endTime = zoned ? time?.replace(offsetPattern, "") : time] =
    /[t ]/i.test(clock) || !clock.includes(":") ? dateAndTime(clock) : ["", clock];
  // NOTE: A `T` with no time is kept before annotations, core refuses it.
  const rest = endTime || (note && endTime === "") ? `T${endTime}` : "";

  return date.slice(0, date.length - endDate.length) + endDate + rest + note;
};

/**
 * An interval of a start and an end written in ISO 8601. An end without an offset or a time zone of
 * its own is wall-clock time in the start's time zone (its offset without one), which the factory
 * reads the whole end in.
 */
const fromEnds = (start: string, end: string, factory: Factory): Interval => {
  const { $ } = factory;

  // NOTE: The offset as the factory read it (see `yuga.$.offset`), `""` when `Date` did.
  $.offset = undefined;
  const first = instanceOf(start, factory);
  const written = <string | undefined>$.offset;
  const named = $.zoneOf!({ parsable: start });
  // NOTE: `Z` and the names of UTC sort after the digits. An offset with seconds is no time zone.
  const zone = named || (written && $.zone({ zone: written < "0" ? written : "UTC" }));
  const text = complete(start, end, !!zone);
  const read = (timeZone: string) => <yugaType.Yuga<Id>>factory.tz(text, timeZone);
  let last = zone ? read(zone) : instanceOf(text, factory);

  // NOTE: A wall clock the zone has twice is at the start's offset, as the end of the same day is.
  if (named && first.isValid() && last.offset !== first.offset) {
    const other = read(first.offset);

    if (moved(other, "tz", named).offset === first.offset) last = other;
  }

  return fromParts(factory, first, last);
};

const isDuration = (part: string): boolean => {
  const code = part.charCodeAt(0);

  // NOTE: perf, `[+-]?P` in any case, without a regex.
  return ((code === 43 || code === 45 ? part.charCodeAt(1) : code) | 32) === 112;
};

/**
 * An ISO 8601 interval, `start/end`, `start/duration` or `duration/end`.
 */
const fromISO = (text: string, factory: Factory): Interval => {
  const [start, end, extra] = <[string, string?, string?]>text.split(/\/(?![^[\]]{0,99}\])/);

  if (end === undefined || extra !== undefined) return fromParts(factory, null, null);
  if (isDuration(start)) return fromParts(factory, undefined, end, start);
  if (isDuration(end)) return fromParts(factory, start, undefined, end);

  return fromEnds(start, end, factory);
};

/**
 * The epochs of an interval's start and end, or with a unit the start of the first unit it touches
 * and the end of the last one (the start of the next), in the time zone and locale of `reference`.
 * `NaN` when invalid.
 */
const bounds = (
  { start, end }: Interval,
  unit?: yugaType.Unit | "isoWeek",
  reference = start
): Bounds => {
  if (!(order(start, end) <= 0)) {
    // NOTE: An invalid end is passed on, so its reason is kept.
    const bad = start.$e !== start.$e ? start : end.$e !== end.$e ? end : never;

    return [bad, bad];
  }
  if (unit == null) return [start, end];

  // NOTE: Units are in the zone and locale of the interval compared against, the same as `isSame`.
  if (reference.$z !== start.$z || reference.$l !== start.$l || reference.$k !== start.$k) {
    start = at(reference, start.$e, start.$n);
    end = at(reference, end.$e, end.$n);
  }

  // NOTE: Through the prototype, so an `observable` instance the caller passed in isn't notified of values
  // it never asked for.
  const last = through(end, "startOf", unit);

  return [
    through(start, "startOf", unit),
    order(last, end) === 0 ? last : following(end, last, unit),
  ];
};

// NOTE: Where the unit after the one of `date` begins. The end's millisecond is the last one before
// it, and a microsecond or nanosecond is added to its start.
const following = (date: yugaType.Yuga<Id>, start: yugaType.Yuga<Id>, unit: string): Moment => {
  const short = factoryOf(date).$.unit(unit);

  return short === "us" || short === "ns"
    ? through(start, "add", 1, short)
    : { $e: through(date, "endOf", unit).$e + 1, $n: 0 };
};

const boundsOfBoth = (
  interval: Interval,
  other: Interval,
  unit?: yugaType.Unit | "isoWeek"
): [...Bounds, ...Bounds] => [
  ...bounds(interval, unit),
  // NOTE: Only an interval or a string (read with `yuga.interval`) has bounds, anything else
  // none, so no comparison holds.
  ...(isInterval(other) || typeof other === "string"
    ? bounds(intervalOf(other, factoryOf(interval.start)), unit, interval.start)
    : <Bounds>[never, never]),
];

/**
 * An interval between two epochs in the time zone and locale of an instance.
 */
const between = (reference: yugaType.Yuga<Id>, start: Moment, end: Moment): Interval =>
  new Interval(at(reference, start.$e, start.$n), at(reference, end.$e, end.$n));

/**
 * Consecutive intervals between instances.
 */
const chain = (points: yugaType.Yuga<Id>[]): Interval[] =>
  points.slice(1).map((point, index) => new Interval(points[index]!, point));

/**
 * The same interval with a change to both ends.
 */
const both = (
  { start, end }: Interval,
  change: (instance: yugaType.Yuga<Id>) => yugaType.Yuga<Id>
): Interval => new Interval(change(start), change(end));

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
interface Interval extends yugaType.IntervalMembers<Id> {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
class Interval {
  declare or: yugaType.ValueClass<yugaType.Interval, yugaType.Interval.Reason>["or"];

  // NOTE: The marker of the class (see `isInterval`).
  declare $isIntervalClass: true;

  readonly start: yugaType.Yuga<Id>;
  readonly end: yugaType.Yuga<Id>;

  constructor(start: yugaType.Yuga<Id>, end: yugaType.Yuga<Id>) {
    this.start = start;
    this.end =
      end.$z === start.$z && end.$l === start.$l && end.$k === start.$k
        ? end
        : at(start, end.$e, end.$n);
    // NOTE: Immutable at runtime too, not only in the types.
    Object.freeze(this);
  }

  // NOTE: As a rule's: `undefined` when invalid, as the types say.
  get kind(): "zoned" {
    return this.isValid() ? "zoned" : <never>undefined;
  }

  get length(): number {
    return this.isValid() ? this.end.diff(this.start) : NaN;
  }

  get duration(): yugaType.Duration<Id> {
    // NOTE: An object keeps its milliseconds, a number would be balanced into months. `NaN` in an
    // object is a part of 0, the invalid duration is `NaN` itself.
    // NOTE: Microseconds and nanoseconds apart, a sum would lose them in a long one.
    const { start, end } = this;
    const ms = end.$e - start.$e;
    const ns = end.$n - start.$n;
    // NOTE: A millisecond is borrowed for negative ones, the parts have one sign.
    const borrow = ns < 0 ? 1 : 0;

    return <yugaType.Duration<Id>>(
      factoryOf(start).duration(
        this.isValid() ? (ns ? { ms: ms - borrow, ns: ns + borrow * 1e6 } : { ms }) : NaN
      )
    );
  }

  // NOTE: Not in the class's type: only an `Interval.Invalid` has `reason` there.
  /**
   * @internal
   */
  get reason(): yugaType.Interval.Reason | null {
    const { start, end } = this;

    return this.isValid()
      ? null
      : ((<{ reason?: yugaType.Yuga.Reason }>(<object>(start.isValid() ? end : start))).reason ??
          "end-before-start");
  }

  isValid(): this is yugaType.Interval<Id> {
    // NOTE: `false` with `NaN` on either side.
    return order(this.start, this.end) <= 0;
  }

  isEmpty(): boolean {
    return order(this.start, this.end) === 0;
  }

  count(unit?: yugaType.Unit | "isoWeek"): number {
    const factory = factoryOf(this.start);
    // NOTE: With no unit, milliseconds are counted by their bounds, a date inside one counts it whole.
    const [start, end] = bounds(this, unit ?? (this.start.$n || this.end.$n ? "ms" : undefined));
    const hours =
      unit != null && order(start, end) <= 0 && factory.$.unit(unit) === "h"
        ? hoursOf(this)
        : undefined;

    if (hours !== undefined) return hours;
    // NOTE: The ISO week is a week long, the date's is a day. A unit the core doesn't know is
    // `diff`'s (an addon's `"decade"`), an unknown one is `NaN` there.
    const key = factory.$.unit(unit ?? "ms") ?? unit;

    const from = at(this.start, start.$e, start.$n);
    const to = at(this.start, end.$e, end.$n);

    // NOTE: A year has four quarters, whatever its months (another calendar's can have 13, a third
    // more than `diff`'s 3 months each).
    if (key === "q") return (to.year - from.year) * 4 + to.quarter - from.quarter;

    // NOTE: Both are starts of the unit, the difference is whole (rounded for floating point).
    return Math.round(to.diff(from, key, true));
  }

  contains(date: yugaType.Parsable<Id>, unit?: yugaType.Unit | "isoWeek"): boolean {
    const factory = factoryOf(this.start);
    const [start, end] = bounds(this, unit);
    const epoch = factory.$.epoch(date);

    // NOTE: perf, the milliseconds decide anywhere but in the millisecond of a bound.
    if (start.$e < epoch && epoch < end.$e) return true;
    if (epoch < start.$e || epoch > end.$e) return false;

    const moment = momentOf(factory, date);

    return order(start, moment) <= 0 && order(moment, end) < 0;
  }

  isBefore(date: yugaType.Parsable<Id>): boolean {
    const factory = factoryOf(this.start);
    return order(bounds(this)[1], momentOf(factory, date)) <= 0;
  }

  isAfter(date: yugaType.Parsable<Id>): boolean {
    const factory = factoryOf(this.start);
    return order(momentOf(factory, date), bounds(this)[0]) < 0;
  }

  overlaps(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other, unit);

    return (
      order(start, end) < 0 &&
      order(otherStart, otherEnd) < 0 &&
      order(start, otherEnd) < 0 &&
      order(otherStart, end) < 0
    );
  }

  abuts(other: Interval): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return order(end, otherStart) === 0 || order(otherEnd, start) === 0;
  }

  engulfs(other: Interval): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return order(start, otherStart) <= 0 && order(otherEnd, end) <= 0;
  }

  isSame(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other, unit);

    return order(start, otherStart) === 0 && order(end, otherEnd) === 0;
  }

  intersection(other: Interval): Interval | null {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);
    const first = later(start, otherStart);
    const last = earlier(end, otherEnd);

    return order(first, last) < 0 ? between(this.start, first, last) : null;
  }

  union(other: Interval): Interval {
    // NOTE: One that ends before it starts has dates with no reason of their own.
    const bad = this.isValid() ? other : this;

    if ((<{ reason?: string } | null | undefined>(<object>bad))?.reason === "end-before-start")
      return bad;

    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return between(this.start, earlier(start, otherStart), later(end, otherEnd));
  }

  difference(...others: Interval[]): Interval[] {
    // NOTE: Luxon's way, the time covered once by this one and the others (`xor` keeps exactly once,
    // not an odd number of times), inside this one.
    return xor(factoryOf(this.start), [
      this,
      ...others
        .filter((other) => isInterval(other) || typeof other === "string")
        .map((other) => intervalOf(other, factoryOf(this.start))),
    ])
      .map((part) => this.intersection(part))
      .filter((part) => part !== null);
  }

  splitBy(value: number | yugaType.DurationInput<Id>, unit?: yugaType.Unit): Interval[] {
    const points: yugaType.Yuga<Id>[] = [];

    // NOTE: None past `maxParts`, the steps after it aren't taken.
    for (const point of this.iterate(value, unit)) if (points.push(point) > maxParts) return [];

    return points.length ? chain([...points, this.end]) : [];
  }

  splitAt(...dates: yugaType.Parsable<Id>[]): Interval[] {
    const factory = factoryOf(this.start);
    const [start, end] = bounds(this);
    const cuts = dates
      .map((date) => momentOf(factory, date))
      .filter((cut) => order(start, cut) < 0 && order(cut, end) < 0)
      .toSorted(order);

    return order(start, end) < 0
      ? chain(
          [start, ...cuts, end]
            .filter((point, index, points) => !index || order(points[index - 1]!, point) !== 0)
            .map((point) => at(this.start, point.$e, point.$n))
        )
      : [];
  }

  divideEqually(parts: number): Interval[] {
    const factory = factoryOf(this.start);
    const [start, end] = bounds(this);
    const number = factory.$.number(parts);
    // NOTE: At most one part per millisecond, so none is empty, and none for `Infinity` (or `NaN`)
    // or past `maxParts`.
    // NOTE: The length in milliseconds, and the nanoseconds past them. A part is at least a
    // millisecond long, or a nanosecond with microseconds or nanoseconds in the bounds.
    const length = end.$e - start.$e;
    const rest = end.$n - start.$n;
    const fine = !!(start.$n || end.$n);
    const count =
      number < Infinity ? Math.min(Math.floor(number), fine ? length * 1e6 + rest : length) : 0;
    const point = (index: number): yugaType.Yuga<Id> => {
      if (!fine) return at(this.start, start.$e + Math.round((length * index) / count));

      // NOTE: The whole milliseconds apart, a long length in nanoseconds is past 2^53.
      const offset = (length * index) / count;
      const whole = Math.floor(offset);
      const nanoseconds = start.$n + Math.round((offset - whole) * 1e6 + (rest * index) / count);
      const carry = Math.floor(nanoseconds / 1e6);

      return at(this.start, start.$e + whole + carry, nanoseconds - carry * 1e6);
    };

    return count >= 1 && count <= maxParts
      ? chain(Array.from({ length: count + 1 }, (_, index) => point(index)))
      : [];
  }

  *iterate(
    value: number | yugaType.DurationInput<Id>,
    unit?: yugaType.Unit
  ): Generator<yugaType.Yuga<Id>, void> {
    const { start } = this;
    const { end } = this;
    const parts = partsOf(value, unit, factoryOf(start));
    let current = start;
    let total = 0;
    // NOTE: The fractions of calendar parts, which move by whole milliseconds (see `shift`).
    let fractions = 0;

    // NOTE: An unknown key is a `NaN` duration, `partsOf` has none of it.
    for (const key in parts) {
      const count = parts[key]!;
      const length = lengths[key]!;
      const whole = length < day ? count : Math.trunc(count);

      total += whole * length;
      fractions += (count - whole) * length;
    }

    total += Math.round(fractions);

    // NOTE: A step that doesn't move forward a nanosecond (zero, negative or invalid) would land on
    // the same instant (or never reach the end). Each step is then about `total`, every moment
    // comes after a few loops.
    if (!(total >= 1e-6)) return;

    // NOTE: perf, the n-th step is from the start (the parts multiplied by n) rather than from the
    // last one, so month ends don't drift (Jan 31, Feb 29, Mar 31 rather than Mar 29). The loop is
    // `false` with `NaN` and from a start after the end.
    for (let n = 1; order(current, end) < 0; n++) {
      const next = shift(start, parts, n);

      // NOTE: Past the range of dates the steps are invalid, the last one goes to the end.
      if (next.$e !== next.$e) {
        yield current;
        return;
      }
      // NOTE: A step that lands where the last one did (a day a time zone skipped, Apia's
      // 2011-12-30) is left out, the next one moves on.
      if (order(next, current) > 0) {
        yield current;
        current = next;
      }
    }
  }

  [Symbol.iterator](): Generator<yugaType.Yuga<Id>, void, undefined> {
    const { start, end } = this;

    // NOTE: None past `maxParts` days, checked before any step: the span with the change of offset
    // is the wall-clock time, so its whole days (rounded up) are the days `iterate` gives.
    return end.$e - start.$e + (utcOffsetOf(end) - utcOffsetOf(start)) * 6e4 <= maxParts * day
      ? this.iterate(1, "day")
      : this.iterate(0);
  }

  withStart(
    value: yugaType.Parsable<Id> | ((start: yugaType.Yuga<Id>) => yugaType.Parsable<Id>)
  ): Interval {
    return new Interval(
      instanceOf(typeof value === "function" ? value(this.start) : value, factoryOf(this.start)),
      this.end
    );
  }

  withEnd(
    value: yugaType.Parsable<Id> | ((start: yugaType.Yuga<Id>) => yugaType.Parsable<Id>)
  ): Interval {
    return new Interval(
      this.start,
      instanceOf(typeof value === "function" ? value(this.end) : value, factoryOf(this.start))
    );
  }

  // NOTE: `null` when invalid, which the type of an invalid interval doesn't show (the same for
  // `localeName` and `toJSON`).
  get timeZoneId(): string {
    return this.isValid() ? this.start.timeZoneId : <never>null;
  }

  get localeName(): string {
    return this.isValid() ? this.start.localeName : <never>null;
  }

  tz(zone: string, keepLocalTime?: boolean): Interval {
    return both(this, (instance) => moved(instance, "tz", zone, keepLocalTime));
  }

  utc(keepLocalTime?: boolean): Interval {
    return this.tz("UTC", keepLocalTime);
  }

  local(keepLocalTime?: boolean): Interval {
    return both(this, (instance) => moved(instance, "local", keepLocalTime));
  }

  locale(preset: string): Interval {
    return preset ? both(this, (instance) => moved(instance, "locale", preset)) : this;
  }

  toISOString(): string {
    const { start, end } = this;

    return start.isValid() && end.isValid()
      ? `${start.toISOString()}/${end.toISOString()}`
      : "Invalid Date";
  }

  toJSON(): string {
    return this.isValid() ? this.toString() : <never>null;
  }

  toString(): string {
    return this.isValid() ? `${this.start.toString()}/${this.end.toString()}` : invalid;
  }

  format(template?: string, separator?: string): string {
    return this.start.format(template) + (separator ?? " – ") + this.end.format(template);
  }

  formatRange(options?: Intl.DateTimeFormatOptions): string {
    const factory = factoryOf(this.start);
    let format;
    let used = options;

    if (!this.isValid()) return invalid;

    // NOTE: `Intl` doesn't know a registered custom calendar (`yugajs/addons/custom-chronology`),
    // the ends are written by `format("YYYY-MM-DD")`, in its dates.
    if (factory.$.calendar.known?.(this.start.$k)) return this.format("YYYY-MM-DD");

    try {
      format = formatter(factory, this.start, options);
    } catch {
      // NOTE: Options `Intl` doesn't take (a symbol, an unknown time zone) are the default ones, and
      // a calendar it doesn't know (`Yuga.create` takes any chronology) is the locale's own.
      used = undefined;
      try {
        format = formatter(factory, this.start, undefined);
      } catch {
        format = formatter(factory, { ...this.start, $k: "iso8601" }, undefined);
      }
    }

    try {
      return write(
        format,
        this.start.$e,
        this.end.$e,
        factory.locales[this.start.$l]?.range,
        this.start.$l,
        options,
        used
      );
    } catch {
      // NOTE: ICU can't write the dates of some calendars far from now (Chinese ones past the year
      // 80,000), the Gregorian calendar can, and the ends formatted apart are the last resort.
      try {
        const resolved = format.resolvedOptions();

        // NOTE: The resolved options are the ones it was made with, typed as strings.
        return new Intl.DateTimeFormat(resolved.locale, <Intl.DateTimeFormatOptions>{
          ...resolved,
          calendar: "gregory",
        }).formatRange(this.start.$e, this.end.$e);
      } catch {
        return this.format();
      }
    }
  }
}

Interval.prototype.$isIntervalClass = true;

Interval.prototype.or = <
  yugaType.ContractOr<Interval, yugaType.Interval, yugaType.Interval.Reason>
>function (this: Interval, fallback: Interval | null): Interval | null {
  return this.isValid() ? this : fallback;
};

const invalid = "Invalid Interval";

/**
 * What a range formatter resolves to, and where the dash is between thin spaces (by the place the
 * dates differ the most in) with the pack's `t` it was read with.
 */
const resolvedOf = new WeakMap<
  Intl.DateTimeFormat,
  {
    resolved: Intl.ResolvedDateTimeFormatOptions;
    t: Parameters<typeof thinOf>[0];
    thin: ReturnType<typeof thinOf>;
  }
>();

/**
 * The text of a range: the one a range pack's pattern writes for the format and the dates, CLDR's
 * in every engine, else the engine's own with CLDR's thin spaces around the dash (the pack's `t`,
 * so without a pack there are none). Apple's marks and spaces are CLDR's with or without a pack
 * (`cldrText`).
 */
const write = (
  format: Intl.DateTimeFormat,
  start: number,
  end: number,
  patterns: yugaType.RangeRules | undefined,
  locale: string,
  options: Intl.DateTimeFormatOptions | undefined,
  used: Intl.DateTimeFormatOptions | undefined
): string => {
  let text = patterns && patternText(format, start, end, patterns, options);

  if (text === undefined) {
    text = format.formatRange(start, end);

    let own = resolvedOf.get(format);
    const t = patterns?.["t"];

    // NOTE: perf, what a formatter resolves to is read once (`resolvedOptions` makes an object, the
    // key and the thin spaces are looked up in a few strings). A formatter has its own options and
    // its instance's locale, the same ones every time. The pack's `t` is the factory's, a factory
    // without the pack writes with the same formatter.
    if (!own || own.t !== t) {
      const resolved = format.resolvedOptions();

      own = { resolved, t, thin: thinOf(t, resolved, used) };
      resolvedOf.set(format, own);
    }

    const { timeZone, calendar } = own.resolved;

    if (
      own.thin(() =>
        difference(timeZone, (!used?.calendar && patterns?.["c"]) || calendar, start, end)
      )
    )
      text = text.replaceAll(" – ", "\u2009–\u2009");
  }

  return cldrText(text, locale);
};

/**
 * An end in ISO 8601 with its offset (`2024-05-15T10:20:00.000-04:00`), in the ISO calendar
 * whatever its chronology, the same as `toString`'s.
 */
const isoOf = (end: yugaType.Yuga<Id>): string =>
  end.toTemporal().toString({
    fractionalSecondDigits: 3,
    timeZoneName: "never",
    calendarName: "never",
  });

// NOTE: How `console.log` and `util.inspect` print intervals in Node.js
// (`Interval<2024-05-15T10:20:00.000-04:00/2024-05-16T10:20:00.000-04:00 America/New_York>`),
// assigned here since the key isn't a `unique symbol` TypeScript can declare. The ends have their
// offsets and milliseconds, and the start's time zone is written once.
// Development only, production builds drop it (`console.log` shows the raw object).
try {
  if (
    // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
    process.env.NODE_ENV !== "production"
  )
    (<Interval & Record<symbol, () => string>>Interval.prototype)[
      Symbol.for("nodejs.util.inspect.custom")
    ] = function (this: Interval) {
      const { start, end } = this;

      return `Interval<${this.isValid() ? `${isoOf(start)}/${isoOf(end)} ${start.timeZoneId}` : invalid}>`;
    };
} catch {}

/**
 * The types of the option values `formatRange` keeps its formatters by.
 */
const primitives = new Set(["boolean", "number", "string", "undefined"]);

/**
 * The formatter of `formatRange` in the locale and time zone of an instance, in English (the
 * built-in locale) when `Intl` has no data for the locale's name (a custom locale's, see
 * `yuga.$.intlName`).
 *
 * NOTE: perf, building a formatter takes about 40 µs, they are kept by locale and the settings
 * `Intl` reads (own properties over the time zone), the default ones by locale and time zone. Each
 * value is keyed with its type, an `undefined` one (the system's time zone) isn't a missing one.
 * Objects and symbols (`Intl` converts them, or throws) are read every time.
 */
const formatter = (
  factory: Factory,
  { $l, $z, $k }: yugaType.Yuga<Id>,
  options: Intl.DateTimeFormatOptions | undefined
): Intl.DateTimeFormat => {
  const intl = (): string => factory.$.intlOf!($l);
  // NOTE: The system's time zone is read for each formatter (about 150 ns, against 40 µs to build
  // one) and keyed by its id: `TZ` can change at runtime, a formatter of the old zone isn't reused
  // (https://github.com/igan-project/yuga/issues/266).
  // NOTE: perf, the default options are the common case, keyed without the settings object.
  if (options == null) {
    const timeZone = $z ?? factory.tz.guess();
    const key = `${intl()} ${$k} ${timeZone}`;

    return cached(
      key,
      () => new Intl.DateTimeFormat(intlName(intl()), settingsOf($k, timeZone, options))
    );
  }

  const settings = settingsOf($k, $z, options);
  // NOTE: An `undefined` time zone in the options is the system's, not the instance's.
  settings.timeZone ??= factory.tz.guess();
  const entries = Object.entries(settings);
  const key = entries.every(([, value]) => primitives.has(typeof value))
    ? `${intl()} ${JSON.stringify(entries.map(([name, value]) => [name, typeof value, value]))}`
    : undefined;

  return key === undefined
    ? new Intl.DateTimeFormat(intlName(intl()), settings)
    : cached(key, () => new Intl.DateTimeFormat(intlName(intl()), settings));
};

/**
 * The settings of a range formatter: the time zone, the instance's chronology
 * (`yugajs/addons/chronology`, the locale's own in the ISO one: `fa` writes Persian dates, the same
 * as a `-u-ca-` of the locale) and the options, medium dates by default.
 */
const settingsOf = (
  chronology: string,
  timeZone: string | undefined,
  options: Intl.DateTimeFormatOptions | null | undefined
): Intl.DateTimeFormatOptions => ({
  timeZone,
  calendar: chronology === "iso8601" ? undefined : chronology,
  ...(options ?? { dateStyle: "medium" }),
});

/**
 * The valid intervals sorted by start, the overlapping and abutting ones joined.
 *
 * NOTE: perf, one sort and the ends as epochs, an interval is created once per group. A group is in
 * the time zone and locale of its first interval.
 */
const merge = (factory: Factory, intervals: readonly Interval[]): Interval[] => {
  const result: Interval[] = [];
  let first: Interval | undefined;
  let end = never;

  for (const item of listOf(intervals, factory)
    .filter((value) => value.isValid())
    .toSorted((a, b) => order(a.start, b.start))) {
    if (first && order(item.start, end) <= 0) {
      end = later(end, item.end);
    } else {
      if (first) result.push(between(first.start, first.start, end));
      first = item;
      end = item.end;
    }
  }

  if (first) result.push(between(first.start, first.start, end));

  return result;
};

/**
 * The time covered by exactly one of the valid intervals, Luxon's `xor`.
 *
 * NOTE: A sweep over the sorted ends, starts before ends at the same moment (an empty interval
 * covers nothing). A part is in the time zone and locale of the interval it starts with.
 */
const xor = (factory: Factory, intervals: readonly Interval[]): Interval[] => {
  const result: Interval[] = [];
  const events = listOf(intervals, factory)
    .flatMap((item) =>
      item.isValid() ? [<const>[item.start, 1, item], <const>[item.end, -1, item]] : []
    )
    .toSorted((a, b) => order(a[0], b[0]) || b[1] - a[1]);
  const active: Interval[] = [];
  let last = never;

  for (const event of events) {
    // NOTE: The interval left covering from the last event, not one that has just ended.
    const [only] = active;

    if (only && active.length === 1 && order(last, event[0]) < 0) {
      result.push(between(only.start, last, event[0]));
    }

    if (event[1] === 1) active.push(event[2]);
    else active.splice(active.indexOf(event[2]), 1);

    last = event[0];
  }

  return merge(factory, result);
};

/**
 * The dates and the `inclusive` of a range of a rule: an interval is its start and end.
 */
const rangeOf = (
  range: boolean,
  a: yugaType.Parsable<Id> | Interval,
  b: yugaType.Parsable<Id> | boolean | undefined,
  c: boolean | undefined
): [yugaType.Parsable<Id>, yugaType.Parsable<Id>, boolean | undefined] =>
  range
    ? [(<Interval>a).start, (<Interval>a).end, <boolean | undefined>b]
    : [<yugaType.Parsable<Id>>a, <yugaType.Parsable<Id>>b, c];

/**
 * Adds `intervals`, and an interval as the range of `between`, to the recurrence rules (their
 * prototype), whichever addon is installed second does it.
 */
type Bounded = (
  a: yugaType.Parsable<Id>,
  b: yugaType.Parsable<Id>,
  start: boolean,
  end: boolean
) => yugaType.Yuga<Id>[];

// NOTE: A range given as one value: an interval, or for a rule without a time zone a plain one of
// its kind.
const isRange = (
  of: object,
  value: yugaType.Parsable<Id> | Interval | boolean | undefined
): value is Interval => {
  const range = <{ $isPlainInterval?: true; kind?: string } | null | undefined>value;

  return range?.$isPlainInterval ? range.kind === (<{ $k?: string }>of).$k : isInterval(value);
};

const wire = (rule: object, factory: object): void => {
  const proto = <yugaType.Recurrence<Id | "recurrence", "zoned">>rule;
  proto.between = <(typeof proto)["between"]>(
    function (
      this: yugaType.Recurrence<never, "zoned">,
      a: yugaType.Parsable<Id> | Interval,
      b?: yugaType.Parsable<Id> | boolean,
      c?: boolean
    ) {
      const range = isRange(this, a);
      const [from, to, inclusive] = rangeOf(range, a, b, c);
      // NOTE: An interval is half-open (`contains`) unless `inclusive` is given: its start is in, its
      // end is out.
      const half = range && inclusive === undefined;

      return (<yugaType.Recurrence<never, "zoned"> & { $b: Bounded }>this).$b(
        from,
        to,
        half || !!inclusive,
        !half && !!inclusive
      );
    }
  );
  proto.intervals = <(typeof proto)["intervals"]>(
    function (
      this: yugaType.Recurrence<never, "zoned">,
      a: yugaType.Parsable<Id> | Interval,
      b?: yugaType.Parsable<Id> | boolean,
      c?: boolean
    ) {
      const [from, to, inclusive] = rangeOf(isRange(this, a), a, b, c);
      const query = <
        yugaType.Recurrence<never, "zoned"> & {
          $q: (date: yugaType.Parsable<Id>, up?: boolean) => number;
          $rv: (from: yugaType.Parsable<Id>, to: yugaType.Parsable<Id>) => boolean;
          $k?: string;
          $each: (from: number) => Iterable<yugaType.Yuga<Id>>;
        }
      >this;
      // NOTE: The bounds in whole milliseconds, a date with microseconds or nanoseconds is between
      // two, `$q` gives the one the bound takes.
      const start = query.$q(from, inclusive);
      const end = query.$q(to, !inclusive);
      const occurrences = <
        yugaType.Recurrence<never, "zoned"> & {
          $a: [number, number] | null;
          $r: { lengths?: Map<number, [number, number]> } | undefined;
          $f: (instance: yugaType.Yuga<Id>) => number;
          $o: (before: number, least: number) => yugaType.Yuga<Id>[];
        }
      >this;
      const { $a: span } = occurrences;
      // NOTE: The occurrences with a length of their own (an override's).
      const own = occurrences.$r?.lengths;
      const result: Interval[] = [];

      // NOTE: An interval overlaps the range when it ends after its start (at or after, when
      // `inclusive`) and starts before its end, so the first occurrence that can is one duration
      // before the range, and a day more when it has days (they are nominal: a DST change or a
      // skipped day makes them longer than 24 hours). `NaN` (a date it can't read) ends it at once.
      if ((!span && !own) || !(query.$q(from) <= query.$q(to)) || query.$rv(from, to)) {
        return result;
      }

      const [days, ms] = span ?? [0, 0];
      // NOTE: Only compared with the end of an interval, never read as a date.
      const least = start + +!inclusive;

      // NOTE: Not before the earliest date, a look-back of the longest duration would be unreadable.
      const back = Math.max(-8.64e15, start - ms - (days ? (days + 1) * day : 0));
      // NOTE: The longer ones from before the look-back go first. A rule without a duration has
      // intervals for the occurrences with their own length only, a walk over the others could be
      // endless.
      // NOTE: `$each` takes the clock of a rule without a time zone, `iterate` reads a date.
      const walk = !span ? [] : query.$k ? query.$each(back) : this.iterate(back);
      const instances = !span
        ? occurrences.$o(end + 1, least)
        : own
          ? (function* (list) {
              yield* occurrences.$o(back, least);
              yield* list;
            })(walk)
          : walk;

      for (const value of instances) {
        // NOTE: A plain value is its instance in UTC.
        const instance = (<{ $u?: typeof value }>(<object>value)).$u ?? value;

        if (instance.$e > end || (instance.$e === end && !inclusive)) break;
        // NOTE: Not past the latest date, the end of a long duration is the end of time.
        const finish = Math.min(occurrences.$f(<yugaType.Yuga<Id>>instance), 8.64e15);

        if (
          finish >= least &&
          result.push(
            // NOTE: The occurrences of a rule without a time zone are plain intervals (`$pw` of
            // `installPlain`: recurrence installs `plain`).
            query.$k ? (<
                  {
                    $pw: (
                      start: yugaType.Yuga<Id>,
                      end: yugaType.Yuga<Id>,
                      date: boolean
                    ) => Interval;
                  }
                >factory).$pw(<yugaType.Yuga<Id>>instance, at(<yugaType.Yuga<Id>>instance, finish), query.$k === "date") : new Interval(<yugaType.Yuga<Id>>instance, at(<yugaType.Yuga<Id>>instance, finish))
          ) >= this.options.maximumOccurrences
        ) {
          break;
        }
      }

      return result;
    }
  );
};

/**
 * Intervals, the time from a start up to an end: `yuga.interval()`, `yuga.interval.merge()`,
 * `yuga.interval.xor()` and `yuga.isInterval()`. Inspired by dayjs-plugin-time-interval (MIT), with
 * Luxon's set operations and `Intl` ranges.
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { interval } from "yugajs/addons/interval";
 * const yuga = base.with(interval);
 * ```
 *
 * NOTE: Installs the `duration` addon (`yugajs/addons/duration`) for durations. With the recurrence
 * addon (`yugajs/addons/recurrence`) installed too, in either order, a rule has `intervals()` and
 * takes an interval as the range of `between()`.
 */
export const interval: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, __, yuga) => {
    // NOTE: The factory keeps the range packs it is given (`yuga.locale(tag, packs)`).
    takePacks(yuga, "range");
    yuga.interval = Object.assign(
      (
        start: yugaType.Readable<Id> | yugaType.IntervalObject<Id>,
        end?: yugaType.Readable<Id>
      ): Interval => {
        return end !== undefined
          ? new Interval(instanceOf(<yugaType.Readable<Id>>start, yuga), instanceOf(end, yuga))
          : typeof start === "string"
            ? fromISO(start, yuga)
            : typeof start === "object" && start && ("end" in start || "duration" in start)
              ? fromParts(
                  yuga,
                  (<{ start?: yugaType.Readable<Id> }>start).start,
                  (<{ end?: yugaType.Readable<Id> }>start).end,
                  (<{ duration?: yugaType.Duration.Readable<Id> }>start).duration
                )
              : new Interval(instanceOf(start, yuga), instanceOf(end, yuga));
      },
      // NOTE: `$w` is for the recurrence addon, which adds to the rules when it is installed second.
      {
        merge: (intervals: readonly Interval[]) => merge(yuga, intervals),
        xor: (intervals: readonly Interval[]) => xor(yuga, intervals),
        $w: (rule: object) => wire(rule, yuga),
      }
    );
    yuga.isInterval = (value): value is yugaType.Interval<Id> => isInterval(value);

    // NOTE: `$p` is the recurrence addon's private hook, declared by no type.
    const rule = (<{ recurrence?: { $p?: object } }>yuga).recurrence?.$p;

    if (rule) wire(rule, yuga);

    // NOTE: `plain`'s, when it was installed first: it adds plain intervals now there are intervals.
    (<{ $pi?: () => void }>(<object>yuga)).$pi?.();
  },
  [duration, diff, boundsAddon, formatAddon]
);
