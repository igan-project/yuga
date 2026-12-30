import type { yuga } from "yugajs";
import { fieldsOf } from "../internal.js";

/**
 * The offset from UTC in minutes, rounded to 15 minutes like Day.js's `utcOffset()` (`-240` for New
 * York in summer), `NaN` when invalid. What the offset tokens of `format` write.
 */
export const utcOffsetOf = (instance: yuga.Yuga): number =>
  // NOTE: `+ 0` turns the `-0` of UTC into `0`.
  -Math.round(-fieldsOf(instance)[8]! / 900) * 15 + 0;
