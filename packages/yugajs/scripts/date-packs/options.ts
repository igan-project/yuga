// cspell:ignore arabext mdhm
// NOTE: What the date pack generator asks the engines (`../date-packs.ts`): the options, the date pairs
// and the locales with their pack chains.
import locales from "./locales.json" with { type: "json" };

/**
 * The option sets of `Intl.DateTimeFormat`, by name: the `dateStyle` and `timeStyle` ones, the ones
 * of the sample grid of the engine comparison and a few the packs need.
 */
export const options: { [name: string]: Intl.DateTimeFormatOptions } = {
  default: { dateStyle: "medium" },
};

for (const date of ["full", "long", "medium", "short"] as const)
  options[`d-${date}`] = { dateStyle: date };

for (const time of ["short", "medium", "long", "full"] as const)
  options[`t-${time}`] = { timeStyle: time };

for (const date of ["full", "long", "medium", "short"] as const)
  for (const time of ["short", "medium", "long", "full"] as const)
    options[`dt-${date}-${time}`] = { dateStyle: date, timeStyle: time };

options["ymdL"] = { year: "numeric", month: "long", day: "numeric" };
options["hm"] = { hour: "numeric", minute: "2-digit" };
options["mdy"] = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
};
options["hm1"] = { hour: "numeric", minute: "numeric" };
options["hm24"] = { hour: "2-digit", minute: "2-digit", hour12: false };
options["mds"] = { month: "short", day: "numeric" };
options["yml"] = { year: "numeric", month: "long" };
options["wmd"] = { weekday: "long", month: "long", day: "numeric" };
options["num"] = { year: "numeric", month: "numeric", day: "numeric" };

// NOTE: The options of the engine comparison's `engine-ranges` (`tests/browser/engine-text/samples.ts`):
// a time zone name, an era, a day period, fractional seconds, an hour cycle with a style, a numbering
// system and a calendar other than the Gregorian.
options["zone"] = { hour: "numeric", minute: "numeric", timeZoneName: "short" };
options["era"] = { era: "short", year: "numeric", month: "short" };
options["period"] = { hour: "numeric", dayPeriod: "short" };
options["fraction"] = { minute: "numeric", second: "numeric", fractionalSecondDigits: 2 };
options["cycle"] = { timeStyle: "short", hourCycle: "h23" };
options["h12"] = { hour: "numeric", minute: "2-digit", hour12: true };
options["ts12"] = { timeStyle: "short", hour12: true };
// NOTE: Fields apps ask for alone: minutes, seconds, two-digit hours, a month with or without a day.
options["m2"] = { minute: "2-digit" };
options["ms2"] = { minute: "2-digit", second: "2-digit" };
options["hm2"] = { hour: "2-digit", minute: "2-digit" };
options["mo"] = { month: "long" };
options["md"] = { month: "long", day: "numeric" };
// NOTE: A short month with a weekday, and hours alone.
options["mdw"] = { month: "short", day: "numeric", weekday: "short" };
options["j"] = { hour: "numeric" };
options["j2"] = { hour: "2-digit" };
options["j12"] = { hour: "numeric", hour12: true };
// NOTE: A short month with a year and day, with a day and a time, alone and with a year.
options["ymd"] = { year: "numeric", month: "short", day: "numeric" };
options["mdhm"] = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
options["mo3"] = { month: "short" };
options["ym3"] = { year: "numeric", month: "short" };
options["numbering"] = { dateStyle: "medium", numberingSystem: "arab" };
options["hebrew"] = { dateStyle: "medium", calendar: "hebrew" };

/**
 * The option sets with an hour, which the day periods of an engine are probed with.
 */
export const periodOptions: string[] = [
  "t-short",
  "t-medium",
  "t-long",
  "t-full",
  "dt-full-short",
  "dt-full-medium",
  "dt-full-long",
  "dt-full-full",
  "dt-long-short",
  "dt-long-medium",
  "dt-long-long",
  "dt-long-full",
  "dt-medium-short",
  "dt-medium-medium",
  "dt-medium-long",
  "dt-medium-full",
  "dt-short-short",
  "dt-short-medium",
  "dt-short-long",
  "dt-short-full",
  "hm",
  "mdy",
  "hm1",
  "zone",
  "period",
  "cycle",
  "h12",
  "ts12",
  "hm2",
  "j",
  "j2",
  "j12",
  "mdhm",
];

/**
 * The pairs of dates (UTC) a range is written for, by name: the greatest difference of the dates is
 * what the name says (`sameMonth` differ by the day), the `g` ones are dates a pattern of a grid
 * entry is checked with.
 */
