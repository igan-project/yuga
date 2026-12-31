// Intervals of plain dates and date-times, for a factory with the `plain` addon too. Everything is
// here and `installPlain` is the one way in, the interval addon calls it.
import type { yuga as yugaType } from "yugajs";
import { shortUnit } from "../../internal.js";
import { timeOptions } from "../../shared/time-options.js";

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
     * What a factory with the `plain` addon adds to `yuga.interval`.
     */
    export interface PlainIntervalFactory<Ids extends string> {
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

type Instance = yugaType.Yuga<"interval">;
type Inner = yugaType.Interval<"interval">;
type Parts = Record<string, number | undefined>;

// NOTE: A plain value of the `plain` addon, what is used of it.
interface Value {
  readonly $plain: "date" | "date-time";
  readonly $u: Instance;
  $other(other: unknown): Instance;
  add(duration: unknown): Value;
  subtract(value: unknown, unit?: string): Value;
  until(other: Value): yugaType.Duration;
  format(template?: string): string;
  toString(): string;
  in(zone: string): Instance;
}

type Ordinary = ((start: unknown, end?: unknown) => Inner) & {
  merge(intervals: Inner[]): Inner[];
  xor(intervals: Inner[]): Inner[];
};

interface Factory {
  interval: Ordinary;
  utc(value: number): Instance;
  duration(value: unknown): yugaType.Duration;
  plainDate: object;
  plainDateTime: object;
  $plain(instance: Instance, date: boolean): Value;
  $pw?: (start: Instance, end: Instance, date: boolean) => object;
}

// NOTE: The units of a date and their days.
const days: Record<string, number> = { y: 365, q: 90, M: 30, w: 7, d: 1 };

const isTimeUnit = (unit: unknown): boolean =>
  unit != null && days[shortUnit(<yugaType.Unit>unit) ?? ""] === undefined;

const hasTime = (duration: yugaType.Duration): boolean => {
  const { $d, $e } = <{ $d?: Parts; $e?: Parts }>(<object>duration);
  const parts = $e ?? $d ?? {};

  return ["h", "m", "s", "ms", "us", "ns"].some((key) => parts[key]);
};

// NOTE: A separator of ISO 8601 that isn't in the name of a time zone.
const separator = /\/(?![^[\]]{0,99}\])/;
const durationText = /^[+-]?p/i;

