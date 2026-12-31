// Intervals of plain dates and date-times, for a factory with the `plain` addon too. Everything is
// here and `installPlain` is the one way in: only `plain` runs it (see `shared/plain-interval.ts`).
import type { yuga as yugaType } from "yugajs";
import { shortUnit } from "../../internal.js";
import { timeOptions } from "../../shared/time-options.js";

// NOTE: Anything given where a value, an interval or an amount is read.
type Given = object | string | number | bigint | boolean | null | undefined;
type Instance = yugaType.Yuga<"interval">;
type Inner = yugaType.Interval<"interval">;
type Parts = Record<string, number | undefined>;

// NOTE: A plain value of the `plain` addon, what is used of it.
interface Value {
  readonly $plain: "date" | "date-time";
  readonly $u: Instance;
  $other(other: Given): Instance;
  add(duration: Given): Value;
  subtract(value: Given, unit?: string): Value;
  until(other: Value): yugaType.Duration;
  format(template?: string): string;
  toString(): string;
  in(zone: string): Instance;
}

type Ordinary = ((start: Given, end?: Given) => Inner) & {
  merge(intervals: Inner[]): Inner[];
  xor(intervals: Inner[]): Inner[];
};

interface Factory {
  interval: Ordinary;
  utc(value: number): Instance;
  duration(value: Given): yugaType.Duration;
  plainDate: object;
  plainDateTime: object;
  $plain(instance: Instance, date: boolean): Value;
  $pw?: (start: Instance, end: Instance, date: boolean) => object;
}

// NOTE: The units of a date and their days.
const days: Record<string, number> = { y: 365, q: 90, M: 30, w: 7, d: 1 };

const isTimeUnit = (unit: Given): boolean =>
  unit != null && days[shortUnit(<yugaType.Unit>unit) ?? ""] === undefined;

const hasTime = (duration: yugaType.Duration): boolean => {
  const { $d, $e } = <{ $d?: Parts; $e?: Parts }>(<object>duration);
  const parts = $e ?? $d ?? {};

  return ["h", "m", "s", "ms", "us", "ns"].some((key) => parts[key]);
};

// NOTE: A separator of ISO 8601 that isn't in the name of a time zone.
const separator = /\/(?![^[\]]{0,99}\])/;
const durationText = /^[+-]?p/i;

// NOTE: The kind of a plain value, among what `yuga.interval` is given.
const kindOf = (first: Given, second: Given): string | undefined => {
  const of = <Partial<Record<"$plain" | "start" | "end" | "last", Given>> | null | undefined>first;

  for (const value of [of, second, of?.start, of?.end, of?.last]) {
    const kind = (<{ $plain?: string } | null | undefined>value)?.$plain;

    if (kind) return kind;
  }

  return undefined;
};

