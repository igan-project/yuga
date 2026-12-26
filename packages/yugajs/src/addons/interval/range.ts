/**
 * The numbers of a pattern, by the character that stands for one: the field, its digits and, for an
 * hour, the 12 or 24 it counts to (`H` is 1 to 12, `J` 0 to 23). A number format writes them in the
 * locale's digits: the engine's own pattern for a field alone (`02` or `2`, skeleton by skeleton)
 * isn't CLDR's width.
 */
const numbers: {
  [token: string]: [Intl.DateTimeFormatPartTypes, number, number?];
} = {
  1: ["year", 1],
  2: ["year", 2],
  3: ["month", 1],
  4: ["month", 2],
  D: ["day", 1],
  E: ["day", 2],
  H: ["hour", 1, 12],
  I: ["hour", 2, 12],
  J: ["hour", 1, 24],
  K: ["hour", 2, 24],
  N: ["minute", 2],
  O: ["minute", 1],
  S: ["second", 2],
};

/**
 * The names of a pattern: the part of a date and the options of the formatter that writes it, `5`
 * is the short name of a month the way a date has it (with a day: CLDR's `MMM`), `7` the long one
 * standing with a year (`LLLL`, Russian's `май` and not `мая`), `X` the long name of a weekday and
 * `8` the long one alone (`cccc`, the nominative of a weekday), `9` and `0` the short and long
 * names of a month alone (`LLL`, `LLLL`). An era (`G`), a day period (`P`, `at night` or `pm`), a
 * time zone name (`Z`) and fractional seconds (`F`) are the format's own: the ones of its options,
 * as is `M`, a month no name above writes (Greek's short one with an era and a year, `Ιούν`). `B`
 * is the day period by the hour (`in the morning`) where the format's own is another one.
 */
const names: {
  [token: string]: [Intl.DateTimeFormatPartTypes, Intl.DateTimeFormatOptions?];
} = {
  5: ["month", { day: "numeric", month: "short" }],
  6: ["month", { day: "numeric", month: "long" }],
  7: ["month", { year: "numeric", month: "long" }],
  8: ["weekday", { weekday: "long" }],
  9: ["month", { month: "short" }],
  0: ["month", { month: "long" }],
  W: ["weekday", { day: "numeric", weekday: "short" }],
  X: ["weekday", { day: "numeric", weekday: "long" }],
  G: ["era"],
  P: ["dayPeriod"],
  B: ["dayPeriod"],
  Q: ["dayPeriod"],
  M: ["month"],
  Z: ["timeZoneName"],
  F: ["fractionalSecond"],
};

/**
 * The formatters (the names, the fields of a date, a locale's own calendar) and the number formats
 * of the numbers, by their locale, zone and calendar: at most 1000, a number format is one of a
 * locale's numbering system and width.
 */
const forms = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();

/**
 * The formatter of a key, made by `make` the first time.
 */
const formatter = <Format extends Intl.DateTimeFormat | Intl.NumberFormat>(
  key: string,
  make: () => Format
): Format => {
  let own = <Format | undefined>forms.get(key);

  if (!own) {
    own = make();
    if (forms.size > 999) forms.clear();
    forms.set(key, own);
  }

  return own;
};

/**
 * The fields of a date in a time zone and calendar as numbers in text (the hours 0 to 23).
 */
const parts = (timeZone: string, calendar: string, date: number): { [type: string]: string } => {
  const result: { [type: string]: string } = {};

  // NOTE: perf, read in place (no array of entries to make an object of).
  for (const { type, value } of formatter(
    `${timeZone} ${calendar} parts`,
    () =>
      new Intl.DateTimeFormat("en", {
        timeZone,
        calendar,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      })
  ).formatToParts(date))
    result[type] = value;

  return result;
};

/**
 * The text of a field of a date, in the format's locale, zone and digits and the pack's calendar.
 */
