import { spawnSync } from "node:child_process";
import { globSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The repository root, the package every test here resolves `yugajs` from.
 */
export const root = fileURLToPath(new URL("../..", import.meta.url));

export const fromRoot = (path: string) => `${root}${path}`;

export const read = (path: string) => readFileSync(fromRoot(path), "utf8");

export const packageJson = <
  {
    name: string;
    exports: Record<string, string | Record<string, string>>;
    sideEffects?: boolean;
  }
>JSON.parse(read("package.json"));

const directories = (path: string) =>
  readdirSync(fromRoot(path), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .toSorted();

/**
 * The addons of the source, the bundle has to ship every one of them.
 */
export const addons = directories("src/addons");

/**
 * Every file the build wrote, relative to the root (`dist/addons/iso/index.js`).
 */
export const distFiles = (pattern = "dist/**/*") => globSync(pattern, { cwd: root }).toSorted();

/**
 * Every JavaScript file of the build, `dist/index.js` first.
 */
export const distScripts = () => distFiles("dist/**/*.js");

/**
 * What a file of the build imports, its specifiers (`yugajs`, `yugajs/addons/format`,
 * `./chunk.js`).
 */
export const importsOf = (file: string, base = root) =>
  [
    ...readFileSync(`${base}${file}`, "utf8").matchAll(
      /(?:\bfrom|\bimport)\s*["'`]([^"'`]+)["'`]/g
    ),
  ].map((match) => match[1]!);

/**
 * The file a relative specifier of a file is (`dist/addons/a/index.js` and `../../b.js`).
 */
export const resolved = (file: string, specifier: string) =>
  posix.join(posix.dirname(file), specifier);

/**
 * The files a script loads by relative imports, itself and the chunks it shares (transitively), the
 * code of an entry. `base` is where `file` is relative to.
 */
export const closureOf = (file: string, base = root): string[] => {
  const seen = new Set<string>();
  const visit = (current: string) => {
    if (seen.has(current)) return;

    seen.add(current);

    for (const specifier of importsOf(current, base))
      if (/^\.\.?\//.test(specifier)) visit(resolved(current, specifier));
  };

  visit(file);

  return [...seen];
};

/**
 * The entries that apps import: core and `dist/addons/*`. Not `dist/addons/index.js`, the one entry
 * of every addon, which holds no code of its own.
 */
export const entryScripts = () =>
  distScripts().filter(
    (file) => file === "dist/index.js" || /^dist\/addons\/[^/]+\/index\.js$/.test(file)
  );

/**
 * Where an `exports` subpath resolves to (`./addons/iso`), for the condition. Supports the single
 * `*` patterns of this package's `exports`.
 */
export const resolveExport = (
  subpath: string,
  condition: "default" | "types"
): string | undefined => {
  // NOTE: As Node.js does, the longest prefix wins (`./locale/duration/*` over `./locale/*`).
  const keys = Object.entries(packageJson.exports).toSorted(
    ([a], [b]) => b.split("*")[0]!.length - a.split("*")[0]!.length
  );

  for (const [key, target] of keys) {
    const [prefix, suffix] = key.split("*");
    const matches =
      suffix === undefined
        ? key === subpath
        : subpath.startsWith(prefix!) &&
          subpath.endsWith(suffix) &&
          subpath.length > prefix!.length + suffix.length;
    if (!matches) continue;

    // NOTE: A string target (`./package.json`) is the file for every condition but `types`.
    const path =
      typeof target === "string"
        ? condition === "default"
          ? target
          : undefined
        : target[condition];

    // NOTE: Node.js replaces every `*` of the target with the match, not only the first.
    return suffix === undefined
      ? path
      : path?.replaceAll("*", subpath.slice(prefix!.length, subpath.length - suffix.length));
  }
};

/**
 * Runs a script in a new Node.js process from the root (so `yugajs` resolves to the package itself,
 * the way an app resolves it) and returns what it printed. The script prints one JSON line. It's an
 * ES module, or a CommonJS one (which has `require`) with `type`.
 */
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export const run = (
  script: string,
  flags: string[] = [],
  env: Record<string, string> = {},
  type: "module" | "commonjs" = "module"
) => {
  const result = spawnSync(process.execPath, [...flags, `--input-type=${type}`, "-e", script], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

  if (result.status !== 0) throw new Error(`node exited with ${result.status}:\n${result.stderr}`);

  return <Json>JSON.parse(result.stdout);
};
