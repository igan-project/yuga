// NOTE: Asks an engine what it writes: the text of every range (`formatRange`) for the locales,
// options and pairs of dates of `options.ts`, and the text of the fields a pattern is written
// with (the month and weekday names, the numbers, the day periods). The answer of an engine is
// kept in the cache (`../date-packs.ts`), what the generator reads.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright";
import {
  hourDates,
  monthDates,
  monthOptions,
  options,
  pairs,
  periodOptions,
  tagOf,
  tags,
} from "./options.ts";

/**
 * A part of a range: its type, its text and which of the dates it is from.
 */
type Part = [type: string, value: string, source: string];

/**
 * The text of every range, by `locale|options|pair`: the text and its parts.
 */
type Ranges = { [key: string]: [text: string, parts: Part[]] };

/**
 * What a locale writes its fields in: the numbering system, the calendar, the text of a field of a
 * pattern by its character (`3` the number of a month, `5` its short name, `W` a short weekday...,
 * for each month or weekday) and the day period of each hour of three days by the option sets.
 */
type Fields = {
  nu: string;
  cal: string;
  t: { [token: string]: string[] };
  P: { [option: string]: string[] };
};

/**
 * A hash of the ranges an engine writes for all twelve months, by `locale|options|place`.
 */
type Months = { [key: string]: number };

/**
 * An engine's answer: the ranges (as text alone for the engines whose parts aren't asked) and the
 * fields of every locale.
 */
export type Probe = { ranges: Ranges; months: Months; fields: { [locale: string]: Fields } };
export type RawProbe = { ranges: { [key: string]: string }; months: Months };

/**
 * The engines, by the name of their cache file: Node.js, WebKit on macOS and in Linux (a Docker
 * container), Firefox and Chromium. The WebKits and Node.js are asked for the parts of a range, the
 * others for its text.
 */
export const engines = ["node", "webkit-mac", "webkit-linux", "firefox", "chromium"] as const;
export type Engine = (typeof engines)[number];

/**
 * The questions of the probe, as plain data the page of a browser can be given.
 */
type Question = {
  tags: { [locale: string]: string };
  options: { [name: string]: Intl.DateTimeFormatOptions };
  pairs: { [name: string]: [string, string] };
  periodOptions: string[];
  monthOptions: string[];
  monthDates: [place: string, start: number, end: number][];
  hourDates: [place: string, start: number, end: number][];
  parts: boolean;
};

/**
 * Runs in the engine (it is sent to a browser's page as its source: nothing from outside in it).
 */
