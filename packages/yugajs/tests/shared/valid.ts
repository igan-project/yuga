// NOTE: Types only. Unit tests read thousands of literals, which the types say may be invalid: the
// tests check the run-time results, so here a factory's reading is typed as valid. The types of
// reading are tested in `tests/types`.
// oxlint-disable typescript/no-restricted-types -- an empty part of an intersection is `unknown`
import type { yuga } from "@/index.js";

type Loose<Ids extends string> = yuga.Parsable<Ids> | yuga.Yuga.Invalid | undefined;

// NOTE: Only what core reads: the calls with a format are the addons' own signatures, so a factory
// without the addon still refuses them.
interface Readers<Ids extends string> {
  // NOTE: `Array#map` gives an index.
  (parsable?: Loose<Ids>, options?: yuga.Options<Ids> | number): yuga.Yuga<Ids>;
  unix(value: number | bigint): yuga.Yuga<Ids>;
  utc(parsable?: Loose<Ids>): yuga.Yuga<Ids>;
  tz: {
    (parsable: Loose<Ids>, zone?: string): yuga.Yuga<Ids>;
    default(zone: string | null): ValidFactory<Ids>;
  } & yuga.Factory<Ids>["tz"];
}

interface DurationReader<Ids extends string> {
  duration(
    value?: yuga.DurationInput<Ids> | yuga.Duration.Invalid,
    unit?: string
  ): yuga.Duration<Ids>;
}

interface IntervalReader<Ids extends string> {
  interval: {
    (start: yuga.IntervalDate<Ids>, end: yuga.IntervalDate<Ids>): yuga.Interval<Ids>;
    (object: yuga.IntervalObject<Ids>): yuga.Interval<Ids>;
    (iso: string): yuga.Interval<Ids>;
  };
}

interface RecurrenceReader<Ids extends string> {
  recurrence: {
    (text: string, start?: yuga.Parsable<Ids>, strict?: boolean): yuga.Recurrence<Ids>;
    <
      M extends number = yuga.RecurrenceMonth,
      H extends number = yuga.RecurrenceHour,
      I extends number = yuga.RecurrenceSixty,
      S extends number = yuga.RecurrenceSixty,
    >(
      options: yuga.RecurrenceOptions<M, H, I, S, Ids>,
      start?: yuga.Parsable<Ids>,
      strict?: boolean
    ): yuga.Recurrence<Ids>;
  };
}

// NOTE: The factories made from one are typed the same.
interface Makers<Ids extends string> {
  with<const Entries extends readonly unknown[]>(
    ...entries: Entries
  ): ValidFactory<Ids | yuga.WithIds<Entries[number]>>;
  locale(tag: string, packs: readonly yuga.Pack[]): ValidFactory<Ids>;
}

export type ValidFactory<Ids extends string> = Readers<Ids> &
  Makers<Ids> &
  ("duration" extends Ids ? DurationReader<Ids> : unknown) &
  ("interval" extends Ids ? IntervalReader<Ids> : unknown) &
  ("recurrence" extends Ids ? RecurrenceReader<Ids> : unknown) &
  yuga.Factory<Ids>;

/**
 * The factory itself, typed as one whose readings are valid.
 */
export const valid = <Ids extends string>(factory: yuga.Factory<Ids>): ValidFactory<Ids> =>
  <ValidFactory<Ids>>(<unknown>factory);

/**
 * A value itself, typed as valid: a duration of a number in a variable, a unit or a time zone that
 * is a `string`.
 */
export const read = <Value>(value: Value): Exclude<Value, yuga.Unchecked> =>
  <Exclude<Value, yuga.Unchecked>>value;
