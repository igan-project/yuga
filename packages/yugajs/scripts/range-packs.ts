// NOTE: Makes the range packs, `src/range/*.ts`: for each locale the patterns CLDR writes a range
// with (the text of Node.js, its ICU) and the text that Firefox, Chromium and WebKit (macOS and
// Linux) write otherwise, so every engine prints CLDR's ranges (#444). A pack is what is needed to
// write the text of CLDR in an engine that writes another.
//
// It has two steps, the probes (slow, they ask the engines) and the generation (fast, from the
// answers kept in the cache, `.cache/range-packs` of the package, 26 MB for each engine, git
// ignores it):
//
//   pnpm range-packs:update              makes the packs from the cache
//   pnpm range-packs:update --all        the same with the option sets `DROPPED_FAMILIES` leaves out
//   pnpm range-packs:update --out <dir>  writes the files to a directory (no formatting)
//
// NOTE: Not yet byte for byte with the packs in `src/range` at the time of writing: those came from
// earlier runs of this pipeline (they still have the four families in `DROPPED_FAMILIES`, in a
// longer form, and no `bo` pack), a run now writes the leaner set (114 files) that the probes give,
// which changes the thin spaces of ranges in about 50 locales. Check the engine comparison
// (`pnpm test:engines`) and the size budgets before committing a regeneration.
//
// Every `.ts` file of `src/range` is the generator's: the ones it makes are written, the others removed.
//
//   pnpm range-packs:probe node          asks Node.js (its ICU is CLDR: the reference)
//   pnpm range-packs:probe firefox       asks Firefox (Playwright's)
//   pnpm range-packs:probe chromium      asks Chromium (Playwright's)
//   pnpm range-packs:probe webkit-mac    asks WebKit, run on macOS (Playwright's)
//   pnpm range-packs:probe webkit-linux  asks WebKit of Linux, in the Playwright Docker image
//                                        (run it on a Mac with Docker, the image is the version of
//                                        `playwright`, see `scripts/range-packs/probe.ts`)
//   pnpm range-packs:probe all           all five
//
// Probe again when the engines or `playwright` change, when a locale is added (the tags are in
// `scripts/range-packs/locales.json`) or when the option sets or dates are (`options.ts`), then
// make the packs. The packs are the same for the same probes: a run without a change in them
// leaves `git diff` empty. The files are formatted (`oxfmt`) when written.
//
// The patterns use the characters of `src/addons/interval/range.ts`, the generator checks every
// pattern with that file's own `patternText`: a change there that changes the text of a pattern
// shows as a pattern that fails the check or as a diff in the packs.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generate, type Patterns } from "./range-packs/generate.ts";
import { DROPPED_FAMILIES } from "./range-packs/options.ts";
import {
  cache,
  type Engine,
  engines,
  probe,
  read,
  type Probe,
  type RawProbe,
} from "./range-packs/probe.ts";

const [command = "update", ...rest] = process.argv.slice(2);
const own = new URL("../src/range/", import.meta.url);

/**
 * The range patterns of the library, `src/addons/interval/range.ts` itself: it is built (with
 * `tsdown`, to the cache) to be run, Node.js doesn't run the TypeScript of the file (its type
 * assertions).
 */
const load = async (): Promise<Patterns> => {
  const out = new URL("range/", cache);
  // NOTE: Not at the top: a probe in the Docker container has no `tsdown` (its native part is the host's).
  const { build } = await import("tsdown");

  await build({
    entry: { range: fileURLToPath(new URL("../src/addons/interval/range.ts", import.meta.url)) },
    outDir: fileURLToPath(out),
    format: "esm",
    platform: "node",
    dts: false,
    clean: true,
    config: false,
    logLevel: "silent",
  });

  return import(
    new URL(
      readdirSync(out).find((file) => file.startsWith("range."))!,
      out
    ).href
  );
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
  const files = generate(
    {
      node: read<Probe>("node"),
      mac: read<Probe>("webkit-mac"),
      linux: read<Probe>("webkit-linux"),
      firefox: read<RawProbe>("firefox"),
      chromium: read<RawProbe>("chromium"),
    },
    await load(),
    rest.includes("--all") ? [] : DROPPED_FAMILIES
  );

  mkdirSync(directory, { recursive: true });

  for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, directory), text);

  if (at < 0)
    execFileSync("pnpm", ["exec", "oxfmt", "packages/yugajs/src/range"], {
      cwd: new URL("../../../", import.meta.url),
      stdio: "inherit",
    });

  // NOTE: Every file of `src/range` is made here: a pack that is no longer needed (every style it
  // had is dropped) is removed.
  const stale =
    at < 0 ? readdirSync(directory).filter((file) => file.endsWith(".ts") && !(file in files)) : [];

  for (const file of stale) rmSync(new URL(file, directory));

  console.log(`${Object.keys(files).length} packs in ${directory.pathname}`);
  if (stale.length) console.log(`Removed, no longer needed: ${stale.join(" ")}`);
} else
  throw new Error(
    `Run \`pnpm range-packs:update\` or \`pnpm range-packs:probe <engine>\`, not ${command}.`
  );
