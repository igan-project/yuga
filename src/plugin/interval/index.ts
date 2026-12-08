import type { yuga as yugaType } from "yugajs";
import { duration } from "yugajs/plugin/duration";

declare module "yugajs" {
  export namespace yuga {
    /**
     * An interval from two of its start, end and duration (see `yuga.interval`).
     */
    export type IntervalObject =
      | { start: yugaType.Parsable; end: yugaType.Parsable }
      | { start: yugaType.Parsable; duration: yugaType.DurationInput }
      | { duration: yugaType.DurationInput; end: yugaType.Parsable };

    export interface Factory {
      /**
       * An interval, the time from a start up to an end (half-open: it contains its start but not
       * its end), the `interval` plugin. Two parsables, an object with two of `start`, `end` and
       * `duration`, or an ISO 8601 interval (`"2024-05-15T10:00Z/2024-05-15T12:00Z"`,
       * `"2024-05-15T10:00Z/PT2H"`, `"PT2H/2024-05-15T12:00Z"`, or `"2024-05-15T10:00/12:00"` where
       * the end's missing parts come from the start).
       *
       * A duration is added to the start (or subtracted from the end) as wall-clock time in its
       * time zone, the same as `instance.add(duration)`.
       *
       * NOTE: The interval is in the time zone and locale of its start, the end is moved into them.
       *
       * @example
       *   yuga.interval({ start: "2024-05-15", duration: { days: 2 } }).formatRange(); // "May 15 – 17, 2024"
       */
      interval: {
        (start: yugaType.Parsable, end: yugaType.Parsable): Interval;
        (object: IntervalObject): Interval;
        (iso: string): Interval;

        /**
         * The valid intervals sorted by start, the ones that overlap or abut joined into one.
         * Invalid intervals are left out.
         */
        merge(intervals: readonly Interval[]): Interval[];

        /**
         * The time covered by exactly one of the intervals, merged (see `merge`). Invalid intervals
         * are left out.
         */
        xor(intervals: readonly Interval[]): Interval[];
      };

      /**
       * Whether a value is an interval.
       */
      isInterval(value: unknown): value is Interval;
    }

    /**
     * The time from a start up to an end, immutable. It contains its start but not its end
     * (`[start, end)`), the same as Luxon's `Interval`.
     *
     * Methods with a unit compare whole units in the interval's time zone and locale (see
     * `startOf`): the units it touches, from the one of its start up to the one before its end (or
     * the end's own when the end isn't at the start of one).
     */
    export interface Interval {
      readonly start: yugaType.Yuga;
      /**
       * The end, in the time zone and locale of the start.
       */
      readonly end: yugaType.Yuga;

      /**
       * The length in a unit, `end.diff(start, unit, float)`. `NaN` when invalid.
       */
      length(unit?: yugaType.Unit, float?: boolean): number;
      /**
       * The length as a duration of milliseconds (an invalid one when the interval is).
       */
      duration(): yugaType.Duration;
      /**
       * Both ends are valid and the start isn't after the end. An empty interval is valid.
       */
      isValid(): boolean;
      /**
       * The start and the end are the same moment.
       */
      isEmpty(): boolean;
      /**
       * The number of units the interval touches, Luxon's `count`: `[2024-01-31, 2024-02-01)` is 1
       * month (it ends before February). Milliseconds by default, `NaN` when invalid.
       */
      count(unit?: yugaType.Unit | "isoWeek"): number;

      /**
       * The moment is inside, or with a unit inside one of the units the interval touches.
       */
      contains(date: yugaType.Parsable, unit?: yugaType.Unit | "isoWeek"): boolean;
      /**
       * The interval ends before or at the moment (its end isn't in it).
       */
      isBefore(date: yugaType.Parsable): boolean;
      /**
       * The interval starts after the moment.
       */
      isAfter(date: yugaType.Parsable): boolean;
      /**
       * The intervals share some time, or with a unit some unit.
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
      intersection(other: Interval): Interval | null;
      /**
       * From the earliest start to the latest end, the time between them included.
       */
      union(other: Interval): Interval;
      /**
       * The parts of this interval none of the others cover.
       */
      difference(...others: Interval[]): Interval[];