const text = (
  format: Intl.DateTimeFormat,
  resolved: Intl.ResolvedDateTimeFormatOptions,
  patterns: { [key: string]: string },
  options: Intl.DateTimeFormatOptions | undefined,
  token: string,
  date: number
): string => {
  // NOTE: The pack's numbering system and calendar are the locale's own, an option's is the one asked.
  const system = (!options?.numberingSystem && patterns["n"]) || resolved.numberingSystem;
  const calendar = (!options?.calendar && patterns["c"]) || resolved.calendar;
  const [field, digits, hours] = numbers[token] ?? [];

  // NOTE: `Q` is `AM` or `PM` by the hour alone (the pack's names make CLDR's of them): the engines
  // of Apple's data write `night` for 9 pm and for 3 am (Hindi, Urdu), no map of its text knows which.
  if (token === "Q") return +parts(resolved.timeZone, calendar, date)["hour"]! < 12 ? "AM" : "PM";

  if (field) {
    const value = +parts(resolved.timeZone, calendar, date)[field]!;

    return formatter(
      `${resolved.locale} ${system} ${digits}`,
      () =>
        new Intl.NumberFormat(resolved.locale, {
          numberingSystem: system,
          minimumIntegerDigits: digits,
          useGrouping: false,
        })
    ).format(
      hours === 12 ? value % 12 || 12 : field === "year" && digits === 2 ? value % 100 : value
    );
  }

  const [type, own] = names[token]!;

  return (
    (!own
      ? type === "dayPeriod" && (token === "B" || options?.dayPeriod)
        ? // NOTE: A range writes the abbreviated day period (`short`) whatever the option's width.
          formatter(
            `${resolved.locale} ${resolved.timeZone} ${calendar} ${system} period`,
            () =>
              new Intl.DateTimeFormat(resolved.locale, {
                hour: "numeric",
                dayPeriod: "short",
                timeZone: resolved.timeZone,
                calendar,
                numberingSystem: system,
              })
          )
        : format
      : formatter(
          `${resolved.locale} ${resolved.timeZone} ${calendar} ${system} ${token}`,
          () =>
            new Intl.DateTimeFormat(resolved.locale, {
              ...own,
              timeZone: resolved.timeZone,
              calendar,
              numberingSystem: system,
            })
        )
    )
      .formatToParts(date)
      .find((part) => part.type === type)?.value ?? ""
  );
};

/**
 * Where the dates of a range differ the most, as the place of its pattern in a pack's (`y1M3d1`'s
 * value): year 0, month 1, day 2, `a` (am against pm) 3, hour 4, minute 5, and 6 when the same
 * minute.
 */
export const difference = (
  timeZone: string,
  calendar: string,
  start: number,
  end: number
): number => {
  const first = parts(timeZone, calendar, start);
  const last = parts(timeZone, calendar, end);
  const differs = (field: string) => first[field] !== last[field];

  return [
    differs("year"),
    differs("month"),
    differs("day"),
    +first["hour"]! < 12 !== +last["hour"]! < 12,
    differs("hour"),
    differs("minute"),
    true,
  ].indexOf(true);
};

/**
 * The width of an option as a letter or digit of a key (`numeric` is 1, `short` 3, `long` 4, a time
 * zone name's own value).
 */
const widths: { [value: string]: string } = {
  numeric: "1",
  "2-digit": "2",
  short: "3",
  long: "4",
  narrow: "5",
};

/**
 * The key of the patterns in a pack, the fields of the options (a letter and the width of the
 * option: `E4` is a long weekday, `h1` a numeric hour, `j` the locale's own 12 or 24 hours, `G` an
 * era, `B` a day period (of any width), `f` fractional seconds, `z` a time zone name) or the styles
 * (`.Ms` is a `medium` date and a `short` time, with `h` or `H` after it for an hour cycle):
 * `y1M3d1` is the fields `year`, `month: "short"` and `day`. A calendar that isn't the locale's own
 * follows `@`. Its value has the pattern for each place the dates differ the most between `|`, the
 * empty ones last are left out. The width isn't the engine's resolved one (`Intl` rounds `short` to
 * `long`). A numbering system is no part of the key.
 */