export const installPlain = (yuga: object): void => {
  const factory = <Factory>yuga;
  const ordinary = factory.interval;

  // NOTE: An interval of plain values is an ordinary interval of their instances in UTC (`$i`), so
  // the logic is the interval's. A date interval's ends are at midnight.
  class PlainInterval {
    declare $isPlainInterval: true;
    declare or: unknown;
    readonly $i: Inner;
    readonly $d: boolean;
    readonly start: Value;
    readonly end: Value;

    constructor(inner: Inner, date: boolean) {
      const start = factory.$plain(<Instance>inner.start, date);
      const end = factory.$plain(<Instance>inner.end, date);

      // NOTE: A date is at midnight, a step of a part of a day lands inside one.
      this.$i =
        start.$u === inner.start && end.$u === inner.end ? inner : ordinary(start.$u, end.$u);
      this.$d = date;
      this.start = start;
      this.end = end;
      Object.freeze(this);
    }

    $wrap(inner: Inner): PlainInterval {
      return new PlainInterval(inner, this.$d);
    }
    $all(inners: Inner[]): PlainInterval[] {
      return inners.map((inner) => this.$wrap(inner)).filter((part) => !part.isEmpty());
    }
    // NOTE: Another interval of the same kind, invalid for anything else.
    $of(other: unknown): Inner {
      const of = <Partial<PlainInterval> | null>other;

      return of?.$isPlainInterval && of.$d === this.$d ? of.$i! : ordinary(null, null);
    }
    $date(value: unknown): Instance {
      return this.start.$other(value);
    }
    $time(unit: unknown): boolean {
      return this.$d && isTimeUnit(unit);
    }
    // NOTE: Whether a step is one of the kind's: a date's is a day or longer, without a time.
    $step(value: unknown, unit: unknown): boolean {
      if (!this.$d) return true;

      if (typeof value === "number") {
        return (
          unit != null && !isTimeUnit(unit) && value * days[shortUnit(<yugaType.Unit>unit)!]! >= 1
        );
      }

      const duration = factory.duration(value);

      return !hasTime(duration) && +duration >= 864e5;
    }
    get kind(): "date" | "date-time" | undefined {
      return this.$i.isValid() ? (this.$d ? "date" : "date-time") : undefined;
    }
    // NOTE: The last day contained, of a date interval.
    get last(): Value | null {
      return this.$d && this.$i.isValid() && !this.$i.isEmpty() ? this.end.subtract(1, "d") : null;
    }
    get reason(): string | null {
      return (<{ reason: string | null }>(<object>this.$i)).reason;
    }
    get duration(): yugaType.Duration {
      return this.$i.isValid() ? this.start.until(this.end) : factory.duration(NaN);
    }
    get localeName(): string {
      return this.$i.localeName;
    }
    locale(preset: string): PlainInterval {
      return this.$wrap(this.$i.locale(preset));
    }
    isValid(): boolean {
      return this.$i.isValid();
    }
    isEmpty(): boolean {
      return this.$i.isEmpty();
    }
    count(unit?: yugaType.Unit): number {
      return this.$time(unit) ? NaN : this.$i.count(unit ?? (this.$d ? "d" : undefined));
    }
    contains(value: unknown, unit?: yugaType.Unit): boolean {
      return !this.$time(unit) && this.$i.contains(this.$date(value), unit);
    }
    isBefore(value: unknown): boolean {
      return this.$i.isBefore(this.$date(value));
    }
    isAfter(value: unknown): boolean {
      return this.$i.isAfter(this.$date(value));
    }
    overlaps(other: unknown, unit?: yugaType.Unit): boolean {
      return !this.$time(unit) && this.$i.overlaps(this.$of(other), unit);
    }
    abuts(other: unknown): boolean {
      return this.$i.abuts(this.$of(other));
    }
    engulfs(other: unknown): boolean {
      return this.$i.engulfs(this.$of(other));
    }
    isSame(other: unknown, unit?: yugaType.Unit): boolean {
      return !this.$time(unit) && this.$i.isSame(this.$of(other), unit);
    }
    intersection(other: unknown): PlainInterval | null {
      const result = this.$i.intersection(this.$of(other));

      return result && this.$wrap(result);
    }
    union(other: unknown): PlainInterval {
      return this.$wrap(this.$i.union(this.$of(other)));
    }
    difference(...others: unknown[]): PlainInterval[] {
      return this.$all(this.$i.difference(...others.map((other) => this.$of(other))));
    }
    splitBy(value: number | yugaType.DurationInput, unit?: yugaType.Unit): PlainInterval[] {
      return this.$step(value, unit) ? this.$all(this.$i.splitBy(<number>value, unit)) : [];
    }
    splitAt(...values: unknown[]): PlainInterval[] {
      return this.$all(this.$i.splitAt(...values.map((value) => this.$date(value))));
    }
    divideEqually(parts: number): PlainInterval[] {
      // NOTE: Whole days of dates, at most a part a day (none for `Infinity`, as of an interval).
      return this.$all(
        this.$i.divideEqually(
          this.$d && parts < Infinity ? Math.min(parts, this.$i.count("d")) : parts
        )
      );
    }
    *iterate(value: number | yugaType.DurationInput, unit?: yugaType.Unit): Generator<Value, void> {
      if (!this.$step(value, unit)) return;

      let last = NaN;

      for (const date of this.$i.iterate(<number>value, unit)) {
        const next = factory.$plain(<Instance>date, this.$d);

        // NOTE: Steps of a day and a part can land on a day twice.
        if (next.$u.$e !== last || !this.$d) yield next;
        last = next.$u.$e;
      }
    }
    *[Symbol.iterator](): Generator<Value, void> {
      for (const date of this.$i) yield factory.$plain(<Instance>date, this.$d);
    }
    withStart(value: unknown): PlainInterval {
      const next = typeof value === "function" ? value(this.start) : value;

      return this.$wrap(<Inner>this.$i.withStart(this.$date(next)));
    }
    withEnd(value: unknown): PlainInterval {
      const next = typeof value === "function" ? value(this.end) : value;

      return this.$wrap(<Inner>this.$i.withEnd(this.$date(next)));
    }
    in(zone: string): Inner {
      // NOTE: An end before the start has dates that are both valid.
      return this.$i.isValid()
        ? ordinary(this.start.in(zone), this.end.in(zone))
        : ordinary(null, null);
    }
    toString(): string {
      return this.$i.isValid() ? `${this.start}/${this.end}` : "Invalid Interval";
    }
    toISOString(): string {
      return this.toString();
    }
    toJSON(): string | null {
      return this.$i.isValid() ? this.toString() : null;
    }
    format(template?: string, between?: string): string {
      return (
        this.start.format(template) + (between ?? " – ") + (this.last ?? this.end).format(template)
      );
    }
    formatRange(options?: Intl.DateTimeFormatOptions): string {
      let settings = <Record<string, unknown> | undefined>(options && { ...options });

      // NOTE: A plain value has no time zone, a date no time.
      if (settings) {
        for (const name of ["timeZone", "timeZoneName", ...(this.$d ? timeOptions : [])]) {
          delete settings[name];
        }
        if (this.$d) delete settings["timeStyle"];
        // NOTE: Without any left it is the default, not `Intl`'s numbers.
        if (!Object.keys(settings).length) settings = undefined;
      }

      const { last } = this;

      return (<Inner>(last ? this.$i.withEnd(last.$u) : this.$i)).formatRange(settings);
    }
  }

  const prototype = <{ $isPlainInterval: true; or: unknown }>(<object>PlainInterval.prototype);

  prototype.$isPlainInterval = true;
  prototype.or = function (this: PlainInterval, fallback: PlainInterval | null) {
    return this.isValid() ? this : fallback;
  };

  // NOTE: Two of start, end, `last` (of dates) and duration, or `"start/end"`.
  const make = (date: boolean, first: unknown, second?: unknown): PlainInterval => {
    let start = first;
    let end = second;
    let last: unknown;
    let span: unknown;

    if (second === undefined && typeof first === "string") {
      const parts = first.split(separator);

      [start, end] = parts.length === 2 ? parts : [null, null];
      if (durationText.test(String(start))) [start, span] = [undefined, start];
      else if (durationText.test(String(end))) [end, span] = [undefined, end];
    } else if (second === undefined && first && typeof first === "object") {
      if ("start" in first || "end" in first || "last" in first || "duration" in first) {
        ({ start, end, last, duration: span } = <Record<string, unknown>>first);
      }
    }

    const base = factory.$plain(factory.utc(0), date);
    const read = (value: unknown): Value => factory.$plain(base.$other(value), date);
    // NOTE: A date without a time: a duration with one is invalid.
    const duration = factory.duration(span ?? NaN);
    const amount = date && hasTime(duration) ? factory.duration(NaN) : duration;
    const to =
      last !== undefined
        ? date
          ? read(last).add(factory.duration({ d: 1 }))
          : read(null)
        : end !== undefined
          ? read(end)
          : undefined;
    const from = start !== undefined ? read(start) : (to ?? read(null)).subtract(amount);
    const until = to ?? from.add(amount);

    return new PlainInterval(ordinary(from.$u, until.$u), date);
  };

  // NOTE: The kind of a plain value, among what `yuga.interval` is given.
  const kindOf = (first: unknown, second: unknown): string | undefined => {
    const of = <Partial<Record<"$plain" | "start" | "end" | "last", unknown>> | null | undefined>(
      first
    );

    for (const value of [of, second, of?.start, of?.end, of?.last]) {
      const kind = (<{ $plain?: string } | null | undefined>value)?.$plain;

      if (kind) return kind;
    }

    return undefined;
  };

  const isList = (list: unknown): list is PlainInterval[] =>
    Array.isArray(list) && list.some((item) => (<PlainInterval>item)?.$isPlainInterval);

  // NOTE: Intervals of one kind, none of a mix.
  const joined = (method: "merge" | "xor", list: PlainInterval[]): PlainInterval[] => {
    const first = list.find((item) => item?.$isPlainInterval)!;
    const inners = list.map((item) => (item?.$d === first.$d ? item.$i : undefined));

    return inners.every(Boolean) ? first.$all(ordinary[method](<Inner[]>inners)) : [];
  };

  factory.interval = <Ordinary>(<object>Object.assign(
    (first: unknown, second?: unknown) => {
      const kind = kindOf(first, second);

      return kind ? make(kind === "date", first, second) : ordinary(first, second);
    },
    ordinary,
    {
      merge: (list: Inner[]) => (isList(list) ? joined("merge", list) : ordinary.merge(list)),
      xor: (list: Inner[]) => (isList(list) ? joined("xor", list) : ordinary.xor(list)),
    }
  ));

  for (const name of <const>["plainDate", "plainDateTime"]) {
    (<{ interval: object }>factory[name]).interval = (first: unknown, second?: unknown) =>
      make(name === "plainDate", first, second);
  }

  // NOTE: For the occurrences of a rule without a time zone.
  factory.$pw = (start, end, date) => new PlainInterval(ordinary(start, end), date);
};
