import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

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

interface CompilerOptions {
  baseUrl?: string;
  paths?: Record<string, string[]>;
  module?: string;
  moduleResolution?: string;
  allowImportingTsExtensions?: boolean;
}

interface Config {
  extends?: string | string[];
  compilerOptions?: CompilerOptions;
  references?: { path: string }[];
}

/**
 * A replacement that keeps the strings a pattern matched and drops the rest.
 */
const keep = (_: string, string: string | undefined): string => string ?? "";

/**
 * A `tsconfig.json`: JSON with comments and trailing commas.
 */
const parseJsonc = (text: string): Config => {
  // NOTE: Comments first, then the commas before a closing bracket, strings kept as they are.
  const plain = text
    .replaceAll(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, keep)
    .replaceAll(/("(?:\\.|[^"\\])*")|,(?=\s*[\]}])/g, keep);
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
 * A `package.json`, the fields the codemod reads.
 */
interface Manifest {
  name?: string;
  type?: string;
  workspaces?: string[] | { packages?: string[] };
  exports?: Exported;
  source?: string;
  types?: string;
  typings?: string;
  module?: string;
  main?: string;
}
type Exported = string | null | readonly Exported[] | { [key: string]: Exported };

const manifestOf = (folder: string): Manifest | undefined => {
  try {
    return JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  } catch {
    return undefined;
  }
};

const foldersIn = (folder: string): string[] =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !/^(node_modules|\..*)$/.test(entry.name))
        .map((entry) => join(folder, entry.name))
    : [];

/**
 * The folders a workspace pattern (`packages/*`, `apps/**`) names.
 */
const expand = (folder: string, [part, ...rest]: string[]): string[] => {
  if (part === undefined) {
    return [folder];
  }
  if (part === "**") {
    return [
      ...expand(folder, rest),
      ...foldersIn(folder).flatMap((child) => expand(child, [part, ...rest])),
    ];
  }
  if (part.includes("*")) {
    const name = new RegExp(`[\\\\/]${part.replaceAll("*", "[^\\\\/]*")}$`);
    return foldersIn(folder)
      .filter((child) => name.test(child))
      .flatMap((child) => expand(child, rest));
  }
  return expand(join(folder, part), rest);
};

export interface Workspace {
  root: string;
  /**
   * The folder of each package, by name.
   */
  packages: Map<string, string>;
}

/**
 * The patterns of the workspace rooted at `folder`: `pnpm-workspace.yaml` or `package.json`.
 */