      /**
       * Consecutive intervals of an amount of a unit (milliseconds by default), the last one cut at
       * the end. The n-th one starts at `start.add(n * value, unit)`, so months keep their end (Jan
       * 31, Feb 29, Mar 31). An amount that doesn't move forward is none.
       */
      splitBy(value: number, unit?: yugaType.Unit): Interval[];
      /**
       * Consecutive intervals of a duration, each part multiplied (the n-th one starts at the start
       * plus n times the duration).
       */
      splitBy(duration: yugaType.DurationInput): Interval[];
      /**
       * The interval cut at the moments inside it.
       */
      splitAt(...dates: yugaType.Parsable[]): Interval[];
      /**
       * The interval cut into equal parts (to the millisecond), none when empty or invalid.
       */
      divideEqually(parts: number): Interval[];
      /**
       * The moments from the start at each step (`start.add(n * value, unit)`, or n times a
       * duration) up to the end, without it. Lazy, for long intervals.
       */
      iterate(value: number, unit?: yugaType.Unit): Generator<yugaType.Yuga, void>;
      iterate(duration: yugaType.DurationInput): Generator<yugaType.Yuga, void>;

      /**
       * A new interval from another start, or a function of the current one.
       */
      withStart(value: yugaType.Parsable | ((start: yugaType.Yuga) => yugaType.Parsable)): Interval;
      /**
       * A new interval to another end, or a function of the current one.
       */
      withEnd(value: yugaType.Parsable | ((end: yugaType.Yuga) => yugaType.Parsable)): Interval;
      /**
       * The time zone of the start.
       */
      tz(): string;
      /**
       * Both ends in another time zone, see `Yuga#tz`.
       */
      tz(zone: string, keepLocalTime?: boolean): Interval;
      utc(keepLocalTime?: boolean): Interval;
      local(keepLocalTime?: boolean): Interval;
      /**
       * The locale name of the start.
       */
      locale(): string;
      /**
       * Both ends in another locale, see `Yuga#locale`.
       */
      locale(preset: string | yugaType.Locale): Interval;

      /**
       * ISO 8601, `"start/end"` with both ends' `toISOString()`. Throws a `RangeError` when an end
       * is invalid, the same as `Yuga#toISOString`.
       */
      toISOString(): string;
      /**
       * `toISOString()`, `null` when invalid.
       */
      toJSON(): string | null;
      /**
       * `toISOString()`, `"Invalid Interval"` when invalid.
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
       * NOTE: A custom locale whose name isn't a BCP 47 tag formats in English. Invalid options
       * throw, the same as `Intl`.
       */
      formatRange(options?: Intl.DateTimeFormatOptions): string;
    }
  }
}

type Bounds = [start: number, end: number];

// NOTE: The parts of a duration by short unit (`y M w d h m s ms`).
type Parts = Record<string, number>;

let factory: yugaType.Factory;
let yugaClass: yugaType.YugaClass;

/**
 * An instance at an epoch in the time zone and locale of another.
 */
const at = ({ $z, $l }: yugaType.Yuga, epoch: number): yugaType.Yuga =>
  yugaClass.create(epoch, $z, $l);

const instanceOf = (value: unknown): yugaType.Yuga =>
  factory.isYuga(value) ? value : factory(<yugaType.Parsable>value);

/**
 * A duration of any input of `yuga.duration`.
 *
 * NOTE: A duration is kept as is, `yuga.duration(duration)` would rebalance it from its
 * milliseconds (a month would be 30.4 days).
 */
const durationOf = (value: unknown): yugaType.Duration =>
  factory.isDuration(value) ? value : factory.duration(<yugaType.DurationInput>value);

/**
 * An instance moved by n times a duration (each part multiplied, `-1` subtracts it), invalid when
 * the duration is.
 */
const shift = (instance: yugaType.Yuga, span: yugaType.Duration, n: number): yugaType.Yuga => {
  // NOTE: The raw parts of the duration plugin (`yuga.Duration` doesn't expose them).
  const parts = (<{ $d: Parts }>(<unknown>span)).$d;
  const scaled: Parts = {};

  for (const key in parts) scaled[key] = parts[key]! * n;

  // NOTE: `NaN` is the only value not equal to itself.
  return +span === +span ? instance.add(factory.duration(scaled)) : at(instance, NaN);
};

/**
 * The interval of an end and the other two (any of them `undefined`), see `IntervalObject`.
 */
const fromParts = (start: unknown, end: unknown, span?: unknown): Interval => {
  if (start === undefined) {
    const last = instanceOf(end);

    return new Interval(shift(last, durationOf(span), -1), last);
  }

  const first = instanceOf(start);

  return new Interval(
    first,
    end === undefined ? shift(first, durationOf(span), 1) : instanceOf(end)
  );
};

