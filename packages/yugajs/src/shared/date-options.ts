// NOTE: ECMA-402's: without any of the first `fields` ones the date, the time and the time zone name
// are written, whatever the others say. Without any of the first `own` ones it is `Temporal`'s text.
export const names: string[] = [
  "weekday",
  "year",
  "month",
  "day",
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "dateStyle",
  "timeStyle",
  "hour12",
  "hourCycle",
  "era",
  "localeMatcher",
  "calendar",
  "numberingSystem",
  "timeZoneName",
  "formatMatcher",
];
export const fields = 11;
export const own = 14;