const patternsOf = (folder: string): string[] | undefined => {
  const yaml = join(folder, "pnpm-workspace.yaml");
  if (isFile(yaml)) {
    const list = /^packages:[^\n]*\n((?:[ \t]+-[^\n]*\n?|[ \t]*(?:#[^\n]*)?\n)*)/m.exec(
      readFileSync(yaml, "utf8")
    )?.[1];
    return [...(list ?? "").matchAll(/^[ \t]+-[ \t]*["']?([^"'\s#]+)/gm)].map((match) => match[1]!);
  }
  const workspaces = manifestOf(folder)?.workspaces;
  return Array.isArray(workspaces) ? workspaces : workspaces?.packages;
};

/**
 * The workspace `from` is in.
 */
export const workspaceOf = (from: string): Workspace | undefined => {
  for (const root of foldersUp(dirname(resolve(from)))) {
    const patterns = patternsOf(root);
    if (patterns === undefined) {
      continue;
    }
    const folders = (negated: boolean): string[] =>
      patterns
        .filter((pattern) => pattern.startsWith("!") === negated)
        .flatMap((pattern) =>
          expand(
            root,
            pattern
              .replace(/^!?(\.\/)?/, "")
              .replace(/\/$/, "")
              .split("/")
          )
        );
    const excluded = new Set(folders(true));
    const packages = new Map<string, string>();
    for (const folder of folders(false)) {
      const name = manifestOf(folder)?.name;
      if (name !== undefined && !excluded.has(folder)) {
        packages.set(name, folder);
      }
    }
    return { root, packages };
  }
  return undefined;
};

const targetsOf = (exported: Exported): string[] => {
  if (typeof exported === "string") {
    return [exported];
  }
  if (exported === null) {
    return [];
  }
  if (Array.isArray(exported)) {
    return exported.flatMap(targetsOf);
  }
  const conditions = exported as { [key: string]: Exported };
  return Object.keys(conditions)
    .toSorted((a, b) => Number(b === "source") - Number(a === "source"))
    .flatMap((key) => targetsOf(conditions[key]!));
};

/**
 * What `exports` gives for `subpath` (`.` or `./name`).
 */
const exportedAt = (exported: Exported, subpath: string): string[] => {
  const map: { [key: string]: Exported } =
    typeof exported === "object" &&
    exported !== null &&
    !Array.isArray(exported) &&
    Object.keys(exported).every((key) => key.startsWith("."))
      ? (exported as { [key: string]: Exported })
      : { ".": exported };
  const direct = map[subpath];
  if (direct !== undefined) {
    return targetsOf(direct);
  }
  for (const [key, value] of Object.entries(map)) {
    const [prefix = "", suffix] = key.split("*");
    if (suffix !== undefined && subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
      const part = subpath.slice(prefix.length, subpath.length - suffix.length);
      return targetsOf(value).map((target) => target.replaceAll("*", part));
    }
  }
  return [];
};

const built = /^(\.\/)?(dist|build|lib|out)\//;

/**
 * The source file a workspace package's entry is written in: an entry in a build folder is looked
 * up in `src`.
 */
const entryOf = (folder: string, subpath: string): string | undefined => {
  const manifest = manifestOf(folder) ?? {};
  const targets =
    manifest.exports !== undefined
      ? exportedAt(manifest.exports, subpath)
      : subpath === "."
        ? [
            manifest.source,
            manifest.types,
            manifest.typings,
            manifest.module,
            manifest.main,
            "index",
          ].filter((target) => target !== undefined)
        : [subpath];
  for (const target of targets) {
    const inSource = built.test(target)
      ? target.replace(built, "src/").replace(/(\.d)?\.[cm]?[jt]sx?$/, "")
      : target;
    const file = fileOf(resolve(folder, inSource));
    if (file !== undefined && !built.test(relative(folder, file)) && !file.endsWith(".d.ts")) {
      return file;
    }
  }
  return undefined;
};

/**
 * The workspace package a specifier names, and the path inside it.
 */
export const packageImport = (
  from: string,
  specifier: string
): { folder: string; subpath: string } | undefined => {
  if (/^[./#]/.test(specifier)) {
    return undefined;
  }
  const parts = specifier.split("/");
  const length = specifier.startsWith("@") ? 2 : 1;
  const folder = workspaceOf(from)?.packages.get(parts.slice(0, length).join("/"));
  return folder === undefined
    ? undefined
    : { folder, subpath: [".", ...parts.slice(length)].join("/") };
};

/**
 * The file an alias of the nearest `tsconfig.json` or `jsconfig.json` names.
 */
const aliasImport = (from: string, specifier: string): string | undefined => {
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
                  target.replaceAll("*", () =>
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

/**
 * The folder of the nearest `package.json` above `file`, `""` when there is none.
 */
export const packageOf = (file: string): string =>
  foldersUp(dirname(resolve(file))).find((folder) => isFile(join(folder, "package.json"))) ?? "";

/**
 * The file an import in `from` reads, when it is one of the project: a relative specifier, an alias
 * of the nearest config, or a package of the workspace.
 */
export const resolveImport = (from: string, specifier: string): string | undefined => {
  if (/^\.{1,2}(\/|$)/.test(specifier)) {
    return fileOf(resolve(dirname(from), specifier));
  }
  const alias = aliasImport(from, specifier);
  if (alias !== undefined) {
    return alias;
  }
  const found = packageImport(from, specifier);
  return found && entryOf(found.folder, found.subpath);
};

/**
 * The config a `extends` or a reference of the one in `folder` names: a path, or a package's file.
 */
const configAt = (folder: string, name: string): string | undefined => {
  const bases = name.startsWith(".")
    ? [resolve(folder, name)]
    : foldersUp(folder).map((each) => join(each, "node_modules", name));
  return bases
    .flatMap((base) => [base, `${base}.json`, join(base, "tsconfig.json")])
    .find((file) => file.endsWith(".json") && isFile(file));
};

const readConfig = (file: string): Config => {
  try {
    return parseJsonc(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
};

/**
 * The compiler options of a config, over those it extends. One that only holds `references` (a
 * solution) takes the module of the first of them that names one.
 */
const optionsOf = (file: string, seen: Set<string>): CompilerOptions => {
  if (seen.has(file)) {
    return {};
  }
  seen.add(file);
  const json = readConfig(file);
  const folder = dirname(file);
  const read = (name: string): CompilerOptions => {
    const target = configAt(folder, name);
    return target === undefined ? {} : optionsOf(target, seen);
  };
  const options: CompilerOptions = {};
  for (const name of [json.extends ?? []].flat()) {
    Object.assign(options, read(name));
  }
  Object.assign(options, json.compilerOptions);
  if (options.module === undefined && options.moduleResolution === undefined) {
    for (const { path } of json.references ?? []) {
      const referenced = read(path.startsWith(".") ? path : `./${path}`);
      if (referenced.module !== undefined || referenced.moduleResolution !== undefined) {
        return { ...referenced, ...options };
      }
    }
  }
  return options;
};

const codeFile = /\.[cm]?[jt]sx?$/;

/**
 * How a file's relative imports of code end: in TypeScript's extension, in JavaScript's, or in
 * none.
 */
const writtenStyle = (
  file: string,
  specifiers: readonly string[]
): "ts" | "js" | "none" | undefined => {
  const relatives = specifiers.filter((specifier) => /^\.{1,2}\//.test(specifier));
  if (relatives.some((specifier) => /\.[cm]?tsx?$/.test(specifier))) {
    return "ts";
  }
  if (relatives.some((specifier) => /\.[cm]?jsx?$/.test(specifier))) {
    return "js";
  }
  // NOTE: `./styles.css` says nothing, `./date.service` is code with no extension.
  return relatives.some((specifier) => {
    const target = fileOf(resolve(dirname(file), specifier));
    return target !== undefined && codeFile.test(target) && !specifier.endsWith(target);
  })
    ? "none"
    : undefined;
};

/**
 * Whether Node.js loads the file as an ES module.
 */
const isModuleFile = (file: string): boolean =>
  /\.m[jt]s$/.test(file) ||
  (!/\.c[jt]s$/.test(file) && manifestOf(packageOf(file) || dirname(file))?.type === "module");

/**
 * The extension an import added to `file` ends with: as its own relative imports end, else as its
 * `tsconfig.json` needs (`node16` and `nodenext` load ES modules by their full path). `undefined`
 * leaves it to the default: none for TypeScript.
 *
 * @param specifiersIn - What a file imports.
 */
export const importStyle = (
  file: string,
  specifiers: readonly string[],
  files: readonly string[],
  specifiersIn: (path: string) => string[]
): "ts" | "js" | undefined => {
  const own = writtenStyle(file, specifiers);
  if (own !== undefined) {
    return own === "none" ? undefined : own;
  }
  const config = foldersUp(dirname(resolve(file)))
    .map((folder) => join(folder, "tsconfig.json"))
    .find(isFile);
  // NOTE: A source that isn't a file (a jscodeshift run over text) belongs to no project.
  if (config === undefined || !isFile(file)) {
    return undefined;
  }
  const options = optionsOf(config, new Set());
  if (
    options.allowImportingTsExtensions &&
    files.some((each) => isFile(each) && writtenStyle(each, specifiersIn(each)) === "ts")
  ) {
    return "ts";
  }
  const node = /^node(16|18|20|next)$/i.test(options.moduleResolution ?? options.module ?? "");
  return node && isModuleFile(file) ? "js" : undefined;
};
