// NOTE: Reading `w` and `ww` is code of the `weeks` addon that only runs when a factory has the
// `customParseFormat` addon too. As `plain-interval.ts`: `weeks`' module sets the variable and never
// reads it, only `customParseFormat`'s reads it, so a bundler drops the code from an app without it.
import type { yuga } from "yugajs";

let add: ((factory: yuga.Factory) => void) | undefined;

export const setWeekTokens = (of: (factory: yuga.Factory) => void): void => {
  add = of;
};

export const getWeekTokens = (): ((factory: yuga.Factory) => void) | undefined => add;
