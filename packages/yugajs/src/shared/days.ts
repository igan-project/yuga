// NOTE: Hinnant's day numbers, `days_from_civil` and `civil_from_days` of Howard Hinnant's date
// algorithms, on 400-year eras whose years start in March (the leap day last).

/**
 * The days since 1970-01-01 of an ISO date (the month from 1), in any year.
 *
 * NOTE: perf, integer arithmetic rather than `Date` (and its reading of years 0-99).
 */
export const dayOf = (year: number, month: number, date: number): number => {
  const y = year - +(month < 3);
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;

  return (
    era * 146097 +
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) +
    date -
    719469
  );
};

/**
 * The day of the week (0 is Sunday) of a whole number of days since 1970-01-01, a Thursday.
 */
export const weekdayOf = (day: number): number => ((day % 7) + 11) % 7;

/**
 * The ISO date `[year, month, date]` (the month from 1) of days since 1970-01-01, `dayOf` reversed.
 */
export const isoOf = (day: number): [number, number, number] => {
  const shifted = day + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365
  );
  const dayOfYear =
    dayOfEra - 365 * yearOfEra - Math.floor(yearOfEra / 4) + Math.floor(yearOfEra / 100);
  const march = Math.floor((5 * dayOfYear + 2) / 153);
  const month = march < 10 ? march + 3 : march - 9;

  return [
    yearOfEra + era * 400 + +(month < 3),
    month,
    dayOfYear - Math.floor((153 * march + 2) / 5) + 1,
  ];
};
