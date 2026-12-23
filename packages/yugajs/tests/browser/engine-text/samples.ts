// NOTE: The sample grid of the engine comparison (`engine-text.test.ts`): what every text-producing
// API writes for a locale, on fixed dates (UTC, so no time zone changes it). A grid entry is its
// label (the same for every locale) and the text, the fixtures keep the texts alone, in the
// grid's order. A change to the grid changes the order: regenerate them (`pnpm engine-text:update`).
import { advancedFormat } from "@/addons/advanced-format/index.js";
import { calendar } from "@/addons/calendar/index.js";
import { duration } from "@/addons/duration/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { format } from "@/addons/format/index.js";
import { interval } from "@/addons/interval/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
import { yuga as core } from "@/index.js";

const yuga = core.with(
  format,
  advancedFormat,
  localizedFormat,
  relativeTime,
  calendar,
  duration,
  durationFormat,
  interval,
  recurrence
);

export const apis = [
  "format",
  "relative-time",
  "calendar",
  "duration",
  "duration-format",
  "interval",
  "recurrence",
] as const;

export type Api = (typeof apis)[number];

export type Entry = readonly [label: string, text: string];

/**
 * Every tag yuga has a pack for, in any addon (the files of `src/locale/recurrence`,
 * `src/locale/duration` and `src/locale/range`), plus a few tags without one: those are written out
 * of `Intl` alone.
 */
export const locales: string[] = [
  ...new Set(
    [
      ...Object.keys(import.meta.glob("../../../src/locale/recurrence/*.ts")),
      ...Object.keys(import.meta.glob("../../../src/locale/duration/*.ts")),
      ...Object.keys(import.meta.glob("../../../src/locale/range/*.ts")),
    ]
      .map((path) => /([^/]+)\.ts$/.exec(path)![1]!)
      // NOTE: Chromium has no data of `yo-BJ` (it writes the date as English's, with Yoruba's names), its
      // pack is tested in the unit tests.
      .filter((tag) => tag !== "yo-BJ")
      .concat([
        "en-US",
        "de-DE",
        "nl-BE",
        "fr-FR",
        "sw-KE",
        "zh-CN",
        "pt-BR",
        "ca-ES",
        "eu",
        "bo",
        // NOTE: Regions and scripts of the languages whose day periods and templates Apple's and
        // older data write differently (they are resolved to the language's or the region's).
        "es-BR",
        "es-CU",
        "he-IL",
        "hi-IN",
        "nl-NL",
        "pt-CH",
        "pt-MO",
        "pt-MZ",
        "ta-IN",
        "ta-SG",
        "th-TH",
        "yue-Hans-CN",
        "zh-Hant-CN",
        "zh-Hant-TW",
        "zh-TW-u-nu-latn",
      ])
  ),
].toSorted();

/**
 * The regions that have a pack only because Node.js writes CLDR's text for them otherwise than for
 * their parent locale or language (`en-KE`, `ar-JO`, `pt-AO`, ...): their range packs are held to
 * CLDR's text in every engine (`interval`), the other texts are held to Node.js's `Intl` in
 * `parent-locales.test.ts`. What Safari's and older ICU's data write for the rest (`en-AT`'s dotted
 * dates, Jordanian month names) is the follow-up of #444, the packs that would normalize it aren't
 * written yet.
 */
const regions: ReadonlySet<string> = new Set(
  (
    "af-NA ar-BH ar-DJ ar-EH ar-ER ar-IL ar-JO ar-KM ar-LB ar-MR ar-OM ar-QA ar-SD ar-SO " +
    "ar-SS ar-SY ar-TD ar-YE bo-IN en-AE en-AI en-AT en-BE en-BI en-BW en-BZ en-CC en-CH " +
    "en-CK en-CM en-CX en-CZ en-DE en-DG en-DK en-EE en-ES en-FI en-FK en-FR en-GE en-GG " +
    "en-GI en-GS en-HK en-HU en-ID en-IM en-IO en-IT en-JE en-JP en-KE en-LT en-LV en-MG " +
    "en-MS en-MT en-MU en-MV en-NF en-NG en-NO en-NR en-NU en-PK en-PL en-PN en-PT en-RO " +
    "en-RW en-SC en-SE en-SH en-SI en-SK en-SX en-TK en-TV en-TZ en-UA en-UG en-ZW es-BO " +
    "es-BZ es-CO es-CR es-EC es-GT es-HN es-NI es-PA es-PH es-PY es-SV es-UY fr-DJ fr-DZ " +
    "fr-MA fr-MR fr-SY fr-TD fr-TN fr-VU ha-GH hr-BA ko-CN ku-Latn-IQ ms-BN ms-ID ne-IN " +
    "pt-CV pt-GQ pt-GW pt-LU so-KE sq-MK sq-XK sv-AX tr-CY yue-Hant-CN zh-Hans-HK " +
    "zh-Hans-MO zh-Hans-MY zh-Hans-SG zh-Hant-HK zh-Hant-MO zh-Hant-MY"
  ).split(" ")
);

/**
 * Whether the engine comparison holds an API's text of a tag to CLDR's.
 */
