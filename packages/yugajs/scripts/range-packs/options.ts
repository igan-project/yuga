// cspell:ignore arabext
// NOTE: What the range pack generator asks the engines (`../range-packs.ts`): the options, the date pairs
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

for (const time of ["short", "medium"] as const) options[`t-${time}`] = { timeStyle: time };

for (const date of ["full", "long", "medium", "short"] as const)
  for (const time of ["short", "medium"] as const)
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

/**
 * The option sets with an hour, which the day periods of an engine are probed with.
 */
export const periodOptions: string[] = [
  "t-short",
  "t-medium",
  "dt-full-short",
  "dt-full-medium",
  "dt-long-short",
  "dt-long-medium",
  "dt-medium-short",
  "dt-medium-medium",
  "dt-short-short",
  "dt-short-medium",
  "hm",
  "mdy",
  "hm1",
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
};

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
 * a pack, then probe the engines again.
 */
export const tags: string[] = locales;

/**
 * The names a locale's pack may be kept under, the most specific first (the tag with its likely
 * script and region, then shorter ones down to the language): a locale takes the pack of the first
 * of them that has one.
 */
export const chainOf = (tag: string): string[] => {
  const names: string[] = [];
  const likely = new Intl.Locale(tag).maximize();
  const pieces = [likely.language, likely.script, likely.region].filter(
    (piece) => piece !== undefined
  );
  const short = `${pieces[0]}-${pieces.at(-1)}`;

  if (
    new Intl.Locale(tag).region &&
    pieces.length > 2 &&
    new Intl.Locale(short).maximize().script === likely.script
  )
    names.push(short.replace(/^nb\b/, "no"));

  for (; pieces.length; pieces.pop())
    if (pieces.length !== 1 || new Intl.Locale(pieces[0]!).maximize().script === likely.script)
      names.push(pieces.join("-").replace(/^nb\b/, "no"));

  return names;
};

/**
 * The option sets (the keys of a pack, `E4M4d1` is a long weekday, a long month and a numeric day)
 * the packs are generated without: a pack that has them costs more than 500 B brotli each (`E4M4d1`
 * 892, `y1M4` 728, `M3d1` 644, `H2m2` 624) and what they hold differs by locale (10-40 B in a
 * pack), so they could not be made smaller and the packs ship without them. An engine's own text
 * stands for them.
 */
export const DROPPED_FAMILIES: string[] = ["E4M4d1", "y1M4", "M3d1", "H2m2"];

/**
 * The names of the day periods of Hindi and Urdu, whose engines of Apple's data write a flexible
 * period (`night`) for 9 pm and for 3 am: their patterns have the `Q` token, which is `AM` or `PM`
 * by the hour, and the pack's names for them.
 */
export const periodNames: { [locale: string]: string } = { hi: "AM>am|PM>pm" };

/**
 * The locales whose pattern has the `Q` token for their day period.
 */
export const hourPeriodLocales: Set<string> = new Set(["hi", "hi-Latn", "ur", "ur-IN"]);
