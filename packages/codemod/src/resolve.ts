import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/**
 * The extensions an import may leave out, and the files a folder stands for.
 */
const suffixes = ["ts", "tsx", "d.ts", "mts", "cts", "js", "jsx", "mjs", "cjs"];

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/**
 * The file an import of `path` reads: itself, with an extension, the TypeScript source of a `.js`
 * specifier, or the folder's index.
 */
const fileOf = (path: string): string | undefined => {
  if (isFile(path)) {
    return path;
  }
  const source = /^(.*)\.([cm]?)js(x?)$/.exec(path);
  const candidates = [
    ...(source ? [`${source[1]}.${source[2]}ts${source[3]}`, `${source[1]}.tsx`] : []),
    ...suffixes.map((suffix) => `${path}.${suffix}`),
    ...suffixes.map((suffix) => join(path, `index.${suffix}`)),
  ];
  return candidates.find(isFile);
};

interface Config {
  extends?: string | string[];
  compilerOptions?: { baseUrl?: string; paths?: Record<string, string[]> };
  references?: { path: string }[];
}

/**
 * A `tsconfig.json`: JSON with comments and trailing commas.
 */
const parseJsonc = (text: string): Config => {
  const plain = text.replaceAll(
    /("(?:\\.|[^"\\])*")|\/\/.*|\/\*[\s\S]*?\*\/|,(?=(?:\s|\/\/.*\n|\/\*[\s\S]*?\*\/)*[}\]])/g,
    (_, string: string | undefined) => string ?? ""
  );
  return JSON.parse(plain);
};

/**
 * The aliases of a config: where a specifier that matches `prefix*suffix` is looked up.
 */
interface Alias {
  pattern: string;
  targets: string[];
}

/**
 * The `paths` and `baseUrl` of a config, with those it extends and references.
 */
const aliasesOf = (config: string, seen: Set<string>): Alias[] => {
  if (seen.has(config) || !isFile(config)) {
    return [];
  }
  seen.add(config);
  let json: Config;
  try {
    json = parseJsonc(readFileSync(config, "utf8"));
  } catch {
    return [];
  }
  const folder = dirname(config);
  const { baseUrl, paths = {} } = json.compilerOptions ?? {};
  const base = resolve(folder, baseUrl ?? ".");
  const own = Object.entries(paths).map(([pattern, targets]) => ({
    pattern,
    targets: targets.map((target) => resolve(base, target)),
  }));
  if (baseUrl !== undefined) {
    own.push({ pattern: "*", targets: [resolve(base, "*")] });
  }
  const others = [
    ...[json.extends ?? []].flat().filter((path) => path.startsWith(".")),
    ...(json.references ?? []).map(({ path }) => path),
  ];
  return [
    ...own,
    ...others.flatMap((path) => {
      const target = resolve(folder, path);
      const file = fileOf(target.endsWith(".json") ? target : join(target, "tsconfig.json"));
      return aliasesOf(file ?? `${target}.json`, seen);
    }),
  ];
};

// NOTE: Every bare import of every file looks its config up, it is read once until it changes.
const configs = new Map<string, Alias[]>();
const configAliases = (config: string): Alias[] => {
  const key = `${config}:${statSync(config).mtimeMs}`;
  const aliases = configs.get(key) ?? aliasesOf(config, new Set());
  configs.set(key, aliases);
  return aliases;
};

/**
 * The folders from `folder` up to the root.
 */
export const foldersUp = (folder: string): string[] => {
  const parent = dirname(folder);
  return parent === folder ? [folder] : [folder, ...foldersUp(parent)];
};

/**
 * The file an import in `from` reads, when it is one of the project: a relative specifier, or an
 * alias of the nearest `tsconfig.json` or `jsconfig.json`.
 */
export const resolveImport = (from: string, specifier: string): string | undefined => {
  if (/^\.{1,2}(\/|$)/.test(specifier)) {
    return fileOf(resolve(dirname(from), specifier));
  }
  for (const folder of foldersUp(dirname(resolve(from)))) {
    const config = ["tsconfig.json", "jsconfig.json"]
      .map((name) => join(folder, name))
      .find(isFile);
    if (config === undefined) {
      continue;
    }
    const matches = configAliases(config)
      .flatMap(({ pattern, targets }) => {
        const [prefix = "", suffix] = pattern.split("*");
        if (suffix === undefined) {
          return specifier === pattern ? [{ length: Infinity, targets }] : [];
        }
        return specifier.startsWith(prefix) && specifier.endsWith(suffix)
          ? [
              {
                length: prefix.length,
                targets: targets.map((target) =>
                  target.replace(
                    "*",
                    specifier.slice(prefix.length, specifier.length - suffix.length)
                  )
                ),
              },
            ]
          : [];
      })
      .toSorted((a, b) => b.length - a.length);
    for (const target of matches.flatMap((match) => match.targets)) {
      const file = fileOf(target);
      if (file !== undefined) {
        return file;
      }
    }
    return undefined;
  }
  return undefined;
};