export const covers = (api: Api | "engine-ranges", tag: string): boolean =>
  api === "interval" || !regions.has(tag);

/**
 * Loads the packs of a tag, so its texts are CLDR's in every engine.
 */
export const load = (tag: string): Promise<void> => yuga.locale.load(tag);

// NOTE: A text that throws is a text too (the no-throw policy makes it a bug), kept in the grid
// so the comparison names it.
const text = (run: () => unknown): string => {
  try {
    return String(run());
  } catch (error) {
    return `THROWS ${String(error).slice(0, 80)}`;
  }
};

const entries = (grid: [label: string, run: () => unknown][]): Entry[] =>
  grid.map(([label, run]) => [label, text(run)]);

const instants = {
  night: "2027-12-31T23:05:09Z",
  morning: "2024-03-05T00:00:00Z",
  noon: "2024-07-04T12:30:45.123Z",
};

const formatTokens = [
  "LT",
  "LTS",
  "L",
  "LL",
  "LLL",
  "LLLL",
  "l",
  "ll",
  "lll",
  "llll",
  "MMMM",
  "MMM",
  "dddd",
  "ddd",
  "dd",
  "a",
  "A",
  "Do",
  "Qo",
  "zzz",
];

// NOTE: Every month and weekday name, which three dates don't reach: the names alone and the names
// of a date with its day (`D MMMM`), joined.
const names = ["MMMM", "MMM", "D MMMM", "D MMM", "dddd", "ddd", "dd"];

const formats = (tag: string): Entry[] =>
  entries([
    ...Object.entries(instants).flatMap(([name, at]) =>
      formatTokens.map((token): [string, () => unknown] => [
        `${name} ${token}`,
        () => yuga.utc(at).locale(tag).format(token),
      ])
    ),
    ...names.map((token): [string, () => unknown] => [
      `every ${token}`,
      () =>
        Array.from({ length: token.includes("d") && !token.includes("D") ? 7 : 12 }, (_, at) =>
          yuga
            .utc(
              Date.UTC(
                2024,
                token.includes("d") && !token.includes("D") ? 0 : at,
                token.includes("d") && !token.includes("D") ? 7 + at : 5
              )
            )
            .locale(tag)
            .format(token)
        ).join(" | "),
    ]),
  ]);

const spans: [number, "minute" | "hour" | "day" | "week" | "month" | "year"][] = [
  [1, "minute"],
  [5, "minute"],
  [1, "hour"],
  [3, "hour"],
  [1, "day"],
  [2, "day"],
  [3, "week"],
  [1, "month"],
  [5, "month"],
  [1, "year"],
  [3, "year"],
];

const relatives = (tag: string): Entry[] => {
  const base = yuga.utc(instants.night).locale(tag);

  return entries(
    spans.flatMap(([count, unit]): [string, () => unknown][] => [
      [`from ${count} ${unit}`, () => base.from(base.add(count, unit))],
      [`to ${count} ${unit}`, () => base.to(base.add(count, unit))],
      [`from plain ${count} ${unit}`, () => base.from(base.add(count, unit), true)],
      [`from ago ${count} ${unit}`, () => base.from(base.subtract(count, unit))],
    ])
  );
};

const calendars = (tag: string): Entry[] => {
  const base = yuga.utc(instants.noon).locale(tag);

  return entries(
    [-8, -1, 0, 1, 3, 9].flatMap((days): [string, () => unknown][] => [
      [`day ${days}`, () => base.add(days, "day").calendar(base)],
      [`day ${days} at night`, () => base.add(days, "day").hour(23).minute(5).calendar(base)],
    ])
  );
};

const durations = ["PT90S", "PT2H", "P3D", "P2M", "P1Y", "PT5M", "P45D", "P1M2DT3H", "PT0S"];

const durationTexts = (tag: string): Entry[] =>
  entries(
    durations.flatMap((iso): [string, () => unknown][] => [
      [`${iso} humanize`, () => yuga.duration(iso).locale(tag).humanize()],
      [`${iso} humanize suffix`, () => yuga.duration(iso).locale(tag).humanize(true)],
      [`${iso} format`, () => yuga.duration(iso).locale(tag).format("Y M D H m s SSS")],
    ])
  );

const durationStyles = ["long", "short", "narrow", "digital"] as const;
const longSpans = [
  { hours: 1, minutes: 30 },
  { days: 2, hours: 3, minutes: 4, seconds: 5, milliseconds: 678 },
  { years: 1, months: 2, weeks: 3, days: 4 },
  { seconds: 1 },
  { minutes: 21 },
  { hours: 1, minutes: 1, seconds: 1 },
];

const durationFormats = (tag: string): Entry[] =>
  entries(
    longSpans.flatMap((span): [string, () => unknown][] =>
      durationStyles.map((style) => [
        `${JSON.stringify(span)} ${style}`,
        () => yuga.duration(span).locale(tag).toLocaleString({ style }),
      ])
    )
  );

/**
 * The ranges and options of `formatRange`.
 */