// NOTE: The offset at the end of an ISO 8601 time (`Z`, `+02`, `-05:00`).
const offsetPattern = /(z|[+-]\d\d(:?\d\d)?)$/i;

/**
 * The end of an ISO 8601 interval with its missing parts from the start: the date's from the left
 * (`2024-05-15/17` is the 17th), the time and offset of the start when it has none.
 */
const complete = (start: string, end: string): string => {
  if (/^([+-]\d{6}|\d{4})/.test(end)) return end;

  const [date = "", time] = start.split(/t/i);
  // NOTE: A time alone (`12:00`) has no date, a date alone (`17`, `05-17`) has the start's time.
  let [endDate = "", endTime = time] =
    /t/i.test(end) || !end.includes(":") ? end.split(/t/i) : ["", end];

  if (endTime && time && !offsetPattern.test(endTime)) {
    endTime += offsetPattern.exec(time)?.[0] ?? "";
  }

  return date.slice(0, date.length - endDate.length) + endDate + (endTime ? `T${endTime}` : "");
};

const isDuration = (part: string): boolean => /^[+-]?P/i.test(part);

/**
 * An ISO 8601 interval, `start/end`, `start/duration` or `duration/end`.
 */
const fromISO = (text: string): Interval => {
  const [start = "", end, extra] = text.split("/");

  return end === undefined || extra !== undefined
    ? fromParts(null, null)
    : isDuration(start)
      ? fromParts(undefined, end, start)
      : isDuration(end)
        ? fromParts(start, undefined, end)
        : fromParts(start, complete(start, end));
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
  if (!(start.$e <= end.$e)) return [NaN, NaN];
  if (!unit) return [start.$e, end.$e];

  // NOTE: Units are in the zone and locale of the interval compared against, the same as `isSame`.
  if (reference.$z !== start.$z || reference.$l !== start.$l) {
    start = at(reference, start.$e);
    end = at(reference, end.$e);
  }

  const last = end.startOf(unit).$e;

  return [start.startOf(unit).$e, last === end.$e ? last : end.endOf(unit).$e + 1];
};

/**
 * The bounds of two intervals (see `bounds`), both in the time zone and locale of the first.
 */
const boundsOfBoth = (
  interval: Interval,
  other: Interval,
  unit?: yugaType.Unit | "isoWeek"
): [...Bounds, ...Bounds] => [...bounds(interval, unit), ...bounds(other, unit, interval.start)];

/**
 * An interval between two epochs in the time zone and locale of an instance.
 */
const between = (reference: yugaType.Yuga, start: number, end: number): Interval =>
  new Interval(at(reference, start), at(reference, end));

/**
 * Consecutive intervals between instances.
 */
const chain = (points: yugaType.Yuga[]): Interval[] =>
  points.slice(1).map((point, index) => new Interval(points[index]!, point));

/**
 * The same interval with a change to both ends.
 */
const both = (
  { start, end }: Interval,
  change: (instance: yugaType.Yuga) => yugaType.Yuga
): Interval => new Interval(change(start), change(end));

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
interface Interval extends yugaType.Interval {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
class Interval {
  readonly start: yugaType.Yuga;
  readonly end: yugaType.Yuga;

  constructor(start: yugaType.Yuga, end: yugaType.Yuga) {
    this.start = start;
    this.end = end.$z === start.$z && end.$l === start.$l ? end : at(start, end.$e);
  }

  length(unit?: yugaType.Unit, float?: boolean): number {
    return this.isValid() ? this.end.diff(this.start, unit, float) : NaN;
  }

  duration(): yugaType.Duration {
    return factory.duration(this.length());
  }

  isValid(): boolean {
    // NOTE: `false` with `NaN` on either side.
    return this.start.$e <= this.end.$e;
  }

  isEmpty(): boolean {
    return this.start.$e === this.end.$e;
  }

  count(unit?: yugaType.Unit | "isoWeek"): number {
    const [start, end] = bounds(this, unit);

    // NOTE: Both are starts of the unit, the difference is whole (rounded for floating point).
    return Math.round(
      at(this.start, end).diff(
        at(this.start, start),
        <yugaType.Unit>(/^isoWeeks?$/i.test(<string>unit) ? "w" : unit),
        true
      )
    );
  }

  contains(date: yugaType.Parsable, unit?: yugaType.Unit | "isoWeek"): boolean {
    const [start, end] = bounds(this, unit);
    const epoch = factory.$.epoch(date);

    return start <= epoch && epoch < end;
  }

  isBefore(date: yugaType.Parsable): boolean {
    return bounds(this)[1] <= factory.$.epoch(date);
  }

