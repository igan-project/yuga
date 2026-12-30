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
import { type yuga as Types, yuga as core } from "@/index.js";
import { chainOf } from "@/shared/locale-chain.js";
import { dateOptions } from "../../../scripts/date-packs/date-option-sets.js";
import { valid, read } from "../../shared/valid.js";

const base = valid(
  core.with(
    format,
    advancedFormat,
    localizedFormat,
    relativeTime,
    calendar,
    duration,
    durationFormat,
    interval,
    recurrence
  )
);

// NOTE: The factory with the packs of the loaded tags (packs belong to the factory, see `load`).
let yuga = base;

export const apis = [
  "format",
  "relative-time",
  "calendar",
  "duration",
  "duration-format",
  "to-locale-string",
  "interval",
  "engine-ranges",
  "recurrence",
  "date-patterns",
] as const;

export type Api = (typeof apis)[number];

export type Entry = readonly [label: string, text: string];

/**
 * Every tag yuga has a pack for, in any addon (the files of `src/locale/recurrence`,
 * `src/locale/duration` and `src/locale/date`), plus a few tags without one: those are written out
 * of `Intl` alone. Every API is held to CLDR's text for every one of them.
 */
export const locales: string[] = [
  ...new Set(
    [
      ...Object.keys(import.meta.glob("../../../src/locale/recurrence/*.ts")),
      ...Object.keys(import.meta.glob("../../../src/locale/duration/*.ts")),
      ...Object.keys(import.meta.glob("../../../src/locale/date/*.ts")),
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
        // NOTE: CLDR's variant tags (in `locales.json`, no pack of their own).
        "be-tarask",
        "ca-ES-valencia",
        "el-polyton",
        // NOTE: Regions of the languages whose word packs fix an engine's text, each has its own pack.
        "ca-AD",
        "nb-SJ",
        "ru-BY",
      ])
  ),
].toSorted();

const packFiles = import.meta.glob<{ default: Types.Pack }>(
  "../../../src/locale/{words,duration,date,recurrence}/*.ts"
);

/**
 * A date pack without its patterns of `toLocaleString` (`date`): every API but `date-patterns` is
 * compared as an engine writes a date, the ranges' patterns kept.
 */
const withOrWithout = (pack: Types.Pack, patterns: boolean): Types.Pack => {
  if (patterns || !("date" in pack)) return pack;

  const { date: _, ...rest } = pack as Types.DatePack;

  return rest;
};

/**
 * The packs of a tag, of every kind: the first of the tag's chain (`en-KE` is `en-001`, then `en`)
 * that has a file of the kind.
 */
const packsOf = (tag: string, patterns: boolean): Promise<Types.Pack[]> =>
  Promise.all(
    ["words", "duration", "date", "recurrence"].flatMap((kind) => {
      const load = chainOf(tag)
        .map((name) => packFiles[`../../../src/locale/${kind}/${name}.ts`])
        .find((found) => found !== undefined);

      return load ? [load().then((module) => withOrWithout(module.default, patterns))] : [];
    })
  );

const loadWith = async (patterns: boolean, tags: string[]): Promise<void> => {
  const [first = "en"] = tags;
  let loaded = base;

  for (const tag of tags) {
    // oxlint-disable-next-line no-await-in-loop -- each factory is made from the one before.
    loaded = loaded.locale(tag, await packsOf(tag, patterns));
  }

  yuga = loaded.locale(first);
};

/**
 * Gives the factory the grid samples the packs of the tags, so their texts are CLDR's in every
 * engine, without the date packs' `toLocaleString` patterns.
 */
export const load = (...tags: string[]): Promise<void> => loadWith(false, tags);

/**
 * The same with the date packs whole, for `date-patterns`.
 */
export const loadPatterns = (tag: string): Promise<void> => loadWith(true, [tag]);

type Sample = string | number | boolean | null;

// NOTE: A text that throws is a text too (the no-throw policy makes it a bug), kept in the grid
// so the comparison names it.
const text = (run: () => Sample): string => {
  try {
    return String(run());
  } catch (error) {
    return `THROWS ${String(error).slice(0, 80)}`;
  }
};

