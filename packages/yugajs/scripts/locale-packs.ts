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
// NOTE: `serves` isn't written by hand: each list is one module (`serves/<tag>.ts`, not an entry),
// the packs of the tag import it, so an app with several of them has it once. Here for the words,
// duration and recurrence packs, `range-packs.ts` writes the range packs with it. A pack that
// spreads another and serves none has `undefined`, not the other's list.
const lists = new Map(
  tags.flatMap((tag) => {
    const serves = servesOf(tag, chainOf);

    return serves ? [[tag, serves] as const] : [];
  })
);

rmSync(new URL("serves/", root), { recursive: true, force: true });
mkdirSync(new URL("serves/", root));

/**
 * The expression of a list. Two-letter regions of one language are most of `en-001`'s: they are
 * written together and the language is added when the module runs, the value is the full tags all
 * the same (an app with `en-001`'s packs is about 90 B of brotli smaller).
 */
const written = (serves: string): string => {
  const all = serves.split(" ");
  const language = `${all[0]!.split("-")[0]}-`;
  const isShort = (name: string): boolean =>
    name.startsWith(language) && /^[A-Z]{2}$/.test(name.slice(language.length));
  const short = all.filter(isShort).map((name) => name.slice(language.length));
  const rest = all.filter((name) => !isShort(name)).join(" ");

  // NOTE: A short list compresses no better, and one with nothing after would end in a space.
  return short.length < 32 || !rest
    ? JSON.stringify(serves)
    : `${JSON.stringify(short.join(""))}.replace(/../g, "${language}$& ") + ${JSON.stringify(rest)}`;
};

for (const [tag, serves] of lists)
  writeFileSync(
    new URL(`serves/${tag}.ts`, root),
    `// NOTE: Made by \`scripts/locale-packs.ts\`, do not edit it.
// cspell:disable
const serves: string = ${written(serves)};

export default serves;
`
  );

for (const kind of kinds.filter((name) => name !== "range"))
  for (const tag of packs[kind]!) {
    const file = new URL(`${kind}/${tag}.ts`, root);
    const before = readFileSync(file, "utf8")
      .replace(/^import serves from "\.\.\/serves\/.*\n/m, "")
      .replace(/\n?[ \t]*\bserves(?::\s*(?:undefined|"[^"]*"))?(?=\s*[,}]),?/g, "");
    const from = [...before.matchAll(/from "\.\/(.+)\.js"/g)].map((match) => match[1]!);
    const own = lists.has(tag);
    const line = own ? "serves" : from.some((name) => lists.has(name)) && "serves: undefined";
    let text = before;

    if (line)
      text = text.replace(/\btag: "[^"]+",?/, (found) => `${found.replace(/,$/, "")}, ${line},`);
    if (own)
      text = text.replace(
        /^(import [^\n]+\n)(?!import)/m,
        `$1import serves from "../serves/${tag}.js";\n`
      );

    writeFileSync(file, text);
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
