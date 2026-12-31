// The types of `plain.ts`, a module of their own for the built declarations to have them.
import type { yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * An amount of a `PlainDateInterval`: a day and longer, no time.
     */
    export type PlainDateSpanObject<N extends number = number> = {
      [K in yuga.PlainDateUnit]?: N | undefined;
    } & { [K in Exclude<yuga.Unit, yuga.PlainDateUnit>]?: never };
    export type PlainDateSpan<Ids extends string = never> =
      | string
      | PlainDateSpanObject
      | yugaType.Duration<Ids>
      | Temporal.Duration;

    /**
     * What both intervals of plain values have. `V` is a value, `In` what is read as one, `U` the
     * units, `Span` the amounts, `Self` the interval and `Other` the intervals it takes.
     */
    export interface PlainIntervalMembers<
      V,
      In,
      U,
      Span,
      Self,
      Other,
      Unchecked,
      Ids extends string,
    > {
      readonly start: V;
      /**
       * The end, not in the interval.
       */
      readonly end: V;
      /**
       * `start.until(end)`: days of dates, days and smaller of date-times.
       */
      readonly duration: yugaType.Duration<Ids>;
      /**
       * Both ends are valid and the start isn't after the end. An empty interval is valid.
       */
      isValid(): this is Self;
      isEmpty(): boolean;
      /**
       * The number of units the interval touches, `NaN` for an unknown unit. Days of dates and
       * milliseconds of date-times by default.
       */
      count(unit?: U): number;

      contains(value: In, unit?: U): boolean;
      /**
       * The interval ends before or at the value (its end isn't in it).
       */
      isBefore(value: In): boolean;
      /**
       * The interval starts after the value.
       */
      isAfter(value: In): boolean;
      overlaps(other: Other, unit?: U): boolean;
      /**
       * One ends where the other starts.
       */
      abuts(other: Other): boolean;
      engulfs(other: Other): boolean;
      isSame(other: Other, unit?: U): boolean;

      intersection(other: Other): Self | null;
      union(other: Other): Self;
      difference(...others: Other[]): Self[];

      /**
       * As `Interval#splitBy`, the last one cut at the end.
       */
      splitBy(value: number, unit: U): Self[];
      splitBy(duration: Span): Self[];
      splitAt(...values: In[]): Self[];
      /**
       * Equal parts: whole days of dates (at most one a day), to the millisecond of date-times.
       */
      divideEqually(parts: number): Self[];
      /**
       * The values from the start at each step up to the end, without it.
       */
      iterate(value: number, unit: U): Generator<V, void>;
      iterate(duration: Span): Generator<V, void>;
      /**
       * Each day from the start up to the end.
       */
      [Symbol.iterator](): Generator<V, void, undefined>;

      withStart(value: In | ((start: V) => In)): Unchecked;
      withEnd(value: In | ((end: V) => In)): Unchecked;

      /**
       * The moments of both ends in a time zone, an ordinary interval.
       */
      in<Zone extends string>(
        zone: Zone
      ): string extends Zone ? yugaType.Interval.Unchecked<Ids> : yugaType.Interval<Ids>;

      readonly localeName: string;
      /**
       * The interval written in another locale.
       */
      locale(preset: string | yugaType.Locale<Ids>): Self;

      /**
       * `"start/end"` in ISO 8601, the end not in the interval, read back by `plainDate.interval`
       * and `plainDateTime.interval`. "Invalid Interval" when invalid.
       */
      toString(): string;
      toISOString(): string;
      toJSON(): string;
      /**
       * The first and the last day of a date interval, or the ends of a date-time one, formatted
       * with `format` and joined with the separator.
       */
      format(template?: string, separator?: string): string;
      /**
       * As `Interval#formatRange`, in the value's own calendar. A date interval names the first and
       * the last day it contains ("May 1 – 4" from May 1 up to May 5).
       */
      formatRange(options?: Intl.DateTimeFormatOptions): string;
    }

    export interface PlainDateIntervalMembers<
      Ids extends string = never,
    > extends PlainIntervalMembers<
      yugaType.PlainDate<Ids>,
      yugaType.PlainDateInput<Ids>,
      yugaType.PlainDateUnit,
      PlainDateSpan<Ids>,
      yuga.PlainDateInterval<Ids>,
      yuga.PlainDateInterval,
      yuga.PlainDateInterval.Unchecked<Ids>,
      Ids
    > {
      readonly kind: "date";
      /**
       * The last day in the interval, the day before the end. `null` for an empty one.
       */
      readonly last: yugaType.PlainDate<Ids> | null;
    }

    export interface PlainDateTimeIntervalMembers<
      Ids extends string = never,
    > extends PlainIntervalMembers<
      yugaType.PlainDateTime<Ids>,
      yugaType.PlainDateTimeInput<Ids>,
      yuga.Unit,
      yugaType.DurationInput<Ids>,
      yuga.PlainDateTimeInterval<Ids>,
      yuga.PlainDateTimeInterval,
      yuga.PlainDateTimeInterval.Unchecked<Ids>,
      Ids
    > {
      readonly kind: "date-time";
    }

    /**
     * The days from a start up to an end (not in it), of a factory with the `interval` and `plain`
     * addons.
     */
    export type PlainDateInterval<Ids extends string = never> = PlainDateIntervalMembers<Ids> &
      yugaType.Checkable<yuga.PlainDateInterval>;

    export namespace PlainDateInterval {
      export type Reason = yugaType.Yuga.Reason | "end-before-start";
      export interface Invalid extends yugaType.InvalidValue<yuga.PlainDateInterval, Reason> {
        // NOTE: In types only, so that `kind` narrows an interval that may be invalid.
        readonly kind?: undefined;
      }
      export type Unchecked<Ids extends string = never> = yugaType.OrInvalid<
        yuga.PlainDateInterval<Ids>,
        Invalid
      >;
    }

    /**
     * The time from a plain date and time up to another (not in it).
     */
    export type PlainDateTimeInterval<Ids extends string = never> =
      PlainDateTimeIntervalMembers<Ids> & yugaType.Checkable<yuga.PlainDateTimeInterval>;

    export namespace PlainDateTimeInterval {
      export type Reason = yugaType.Yuga.Reason | "end-before-start";
      export interface Invalid extends yugaType.InvalidValue<yuga.PlainDateTimeInterval, Reason> {
        // NOTE: In types only, so that `kind` narrows an interval that may be invalid.
        readonly kind?: undefined;
      }
      export type Unchecked<Ids extends string = never> = yugaType.OrInvalid<
        yuga.PlainDateTimeInterval<Ids>,
        Invalid
      >;
    }

    // NOTE: Two of the start, the end and the duration, one of the ends a `V`.
    export type PlainIntervalEnds<V, In, Span> =
      | { start: V; end: In }
      | { start: In; end: V }
      | { start: V; duration: Span }
      | { duration: Span; end: V };
    // NOTE: A date interval also from its last day.
    export type PlainDateIntervalEnds<V, In, Span> =
      | PlainIntervalEnds<V, In, Span>
      | { start: V; last: In }
      | { start: In; last: V }
      | { duration: Span; last: V };

    /**
     * The calls of `yuga.interval` with plain values, of a factory with the `plain` addon. Before
     * the ordinary ones, whose last one is what `ReturnType` (and `yuga.Of`) reads.
     */
    export interface PlainIntervalCalls<Ids extends string> {
      interval: {
        /**
         * The days from one plain date up to another, which isn't in the interval, or with `{
         * start, last }` up to and with the last day. The same for two plain date-times.
         *
         * @example
         *   yuga.interval({ start: yuga.plainDate("2024-05-01"), last: "2024-05-05" }).or(null)?.formatRange(); // "May 1 – 5, 2024"
         */
        (
          start: yugaType.PlainDate<Ids> | yugaType.PlainDate,
          end: yugaType.PlainDateInput<Ids>
        ): yuga.PlainDateInterval.Unchecked<Ids>;
        (
          start: yugaType.PlainDateInput<Ids>,
          end: yugaType.PlainDate<Ids> | yugaType.PlainDate
        ): yuga.PlainDateInterval.Unchecked<Ids>;
        (
          object: PlainDateIntervalEnds<
            yugaType.PlainDate<Ids> | yugaType.PlainDate,
            yugaType.PlainDateInput<Ids>,
            PlainDateSpan<Ids>
          >
        ): yuga.PlainDateInterval.Unchecked<Ids>;
        (
          start: yugaType.PlainDateTime<Ids> | yugaType.PlainDateTime,
          end: yugaType.PlainDateTimeInput<Ids>
        ): yuga.PlainDateTimeInterval.Unchecked<Ids>;
        (
          start: yugaType.PlainDateTimeInput<Ids>,
          end: yugaType.PlainDateTime<Ids> | yugaType.PlainDateTime
        ): yuga.PlainDateTimeInterval.Unchecked<Ids>;
        (
          object: PlainIntervalEnds<
            yugaType.PlainDateTime<Ids> | yugaType.PlainDateTime,
            yugaType.PlainDateTimeInput<Ids>,
            yugaType.DurationInput<Ids>
          >
        ): yuga.PlainDateTimeInterval.Unchecked<Ids>;
      };
    }

    /**
     * What a factory with the `plain` addon adds to `yuga.interval` besides its calls.
     */
    export interface PlainIntervalFactory<Ids extends string> {
      interval: {
        merge(intervals: readonly yuga.PlainDateInterval[]): yuga.PlainDateInterval<Ids>[];
        merge(intervals: readonly yuga.PlainDateTimeInterval[]): yuga.PlainDateTimeInterval<Ids>[];
        xor(intervals: readonly yuga.PlainDateInterval[]): yuga.PlainDateInterval<Ids>[];
        xor(intervals: readonly yuga.PlainDateTimeInterval[]): yuga.PlainDateTimeInterval<Ids>[];
      };
      plainDate: {
        /**
         * The days from a start up to an end that isn't in the interval (or up to and with `last`).
         * Everything is read as a plain date, also `"2024-05-01/2024-05-06"` and
         * `"2024-05-01/P5D"`.
         *
         * @example
         *   yuga.plainDate.interval("2024-05-01/2024-05-06").or(null)?.count("day"); // 5
         */
        interval: {
          (
            start: yugaType.PlainDateInput<Ids>,
            end: yugaType.PlainDateInput<Ids>
          ): yuga.PlainDateInterval.Unchecked<Ids>;
          (
            value:
              | string
              | PlainDateIntervalEnds<
                  yugaType.PlainDateInput<Ids>,
                  yugaType.PlainDateInput<Ids>,
                  PlainDateSpan<Ids>
                >
          ): yuga.PlainDateInterval.Unchecked<Ids>;
        };
      };
      plainDateTime: {
        /**
         * As `plainDate.interval`, of date and times.
         */
        interval: {
          (
            start: yugaType.PlainDateTimeInput<Ids>,
            end: yugaType.PlainDateTimeInput<Ids>
          ): yuga.PlainDateTimeInterval.Unchecked<Ids>;
          (
            value:
              | string
              | PlainIntervalEnds<
                  yugaType.PlainDateTimeInput<Ids>,
                  yugaType.PlainDateTimeInput<Ids>,
                  yugaType.DurationInput<Ids>
                >
          ): yuga.PlainDateTimeInterval.Unchecked<Ids>;
        };
      };
    }

    /**
     * `intervals()` and `between()` of a rule without a time zone, with the `interval` and `plain`
     * addons.
     */
    export interface PlainDateRuleIntervals<Ids extends string> {
      /**
       * The occurrences in a range as intervals of days, one day each without a `duration`. As
       * `intervals()` of a rule with a time zone.
       */
      intervals(
        from: yugaType.PlainDateInput<Ids>,
        to: yugaType.PlainDateInput<Ids>,
        inclusive?: boolean
      ): yuga.PlainDateInterval<Ids>[];
      intervals(range: yuga.PlainDateInterval, inclusive?: boolean): yuga.PlainDateInterval<Ids>[];
      between(range: yuga.PlainDateInterval, inclusive?: boolean): yugaType.PlainDate<Ids>[];
    }
    export interface PlainDateTimeRuleIntervals<Ids extends string> {
      intervals(
        from: yugaType.PlainDateTimeInput<Ids>,
        to: yugaType.PlainDateTimeInput<Ids>,
        inclusive?: boolean
      ): yuga.PlainDateTimeInterval<Ids>[];
      intervals(
        range: yuga.PlainDateTimeInterval,
        inclusive?: boolean
      ): yuga.PlainDateTimeInterval<Ids>[];
      between(
        range: yuga.PlainDateTimeInterval,
        inclusive?: boolean
      ): yugaType.PlainDateTime<Ids>[];
    }
  }
}

export type PlainIntervals = true;
