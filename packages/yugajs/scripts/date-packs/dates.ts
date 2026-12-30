// NOTE: The date patterns of the date packs (their `date` record): `toLocaleString`'s option sets.
// `node scripts/date-packs.ts dates-probe node` writes Node.js's patterns (the reference), then
// `dates-probe <browser>` asks a browser to write them, each to its own file in the cache: an engine
// is added without asking the others again. `dates` makes the records of every probe there is.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import type * as Engine from "./date-engine.ts";
import { tags as allTags, tagOf } from "./options.ts";

const cache = new URL("../../.cache/date-packs/", import.meta.url);
const built = new URL("dates/", cache);
const file = (name: string) => new URL(`dates-${name}.json`, cache);

export const dateEngines = ["node", "chromium", "firefox", "webkit-mac", "webkit-linux"] as const;
export type DateEngine = (typeof dateEngines)[number];

const time = { hour: "numeric", minute: "2-digit" } as const;
const full = { year: "numeric", day: "numeric" } as const;
const dateOptions: Engine.Options[] = [
  null,
  { dateStyle: "full" },
  { dateStyle: "long" },
  { dateStyle: "medium" },
  { dateStyle: "short" },
  { timeStyle: "full" },
  { timeStyle: "long" },
  { timeStyle: "medium" },
  { timeStyle: "short" },
  { dateStyle: "full", timeStyle: "short" },
  { dateStyle: "long", timeStyle: "short" },
  { dateStyle: "medium", timeStyle: "short" },
  { dateStyle: "medium", timeStyle: "medium" },
  { dateStyle: "short", timeStyle: "short" },
  { ...full, month: "numeric" },
  { year: "numeric", month: "2-digit", day: "2-digit" },
  { ...full, month: "short" },
  { ...full, month: "long" },
  { ...full, month: "long", weekday: "long" },
  { ...full, month: "short", weekday: "short" },
  { weekday: "short", month: "short", day: "numeric" },
  { weekday: "long", month: "long", day: "numeric" },
  { month: "long", day: "numeric" },
  { month: "short", day: "numeric" },
  { month: "numeric", day: "numeric" },
  { year: "numeric", month: "long" },
  { year: "numeric", month: "short" },
  { year: "numeric", month: "numeric" },
  time,
  { hour: "2-digit", minute: "2-digit" },
  { ...time, second: "2-digit" },
  { ...full, month: "short", ...time },
  { month: "short", day: "numeric", ...time },
];

const utc = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0) => {
  const date = new Date(Date.UTC(2000, month - 1, day, hour, minute, second));

  date.setUTCFullYear(year);
  return date.getTime();
};

/**
 * The dates the patterns are made and checked with: every month and weekday, the first of a month,
 * one and two digits of a day, an hour, a minute, midnight, noon, years below 1000.
 */
const dates: number[] = [
  utc(2027, 1, 2, 3, 4, 5),
  utc(2026, 11, 23, 15, 45, 56),
  ...Array.from({ length: 12 }, (_, month) => utc(2026, month + 1, 1, month * 2, month * 5, 7)),
  ...Array.from({ length: 7 }, (_, day) => utc(2026, 3, 9 + day, 9 + day * 2, 30, 30)),
  utc(2026, 7, 9, 0, 0, 0),
  utc(2026, 7, 10, 12, 0, 0),
  utc(2026, 8, 31, 23, 59, 59),
  utc(999, 4, 5, 6, 7, 8),
  utc(45, 10, 11, 12, 13, 14),
];

/**
 * Dates none of the patterns were made with, for the check of the packs.
 */
const checkDates: number[] = [
  ...Array.from({ length: 12 }, (_, month) => utc(2031, month + 1, 1, 0, 0, 0)),
  ...Array.from({ length: 12 }, (_, month) => utc(2029, month + 1, 17, 12, 0, 0)),
  ...Array.from({ length: 24 }, (_, hour) => utc(2025, 2, 3 + hour, hour, 3, 9)),
  utc(1, 1, 1, 1, 1, 1),
  utc(100, 12, 31, 23, 59, 59),
  utc(876, 6, 7, 8, 9, 10),
  utc(2100, 9, 9, 9, 9, 9),
];

/**
 * `date-engine.ts` and the library's files it takes, as one module for Node.js and one script for a
 * page.
 */