  isAfter(date: yugaType.Parsable): boolean {
    return factory.$.epoch(date) < bounds(this)[0];
  }

  overlaps(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other, unit);

    return start < otherEnd && otherStart < end;
  }

  abuts(other: Interval): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return end === otherStart || otherEnd === start;
  }

  engulfs(other: Interval): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return start <= otherStart && otherEnd <= end;
  }

  isSame(other: Interval, unit?: yugaType.Unit | "isoWeek"): boolean {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other, unit);

    return start === otherStart && end === otherEnd;
  }

  intersection(other: Interval): Interval | null {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);
    const first = Math.max(start, otherStart);
    const last = Math.min(end, otherEnd);

    return first < last ? between(this.start, first, last) : null;
  }

  union(other: Interval): Interval {
    const [start, end, otherStart, otherEnd] = boundsOfBoth(this, other);

    return between(this.start, Math.min(start, otherStart), Math.max(end, otherEnd));
  }

  difference(...others: Interval[]): Interval[] {
    // NOTE: Luxon's way, the time covered once by this one and the others (merged first, so two of
    // them that overlap don't cancel each other out), inside this one.
    return xor([this, ...merge(others)])
      .map((part) => this.intersection(part))
      .filter((part) => part !== null);
  }

  splitBy(value: unknown, unit?: yugaType.Unit): Interval[] {
    const points = [...this.iterate(<number>value, unit)];

    return points.length ? chain([...points, this.end]) : [];
  }

  splitAt(...dates: yugaType.Parsable[]): Interval[] {
    const [start, end] = bounds(this);
    const cuts = dates
      .map((date) => factory.$.epoch(date))
      .filter((epoch) => start < epoch && epoch < end)
      .toSorted((a, b) => a - b);

    // NOTE: A `Set` drops a moment given twice and keeps the order.
    return start < end
      ? chain([...new Set([start, ...cuts, end])].map((epoch) => at(this.start, epoch)))
      : [];
  }

  divideEqually(parts: number): Interval[] {
    const [start, end] = bounds(this);
    // NOTE: At most one part per millisecond, so none is empty.
    const count = Math.min(Math.floor(parts), end - start);

    return count >= 1
      ? chain(
          Array.from({ length: count + 1 }, (_, index) =>
            at(this.start, start + Math.round(((end - start) * index) / count))
          )
        )
      : [];
  }

  *iterate(value: unknown, unit?: yugaType.Unit): Generator<yugaType.Yuga, void> {
    const { start } = this;
    const end = this.end.$e;
    const span = typeof value === "number" ? value : durationOf(value);
    let current = start;

    // NOTE: perf, the n-th step is from the start (`add(n * value, unit)`, or the duration with each
    // part multiplied) rather than from the last one, so month ends don't drift (Jan 31, Feb 29,
    // Mar 31 rather than Mar 29). The loop is `false` with `NaN` and from a start after the end.
    for (let n = 1; current.$e < end; n++) {
      const next = typeof span === "number" ? start.add(n * span, unit) : shift(start, span, n);

      // NOTE: A step that doesn't move forward (a zero, negative or invalid amount) would never
      // reach the end.
      if (!(next.$e > current.$e)) return;

      yield current;
      current = next;
    }
  }

  withStart(value: unknown): Interval {
    return fromParts(
      typeof value === "function" ? (<(start: yugaType.Yuga) => unknown>value)(this.start) : value,
      this.end
    );
  }

  withEnd(value: unknown): Interval {
    return fromParts(
      this.start,
      typeof value === "function" ? (<(end: yugaType.Yuga) => unknown>value)(this.end) : value
    );
  }

  tz(): string;
  tz(zone: string, keepLocalTime?: boolean): Interval;
  tz(zone?: string, keepLocalTime?: boolean): string | Interval {
    return zone === undefined
      ? this.start.tz()
      : both(this, (instance) => instance.tz(zone, keepLocalTime));
  }

  utc(keepLocalTime?: boolean): Interval {
    return this.tz("UTC", keepLocalTime);
  }

  local(keepLocalTime?: boolean): Interval {
    return both(this, (instance) => instance.local(keepLocalTime));
  }

  locale(): string;
  locale(preset: string | yugaType.Locale): Interval;
  locale(preset?: string | yugaType.Locale): string | Interval {
    return preset ? both(this, (instance) => instance.locale(preset)) : this.start.locale();
  }

  toISOString(): string {
    return `${this.start.toISOString()}/${this.end.toISOString()}`;
  }

  toJSON(): string | null {
    return this.isValid() ? this.toISOString() : null;
  }

  toString(): string {
    return this.isValid() ? this.toISOString() : invalid;
  }

  format(template?: string, separator = " – "): string {
    return this.start.format(template) + separator + this.end.format(template);
  }

  formatRange(options?: Intl.DateTimeFormatOptions): string {
    const { start } = this;
    const key = `${start.$l} ${start.$z}`;

    // NOTE: perf, building a formatter is slow, the default ones are kept by locale and time zone.
    return this.isValid()
      ? (options
          ? formatter(start, options)
          : (formats[key] ??= formatter(start, { dateStyle: "medium" }))
        ).formatRange(start.$e, this.end.$e)
      : invalid;
  }
}

