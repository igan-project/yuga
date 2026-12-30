// NOTE: Types only. Unit tests read thousands of literals, which the types say may be invalid: the
// tests check the run-time results, so here a factory's reading is typed as valid. The types of
// reading are tested in `tests/types`.
import type { yuga } from "@/index.js";

type Loose<Ids extends string> = yuga.Parsable<Ids> | yuga.Yuga.Invalid | undefined;

// NOTE: Only what core reads: the calls with a format are the addons' own signatures, so a factory
// without the addon still refuses them.
interface Readers<Ids extends string> {
  (parsable?: Loose<Ids>, options?: yuga.Options<Ids>): yuga.Yuga<Ids>;
  unix(value: number | bigint): yuga.Yuga<Ids>;
  utc(parsable?: Loose<Ids>): yuga.Yuga<Ids>;
  tz: yuga.Factory<Ids>["tz"] & {
    (parsable: Loose<Ids>, zone?: string): yuga.Yuga<Ids>;
  };
}

interface DurationReader<Ids extends string> {
  duration(
    value?: yuga.DurationInput<Ids> | yuga.Duration.Invalid,
    unit?: string
  ): yuga.Duration<Ids>;
}

export type ValidFactory<Ids extends string> = Readers<Ids> &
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
