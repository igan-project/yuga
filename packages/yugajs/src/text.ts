/**
 * NOTE: perf, the numbers 0-99 zero padded to 2 digits, converting numbers to strings is the
 * slowest part of formatting.
 */
const digits = Array.from({ length: 100 }, (_, index) => (index < 10 ? "0" : "") + index);

export const pad = (value: number, length = 2): string =>
  (length < 3 && digits[value]) ||
  // NOTE: perf, the milliseconds of an ISO string, `padStart` is slow.
  (length === 3 &&
    value >= 0 &&
    value < 1e3 &&
    value % 1 === 0 &&
    (value < 10 ? "00" : value < 100 ? "0" : "") + value) ||
  String(value).padStart(length, "0");

/**
 * The digits of nanoseconds past the milliseconds (1 to 999,999) after the milliseconds of a
 * time, without trailing zeros.
 */
export const nanoDigits = (nanoseconds: number): string =>
  pad(nanoseconds, 6).replace(/0+$/, "");

/**
 * A year as ISO 8601 writes it (and `Date#toISOString`, Temporal's `toString`): 4 digits for
 * 0-9999, otherwise a sign and at least 6 digits (`-000001`, `+010000`).
 */
export const isoYear = (year: number): string =>
  year < 0
    ? "-" + pad(-year, 6)
    : year < 1e3
      ? pad(year, 4)
      : year < 1e4
        ? "" + year
        : "+" + pad(year, 6);

/**
 * An offset from UTC in minutes as `+05:30` (with a `separator`), seconds are truncated.
 */
export const offsetString = (minutes: number, separator: string): string => {
  const absolute = Math.abs(minutes);

  return (
    (minutes < 0 ? "-" : "+") +
    pad(Math.floor(absolute / 60)) +
    separator +
    pad(Math.floor(absolute % 60))
  );
};