const ranges: [string, string, string][] = [
  ["day", "2024-05-15T09:00:00Z", "2024-05-15T17:30:00Z"],
  ["days", "2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
  ["months", "2024-05-15T09:00:00Z", "2024-06-02T21:30:00Z"],
  ["years", "2024-12-30T09:00:00Z", "2025-01-02T21:30:00Z"],
  ["am-pm", "2024-05-15T10:15:00Z", "2024-05-15T13:45:00Z"],
];

const packOptions: Record<string, Intl.DateTimeFormatOptions> = {
  "date full": { dateStyle: "full" },
  "date long": { dateStyle: "long" },
  "date medium": { dateStyle: "medium" },
  "date short": { dateStyle: "short" },
  "time short": { timeStyle: "short" },
  "time medium": { timeStyle: "medium" },
  "medium short": { dateStyle: "medium", timeStyle: "short" },
  "full short": { dateStyle: "full", timeStyle: "short" },
  "ymd long": { year: "numeric", month: "long", day: "numeric" },
  "md short": { month: "short", day: "numeric" },
  "ym long": { year: "numeric", month: "long" },
  hm: { hour: "numeric", minute: "numeric" },
  "hm 24": { hour: "2-digit", minute: "2-digit", hour12: false },
  wmd: { weekday: "long", month: "long", day: "numeric" },
  numeric: { year: "numeric", month: "numeric", day: "numeric" },
};

// NOTE: The options the range packs leave to the engine (the text is its own, not CLDR's pattern): a
// time zone name, an era, a day period, fractional seconds, an hour cycle with a style, a numbering
// system and a calendar other than the Gregorian.
const engineOptions: Record<string, Intl.DateTimeFormatOptions> = {
  "zone name": { hour: "numeric", minute: "numeric", timeZoneName: "short" },
  era: { era: "short", year: "numeric", month: "short" },
  "day period": { hour: "numeric", dayPeriod: "long" },
  fraction: { minute: "numeric", second: "numeric", fractionalSecondDigits: 2 },
  "style hour cycle": { timeStyle: "short", hourCycle: "h23" },
  numbering: { dateStyle: "medium", numberingSystem: "arab" },
  hebrew: { dateStyle: "medium", calendar: "hebrew" },
};

const intervalsOf =
  (group: Record<string, Intl.DateTimeFormatOptions>) =>
  (tag: string): Entry[] =>
    entries(
      ranges.flatMap(([name, start, end]) =>
        Object.entries(group).map(([label, options]): [string, () => unknown] => [
          `${name} ${label}`,
          () => yuga.interval(yuga.utc(start), yuga.utc(end)).locale(tag).formatRange(options),
        ])
      )
    );

const rules: [string, string][] = [
  ["daily", "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=DAILY"],
  ["weekly", "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=10"],
  [
    "monthly",
    "DTSTART;TZID=Europe/Paris:20250106T093000\nRRULE:FREQ=MONTHLY;INTERVAL=2;BYDAY=2TU;BYMONTH=3,5;UNTIL=20271231T000000Z",
  ],
  ["yearly", "DTSTART:20250106T210500Z\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"],
  ["hourly", "DTSTART:20250106T000000Z\nRRULE:FREQ=HOURLY;INTERVAL=21;BYHOUR=1,5"],
  ["last", "DTSTART:20250106T000000Z\nRRULE:FREQ=MONTHLY;BYDAY=-1FR,SA;INTERVAL=31"],
];

const recurrences = (tag: string): Entry[] =>
  entries(
    rules.flatMap(([name, rule]): [string, () => unknown][] => {
      const one = yuga.recurrence(rule).locale(tag);

      return [
        [`${name} zone`, () => one.humanize()],
        [`${name} no zone`, () => one.humanize({ zone: false })],
        [`${name} no start`, () => one.humanize({ zone: false, start: false })],
        [`${name} start`, () => one.humanize({ start: true })],
      ];
    })
  );

const grids: Record<Api, (tag: string) => Entry[]> = {
  format: formats,
  "relative-time": relatives,
  calendar: calendars,
  duration: durationTexts,
  "duration-format": durationFormats,
  interval: intervalsOf(packOptions),
  recurrence: recurrences,
};

/**
 * What an API writes for a locale (its packs loaded first, see `load`), the grid's entries.
 */
export const sample = (api: Api, tag: string): Entry[] => grids[api](tag);

/**
 * What `formatRange` writes for the options the range packs leave to the engine (a time zone name,
 * an era, a day period, fractional seconds, an hour cycle with a style, a numbering system, a
 * calendar other than the Gregorian), and what the engine's own `Intl` writes for the same dates:
 * those texts are the engine's, so the oracle is the engine and not CLDR's fixture.
 */
export const engineRanges = (tag: string): [label: string, text: string, native: string][] =>
  ranges.flatMap(([name, start, end]) =>
    Object.entries(engineOptions).map(([label, options]): [string, string, string] => [
      `${name} ${label}`,
      text(() => yuga.interval(yuga.utc(start), yuga.utc(end)).locale(tag).formatRange(options)),
      text(() =>
        new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC" }).formatRange(
          Date.parse(start),
          Date.parse(end)
        )
      ),
    ])
  );