const ask = (question: Question): Probe | RawProbe => {
  const ranges: { [key: string]: Probe["ranges"][string] | RawProbe["ranges"][string] } = {};
  const hashes: Months = {};

  for (const [locale, tag] of Object.entries(question.tags))
    for (const [name, option] of Object.entries(question.options)) {
      let format: Intl.DateTimeFormat | undefined;
      let failure: string | undefined;

      try {
        format = new Intl.DateTimeFormat(tag, { ...option, timeZone: "UTC" });
      } catch (error) {
        failure = `THROWS ${String(error)}`;
      }

      // NOTE: V8 crashes (a fatal error) on the parts of Scottish Gaelic's short month with a year.
      if (question.parts && locale === "gd" && name === "ym3") continue;

      for (const [pair, [first, last]] of Object.entries(question.pairs)) {
        const key = `${locale}|${name}|${pair}`;

        try {
          if (!format) throw failure;

          if (question.parts) {
            const parts = format.formatRangeToParts(Date.parse(first), Date.parse(last));

            ranges[key] = [
              parts.map((part) => part.value).join(""),
              parts.map((part) => [part.type, part.value, part.source]),
            ];
          } else ranges[key] = format.formatRange(Date.parse(first), Date.parse(last));
        } catch (error) {
          ranges[key] = question.parts ? [String(error), []] : String(error);
        }
      }
    }

  // NOTE: Every month for the option sets with a date, every hour for the ones with a time (not the
  // `dayPeriod` one, whose words engines choose in their own way).
  const sweeps = [
    ...question.monthOptions.map((name) => [name, question.monthDates] as const),
    ...question.periodOptions
      .filter((name) => name !== "period")
      .map((name) => [name, question.hourDates] as const),
  ];

  for (const [locale, tag] of Object.entries(question.tags))
    for (const [name, dates] of sweeps) {
      const format = new Intl.DateTimeFormat(tag, {
        ...question.options[name],
        timeZone: "UTC",
      });

      for (const [place, start, end] of dates) {
        const key = `${locale}|${name}|${place}`;
        // NOTE: The dash between thin spaces is the pack's `t`, not a pattern: the same here. A
        // hash (FNV-1a) of the texts of a place, the texts themselves are too much to keep.
        const text = format.formatRange(start, end).replaceAll("\u2009\u2013\u2009", " \u2013 ");
        let hash = hashes[key] ?? 2_166_136_261;

        for (let at = 0; at < text.length; at++)
          hash = Math.imul(hash ^ text.charCodeAt(at), 16_777_619) >>> 0;

        hashes[key] = hash;
      }
    }

  if (!question.parts) return { ranges, months: hashes } as RawProbe;

  const fields: { [locale: string]: Fields } = {};
  const months = Array.from({ length: 12 }, (_, month) => Date.UTC(2024, month, 15, 12));
  const days = Array.from({ length: 7 }, (_, day) => Date.UTC(2024, 4, 12 + day, 12));

  for (const locale of Object.keys(question.tags)) {
    // NOTE: The locale as it is, no numbering system asked: what a format of it uses in the engine
    // (WebKit writes the digits of Bengali in Latin) is what the pack's `n` and the names of the digits
    // are for.
    const resolved = new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).resolvedOptions();
    const system = resolved.numberingSystem;
    const calendar = resolved.calendar;
    const number = (digits: number) =>
      new Intl.NumberFormat(resolved.locale, {
        numberingSystem: system,
        minimumIntegerDigits: digits,
        useGrouping: false,
      });
    const numeric = new Intl.DateTimeFormat("en", { timeZone: "UTC", calendar, month: "numeric" });
    const month = (date: number) =>
      +numeric.formatToParts(date).find((part) => part.type === "month")!.value;
    const names = (option: Intl.DateTimeFormatOptions, type: string, dates: number[]): string[] => {
      const format = new Intl.DateTimeFormat(resolved.locale, {
        ...option,
        timeZone: "UTC",
        calendar,
        numberingSystem: system,
      });

      return dates.map(
        (date) => format.formatToParts(date).find((part) => part.type === type)?.value ?? ""
      );
    };
    const periods: { [option: string]: string[] } = {};

    for (const name of question.periodOptions) {
      let format: Intl.DateTimeFormat;

      try {
        format = new Intl.DateTimeFormat(locale, { ...question.options[name], timeZone: "UTC" });
      } catch {
        periods[name] = [];
        continue;
      }

      const own: string[] = [];

      for (let day = 0; day < 3; day++)
        for (let hour = 0; hour < 24; hour++)
          own.push(
            format
              .formatToParts(Date.UTC(2024, 4, 15 + day, hour, 0, 0))
              .find((part) => part.type === "dayPeriod")?.value ?? ""
          );

      periods[name] = own;
    }

    fields[locale] = {
      nu: system,
      cal: calendar,
      t: {
        "3": months.map((date) => number(1).format(month(date))),
        "4": months.map((date) => number(2).format(month(date))),
        "5": names({ day: "numeric", month: "short" }, "month", months),
        "6": names({ day: "numeric", month: "long" }, "month", months),
        "7": names({ year: "numeric", month: "long" }, "month", months),
        "9": names({ month: "short" }, "month", months),
        "0": names({ month: "long" }, "month", months),
        W: names({ day: "numeric", weekday: "short" }, "weekday", days),
        X: names({ day: "numeric", weekday: "long" }, "weekday", days),
      },
      P: periods,
    };
  }

  return { ranges, months: hashes, fields } as Probe;
};

/**
 * The directory of the cache, `.cache/date-packs` of the package (git ignores `.cache`): a probe is
 * 26 MB, it is not committed.
 */
export const cache: URL = new URL("../../.cache/date-packs/", import.meta.url);

/**
 * The cache file of an engine.
 */
const fileOf = (engine: Engine): URL => new URL(`${engine}.json`, cache);

/**
 * What an engine answered last, from the cache.
 */
export const read = <Answer extends Probe | RawProbe>(engine: Engine): Answer => {
  try {
    return shared(JSON.parse(readFileSync(fileOf(engine), "utf8")) as Answer);
  } catch {
    throw new Error(
      `No probe of ${engine} in ${cache.pathname}: run \`pnpm date-packs:probe ${engine}\` first.`
    );
  }
};