export const pairs: { [name: string]: [string, string] } = {
  sameDayPm: ["2024-05-15T14:05:00Z", "2024-05-15T16:30:00Z"],
  sameDayAm: ["2024-05-15T09:05:00Z", "2024-05-15T11:30:00Z"],
  sameDayAmPm: ["2024-05-15T09:05:00Z", "2024-05-15T14:30:00Z"],
  sameMonth: ["2024-05-15T10:00:00Z", "2024-05-17T12:00:00Z"],
  sameYear: ["2024-05-15T10:00:00Z", "2024-08-03T12:00:00Z"],
  diffYear: ["2024-12-30T10:00:00Z", "2025-01-02T12:00:00Z"],
  nextYearSameMonth: ["2024-12-30T10:00:00Z", "2025-12-02T12:00:00Z"],
  gDay: ["2024-05-15T09:00:00Z", "2024-05-15T17:30:00Z"],
  gDays: ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
  gMonths: ["2024-05-15T09:00:00Z", "2024-06-02T21:30:00Z"],
  gYears: ["2024-12-30T09:00:00Z", "2025-01-02T21:30:00Z"],
  gAmPm: ["2024-05-15T10:15:00Z", "2024-05-15T13:45:00Z"],
  // NOTE: Minutes alone apart, the hours of the night and months whose names engines write apart
  // (`Sept`, `июн.`): an engine that differs there alone needs the pattern too.
  sameHour: ["2024-05-15T23:05:00Z", "2024-05-15T23:30:00Z"],
  night: ["2024-05-15T00:05:00Z", "2024-05-15T01:07:00Z"],
  dawn: ["2024-05-15T03:05:00Z", "2024-05-15T05:09:00Z"],
  january: ["2024-01-05T10:00:00Z", "2024-01-07T12:00:00Z"],
  summer: ["2024-06-15T10:00:00Z", "2024-09-20T12:00:00Z"],
  october: ["2024-10-15T10:00:00Z", "2024-10-17T12:00:00Z"],
  // NOTE: One moment: patterns of dates alone, a range of seconds within a minute has the same key.
  moment: ["2024-05-15T09:05:00Z", "2024-05-15T09:05:00Z"],
};

/**
 * The option sets with a date, asked of every engine for all twelve months (`monthDates`): an
 * engine writes some months apart (`Sep`, `мар.`), so the pairs alone don't tell which patterns it
 * needs. Without the calendar, era and numbering system ones, whose ranges differ in other ways
 * too.
 */
export const monthOptions: string[] = Object.keys(options).filter((name) => {
  const { dateStyle, year, month, era, calendar, numberingSystem } = options[name]!;

  return Boolean(dateStyle || year || month) && !era && !calendar && !numberingSystem;
});

/**
 * The dates of `monthOptions`, for every month, by the place their pattern is for (a key of a pack:
 * the year, month, day, day period, hour, minute or the same minute differ).
 */
export const monthDates: [place: string, start: number, end: number][] = (() => {
  const all: [string, number, number][] = [];

  for (let month = 0; month < 12; month++) {
    const at = (day: number, hour = 10, minute = 5, year = 2027, of = month): number =>
      Date.UTC(year, of, day, hour, minute);

    all.push(
      ["y", at(5), at(20, 12, 30, 2028, (month + 5) % 12)],
      ["M", at(5), at(7, 12, 30, 2027, month < 11 ? month + 1 : 10)],
      ["d", at(5), at(7, 12)],
      ["d", at(15), at(17, 12)],
      ["a", at(5, 9), at(5, 14, 30)],
      ["h", at(5, 9), at(5, 11, 30)],
      ["m", at(5, 9), at(5, 9, 30)],
      ["s", at(5, 9), at(5, 9)]
    );
  }

  return all;
})();

/**
 * The dates of `periodOptions`, for every hour, by the place their pattern is for: an engine names
 * or writes some hours apart (noon, the night), which the pairs don't all have.
 */
export const hourDates: [place: string, start: number, end: number][] = (() => {
  const all: [string, number, number][] = [];

  for (let hour = 0; hour < 24; hour++) {
    all.push(
      ["m", Date.UTC(2027, 2, 5, hour, 5), Date.UTC(2027, 2, 5, hour, 30)],
      ["d", Date.UTC(2027, 2, 5, hour, 5), Date.UTC(2027, 2, 6, 14, 30)],
      // NOTE: One moment: an engine can name its hour another way than in a range.
      ["s", Date.UTC(2027, 2, 5, hour, 5), Date.UTC(2027, 2, 5, hour, 5)]
    );

    for (const end of [12, 23])
      if (hour < end)
        all.push([
          hour < 12 === end < 12 ? "h" : "a",
          Date.UTC(2027, 2, 5, hour, 5),
          Date.UTC(2027, 2, 5, end, 30),
        ]);
  }

  return all;
})();

