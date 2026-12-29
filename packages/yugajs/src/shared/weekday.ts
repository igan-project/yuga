/**
 * The day of the week (0 is Sunday) of a whole number of days since 1970-01-01, a Thursday.
 */
export const weekdayOf = (day: number): number => ((day % 7) + 11) % 7;
