/**
 * Temporal's rounding modes.
 */
export const roundingModes: RegExp =
  /^(ceil|floor|expand|trunc|half(Ceil|Floor|Expand|Trunc|Even))$/;

/**
 * The modes of the other direction, for a duration that is negative or negated.
 */
export const opposite: Record<string, string> = {
  ceil: "floor",
  floor: "ceil",
  halfCeil: "halfFloor",
  halfFloor: "halfCeil",
};