const build = async (): Promise<typeof Engine> => {
  // NOTE: The Docker container has no `tsdown`: the script its host built is there.
  if (process.platform !== "linux" || !existsSync(new URL("engine.iife.js", built))) {
    const { build: bundle } = await import("tsdown");
    const shared = {
      entry: { engine: fileURLToPath(new URL("./date-engine.ts", import.meta.url)) },
      outDir: fileURLToPath(built),
      platform: "browser" as const,
      dts: false,
      config: false as const,
      logLevel: "silent" as const,
    };

    await bundle({ ...shared, format: "iife", globalName: "yugaDates", clean: true });
    await bundle({ ...shared, format: "esm", clean: false });
  }

  const name = readdirSync(built).find((one) => /^engine\.m?js$/.test(one))!;

  return import(new URL(name, built).href) as Promise<typeof Engine>;
};

type Truths = { [tag: string]: (Engine.Truth & { key: string; option: number })[] };
type Answers = { [tag: string]: { [key: string]: Engine.Answer } };

const readJson = <Value>(name: string): Value => JSON.parse(readFileSync(file(name), "utf8"));

// NOTE: Node.js 26.13 aborts in `formatToParts` of Scottish Gaelic.
const usable = (tag: string) => !/^gd(-|$)/.test(tag);

/**
 * Runs `work` for each tag, in Node.js or in a browser's page.
 */
const inEngine = async <Work, Result>(
  engine: DateEngine,
  list: readonly (readonly [string, Work])[],
  work: (args: Work) => Result
): Promise<(Result | null)[]> => {
  const module = await build();

  if (engine === "node") {
    (globalThis as { yugaDates?: typeof Engine }).yugaDates = module;
    return list.map(([, args]) => work(args));
  }

  const playwright = await import("playwright");
  const browser = await playwright[engine.replace(/-.*/, "") as "webkit"].launch();

  try {
    const page = await browser.newPage();

    await page.addScriptTag({
      content: readFileSync(
        new URL(
          readdirSync(built).find((one) => one.endsWith("engine.iife.js"))!,
          built
        ),
        "utf8"
      ),
    });

    const results: (Result | null)[] = [];

    for (const [, args] of list)
      // oxlint-disable-next-line no-await-in-loop
      results.push(await page.evaluate(work as (args: object) => Result, args as object));
    return results;
  } finally {
    await browser.close();
  }
};

/**
 * A command of `scripts/date-packs.ts` in the Playwright container, with the repository mounted.
 */
const inLinux = (...command: string[]): void => {
  const root = new URL("../../../../", import.meta.url).pathname;
  const version = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"))
    .devDependencies.playwright;

  execFileSync(
    "docker",
    [
      "run",
      "--rm",
      "--name=yuga-date-packs-linux",
      "--memory=6g",
      "--cpus=6",
      "-v",
      `${root}:/work`,
      "-w",
      "/work/packages/yugajs",
      `mcr.microsoft.com/playwright:v${version}-noble`,
      "node",
      "scripts/date-packs.ts",
      ...command,
    ],
    { stdio: "inherit" }
  );
};

/**
 * What `engine` writes for every tag, with `records` (a pack's) or with Node.js's patterns alone.
 */
const ask = async (
  engine: DateEngine,
  checked: number[],
  truths: Truths,
  records: { [tag: string]: { [key: string]: string } } = {}
): Promise<Answers> => {
  // NOTE: On another system `webkit` is that system's: Linux's is asked in the container.
  if (engine === "webkit-linux" && process.platform !== "linux") {
    await build();
    writeFileSync(file("asked"), JSON.stringify({ checked, truths, records }));
    inLinux("dates-ask");

    return readJson("answered");
  }

  const list = Object.entries(truths).map(
    ([tag, sets]) =>
      [
        tag,
        {
          locale: tagOf(tag),
          sets: sets.map((set) => [set.key, dateOptions[set.option], set]),
          dates: checked,
          patterns: records[tag] ?? {},
        },
      ] as const
  );
  const results = await inEngine(engine, list, (args): Answers[string] | null => {
    const { yugaDates } = globalThis as object as { yugaDates: typeof Engine };
    const {
      locale,
      sets,
      dates: all,
      patterns,
    } = args as {
      locale: string;
      sets: [string, Engine.Options, Engine.Truth][];
      dates: number[];
      patterns: { [key: string]: string };
    };

    // NOTE: A locale the engine has no data of is another locale's text, not a difference of data.
    if (!Intl.DateTimeFormat.supportedLocalesOf(locale).length) return null;

    return Object.fromEntries(
      sets.map(([key, options, truth]) => [
        key,
        yugaDates.check(locale, options, all, truth, patterns[key] ? { ...patterns } : {}),
      ])
    );
  });

  return Object.fromEntries(list.flatMap(([tag], at) => (results[at] ? [[tag, results[at]]] : [])));
};

/**
 * Node.js's patterns and texts for `checked`.
 */
