// NOTE: Makes the per-locale entries, `src/locale/<tag>.ts` (`yugajs/locale/<tag>`): for each tag that
// has a pack of any kind (`src/locale/<kind>/<tag>.ts`: words, duration, range, recurrence) a module whose
// default export holds every pack of the tag, `yuga.locale(fr)`. For each kind it holds the first pack of
// the tag's chain (`fr-CA` has the French packs, `en-KE` the ones of `en-001`), the same lookup the
// loaders made before packs were imported by the app, and imports only the kinds that have one.
//
//   pnpm locale-packs:update
//
// NOTE: The generator is the only source of `src/locale/*.ts` (the kinds' folders hold the packs, made
// by their own generators or kept by hand): a run leaves `git diff` empty, a change in them is made
// here and the files are made again. Every `.ts` file directly in `src/locale` is the generator's:
// the ones it makes are written, the others removed.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Chain } from "./range-packs/generate.ts";

const kinds = ["words", "duration", "range", "recurrence"];
const root = new URL("../src/locale/", import.meta.url);
const cache = new URL("../.cache/locale-packs/", import.meta.url);

/**
 * The chain a tag's packs are looked up by (`chainOf` of `src/shared/locale-chain.ts`), built (with
 * `tsdown`, to the cache) to be run, Node.js doesn't run the TypeScript of the file.
 */
import { servesOf } from "./serves.ts";
const load = async (): Promise<Chain> => {
  const { build } = await import("tsdown");

  mkdirSync(cache, { recursive: true });
  await build({
    entry: { chain: fileURLToPath(new URL("../src/shared/locale-chain.ts", import.meta.url)) },
    outDir: fileURLToPath(cache),
    format: "esm",
    platform: "node",
    dts: false,
    clean: true,
    config: false,
    logLevel: "silent",
  });

  const file = readdirSync(cache).find((name) => name.startsWith("chain."))!;

  return ((await import(new URL(file, cache).href)) as { chainOf: Chain }).chainOf;
};

const chainOf = await load();
const packs = Object.fromEntries(
  kinds.map((kind) => [
    kind,
    new Set(
      readdirSync(new URL(`${kind}/`, root))
        .filter((file) => file.endsWith(".ts"))
        .map((file) => file.replace(/\.ts$/, ""))
    ),
  ])
);
const tags = [...new Set(Object.values(packs).flatMap((set) => Array.from(set)))].toSorted((a, b) =>
  a < b ? -1 : 1
);
// NOTE: The words, duration and recurrence packs are written by hand, `serves` isn't: it is written
// after their `tag` (the range packs have it from `range-packs.ts`). A pack that spreads another
// and serves none has `undefined`, not the other's list.
for (const kind of kinds.filter((name) => name !== "range"))
  for (const tag of packs[kind]!) {
    const file = new URL(`${kind}/${tag}.ts`, root);
    const text = readFileSync(file, "utf8").replace(/^  serves:\s+(undefined|"[^"]*"),\n/m, "");
    const serves = servesOf(tag, chainOf);
    // NOTE: A pack that is another with its own tag, in one line.
    const alias = /^export default <.*>\{ \.\.\.\w+, tag: "[^"]+"/m;

    if (alias.test(text)) {
      const [, from] = /from "\.\/(.+)\.js"/.exec(text)!;
      const value = serves ? JSON.stringify(serves) : servesOf(from!, chainOf) && "undefined";

      if (value)
        writeFileSync(
          file,
          text.replace(/, serves: (undefined|"[^"]*")/, "").replace(alias, `$&, serves: ${value}`)
        );
      continue;
    }

    const line = serves ? JSON.stringify(serves) : /^  \.\.\./m.test(text) ? "undefined" : "";

    if (line) writeFileSync(file, text.replace(/^(  tag: .*\n)/m, `$1  serves: ${line},\n`));
  }

const files: Record<string, string> = {};
// NOTE: The kinds each entry holds, as bits of `kinds` (`words` 1, `duration` 2, `range` 4, `recurrence` 8).
const masks: Record<string, number> = {};

for (const tag of tags) {
  const names = chainOf(tag);
  const found = kinds.flatMap((kind) => {
    const name = names.find((candidate) => packs[kind]!.has(candidate));

    return name ? [{ kind, name }] : [];
  });

  masks[tag] = found.reduce((mask, { kind }) => mask | (1 << kinds.indexOf(kind)), 0);
  files[`${tag}.ts`] = `import { type yuga } from "yugajs";
${found.map(({ kind, name }) => `import ${kind} from "./${kind}/${name}.js";`).join("\n")}

export default <yuga.LocalePack>{ tag: ${JSON.stringify(tag)}, packs: [${found.map(({ kind }) => kind).join(", ")}] };
`;
}

for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, root), text);

// NOTE: The tags that have an entry, for the development warning of the locales addon (it names a
// pack the app can import, and says nothing for a language that has none): one string, it is read
// only in development.
const list = new URL("../src/shared/locale-tags.ts", import.meta.url);

writeFileSync(
  list,
  `// NOTE: Made by \`scripts/locale-packs.ts\`, do not edit it.
/**
 * The tags that have a \`yugajs/locale/<tag>\` entry with the kinds of packs each holds (\`tag:mask\`, a hex digit of bits: words 1, duration 2, range 4, recurrence 8), separated by spaces. Read in development only.
 */
export default ${JSON.stringify(tags.map((tag) => `${tag}:${masks[tag]!.toString(16)}`).join(" "))};
`
);

execFileSync(
  "pnpm",
  ["exec", "oxfmt", "packages/yugajs/src/locale", "packages/yugajs/src/shared/locale-tags.ts"],
  {
    cwd: new URL("../../../", import.meta.url),
    stdio: "inherit",
  }
);

const stale = readdirSync(root).filter((file) => file.endsWith(".ts") && !(file in files));

for (const file of stale) rmSync(new URL(file, root));

console.log(`${Object.keys(files).length} entries in ${fileURLToPath(root)}`);
