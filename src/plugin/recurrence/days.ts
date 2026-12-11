// NOTE: Hinnant's day numbers of `yugajs/plugin/recurrence`, a module of their own (not an entry
// point, bundled into the entry) so `tests/unit/duplicated-helpers.test.ts` can pin them against
// `yugajs/extension/calendar-systems`'s copy without exporting them from the plugin.

/**
 * The remainder of a division, of the sign of the divisor.
 */
export const mod = (value: number, divisor: number): number =>
  value - Math.floor(value / divisor) * divisor;

/**
 * The days since the Unix Epoch of a date (the month 0-indexed, it may overflow into the year).
 *
 * NOTE: perf, integer arithmetic rather than `Date` (and its reading of years 0-99): years start in
 * March (the leap day last), in 400-year eras of 146,097 days. The same as `dayOf` of
 * `yugajs/extension/calendar-systems` (Hinnant's `days_from_civil`)
 * (`tests/unit/duplicated-helpers.test.ts` pins the copies).
 */
export const dayNumber = (year: number, month: number, date: number): number => {
  year += Math.floor(month / 12);
  month = mod(month, 12);

  const y = year - +(month < 2);
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;

  return (
    era * 146097 +
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    Math.floor((153 * (month < 2 ? month + 10 : month - 2) + 2) / 5) +
    date -
    719469
  );
};

/**
 * The year, month (0-indexed) and date of a day since the Unix Epoch, the reverse of `dayNumber`
 * (`civil_from_days`, the same as `isoOf` of `yugajs/extension/calendar-systems`).
 */
export const dateOf = (day: number): [number, number, number] => {
  const sinceMarch = day + 719468;
  const era = Math.floor(sinceMarch / 146097);
  const dayOfEra = sinceMarch - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365
  );
  const dayOfYear =
    dayOfEra - 365 * yearOfEra - Math.floor(yearOfEra / 4) + Math.floor(yearOfEra / 100);
  const marchMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const month = marchMonth < 10 ? marchMonth + 2 : marchMonth - 10;

  return [
    yearOfEra + era * 400 + +(month < 2),
    month,
    dayOfYear - Math.floor((153 * marchMonth + 2) / 5) + 1,
  ];
};