export const installPlain = (yuga: object): void => {
  const factory = <Factory>yuga;
  const ordinary = factory.interval;

  // NOTE: An interval of plain values is an ordinary interval of their instances in UTC (`$i`), so
  // the logic is the interval's. A date interval's ends are at midnight.
  class PlainInterval {
    declare $isPlainInterval: true;
    declare or: yugaType.ValueClass<yugaType.PlainDateInterval, string>["or"];
    readonly $i: Inner;
    readonly $d: boolean;
    readonly start: Value;
    readonly end: Value;

    constructor(inner: Inner, date: boolean) {
      const start = factory.$plain(inner.start, date);
      const end = factory.$plain(inner.end, date);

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
    $of(other: Given): Inner {
      const of = <Partial<PlainInterval> | null>other;

      return of?.$isPlainInterval && of.$d === this.$d ? of.$i! : ordinary(null, null);
    }
    $date(value: Given): Instance {
      return this.start.$other(value);
    }
    $time(unit: Given): boolean {
      return this.$d && isTimeUnit(unit);
    }
    // NOTE: Whether a step is one of the kind's: a date's is a day or longer, without a time.
    $step(value: Given, unit: Given): boolean {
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
    contains(value: Given, unit?: yugaType.Unit): boolean {
      return !this.$time(unit) && this.$i.contains(this.$date(value), unit);
    }
    intersection(other: Given): PlainInterval | null {
      const result = this.$i.intersection(this.$of(other));

      return result && this.$wrap(result);
    }
    union(other: Given): PlainInterval {
      return this.$wrap(this.$i.union(this.$of(other)));
    }
    difference(...others: Given[]): PlainInterval[] {
      return this.$all(this.$i.difference(...others.map((other) => this.$of(other))));
    }
    splitBy(value: number | yugaType.DurationInput, unit?: yugaType.Unit): PlainInterval[] {
      return this.$step(value, unit) ? this.$all(this.$i.splitBy(<number>value, unit)) : [];
    }
    splitAt(...values: Given[]): PlainInterval[] {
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
        const next = factory.$plain(date, this.$d);

        // NOTE: Steps of a day and a part can land on a day twice.
        if (next.$u.$e !== last || !this.$d) yield next;
        last = next.$u.$e;
      }
    }
    *[Symbol.iterator](): Generator<Value, void> {
      for (const date of this.$i) yield factory.$plain(date, this.$d);
    }
    withStart(value: Given): PlainInterval {
      const next = typeof value === "function" ? value(this.start) : value;

      return this.$wrap(<Inner>this.$i.withStart(this.$date(next)));
    }
    withEnd(value: Given): PlainInterval {
      const next = typeof value === "function" ? value(this.end) : value;

      return this.$wrap(<Inner>this.$i.withEnd(this.$date(next)));
    }
    in(zone: string): Inner {
      return ordinary(this.start.in(zone), this.end.in(zone));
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
      let settings = <Record<string, Given> | undefined>(options && { ...options });

      // NOTE: A plain value has no time zone, a date no time.
      if (settings) {
        for (const name of ["timeZone", "timeZoneName", ...(this.$d ? timeOptions : [])]) {
          delete settings[name];
        }
        if (this.$d) delete settings["timeStyle"];
        // NOTE: The longer ones name the time zone.
        else if (/^(long|full)$/.test(<string>settings["timeStyle"]))
          settings["timeStyle"] = "medium";
        // NOTE: Without any left it is the default, not `Intl`'s numbers.
        if (!Object.keys(settings).length) settings = undefined;
      }

      const { last } = this;

      return (<Inner>(last ? this.$i.withEnd(last.$u) : this.$i)).formatRange(settings);
    }
  }

  const prototype = PlainInterval.prototype;
  const methods = <Record<string, Function>>(<object>PlainInterval.prototype);

  // NOTE: The interval's own, of a value or another interval of the kind.
  for (const name of <const>["isBefore", "isAfter"]) {
    methods[name] = function (this: PlainInterval, value: Given): boolean {
      return this.$i[name](this.$date(value));
    };
  }
  for (const name of <const>["overlaps", "abuts", "engulfs", "isSame"]) {
    methods[name] = function (this: PlainInterval, other: Given, unit?: yugaType.Unit): boolean {
      return !this.$time(unit) && this.$i[name](this.$of(other), unit);
    };
  }

  prototype.$isPlainInterval = true;
  prototype.or = <yugaType.ContractOr<PlainInterval, yugaType.PlainDateInterval, string>>(
    function (this: PlainInterval, fallback: PlainInterval | null): PlainInterval | null {
      return this.isValid() ? this : fallback;
    }
  );

  // NOTE: Two of start, end, `last` (of dates) and duration, or `"start/end"`.
  const make = (date: boolean, first: Given, second?: Given): PlainInterval => {
    let start = first;
    let end = second;
    let last: Given;
    let span: Given;

    if (second === undefined && typeof first === "string") {
      const parts = first.split(separator);

      [start, end] = parts.length === 2 ? parts : [null, null];
      if (durationText.test(String(start))) [start, span] = [undefined, start];
      else if (durationText.test(String(end))) [end, span] = [undefined, end];
    } else if (second === undefined && first && typeof first === "object") {
      if ("start" in first || "end" in first || "last" in first || "duration" in first) {
        ({ start, end, last, duration: span } = <Record<string, Given>>first);
      }
    }

    const base = factory.$plain(factory.utc(0), date);
    const read = (value: Given): Value => factory.$plain(base.$other(value), date);
    // NOTE: A date without a time: a duration with one is invalid.
    const duration = factory.duration(span ?? NaN);
    const amount = date && hasTime(duration) ? factory.duration(NaN) : duration;
    // NOTE: The `last` of an interval of date-times, or of an empty one, is null.
    const to =
      (last ?? null) !== null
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

  const isList = (list: Given): list is PlainInterval[] =>
    Array.isArray(list) && list.some((item) => (<PlainInterval>item)?.$isPlainInterval);

  // NOTE: Intervals of one kind, none of a mix.
  const joined = (method: "merge" | "xor", list: PlainInterval[]): PlainInterval[] => {
    const first = list.find((item) => item?.$isPlainInterval)!;
    const inners = list.map((item) => (item?.$d === first.$d ? item.$i : undefined));

    return inners.every(Boolean) ? first.$all(ordinary[method](<Inner[]>inners)) : [];
  };

  factory.interval = Object.assign(
    (first: Given, second?: Given) => {
      const kind = kindOf(first, second);

      return kind ? make(kind === "date", first, second) : ordinary(first, second);
    },
    ordinary,
    {
      merge: (list: Inner[]) => (isList(list) ? joined("merge", list) : ordinary.merge(list)),
      xor: (list: Inner[]) => (isList(list) ? joined("xor", list) : ordinary.xor(list)),
    }
  );

  for (const name of <const>["plainDate", "plainDateTime"]) {
    (<{ interval: object }>factory[name]).interval = (first: Given, second?: Given) =>
      make(name === "plainDate", first, second);
  }

  // NOTE: For the occurrences of a rule without a time zone.
  factory.$pw = (start, end, date) => new PlainInterval(ordinary(start, end), date);
};
