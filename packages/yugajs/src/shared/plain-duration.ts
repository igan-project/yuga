// NOTE: Moving a plain value by a duration is code of the `plain` addon that only runs when a factory
// has the `duration` addon too. As `plain-interval.ts`: `plain`'s module sets the variable and never
// reads it, only `duration`'s reads it, and puts it on the factory for `plain`'s values to call.
import type { yuga } from "yugajs";

/**
 * The instance of a plain value moved by `value`, a duration or its input: `move` adds or
 * subtracts.
 */
export type PlainDuration = (
  factory: yuga.Factory<"duration">,
  value: yuga.DurationInput,
  instance: yuga.Yuga,
  date: boolean,
  move: (on: yuga.Yuga, amount: number | object) => yuga.Yuga
) => yuga.Yuga;

let by: PlainDuration | undefined;

export const setPlainDuration = (of: PlainDuration): void => {
  by = of;
};

export const getPlainDuration = (): PlainDuration | undefined => by;