export const keyOf = (
  resolved: Intl.ResolvedDateTimeFormatOptions,
  options: Intl.DateTimeFormatOptions | undefined
): string => {
  const own: { [option: string]: string | number | boolean | undefined } = {
    ...options,
  };
  const cycle =
    own["hourCycle"] ?? (own["hour12"] === undefined ? "" : own["hour12"] ? "h12" : "h23");
  const letter = cycle ? (String(cycle)[1]! < "2" ? "h" : "H") : "j";
  const table: [string, string][] = [
    ["weekday", "E"],
    ["era", "G"],
    ["year", "y"],
    ["month", "M"],
    ["day", "d"],
    ["dayPeriod", "B"],
    ["hour", letter],
    ["minute", "m"],
    ["second", "s"],
    ["fractionalSecondDigits", "f"],
    ["timeZoneName", "z"],
  ];
  const fields = table
    .map(([field, key]) =>
      own[field]
        ? key + (field === "dayPeriod" ? "" : (widths[String(own[field])] ?? own[field]))
        : ""
    )
    .join("");
  const date = own["dateStyle"];
  const time = own["timeStyle"];
  const key =
    date || time
      ? `.${date ? String(date)[0]!.toUpperCase() : ""}${time ? String(time)[0] + (cycle ? letter : "") : ""}`
      : fields || (options ? "y1M1d1" : ".M");

  return resolved.calendar === defaultCalendar(resolved.locale)
    ? key
    : `${key}@${resolved.calendar}`;
};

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

  // NOTE: Options with no field are a medium date for none at all, the numeric date `Intl` writes else.
  return clock ? 496 + clock : calendar * 124 + (days || (options ? 13 : 122));
};

/**
 * Where a range writes its dash between thin spaces (CLDR 48's text, the older data of Chromium,
 * Firefox and Safari writes plain ones): `t` is a pack's, `F` and then a digit for each `thinKey`
 * (the digit at its place). `F` is 1 when a range with a time of day has them where the dates
 * differ by a year, a month or a day. A digit's bits are the places the dates differ the most in
 * (year 1, month 2, day 4, or for a key with a time: a day period 1, the hour 2, the minute 4), the
 * digits left out at the end are 0. The result is asked for the place the dates differ the most in
 * (a function: it is not read when no place has thin spaces).
 */
export const thinOf = (
  t: string | undefined,
  resolved: Intl.ResolvedDateTimeFormatOptions,
  options: Intl.DateTimeFormatOptions | undefined
): ((place: () => number) => boolean) => {
  const key = thinKey(resolved, options);
  const digit = parseInt(t?.[key + 1] ?? "0", 16);
  const fallback = t?.[0] === "1";

  // NOTE: perf, the place is not read (it formats both dates) when no place has thin spaces.
  return !digit && !fallback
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

/**
 * The calendar a locale writes dates in without one asked for (`gregory`, `persian` for `fa`): the
 * patterns of a pack are the ones of that calendar.
 */
const defaultCalendar = (locale: string): string =>
  formatter(
    `${locale} calendar`,
    () => new Intl.DateTimeFormat(locale.replace(/-u-.*/, ""))
  ).resolvedOptions().calendar;

/**
 * The text of a range written by the pattern of a pack: the engine's own for each name in it (the
 * months, the weekdays), CLDR's literals, order and widths. The first of a field in the pattern is
 * the start's, the second the end's, a field once is both's. `undefined` when the pack has no
 * pattern for the options and where the dates differ.
 *
 * NOTE: The characters of `numbers` and `names` are the fields, `\` quotes the next character, the
 * others are the literals.
 */
export const patternText = (
  format: Intl.DateTimeFormat,
  start: number,
  end: number,
  patterns: { [key: string]: string },
  options: Intl.DateTimeFormatOptions | undefined
): string | undefined => {
  const resolved = format.resolvedOptions();
  const style = keyOf(resolved, options);

  const choices = (patterns[style] ?? "").split("|");
  let place = difference(
    resolved.timeZone,
    (!options?.calendar && patterns["c"]) || resolved.calendar,
    start,
    end
  );

  // NOTE: `~` is the pattern before it.
  while (choices[place] === "~") place--;

  const pattern = choices[place];

  if (!pattern) return;

  const seen = new Set<string>();
  let written = "";
  let late: boolean | undefined;

  for (let at = 0; at < pattern.length; at++) {
    const char = pattern[at]!;
    const field = (numbers[char] ?? names[char])?.[0];

    if (char === "\\") written += pattern[++at];
    else if (field) {
      // NOTE: From the first field written twice on, every field is the end's, as `Intl` writes it:
      // one day period after both hours (`12–3 B`) is the end's.
      late ||= seen.has(field);

      const own = text(format, resolved, patterns, options, char, late ? end : start);

      // NOTE: A field's second place is the end's. The pack's names are the engine's text and
      // CLDR's (`AM>a. m.|PM>p. m.`), a format's own (`P.s`) first.
      written +=
        (patterns[`${char}${style}`] ?? patterns[char])
          ?.split("|")
          .find((pair) => pair.startsWith(`${own}>`))
          ?.slice(own.length + 1) ?? own;
      seen.add(field);
    } else written += char;
  }

  return written;
};
