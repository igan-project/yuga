/**
 * The index a range's thin spaces are looked up by (`thinOf`): the options' fields without the ones
 * `Intl` writes the same (a width of the year or day, an era's). For the options with a time it is
 * 496 plus the time's (the hour cycle, none, `h` or `H`, then minutes, seconds, a time zone name, a
 * day period and fractions, a bit each). For the others, the calendar's (the Gregorian's 0, the
 * Hebrew's 1, the Chinese's 2, the one the other ones share 3) times 124 plus the date's: a style
 * (120 and its place in full, long, medium, short) or the fields (a weekday, none, short or long,
 * an era, a year, a month, none, `1`, `2`, `3` short or `4` long, and a day, in that order as
 * digits of widths 3, 2, 2, 5 and 2).
 */
export const thinKey = (
  resolved: Intl.ResolvedDateTimeFormatOptions,
  options: Intl.DateTimeFormatOptions | undefined
): number => {
  const own: { [option: string]: string | number | boolean | undefined } = { ...options };
  const date = own["dateStyle"];
  const time = own["timeStyle"];
  const clock = [
    own["minute"] || time,
    own["second"] || (time && time !== "short"),
    own["timeZoneName"] || time === "full" || time === "long",
    own["dayPeriod"],
    own["fractionalSecondDigits"],
  ].reduce<number>(
    (all, flag) => all * 2 + +!!flag,
    own["hour"] || time ? (/h2/.test(String(resolved.hourCycle)) ? 2 : 1) : 0
  );
  const month = String(own["month"]);

  // NOTE: The calendars write their ranges in three ways: the Gregorian's, the Hebrew's, the Chinese's,
  // and one the other ones share.
  const calendar =
    (["gregory", "hebrew", "chinese"].indexOf(resolved.calendar.replace("iso8601", "gregory")) +
      4) %
    4;

  const days = date
    ? 120 + ["full", "long", "medium", "short"].indexOf(String(date))
    : ((((own["weekday"] ? (own["weekday"] === "long" ? 2 : 1) : 0) * 2 + +!!own["era"]) * 2 +
        +!!own["year"]) *
        5 +
        (own["month"]
          ? month === "long"
            ? 4
            : month === "numeric"
              ? 1
              : month === "2-digit"
                ? 2
                : 3
          : 0)) *
        2 +
      +!!own["day"];

  // NOTE: Options with no field are a medium date for none at all, the numeric date `Intl` writes
  // else, with the era where that is all that is asked for (`20`, not probed: `33`, the two).
  return clock ? 496 + clock : calendar * 124 + (days === 20 ? 33 : days || (options ? 13 : 122));
};

/**
 * Where a range writes its dash between thin spaces (CLDR 48's text, the older data of Chromium,
 * Firefox and Safari writes plain ones): `t` is a pack's, `F` and then a digit for each `thinKey`
 * (the digit at its place). `F` is 1 when a range with a time of day has them where the dates
 * differ by a year, a month or a day. A digit's bits are the places the dates differ the most in
 * (year 1, month 2, day 4, or for a key with a time: a day period 1, the hour 2, the minute 4, the
 * second 8), the digits left out at the end are 0. The result is asked for the place the dates
 * differ the most in (a function: it is not read when no place has thin spaces). A time's digits
 * are the ones of the locale's own calendar: none for another (`foreign`), CLDR writes many of them
 * without. A date of another calendar has them only in the shapes probed with one, a style or a day
 * and a month of `numeric`, `short` or `long`, maybe a year.
 */
export const thinOf = (
  t: string | undefined,
  resolved: Intl.ResolvedDateTimeFormatOptions,
  options: Intl.DateTimeFormatOptions | undefined,
  foreign: boolean
): ((place: () => number) => boolean) => {
  const key = thinKey(resolved, options);
  const digit = parseInt(t?.[key + 1] ?? "0", 16);
  const fallback = t?.[0] === "1";

  const untried =
    foreign &&
    (key > 495 ||
      !!(options?.weekday || options?.era) ||
      !(
        options?.dateStyle ||
        (options?.day && /^(?:numeric|short|long)$/.test(String(options.month)))
      ));

  // NOTE: perf, the place is not read (it formats both dates) when no place has thin spaces.
  return (!digit && !fallback) || untried
    ? () => false
    : (place) => {
        const at = place();

        return key > 495
          ? at < 3
            ? fallback
            : ((digit >> (at - 3)) & 1) === 1
          : at < 3 && ((digit >> at) & 1) === 1;
      };
};