/**
 * The texts, parts and answers read so far: most engines write most ranges the same, and a part (a
 * literal, a number) comes back in many of them.
 */
const texts = new Map<string, string>();
const sharedParts = new Map<string, Part>();
const sharedRanges = new Map<string, Ranges[string]>();

const one = (text: string): string => {
  const own = texts.get(text);

  if (own !== undefined) return own;
  texts.set(text, text);
  return text;
};

/**
 * An answer with one object for each part and each range that are the same, for the heap.
 */
const shared = <Answer extends Probe | RawProbe>(answer: Answer): Answer => {
  const ranges = answer.ranges as { [key: string]: string | Ranges[string] };

  for (const key in ranges) {
    const value = ranges[key]!;

    if (typeof value === "string") {
      ranges[key] = one(value);
      continue;
    }

    const id = JSON.stringify(value);
    let own = sharedRanges.get(id);

    if (!own) {
      own = [
        one(value[0]),
        value[1].map((part) => {
          const name = part.join("\u0000");
          let kept = sharedParts.get(name);

          if (!kept) sharedParts.set(name, (kept = part));
          return kept;
        }),
      ];
      sharedRanges.set(id, own);
    }

    ranges[key] = own;
  }

  return answer;
};

/**
 * Asks an engine and keeps the answer in the cache. `webkit-linux` runs this script in the
 * Playwright container (Docker), with the repository mounted: the WebKit of Linux isn't the macOS
 * one, and `webkit-mac` is the WebKit of the machine it runs on (macOS).
 */
export const probe = async (engine: Engine): Promise<void> => {
  mkdirSync(cache, { recursive: true });

  if (engine === "webkit-mac" && process.platform !== "darwin")
    throw new Error("`webkit-mac` is the WebKit of a Mac: run it on macOS.");

  if (engine === "webkit-linux" && process.platform !== "linux") {
    // NOTE: The repository's root is mounted (`pnpm install` is done on the host: Playwright's
    // JavaScript is the same, the container has its own browsers). The version of the image is the
    // one of `playwright` in `package.json`.
    const root = new URL("../../../../", import.meta.url).pathname;
    const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"))
      .devDependencies.playwright;

    execFileSync(
      "docker",
      [
        "run",
        "--rm",
        // NOTE: The answer (every range and its parts) is more than Node.js's default heap.
        "-e",
        "NODE_OPTIONS=--max-old-space-size=6000",
        "-v",
        `${root}:/work`,
        "-w",
        "/work/packages/yugajs",
        `mcr.microsoft.com/playwright:v${version}-noble`,
        "node",
        "scripts/date-packs.ts",
        "probe",
        "webkit-linux",
      ],
      { stdio: "inherit" }
    );

    return;
  }

  const question: Question = {
    tags: Object.fromEntries(tags.map((tag) => [tag, tagOf(tag)])),
    options,
    pairs,
    periodOptions,
    monthOptions,
    monthDates,
    hourDates,
    parts: engine === "node" || engine.startsWith("webkit"),
  };
  let answer: Probe | RawProbe;

  if (engine === "node") answer = ask(question);
  else {
    const browser = await { chromium, firefox, webkit }[
      engine.replace(/-.*/, "") as "webkit"
    ].launch();

    // NOTE: A hundred locales a page: the answer for all of them is more than the memory of a
    // browser in a Docker machine.
    const parts: (Probe | RawProbe)[] = [];
    const entries = Object.entries(question.tags);

    try {
      for (let at = 0; at < entries.length; at += 100) {
        // oxlint-disable-next-line no-await-in-loop
        const page = await browser.newPage();
        const some = { ...question, tags: Object.fromEntries(entries.slice(at, at + 100)) };

        // oxlint-disable-next-line no-await-in-loop
        parts.push(await page.evaluate(ask, some));
        // oxlint-disable-next-line no-await-in-loop
        await page.close();
      }
    } finally {
      await browser.close();
    }

    answer = Object.fromEntries(
      Object.keys(parts[0]!).map((field) => [
        field,
        Object.assign({}, ...parts.map((part) => part[field as keyof typeof part])),
      ])
    ) as Probe | RawProbe;
  }

  writeFileSync(fileOf(engine), JSON.stringify(answer));
  console.log(`${engine}: ${Object.keys(answer.ranges).length} ranges`);
};
