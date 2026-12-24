// NOTE: Makes the range packs, `src/locale/range/*.ts`: for each locale the patterns CLDR writes a range
// with (the text of Node.js, its ICU) and the text that Firefox, Chromium and WebKit (macOS and
// Linux) write otherwise, so every engine prints CLDR's ranges (#444). A pack is what is needed to
// write the text of CLDR in an engine that writes another.
//
// It has two steps, the probes (slow, they ask the engines) and the generation (fast, from the
// answers kept in the cache, `.cache/range-packs` of the package, 26 MB for each engine, git
// ignores it):
//
//   pnpm range-packs:update              makes the packs from the cache
//   pnpm range-packs:update --out <dir>  writes the files to a directory (no formatting)
//
// NOTE: The generator is the only source of `src/locale/range` (the packs), `src/addons/interval/packs.ts` (their
// loaders): a run
// from the cache (and the same Node.js, whose ICU writes the thin spaces of `t`) leaves `git diff` of them empty, a change in them is made here and the files
// are made again. The packs have every option set (`options.ts`) an engine writes another text for
// than Node.js does, thin and no-break spaces of the dash included.
//
// Every `.ts` file of `src/locale/range` is the generator's: the ones it makes are written, the others removed.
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
import { generate, type Chain, type Patterns } from "./range-packs/generate.ts";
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
const own = new URL("../src/locale/range/", import.meta.url);

/**
 * The range patterns of the library, `src/addons/interval/range.ts` itself, and the chain a
 * locale's packs are looked up by (`src/shared/locale-chain.ts`): they are built (with `tsdown`, to
 * the cache) to be run, Node.js doesn't run the TypeScript of the file (its type assertions).
 */
const load = async (): Promise<{ patterns: Patterns; chainOf: Chain }> => {
  const out = new URL("range/", cache);
  // NOTE: Not at the top: a probe in the Docker container has no `tsdown` (its native part is the host's).
  const { build } = await import("tsdown");

  await build({
    entry: {
      range: fileURLToPath(new URL("../src/addons/interval/range.ts", import.meta.url)),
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
    patterns: (await built("range")) as Patterns,
    chainOf: ((await built("chain")) as { chainOf: Chain }).chainOf,
  };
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
  const { files, loaders, classes } = generate(
    {
      node: read<Probe>("node"),
      mac: read<Probe>("webkit-mac"),
      linux: read<Probe>("webkit-linux"),
      firefox: read<RawProbe>("firefox"),
      chromium: read<RawProbe>("chromium"),
    },
    patterns,
    chainOf
  );

  mkdirSync(directory, { recursive: true });

  if (at < 0) {
    writeFileSync(new URL("../src/addons/interval/packs.ts", import.meta.url), loaders);
    writeFileSync(
      new URL("../src/addons/interval/thin-classes.ts", import.meta.url),
      `/**
 * The class of each index of \`thinKey\` (the character's code less 35): the shapes of the options
 * every pack writes the thin spaces of the same, a pack's \`t\` has a digit for each class. Made by
 * \`scripts/range-packs.ts\`, do not edit it.
 */
// cspell:disable-next-line
export default ${JSON.stringify(classes)};
`
    );
  }

  for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, directory), text);

  if (at < 0)
    execFileSync(
      "pnpm",
      [
        "exec",
        "oxfmt",
        "packages/yugajs/src/locale/range",
        "packages/yugajs/src/addons/interval/packs.ts",
        "packages/yugajs/src/addons/interval/thin-classes.ts",
      ],
      {
        cwd: new URL("../../../", import.meta.url),
        stdio: "inherit",
      }
    );

  // NOTE: Every file of `src/locale/range` is made here: a pack that is no longer needed (no engine writes another
  // text than CLDR's) is removed.
  const stale =
    at < 0 ? readdirSync(directory).filter((file) => file.endsWith(".ts") && !(file in files)) : [];

  for (const file of stale) rmSync(new URL(file, directory));

  console.log(`${Object.keys(files).length} packs in ${directory.pathname}`);
  if (stale.length) console.log(`Removed, no longer needed: ${stale.join(" ")}`);
} else
  throw new Error(
    `Run \`pnpm range-packs:update\` or \`pnpm range-packs:probe <engine>\`, not ${command}.`
  );
