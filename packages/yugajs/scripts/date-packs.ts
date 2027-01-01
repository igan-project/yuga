// NOTE: Makes the date packs, `src/locale/date/*.ts`: for each locale the patterns CLDR writes a range
// with (the text of Node.js, its ICU) and the text that Firefox, Chromium and WebKit (macOS and
// Linux) write otherwise, so every engine prints CLDR's ranges (#444). A pack is what is needed to
// write the text of CLDR in an engine that writes another.
//
// It has two steps, the probes (slow, they ask the engines) and the generation (fast, from the
// answers kept in the cache, `.cache/date-packs` of the package, 26 MB for each engine, git
// ignores it):
//
//   pnpm date-packs:update              makes the packs from the cache (needs 10 GB of heap)
//   pnpm date-packs:update --out <dir>  writes the files to a directory (no formatting)
//
// NOTE: The generator is the only source of `src/locale/date` (the packs): a run
// from the cache (and the same Node.js, whose ICU writes the thin spaces of `t`) leaves `git diff` of them empty, a change in them is made here and the files
// are made again. The packs have every option set (`options.ts`) an engine writes another text for
// than Node.js does, thin and no-break spaces of the dash included.
//
// Every `.ts` file of `src/locale/date` is the generator's: the ones it makes are written, the others removed.
//
//   pnpm date-packs:probe node          asks Node.js (its ICU is CLDR: the reference)
//   pnpm date-packs:probe firefox       asks Firefox (Playwright's)
//   pnpm date-packs:probe chromium      asks Chromium (Playwright's)
//   pnpm date-packs:probe webkit-mac    asks WebKit, run on macOS (Playwright's)
//   pnpm date-packs:probe webkit-linux  asks WebKit of Linux, in the Playwright Docker image
//                                        (run it on a Mac with Docker, the image is the version of
//                                        `playwright`, see `scripts/date-packs/probe.ts`)
//   pnpm date-packs:probe all           all five
//
// Probe again when the engines or `playwright` change, when a locale is added (the tags are in
// `scripts/date-packs/locales.json`) or when the option sets or dates are (`options.ts`), then
// make the packs. The packs are the same for the same probes: a run without a change in them
// leaves `git diff` empty. The files are formatted (`oxfmt`) when written.
//
// The patterns use the characters of `src/shared/date-pattern.ts`, the generator checks every
// pattern with that file's own `patternText`: a change there that changes the text of a pattern
// shows as a pattern that fails the check or as a diff in the packs.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  dateEngines,
  checkPacks,
  dateRecords,
  answerDates,
  probeDates,
  type DateEngine,
} from "./date-packs/dates.ts";
import {
  generate,
  render,
  type Chain,
  type Patterns,
  type Records,
} from "./date-packs/generate.ts";
import { tags } from "./date-packs/options.ts";
import {
  cache,
  type Engine,
  engines,
  probe,
  read,
  type Probe,
  type RawProbe,
} from "./date-packs/probe.ts";

const [command = "update", ...rest] = process.argv.slice(2);
const own = new URL("../src/locale/date/", import.meta.url);

/**
 * The range patterns of the library, `src/shared/thin-space.ts` itself, and the chain a locale's
 * packs are looked up by (`src/shared/locale-chain.ts`): they are built (with `tsdown`, to the
 * cache) to be run, Node.js doesn't run the TypeScript of the file (its type assertions).
 */
const load = async (): Promise<{ patterns: Patterns; chainOf: Chain }> => {
  const out = new URL("range/", cache);
  // NOTE: Not at the top: a probe in the Docker container has no `tsdown` (its native part is the host's).
  const { build } = await import("tsdown");

  await build({
    entry: {
      range: fileURLToPath(new URL("../src/shared/thin-space.ts", import.meta.url)),
      pattern: fileURLToPath(new URL("../src/shared/date-pattern.ts", import.meta.url)),
      chain: fileURLToPath(new URL("../src/shared/locale-chain.ts", import.meta.url)),
    },
    outDir: fileURLToPath(out),
    format: "esm",
    platform: "node",
    dts: false,
    clean: true,
    config: false,
    logLevel: "silent",
  });

  const built = (name: string): Promise<object> =>
    import(
      new URL(
        readdirSync(out).find((file) => file.startsWith(`${name}.`))!,
        out
      ).href
    );

  return {
    patterns: { ...(await built("range")), ...(await built("pattern")) } as Patterns,
    chainOf: ((await built("chain")) as { chainOf: Chain }).chainOf,
  };
};