const truthsOf = async (checked: number[], extra: string[] = []): Promise<Truths> => {
  const list = [...allTags.filter(usable), ...extra].map((tag) => [tag, tag] as const);
  const module = await build();

  return Object.fromEntries(
    list.map(([tag]) => {
      const seen = new Set<string>();

      return [
        tag,
        dateOptions.flatMap((options, option) => {
          const truth = module.derive(tagOf(tag), options, checked);

          if (seen.has(truth.key)) return [];
          seen.add(truth.key);
          return [{ ...truth, option }];
        }),
      ];
    })
  );
};

/**
 * The container's side of `ask`: the question its host wrote, answered by Linux's WebKit.
 */
export const answerDates = async (): Promise<void> => {
  const { checked, truths, records } = readJson<{
    checked: number[];
    truths: Truths;
    records: Parameters<typeof ask>[3];
  }>("asked");

  writeFileSync(
    file("answered"),
    JSON.stringify(await ask("webkit-linux", checked, truths, records))
  );
};

export const probeDates = async (engine: DateEngine): Promise<void> => {
  mkdirSync(cache, { recursive: true });

  if (engine === "webkit-linux" && process.platform !== "linux") {
    await build();

    inLinux("dates-probe", "webkit-linux");
    return;
  }

  if (engine === "node") writeFileSync(file(engine), JSON.stringify(await truthsOf(dates)));
  else writeFileSync(file(engine), JSON.stringify(await ask(engine, dates, readJson("node"))));
  console.log(`Wrote ${pathToFileURL(file(engine).pathname).pathname}`);
};

/**
 * The names of a token a pack needs: every engine's text beside Node.js's. `undefined` when one
 * text is two of Node.js's, a map can't tell them apart.
 */
const mapOf = (pairs: [string, string][]): string | undefined => {
  const map = new Map<string, string>();

  for (const [own, expected] of pairs) {
    if (map.has(own) && map.get(own) !== expected) return undefined;
    if (/[>|]/.test(own + expected)) return undefined;
    map.set(own, expected);
  }

  return [...map]
    .filter(([own, expected]) => own !== expected)
    .map(([own, expected]) => `${own}>${expected}`)
    .toSorted()
    .join("|");
};

/**
 * The `date` record of every tag: a pattern where an engine's text differs and the pattern, with
 * the pack's names, writes Node.js's in every engine asked.
 */