const entries = (grid: [label: string, run: () => Sample][]): Entry[] =>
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
      formatTokens.map((token): [string, () => Sample] => [
        `${name} ${token}`,
        () => yuga.utc(at).locale(tag).format(token),
      ])
    ),
    ...names.map((token): [string, () => Sample] => [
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
  const day = yuga.utc(instants.night).locale(tag);

  return entries(
    spans.flatMap(([count, unit]): [string, () => Sample][] => [
      [`from ${count} ${unit}`, () => day.from(read(day.add(count, unit)))],
      [`to ${count} ${unit}`, () => day.to(read(day.add(count, unit)))],
      [`from plain ${count} ${unit}`, () => day.from(read(day.add(count, unit)), true)],
      [`from ago ${count} ${unit}`, () => day.from(read(day.subtract(count, unit)))],
      // NOTE: Words for a single unit and counts, the engine's special words stay ("yesterday").
      [
        `from auto ${count} ${unit}`,
        () => day.from(read(day.add(count, unit)), { numeric: "auto" }),
      ],
      [
        `from ago auto ${count} ${unit}`,
        () => day.from(read(day.subtract(count, unit)), { numeric: "auto" }),
      ],
      [
        `from never ${count} ${unit}`,
        () => day.from(read(day.add(count, unit)), { numeric: "never" }),
      ],
    ])
  );
};

const calendars = (tag: string): Entry[] => {
  const day = yuga.utc(instants.noon).locale(tag);

  return entries(
    [-8, -1, 0, 1, 3, 9].flatMap((days): [string, () => Sample][] => [
      [`day ${days}`, () => read(day.add(days, "day")).calendar(day)],
      [
        `day ${days} at night`,
        () => read(day.add(days, "day")).set("hour", 23).set("minute", 5).calendar(day),
      ],
    ])
  );
};

const durations = ["PT90S", "PT2H", "P3D", "P2M", "P1Y", "PT5M", "P45D", "P1M2DT3H", "PT0S"];

const durationTexts = (tag: string): Entry[] =>
  entries(
    durations.flatMap((iso): [string, () => Sample][] => [
      [`${iso} humanize`, () => yuga.duration(iso).locale(tag).humanize()],
      [`${iso} humanize suffix`, () => yuga.duration(iso).locale(tag).humanize(true)],
      [`${iso} humanize auto`, () => yuga.duration(iso).locale(tag).humanize({ numeric: "auto" })],
      [
        `${iso} humanize never suffix`,
        () => yuga.duration(iso).locale(tag).humanize({ withSuffix: true, numeric: "never" }),
      ],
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
  { days: -2, hours: -3 },
];

const durationFormats = (tag: string): Entry[] =>
  entries(
    longSpans.flatMap((span): [string, () => Sample][] =>
      durationStyles.map((style) => [
        `${JSON.stringify(span)} ${style}`,
        () => yuga.duration(span).locale(tag).toLocaleString(undefined, { style }),
      ])
    )
  );

/**
 * The options of a date's `toLocaleString`.
 */
const dateStyles: [string, Intl.DateTimeFormatOptions | undefined][] = [
  ["default", undefined],
  ["full", { dateStyle: "full", timeStyle: "short" }],
  ["long", { dateStyle: "long", timeStyle: "medium" }],
  ["medium", { dateStyle: "medium", timeStyle: "short" }],
  ["short", { dateStyle: "short", timeStyle: "short" }],
];

const localeStrings = (tag: string): Entry[] =>
  entries([
    ...Object.entries(instants).flatMap(([name, instant]) =>
      dateStyles.map(([label, options]): [string, () => Sample] => [
        `date ${name} ${label}`,
        () => yuga.utc(instant).toLocaleString(tag, options ?? undefined),
      ])
    ),
    // NOTE: Before the Gregorian calendar (Node.js's `Temporal` writes the Julian day), and a day and
    // an hour alone (CLDR's thin space of Traditional Chinese).
    ["date old default", () => yuga.utc("1500-05-15T15:06:07Z").toLocaleString(tag)],
    [
      "date noon day-hour",
      () => yuga.utc(instants.noon).toLocaleString(tag, { day: "numeric", hour: "numeric" }),
    ],
    ...durationStyles.flatMap((style): [string, () => Sample][] => [
      [`duration ${style}`, () => yuga.duration(longSpans[1]).toLocaleString(tag, { style })],
      [`negative ${style}`, () => yuga.duration(longSpans.at(-1)).toLocaleString(tag, { style })],
    ]),
  ]);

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

// NOTE: The options with a key of their own in the date packs (the engine's words, in CLDR's order
// and with CLDR's spaces around the dash): a time zone name, an era, a day period, fractional seconds,
// an hour cycle with a style, a numbering system and a calendar other than the Gregorian.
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
        Object.entries(group).map(([label, options]): [string, () => Sample] => [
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
    rules.flatMap(([name, rule]): [string, () => Sample][] => {
      const one = yuga.recurrence(rule).locale(tag);

      return [
        [`${name} zone`, () => one.humanize()],
        [`${name} no zone`, () => one.humanize({ zone: false })],
        [`${name} no start`, () => one.humanize({ zone: false, start: false })],
        [`${name} start`, () => one.humanize({ start: true })],
      ];
    })
  );

// NOTE: Every set of options the date packs have patterns for, on a date of one-digit fields after
// midnight and one of two-digit fields at night.
const datePatterns = (tag: string): Entry[] =>
  entries(
    [instants.night, "2024-03-05T00:05:07Z"].flatMap((instant) =>
      dateOptions.map((options): [string, () => Sample] => [
        `${instant} ${JSON.stringify(options)}`,
        () => yuga.utc(instant).toLocaleString(tag, options ?? undefined),
      ])
    )
  );

const grids: Record<Api, (tag: string) => Entry[]> = {
  format: formats,
  "relative-time": relatives,
  calendar: calendars,
  duration: durationTexts,
  "duration-format": durationFormats,
  "to-locale-string": localeStrings,
  interval: intervalsOf(packOptions),
  "engine-ranges": intervalsOf(engineOptions),
  recurrence: recurrences,
  "date-patterns": datePatterns,
};

/**
 * What an API writes for a locale (its packs loaded first, see `load`), the grid's entries.
 */
export const sample = (api: Api, tag: string): Entry[] => grids[api](tag);