/**
 * A record of the packs as they are: the one the other command doesn't make stays.
 */
const current = async (part: "range" | "date"): Promise<Records> => {
  const out = new URL("current/", cache);
  const { build } = await import("tsdown");
  const names = readdirSync(own).filter((file) => file.endsWith(".ts"));

  await build({
    entry: Object.fromEntries(
      names.map((name) => [name.slice(0, -3), fileURLToPath(new URL(name, own))])
    ),
    outDir: fileURLToPath(out),
    format: "esm",
    platform: "node",
    dts: false,
    clean: true,
    config: false,
    logLevel: "silent",
  });

  const built = readdirSync(out);
  const records: Records = {};

  for (const name of names) {
    const tag = name.slice(0, -3);
    const file = built.find((one) => one === `${tag}.js` || one === `${tag}.mjs`)!;
    // oxlint-disable-next-line no-await-in-loop
    const pack = await import(new URL(file, out).href);

    records[tag] = pack.default[part] ?? {};
  }

  return records;
};

const save = (directory: URL, files: { [file: string]: string }, temporary: boolean): void => {
  mkdirSync(directory, { recursive: true });

  for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, directory), text);

  if (!temporary)
    execFileSync("pnpm", ["exec", "oxfmt", "packages/yugajs/src/locale/date"], {
      cwd: new URL("../../../", import.meta.url),
      stdio: "inherit",
    });

  // NOTE: Every file of `src/locale/date` is made here: a pack that is no longer needed (no engine writes another
  // text than CLDR's) is removed.
  const stale = !temporary
    ? readdirSync(directory).filter((file) => file.endsWith(".ts") && !(file in files))
    : [];

  for (const file of stale) rmSync(new URL(file, directory));

  console.log(`${Object.keys(files).length} packs in ${directory.pathname}`);
  if (stale.length) console.log(`Removed, no longer needed: ${stale.join(" ")}`);
};

if (command === "probe") {
  const asked = rest[0] === "all" ? engines : [rest[0]];

  for (const engine of asked) {
    if (!engines.includes(engine as Engine))
      throw new Error(`Probe one of ${engines.join(", ")} or all, not ${engine}.`);

    // oxlint-disable-next-line no-await-in-loop
    await probe(engine as Engine);
  }
} else if (command === "update") {
  const at = rest.indexOf("--out");
  const directory = at < 0 ? own : pathToFileURL(`${resolve(rest[at + 1]!)}/`);
  const { patterns, chainOf } = await load();
  const { files } = generate(
    {
      node: read<Probe>("node"),
      mac: read<Probe>("webkit-mac"),
      linux: read<Probe>("webkit-linux"),
      firefox: read<RawProbe>("firefox"),
      chromium: read<RawProbe>("chromium"),
    },
    patterns,
    chainOf,
    await current("date")
  );

  save(directory, files, at >= 0);
} else if (command === "dates-probe") {
  const asked = rest[0] === "all" ? dateEngines.slice(0, 4) : [rest[0] as DateEngine];

  if (rest[0] === "all") console.log("Not webkit-linux (Docker): dates-probe webkit-linux");

  for (const engine of asked) {
    if (!dateEngines.includes(engine))
      throw new Error(`Probe one of ${dateEngines.join(", ")} or all, not ${engine}.`);

    // oxlint-disable-next-line no-await-in-loop
    await probeDates(engine);
  }
} else if (command === "dates-ask") {
  await answerDates();
} else if (command === "dates-check") {
  const { chainOf } = await load();
  const records = await current("date");

  // NOTE: A tag without a file is served the pack of a locale before it in its chain.
  for (const tag of tags)
    records[tag] ??=
      records[
        chainOf(tag)
          .slice(1)
          .find((name) => name in records) ?? ""
      ] ?? {};
  await checkPacks(records);
} else if (command === "dates") {
  const { chainOf } = await load();
  const { records, dropped } = await dateRecords(chainOf);
  const ranges = await current("range");

  // NOTE: A tag without a file takes the ranges its locale was getting.
  const existing = { ...ranges };

  for (const tag of tags)
    ranges[tag] ??=
      existing[
        chainOf(tag)
          .slice(1)
          .find((name) => name in existing) ?? ""
      ] ?? {};
  save(own, render(ranges, records, chainOf), false);
  console.log("Left to the engine, by reason:", dropped);
} else
  throw new Error(
    `Run \`pnpm date-packs:update\` or \`pnpm date-packs:probe <engine>\`, not ${command}.`
  );