export const dateRecords = async (
  chainOf: (tag: string) => string[]
): Promise<{
  records: { [tag: string]: { [key: string]: string } };
  dropped: { [reason: string]: number };
}> => {
  const truths = readJson<Truths>("node");
  const engines = dateEngines.slice(1).filter((engine) => existsSync(file(engine)));
  const answers = engines.map((engine) => readJson<Answers>(engine));
  // NOTE: A pack can't tell the engines apart: where Linux's WebKit writes a name another engine
  // writes for something else, it is the other engine's, the Linux one's text stays its own.
  const linux = engines.indexOf("webkit-linux");
  // NOTE: The entries the other engines need, a Linux failure doesn't take them out.
  const needed: { [tag: string]: Set<string> } = {};
  const records: { [tag: string]: { [key: string]: string } } = {};
  const dropped: { [reason: string]: number } = {};
  const drop = (reason: string) => (dropped[reason] = (dropped[reason] ?? 0) + 1);

  for (const [tag, sets] of Object.entries(truths)) {
    const record: { [key: string]: string } = {};
    const wanted: { key: string; pattern: string; maps: { [token: string]: string } }[] = [];
    const all: { [token: string]: [string, string][] } = {};
    const rest: { [token: string]: [string, string][] } = {};

    for (const { key, pattern } of sets) {
      const own = answers.flatMap((answer, at) =>
        answer[tag] ? [{ ...answer[tag][key]!, linux: at === linux }] : []
      );

      if (!own.some((answer) => answer.differs)) continue;

      if (own.some((answer) => answer.differs && !answer.linux))
        (needed[tag] ??= new Set()).add(key);

      if (!pattern) {
        drop(sets.find((set) => set.key === key)!.reason!);
        continue;
      }

      const pairs: { [token: string]: [string, string][] } = {};
      const added: { [token: string]: [string, string][] } = {};

      for (const answer of own)
        for (const [token, list] of Object.entries(answer.seen))
          ((answer.linux ? added : pairs)[token] ??= []).push(...list);

      const maps: { [token: string]: string } = {};
      let ambiguous = false;

      for (const token of new Set([...Object.keys(pairs), ...Object.keys(added)])) {
        const list = pairs[token] ?? [];
        const map = mapOf([...list, ...(added[token] ?? [])]) ?? mapOf(list);

        if (map === undefined) ambiguous = true;
        else maps[token] = map;
      }

      if (ambiguous) {
        drop("one name of an engine is two of Node.js's");
        continue;
      }

      wanted.push({ key, pattern, maps });
      for (const [token, list] of Object.entries(pairs)) (all[token] ??= []).push(...list);
      for (const [token, list] of Object.entries(added)) (rest[token] ??= []).push(...list);
    }

    for (const { key, pattern, maps } of wanted) {
      record[key] = pattern;

      for (const [token, map] of Object.entries(maps)) {
        // NOTE: One map for the token where every key agrees, else the key's own.
        const list = all[token] ?? [];
        const shared = mapOf([...list, ...(rest[token] ?? [])]) ?? mapOf(list);

        if (shared === undefined) {
          if (map) record[`${token}${key}`] = map;
          continue;
        }

        if (shared) record[token] = shared;
        // NOTE: A key with a name the shared map left out (Linux's) has its own.
        if (map && !map.split("|").every((pair) => shared.split("|").includes(pair)))
          record[`${token}${key}`] = map;
      }
    }

    if (wanted.length) records[tag] = record;
  }

  // NOTE: A locale with no record of its own takes the one of a locale before it in its chain
  // where Node.js writes the same patterns for both.
  for (const [tag, sets] of Object.entries(truths)) {
    const from = chainOf(tag)
      .slice(1)
      .find((name) => records[name]);

    if (
      !records[tag] &&
      from &&
      sets.every(({ key, pattern }) => !records[from]![key] || records[from]![key] === pattern)
    )
      records[tag] = { ...records[from] };
  }

  // NOTE: The last word is the engines': a pattern that doesn't write Node.js's text in one of them,
  // with the pack's names, is left out.
  const failed: { [tag: string]: Map<string, string> } = {};

  for (const engine of engines) {
    const own = Object.fromEntries(Object.entries(truths).filter(([tag]) => records[tag]));
    // oxlint-disable-next-line no-await-in-loop
    const answer = await ask(engine, dates, own, records);

    for (const [tag, keys] of Object.entries(answer))
      for (const [key, { wrong, reason }] of Object.entries(keys))
        if (wrong && records[tag]![key] && !(engine === "webkit-linux" && needed[tag]?.has(key)))
          (failed[tag] ??= new Map()).set(key, `${reason} (${engine})`);
  }

  for (const [tag, keys] of Object.entries(failed)) {
    for (const [key, reason] of keys) {
      drop(reason);
      delete records[tag]![key];
      for (const own of Object.keys(records[tag]!))
        if (own.slice(1) === key) delete records[tag]![own];
    }

    if (Object.keys(records[tag]!).every((key) => key.length === 1)) delete records[tag];
  }

  return { records, dropped };
};

/**
 * Numbering systems a tag can ask for, checked with its language's patterns.
 */
const numbered = ["en", "de", "fr", "ar", "fa", "hi", "ja", "ru"].map((tag) => `${tag}-u-nu-arab`);

/**
 * What still differs from Node.js in each browser with the packs' records, on dates none of them
 * were made with.
 */
export const checkPacks = async (records: {
  [tag: string]: { [key: string]: string };
}): Promise<void> => {
  const truths = await truthsOf(checkDates, numbered);
  const all = { ...records };

  for (const tag of numbered) all[tag] = records[tag.split("-u-")[0]!] ?? {};
  for (const [tag, sets] of Object.entries(truths))
    for (const set of sets) {
      const pattern = all[tag]?.[set.key];

      if (pattern) set.pattern = pattern;
      else delete set.pattern;
      set.names = {};
    }

  for (const engine of dateEngines.slice(1).filter((one) => existsSync(file(one)))) {
    // oxlint-disable-next-line no-await-in-loop
    const answers = await ask(engine, checkDates, truths, all);
    const counts: { [reason: string]: number } = {};
    const add = (reason: string) => (counts[reason] = (counts[reason] ?? 0) + 1);
    const wrongTags: string[] = [];

    for (const [tag, sets] of Object.entries(truths))
      for (const { key } of sets) {
        const answer = answers[tag]?.[key];

        if (!answer) add("not asked: the browser has no data of the locale");
        else if (all[tag]?.[key]) {
          add(answer.differs ? "entry, the engine differed" : "entry, the engine already right");
          if (answer.wrong) {
            add(`entry still differs: ${answer.reason}`);
            wrongTags.push(`${tag} ${key} ${answer.wrong}`);
          }
        } else if (answer.differs) add("differs, no entry");
        else add("same without an entry");
      }

    console.log(engine, counts, wrongTags.slice(0, 6));
  }
};
