// NOTE: Types only. Unit tests read thousands of literals, which the types say may be invalid: the
// tests check the run-time results, so here a factory's reading is typed as valid. The types of
// reading are tested in `tests/types`.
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
  } & yuga.Factory<Ids>["tz"];
}

interface DurationReader<Ids extends string> {
  duration(
    value?: yuga.DurationInput<Ids> | yuga.Duration.Invalid,
    unit?: string
  ): yuga.Duration<Ids>;
}

// NOTE: The readings of addons, each only where the factory has its addon.
type Format = string | readonly string[];

interface FormatReader<Ids extends string> {
  (parsable: Loose<Ids>, format: Format, locale?: string, strict?: boolean): yuga.Yuga<Ids>;
  (parsable: Loose<Ids>, format: Format, strict: boolean): yuga.Yuga<Ids>;
  utc(
    parsable: Loose<Ids>,
    format?: Format,
    locale?: string | boolean,
    strict?: boolean
  ): yuga.Yuga<Ids>;
  tz(parsable: Loose<Ids>, format: Format, zone: string): yuga.Yuga<Ids>;
}

interface ZoneReader<Ids extends string> {
  parseZone(
    parsable?: Loose<Ids>,
    format?: Format,
    locale?: string | boolean,
    strict?: boolean
  ): yuga.Yuga<Ids>;
}

interface PeriodsReader<Ids extends string> {
  periods<M extends number = yuga.DayOfMonth, W extends number = yuga.DayOfWeek>(
    parsable?: Loose<Ids>,
    periods?: yuga.Periods<M, W>,
    options?: yuga.Options<Ids>
  ): yuga.Yuga<Ids>;
}

type Pick<Ids extends string> = {
  (...instances: Loose<Ids>[]): yuga.Yuga<Ids> | null;
  (instances: readonly Loose<Ids>[]): yuga.Yuga<Ids> | null;
};

interface PickReader<Ids extends string> {
  min: Pick<Ids>;
  max: Pick<Ids>;
  median: Pick<Ids>;
}

type AddonReaders<Ids extends string> = ("customParseFormat" extends Ids
  ? FormatReader<Ids>
  : unknown) &
  ("parseZone" extends Ids ? ZoneReader<Ids> : unknown) &
  ("periods" extends Ids ? PeriodsReader<Ids> : unknown) &
  ("minMax" extends Ids ? PickReader<Ids> : unknown);

// NOTE: The factories made from one are typed the same.
interface Makers<Ids extends string> {
  with<const Entries extends readonly unknown[]>(
    ...entries: Entries
  ): ValidFactory<Ids | yuga.WithIds<Entries[number]>>;
  tz: { default(zone: string | null): ValidFactory<Ids> };
}

export type ValidFactory<Ids extends string> = Readers<Ids> &
  Makers<Ids> &
  AddonReaders<Ids> &
  ("locales" extends Ids
    ? { locale(tag: string | yuga.Pack, packs?: readonly yuga.Pack[]): ValidFactory<Ids> }
    : unknown) &
  ("chronology" extends Ids ? { chronology(id: yuga.Chronology): ValidFactory<Ids> } : unknown) &
  ("duration" extends Ids ? DurationReader<Ids> : unknown) &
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