/**
 * The pairs of `pairs` added for what engines write apart, not for a grid entry.
 */
export const latePairs: Set<string> = new Set([
  "sameHour",
  "night",
  "dawn",
  "january",
  "summer",
  "october",
  "moment",
]);

/**
 * The dates the generator chooses the width of a field with, asked of Node.js alone: the pairs
 * above can't tell `D` from `DD` (two-digit days), `MMM` from `MMMM` (`May` is both) or `H` from
 * `HH` at every hour. Every month, with one- and two-digit days, for ranges within a month, across
 * months and across years, and hours from all over the day.
 */
export const widthPairs: [start: number, end: number][] = (() => {
  const all: [number, number][] = [];
  const add = (first: number[], last: number[]) =>
    all.push([
      Date.UTC(first[0]!, first[1], first[2], first[3] ?? 10, first[4] ?? 0),
      Date.UTC(last[0]!, last[1], last[2], last[3] ?? 12, last[4] ?? 0),
    ]);

  for (let month = 0; month < 12; month++) {
    add([2027, month, 5], [2027, month, 7]);
    // NOTE: One moment and minutes apart in every month, whose widths a date can have of its own.
    add([2027, month, 5, 9, 5], [2027, month, 5, 9, 5]);
    add([2027, month, 5, 9, 5], [2027, month, 5, 9, 30]);
    // NOTE: Hours apart too: a month alone is written apart in a range within a day (`so`).
    add([2027, month, 5, 9, 5], [2027, month, 5, 11, 30]);
    add([2027, month, 5, 9, 5], [2027, month, 5, 14, 30]);
    add([2027, month, 3], [2027, month, 20]);
    add([2027, month, 15], [2027, month, 17]);
    add([2027, month, 5], [2028, (month + 5) % 12, 20]);
    add([2027, month, 15], [2028, (month + 7) % 12, 6]);
    if (month < 11) add([2027, month, 5], [2027, month + 1, 7]);
    if (month < 10) add([2027, month, 15], [2027, month + 2, 20]);
  }

  // NOTE: One-digit hours across days, months and years: a locale can pad them there alone.
  add([2027, 2, 5, 9, 5], [2027, 2, 6, 14, 30]);
  add([2027, 2, 5, 9, 5], [2027, 3, 6, 14, 30]);
  add([2027, 2, 5, 9, 5], [2028, 2, 6, 14, 30]);

  for (const [from, to] of [
    ["00:05", "01:07"],
    ["03:05", "05:09"],
    ["06:05", "08:07"],
    ["09:05", "09:07"],
    ["09:05", "11:30"],
    ["09:05", "14:30"],
    ["09:05", "12:30"],
    ["03:05", "12:30"],
    ["12:00", "12:30"],
    ["13:05", "15:09"],
    ["18:05", "20:07"],
    ["21:05", "23:09"],
  ])
    for (const [month, day] of [
      [2, 5],
      [10, 15],
    ])
      add(
        [2027, month!, day!, ...from!.split(":").map(Number)],
        [2027, month!, day!, ...to!.split(":").map(Number)]
      );

  return all;
})();

/**
 * The tag an engine is given for a locale: the numbering system the locale writes in (Bengali,
 * Marathi, Urdu of India) where the engines' own default is Latin digits.
 */
export const tagOf = (name: string): string => {
  const lower = name.toLowerCase();
  const own = /^bn(-|$)/.test(lower)
    ? "beng"
    : /^mr(-|$)/.test(lower)
      ? "deva"
      : /^ur-in(-|$)/.test(lower)
        ? "arabext"
        : "";

  return own && !/-nu-/.test(lower)
    ? lower.replace(
        /-u(?=-|$)(?:-\w{2,8})*|(?=-x-|$)/,
        (extension) => `${extension || "-u"}-nu-${own}`
      )
    : lower;
};

/**
 * The locales a pack is made for: every tag yuga has a pack for in any addon (the engine text
 * comparison's `locales`), in the order the packs are decided in. Add a tag here when a locale gets
 * a pack, then probe the engines again. The chain a locale's pack is looked up by is
 * `src/shared/locale-chain.ts`'s.
 */
export const tags: string[] = locales;

/**
 * The names of the day periods of Hindi and Urdu, whose engines of Apple's data write a flexible
 * period (`night`) for 9 pm and for 3 am: their patterns have the `Q` token, which is `AM` or `PM`
 * by the hour, and the pack's names for them.
 */
export const periodNames: { [locale: string]: string } = {
  hi: "AM>am|PM>pm",
  "hi-IN": "AM>am|PM>pm",
};

/**
 * The locales whose pattern has the `Q` token for their day period.
 */
export const hourPeriodLocales: Set<string> = new Set(["hi", "hi-IN", "hi-Latn", "ur", "ur-IN"]);
