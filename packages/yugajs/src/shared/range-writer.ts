import type { yuga } from "yugajs";

export type RangeWriter = (
  format: Intl.DateTimeFormat,
  start: number,
  end: number,
  patterns: yuga.RangeRules,
  options: Intl.DateTimeFormatOptions | undefined,
  used: Intl.DateTimeFormatOptions | undefined,
  tag: string | undefined,
  chronology: boolean
) => string;

// NOTE: A date pack's range writer is code only the `interval` addon runs, which an app with a pack
// and without `interval` must not pay for. A pack's module (`date-writer.ts`) sets the variable and
// never reads it, only `interval`'s reads it. A bundler that drops unused code (not esbuild) then
// sees a variable nobody reads, and drops it with all the code it holds (see `plain-interval.ts`).
// Keep it so: no other reader, and no reference to that code from what a pack's writer runs.
export let rangeWriter: RangeWriter | undefined;

export const setRangeWriter = (range: RangeWriter): void => {
  rangeWriter = range;
};
