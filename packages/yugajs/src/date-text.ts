import { pad } from "./text.js";

// NOTE: The short English names of `toString` and `toUTCString` (the same as `Date`'s).
const DAYS = "SunMonTueWedThuFriSat";
const MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec";

/**
 * The short English name of a weekday (0 is Sunday).
 */
export const dayName = (at: number): string => DAYS.slice(at * 3, at * 3 + 3);

/**
 * The short English name of a month (0 is January).
 */
export const monthName = (at: number): string => MONTHS.slice(at * 3, at * 3 + 3);

/**
 * A year as `Date#toString` and `Date#toUTCString` write it: signed when negative, 4 digits at
 * least.
 */
export const dateYear = (year: number): string => (year < 0 ? "-" : "") + pad(Math.abs(year), 4);
