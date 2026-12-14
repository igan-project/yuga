// NOTE: Hinnant's day numbers of `yugajs/plugin/shift`, a copy of the ones of
// `yugajs/extension/chronology` in a module of their own (not an entry point, bundled into the entry,
// two entries sharing a module would make a chunk of it). `tests/unit/duplicated-helpers.test.ts`
// pins the copies.

const { floor } = Math;

/**
 * The days since 1970-01-01 of an ISO date (the month from 1), in any year: `days_from_civil` of
 * Howard Hinnant's date algorithms, on 400-year eras whose years start in March. The same as
 * `dayOf` of `yugajs/extension/chronology` (`tests/unit/duplicated-helpers.test.ts` pins the
 * copies).
 */
export const dayOf = (year: number, month: number, date: number): number => {
  const y = year - +(month < 3);
  const era = floor(y / 400);
  const yearOfEra = y - era * 400;

  return (
    era * 146097 +
    yearOfEra * 365 +
    floor(yearOfEra / 4) -
    floor(yearOfEra / 100) +
    floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) +
    date -
    719469
  );
};

/**
 * The ISO date `[year, month, date]` (the month from 1) of days since 1970-01-01, `dayOf` reversed
 * (`civil_from_days`, the same as `isoOf` of `yugajs/extension/chronology`).
 */
export const isoOf = (day: number): number[] => {
  const shifted = day + 719468;
  const era = floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = floor(
    (dayOfEra - floor(dayOfEra / 1460) + floor(dayOfEra / 36524) - floor(dayOfEra / 146096)) / 365
  );
  const dayOfYear = dayOfEra - 365 * yearOfEra - floor(yearOfEra / 4) + floor(yearOfEra / 100);
  const march = floor((5 * dayOfYear + 2) / 153);
  const month = march < 10 ? march + 3 : march - 9;

  return [
    yearOfEra + era * 400 + +(month < 3),
    month,
    dayOfYear - floor((153 * march + 2) / 5) + 1,
  ];
};