const invalid = "Invalid Interval";

/**
 * The formatters of `formatRange` without options, by locale and time zone.
 */
const formats: Record<string, Intl.DateTimeFormat> = Object.create(null);

/**
 * A formatter in the locale and time zone of an instance, in English (the built-in locale) when the
 * locale's name isn't a BCP 47 tag (a custom locale's).
 */
const formatter = (
  { $l, $z }: yugaType.Yuga,
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat => {
  const settings = { timeZone: $z, ...options };

  try {
    return new Intl.DateTimeFormat($l, settings);
  } catch {
    return new Intl.DateTimeFormat("en", settings);
  }
};

/**
 * The valid intervals sorted by start, the overlapping and abutting ones joined.
 *
 * NOTE: perf, one sort and the ends as epochs, an interval is created once per group. A group is in
 * the time zone and locale of its first interval.
 */
const merge = (intervals: readonly Interval[]): Interval[] => {
  const result: Interval[] = [];
  let first: Interval | undefined;
  let end = 0;

  for (const item of intervals
    .filter((value) => value.isValid())
    .toSorted((a, b) => a.start.$e - b.start.$e)) {
    if (first && item.start.$e <= end) {
      end = Math.max(end, item.end.$e);
    } else {
      if (first) result.push(between(first.start, first.start.$e, end));
      first = item;
      end = item.end.$e;
    }
  }

  if (first) result.push(between(first.start, first.start.$e, end));

  return result;
};

/**
 * The time covered by exactly one of the valid intervals, Luxon's `xor`.
 *
 * NOTE: A sweep over the sorted ends, starts before ends at the same moment (an empty interval
 * covers nothing). A part is in the time zone and locale of the interval it starts with.
 */
const xor = (intervals: readonly Interval[]): Interval[] => {
  const result: Interval[] = [];
  const events = intervals
    .flatMap((item) =>
      item.isValid() ? [<const>[item.start.$e, 1, item], <const>[item.end.$e, -1, item]] : []
    )
    .toSorted((a, b) => a[0] - b[0] || b[1] - a[1]);
  let depth = 0;
  let open: (typeof events)[number] | undefined;

  for (const event of events) {
    depth += event[1];

    if (depth === 1) {
      open = event;
    } else {
      if (open && open[0] < event[0]) result.push(between(open[2].start, open[0], event[0]));
      open = undefined;
    }
  }

  return merge(result);
};

/**
 * Intervals, the time from a start up to an end: `yuga.interval()`, `yuga.interval.merge()`,
 * `yuga.interval.xor()` and `yuga.isInterval()`. Inspired by dayjs-plugin-time-interval (MIT), with
 * Luxon's set operations and `Intl` ranges.
 *
 * ```ts
 * import { interval } from "yugajs/plugin/interval";
 * yuga.plug(interval);
 * ```
 *
 * NOTE: Installs the `duration` plugin (`yugajs/plugin/duration`) for durations.
 */
export const interval: yugaType.Plugin<undefined> = (_, yuga, yugaClassArgument) => {
  yuga.plug(duration);
  factory = yuga;
  yugaClass = yugaClassArgument;
  yuga.interval = Object.assign(
    (start: unknown, end?: unknown): Interval =>
      end !== undefined
        ? new Interval(instanceOf(start), instanceOf(end))
        : typeof start === "string"
          ? fromISO(start)
          : typeof start === "object" && start && ("end" in start || "duration" in start)
            ? fromParts(
                (<{ start?: unknown }>start).start,
                (<{ end?: unknown }>start).end,
                (<{ duration?: unknown }>start).duration
              )
            : new Interval(instanceOf(start), instanceOf(end)),
    { merge, xor }
  );
  yuga.isInterval = (value): value is yugaType.Interval => value instanceof Interval;
};
