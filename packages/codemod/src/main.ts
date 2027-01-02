import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import type { JSCodeshift } from "jscodeshift";
import { addonsOf, mergeModule } from "./merge.ts";
import { buildModule, defaultModule, elsewhereNote, header, type Install } from "./module.ts";
import {
  borrowed,
  importsDayjs,
  importsFrom,
  methodsOf,
  providerOf,
  type Provider,
} from "./packages.ts";
import { localModules, reasons, upgrade, upgradeGuide, type Reason } from "./upgrade.ts";
import { foldersUp, packageOf, resolveImport, workspaceOf } from "./resolve.ts";
import transform, { specifiersOf, uncheckedText, usageOf, type Usage } from "./transform.ts";
import { exportsOf, type Wrappers } from "./wrappers.ts";

const usage = `Usage: npx @yugajs/codemod <paths...> [--module <path>] [--dry]
       npx @yugajs/codemod <paths...> --upgrade [--dry]

Moves Day.js code to yugajs: rewrites the imports, the plugin setup and the types, and leaves
"// TODO(yuga): ..." where the behavior differs.

  <paths>      Files or folders (.js .jsx .ts .tsx .mjs .cjs .mts .cts). In a folder, node_modules, dot folders and ignored
               dist, build and coverage are skipped, name one to convert it.
  --module, -m Where to write the configured module (default: yuga.ts in a TypeScript project, else
               yuga.js, next to the first dayjs.extend call, else the first file that uses Day.js).
               The extend calls move into it, and every dayjs import imports it. In a run over
               several packages each gets its own, --module is its package's.
  --upgrade    Upgrade a project from yugajs 0.5 to 0.6, and nothing of the Day.js conversion: the
               files that import yugajs, or a module of theirs that makes the factory.
  --dry, -d    Don't write anything, only show what would change.
  --help, -h   Show this.
`;

const extensions = /\.(?:[cm]?[jt]s|[jt]sx)$/;

// NOTE: Always skipped, and the folders that are skipped when they hold build output.
const hidden = /^(node_modules|\..*)$/;
const outputs = /^(dist|build|coverage)$/;

const checkIgnore = (folder: string, paths: string[]) =>
  spawnSync("git", ["-C", folder, "check-ignore", "-z", "--stdin"], {
    encoding: "utf8",
    input: paths.map((path) => `${path}\0`).join(""),
  });

// NOTE: 0 is some ignored, 1 none, anything else is no answer.
const answered = ({ status }: { status: number | null }): boolean => status === 0 || status === 1;

// NOTE: With a submodule in the way every walk asks folder by folder: each answer is kept for the run.
const ignoredPaths = new Map<string, boolean | undefined>();

/**
 * Whether git ignores `path`, asked of its repository and then of its parent folder, which is a
 * submodule's own for a path inside one. `undefined` when neither answers.
 */
const isIgnored = (root: string, path: string): boolean | undefined => {
  const key = join(root, path);
  if (ignoredPaths.has(key)) {
    return ignoredPaths.get(key);
  }
  let git = checkIgnore(root, [path]);
  if (!answered(git)) {
    git = checkIgnore(dirname(join(root, path)), [basename(path)]);
  }
  ignoredPaths.set(key, answered(git) ? git.status === 0 : undefined);
  return ignoredPaths.get(key);
};

/**
 * The folders below `root` named like build output that are one: in a git work tree those git
 * ignores, outside one (or without git) all of them.
 */
const outputsBelow = (root: string): Set<string> => {
  const candidates: string[] = [];
  const find = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.isDirectory() && !hidden.test(entry.name)) {
        const path = join(folder, entry.name);
        if (outputs.test(entry.name)) {
          candidates.push(relative(root, path));
        }
        find(path);
      }
    }
  };
  find(root);
  if (candidates.length === 0) {
    return new Set();
  }
  const git = checkIgnore(root, candidates);
  // NOTE: One path git can't answer for (inside a submodule) fails the whole call: each is asked on
  // its own then, and only one that still has no answer goes by its name.
  const ignored = answered(git)
    ? git.stdout.split("\0").filter(Boolean)
    : candidates.filter((path) => isIgnored(root, path) ?? true);
  return new Set(ignored.map((path) => join(root, path)));
};

/**
 * The files under the paths the codemod reads, in a stable order. Below a path, `node_modules`, dot
 * folders and build output are left out, the last are added to `left`. A path named itself is read,
 * whatever its name.
 */
const filesOf = (paths: string[], left = new Set<string>()): string[] => {
  const files: string[] = [];
  for (const named of paths) {
    if (!existsSync(named)) {
      continue;
    }
    if (!statSync(named).isDirectory()) {
      if (extensions.test(named)) {
        files.push(resolve(named));
      }
      continue;
    }
    const root = realpathSync(named);
    const output = outputsBelow(root);
    const visit = (path: string): void => {
      for (const entry of readdirSync(path, { withFileTypes: true }).toSorted((x, y) =>
        x.name < y.name ? -1 : 1
      )) {
        const child = join(path, entry.name);
        if (entry.isSymbolicLink()) {
          // NOTE: A link into the folder names what the walk reads or skips at its own place, one
          // into another folder's output is left alone. In a `node_modules` named itself, a link is a
          // package's own source (a workspace, `pnpm link`).
          const target = existsSync(child) ? realpathSync(child) : undefined;
          if (
            target === undefined ||
            !relative(root, target).startsWith("..") ||
            /[\\/]node_modules([\\/]|$)/.test(root) ||
            /[\\/](node_modules|dist|build|coverage)([\\/]|$)/.test(target)
          ) {
            continue;
          }
        }
        if (statSync(child).isDirectory()) {
          if (output.has(join(root, relative(resolve(named), child)))) {
            left.add(child);
          } else if (!hidden.test(entry.name)) {
            visit(child);
          }
        } else if (extensions.test(child)) {
          files.push(child);
        }
      }
    };
    visit(resolve(named));
  }
  return files;
};

/**
 * A line for each skipped folder with files that import Day.js.
 */
const leftLines = (left: Set<string>): string[] =>
  [...left]
    .toSorted()
    .filter((folder) =>
      sourcesOf(filesOf([folder])).some((source) =>
        specifiersOf(source).some((specifier) => /^dayjs(\/|$)/.test(specifier))
      )
    )
    .map(
      (folder) =>
        `Skipped ${argument(folder)} (build output), it imports dayjs: pass it by name to convert it.`
    );

/**
 * The text of the files that can be read, the run reports the others.
 */
const sourcesOf = (files: string[]): string[] =>
  files.flatMap((file) => {
    try {
      return [readFileSync(file, "utf8")];
    } catch {
      return [];
    }
  });

/**
 * What each package of the run uses of Day.js, by its folder.
 */
const usagesOf = (files: string[]): Record<string, Usage> =>
  Object.fromEntries(
    Object.entries(Object.groupBy(files, packageOf)).map(([folder, own]) => [
      folder,
      usageOf(sourcesOf(own!)),
    ])
  );

/**
 * Where the module goes by default: next to the first `extend` call (else the first file that uses
 * Day.js), the shallowest file first, then by name, then by line.
 */
const firstInstall = (installs: readonly Install[]): Install | undefined =>
  installs.toSorted(
    (a, b) =>
      a.file.split(sep).length - b.file.split(sep).length ||
      (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) ||
      a.line - b.line
  )[0];

/**
 * The first pass: the `extend` calls of every file, in order. A file that doesn't parse is left to
 * the run, which reports it.
 */
const noop = (): void => {};

const installsOf = (
  files: string[],
  module: string | undefined,
  printing: Record<string, Usage>
): { installs: Install[]; users: Install[]; wrappers: Wrappers } => {
  const jscodeshift: typeof import("jscodeshift") = createRequire(import.meta.url)("jscodeshift");
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: noop,
    report: noop,
  };
  const collect: Install[] = [];
  const users: Install[] = [];
  // NOTE: What the local modules pass on of Day.js is read before any file is changed: the order of
  // the files, and of jscodeshift's workers, doesn't matter.
  const wrappers: Wrappers = {};
  for (const path of files) {
    exportsOf(jscodeshift, path, wrappers, false, module);
  }
  for (const path of files) {
    // NOTE: A file that fails partway adds none of its installs, the run reports it.
    const own: Install[] = [];
    try {
      const source = readFileSync(path, "utf8");
      const output = transform({ path, source }, api, {
        collect: own,
        wrappers,
        files,
        module,
        usage: printing,
      });
      collect.push(...own);
      // NOTE: A file that only imports a wrapper doesn't place the module.
      if (output !== undefined && source.includes("dayjs")) {
        users.push({ file: path, line: 0, conditional: false });
      }
    } catch {
      // The run reports it.
    }
  }
  return { installs: collect, users, wrappers };
};

const typescriptSource = /(?<!\.d)\.[cm]?tsx?$/;

// NOTE: yugajs's types tell a date that may be invalid from a valid one, which the codemod leaves to
// TypeScript: no TODO and no cast at those places.
const invalidNote =
  'Besides the TODOs, the type errors left are dates (durations) that may be invalid: each needs a check, see "Dates that may be invalid": https://github.com/igan-project/yuga/tree/main/packages/codemod#dates-that-may-be-invalid';

/**
 * Whether there is a TypeScript file under `folder`, build output and dependencies skipped.
 */
const hasTypescript = (folder: string): boolean =>
  filesOf([folder]).some(
    (path) =>
      typescriptSource.test(path) &&
      !/\.config(\.[^.]+)?$/.test(basename(path).slice(0, -extname(path).length))
  );

/**
 * Whether the module is TypeScript: the run has TypeScript files, or the `tsconfig.json` above
 * `file` covers some.
 */
const isTypescript = (file: string, files: string[], home?: string): boolean => {
  if (files.some((path) => typescriptSource.test(path))) {
    return true;
  }
  const project = foldersUp(dirname(file)).find((folder) =>
    existsSync(join(folder, "tsconfig.json"))
  );
  // NOTE: In a run over several packages, a JavaScript package doesn't get TypeScript's module for
  // the others' files under the root's `tsconfig.json`.
  return project !== undefined && hasTypescript(home || project);
};

/**
 * What the codemod flagged: the findings the transform logs, counted by kind.
 */
const summarize = (log: string): string[] => {
  const counts = new Map<string, number>();
  // NOTE: The imports that may still be of Day.js are named: nothing about them was rewritten.
  const unconverted: string[] = [];
  const unchecked = new Set<string>();
  for (const line of log.split("\n").filter(Boolean)) {
    const { code, file, line: at }: { code: string; file: string; line: number } = JSON.parse(line);
    if (code === uncheckedText) {
      unchecked.add(`  ${relative(process.cwd(), file)}`);
      continue;
    }
    counts.set(code, (counts.get(code) ?? 0) + 1);
    if (code.startsWith("wrapper-")) {
      unconverted.push(`  ${relative(process.cwd(), file)}:${at} (${code})`);
    }
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return [
    `${total} TODO(yuga) ${total === 1 ? "comment" : "comments"} to review${total > 0 ? ":" : "."}`,
    ...[...counts].toSorted((a, b) => b[1] - a[1]).map(([code, count]) => `  ${count} x ${code}`),
    ...(unconverted.length > 0
      ? [
          "These imports may be of Day.js and weren't converted, check them:",
          ...unconverted.toSorted(),
        ]
      : []),
    ...(unchecked.size > 0 ? [uncheckedNote, ...[...unchecked].toSorted()] : []),
  ];
};

const uncheckedNote =
  "Check the text of dates in these files: the codemod couldn't tell where each goes, and as text or JSON it is now the local time with its zone, not Day.js's UTC (see the README):";

const isGenerated = (file: string): boolean => {
  const [source] = sourcesOf([file]);
  return source !== undefined && source.split("\n").some((line) => line.trim() === header);
};

const isWithin = (path: string, folder: string): boolean => path.startsWith(join(folder, sep));

/**
 * The files of `folder` itself that are modules the codemod wrote, by name.
 */
const generatedIn = (folder: string): string[] => {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  return names
    .toSorted()
    .map((name) => join(folder, name))
    .filter((path) => extensions.test(path) && isGenerated(path));
};

/**
 * The module an earlier run wrote that `importers` can share: in the folder that holds them all, or
 * the nearest one above it, up to their package's (without a `package.json`: up to the folder of
 * `paths` that holds them). Other folders aren't looked into: a module there belongs to other code
 * (tests, compiled copies, another project).
 */
const earlierModule = (importers: string[], paths: string[]): string | undefined => {
  const folders = foldersUp(dirname(importers[0]!));
  const common = folders.find((folder) => importers.every((file) => isWithin(file, folder)))!;
  const top =
    packageOf(join(common, "package.json")) ||
    (paths
      .map((path) => resolve(path))
      .filter((path) => isWithin(common, path))
      .toSorted()[0] ??
      common);
  for (const folder of foldersUp(common)) {
    const [module] = generatedIn(folder);
    if (module !== undefined || folder === top) {
      return module;
    }
  }
  return undefined;
};

/**
 * The default module next to `file`. A `yuga.js` an earlier run wrote stays the module.
 */
const placeOf = (file: string, files: string[], home?: string): string => {
  const module = defaultModule(file, isTypescript(file, files, home));
  const earlier = defaultModule(file.replace(/\.[^.]+$/, ".js"));
  return !existsSync(module) && existsSync(earlier) ? earlier : module;
};

/**
 * The files outside the run that import a module of it that passes Day.js on: those of the same
 * workspace, else the same package.
 */
const outsideImporters = (files: string[], wrappers: Wrappers, module?: string): string[] => {
  const jscodeshift: typeof import("jscodeshift") = createRequire(import.meta.url)("jscodeshift");
  const inRun = new Set(files);
  const passing = new Set(files.filter((file) => (wrappers[file]?.factory.length ?? 0) > 0));
  const projects = new Set(
    [...passing].map(
      (file) =>
        workspaceOf(file)?.root ??
        foldersUp(dirname(file)).find((folder) => existsSync(join(folder, "package.json")))
    )
  );
  const others = filesOf([...projects].filter((folder) => folder !== undefined)).filter(
    (file) => !inRun.has(file) && file !== module
  );
  const found = new Set<string>();
  // NOTE: A file outside that passes it on again makes its importers count too.
  for (let size = -1; size < found.size;) {
    size = found.size;
    for (const file of others) {
      if (
        !found.has(file) &&
        specifiersOf(readFileSync(file, "utf8")).some((specifier) => {
          const target = resolveImport(file, specifier);
          return target !== undefined && passing.has(target);
        })
      ) {
        found.add(file);
        if (exportsOf(jscodeshift, file, wrappers, false, module).factory.length > 0) {
          passing.add(file);
        }
      }
    }
  }
  return [...found].toSorted();
};

/**
 * The paths as an argument of a command.
 */
const argument = (path: string): string => {
  const local = relative(process.cwd(), path);
  return /^[\w./@-]+$/.test(local) ? local : JSON.stringify(local);
};

const outsideLines = (outside: string[], module: string | undefined): string[] => {
  if (outside.length === 0) {
    return [];
  }
  const [files, imports] = outside.length === 1 ? ["file", "imports"] : ["files", "import"];
  return [
    "",
    `Not converted: ${outside.length} ${files} outside the paths ${imports} a converted module that passes Day.js on:`,
    ...outside.map((path) => `  ${relative(process.cwd(), path)}`),
    "Convert them with:",
    `  npx @yugajs/codemod ${outside.map(argument).join(" ")}${module === undefined ? "" : ` --module ${argument(module)}`}`,
  ];
};

/**
 * One module of the run: its path and what it installs.
 */
interface Plan {
  module: string;
  installs: readonly Install[];
}

/**
 * The module of each package of a run over several: next to its own first `extend` call, with what
 * its own code and the code that imports its wrappers need. No import of a module leaves its
 * package.
 */
const perPackage = (
  files: string[],
  installs: readonly Install[],
  users: readonly Install[],
  wrappers: Wrappers,
  given: string | undefined,
  paths: string[]
): {
  plans: Plan[];
  modules: Record<string, string>;
  foreign: Record<string, Record<string, string>>;
} => {
  const direct = new Set(files.filter(importsDayjs));
  const providers = new Map<string, Provider | undefined>(
    files.map((file) => [file, direct.has(file) ? undefined : providerOf(file, wrappers, given)])
  );
  /**
   * The package or module a file's installs are for.
   */
  const homeOf = (file: string): string => {
    const provider = providers.get(file);
    if (provider === undefined) {
      return packageOf(file);
    }
    return "module" in provider ? provider.module : provider.package;
  };
  const converted = new Set(
    [...providers.values()].flatMap((provider) =>
      provider && "module" in provider ? [provider.module] : []
    )
  );
  const homes = new Set([
    ...users.filter(({ file }) => direct.has(file)).map(({ file }) => packageOf(file)),
    ...installs.filter(({ needed }) => !needed).map(({ file }) => homeOf(file)),
  ]);
  const plans: Plan[] = [];
  const modules: Record<string, string> = {};
  for (const home of [...homes].toSorted()) {
    const own = installs.filter(({ file }) => homeOf(file) === home);
    const code = files.filter((file) => homeOf(file) === home || packageOf(file) === home);
    const others = installs.filter(({ file }) => homeOf(file) !== home);
    const all = [...own, ...borrowed(own, others, code)];
    if (converted.has(home)) {
      // NOTE: A module an earlier run wrote: it is only added to.
      plans.push({ module: home, installs: all });
      continue;
    }
    const mine = (list: readonly Install[]): Install[] =>
      list.filter(({ file }) => packageOf(file) === home);
    const first =
      firstInstall(mine(installs.filter(({ needed }) => !needed))) ??
      firstInstall(mine(users)) ??
      firstInstall(installs.filter(({ file }) => homeOf(file) === home));
    if (first === undefined) {
      continue;
    }
    const importers = [
      ...mine(users.filter(({ file }) => direct.has(file))),
      ...mine(installs.filter(({ needed }) => !needed)),
    ].map(({ file }) => file);
    const module =
      given !== undefined && packageOf(given) === home
        ? given
        : (earlierModule(importers.length > 0 ? importers : [first.file], paths) ??
          placeOf(
            first.file,
            files.filter((file) => packageOf(file) === home),
            home
          ));
    modules[home] = module;
    plans.push({ module, installs: all });
  }
  // NOTE: A custom plugin is global in Day.js: the other packages that use Day.js may call what it
  // adds. Those that import something of its package are left to the TODO there.
  const jscodeshift: typeof import("jscodeshift") = createRequire(import.meta.url)("jscodeshift");
  const foreign: Record<string, Record<string, string>> = {};
  const dayjsPackages = new Set(
    files.filter((file) => direct.has(file) || providers.get(file) !== undefined).map(packageOf)
  );
  for (const { file, line, custom, skipped } of installs) {
    if (custom === undefined) {
      continue;
    }
    const owner = packageOf(file);
    const methods = methodsOf(jscodeshift, file, custom.from);
    const place = `${relative(process.cwd(), file).replaceAll("\\", "/")}:${line}`;
    for (const other of dayjsPackages) {
      const own = files.filter((each) => packageOf(each) === other);
      const extendsIt = installs.some(
        (install) => install.custom?.name === custom.name && packageOf(install.file) === other
      );
      if (other === owner || extendsIt || importsFrom(own, owner)) {
        continue;
      }
      if (methods) {
        const found = (foreign[other] ??= {});
        for (const method of methods) {
          found[method] = place;
        }
        continue;
      }
      const shared = modules[other];
      const plan = plans.find(({ module }) => module === shared);
      if (plan) {
        plan.installs = [
          ...plan.installs,
          { file, line, conditional: false, skipped, elsewhere: true },
        ];
      }
    }
  }
  return { plans, modules, foreign };
};

/**
 * What became of one module.
 */
interface Written {
  module: string;
  outcome: "write" | "update" | "unchanged" | "hand-written" | "edited";
  source: string;
  added: string[];
  missing: [name: string, config: string | undefined][];
  findings: string[];
}

/**
 * The addons as arguments of `with(...)`.
 */
const argumentsOf = (addons: Written["missing"]): string =>
  addons.map(([name, config]) => (config === undefined ? name : `[${name}, ${config}]`)).join(", ");

/**
 * A module of an earlier run with a TODO under its header that names the addons it lacks.
 */
const withTodo = (
  text: string,
  missing: Written["missing"]
): Pick<Written, "outcome" | "source"> => {
  const names = argumentsOf(missing).replaceAll(/\s+/g, " ");
  const todo = `// TODO(yuga): add .with(${names}) to the yuga factory (import from "yugajs/addons"), the codemod couldn't.`;
  if (missing.length === 0 || text.includes(todo)) {
    return { outcome: "edited", source: text };
  }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const at = text.indexOf(header) + header.length;
  return { outcome: "edited", source: `${text.slice(0, at)}${eol}${todo}${text.slice(at)}` };
};

/**
 * What happens to a module: a new one is written, one the codemod wrote earlier gets the addons it
 * lacks (a TODO naming them when it was edited past adding to), a hand-written one (or one that
 * can't be read) is left alone.
 */
const planned = ({ module, installs }: Plan): Written => {
  const built = buildModule(installs, module);
  const written: Written = {
    module,
    outcome: "write",
    source: built.source,
    added: [],
    missing: [],
    findings: built.findings,
  };
  if (!existsSync(module)) {
    return written;
  }
  let text: string | undefined;
  try {
    text = readFileSync(module, "utf8");
  } catch {
    // Treated as hand-written.
  }
  const merged = text === undefined ? undefined : mergeModule(text, built.addons);
  if (merged === undefined) {
    // NOTE: Named in a `with(...)` call and imported from "yugajs/addons": comments and
    // strings don't count. Unreadable or unparsable: every addon is missing.
    const present = text === undefined ? undefined : addonsOf(text);
    const missing = [...built.addons].filter(([name]) => !present?.has(name));
    // NOTE: One the codemod wrote and can't add to any more gets a TODO, its code stays.
    if (text !== undefined && isGenerated(module)) {
      return { ...written, ...withTodo(text, missing), missing };
    }
    return { ...written, outcome: "hand-written", missing };
  }
  return {
    ...written,
    source: merged.source,
    added: merged.added,
    outcome: merged.source === text ? "unchanged" : "update",
  };
};

const moduleLines = ({ module, outcome, added, missing }: Written, dry: boolean): string[] => {
  switch (outcome) {
    case "write":
      return [`${dry ? "Would write" : "Wrote"} the configured module ${module}`];
    case "update":
      return [
        added.length > 0
          ? `${dry ? "Would add" : "Added"} ${added.join(", ")} to the configured module ${module}`
          : `${dry ? "Would update" : "Updated"} the Yuga type of the configured module ${module}`,
      ];
    case "unchanged":
      return [`The configured module ${module} has every addon the code needs.`];
    case "hand-written":
      return [
        `${module} already exists and wasn't written by the codemod: left untouched.`,
        missing.length > 0
          ? `Warning: the converted files import it, and it lacks ${missing.map(([name]) => name).join(", ")}. Add to its yuga factory: .with(${argumentsOf(missing)}) (import them from "yugajs/addons").`
          : "It already has every addon the code needs.",
      ];
    case "edited":
      return missing.length > 0
        ? [
            `${module} was edited and can't be added to: its code is left as it is.`,
            `Warning: it lacks ${missing.map(([name]) => name).join(", ")}, ${dry ? "a TODO would be added" : "see the TODO"} at its top.`,
          ]
        : [`${module} was edited, it has every addon the code needs.`];
  }
};

/**
 * The addons the files import from yugajs.
 */
const importedAddons = (sources: string[]): Set<string> =>
  new Set(
    sources.flatMap((source) => [
      ...[...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']yugajs\/addons["']/g)].flatMap(
        (match) => match[1]!.split(",").map((name) => name.trim().split(/\s/)[0]!)
      ),
      // NOTE: An addon's own path, named as its export is.
      ...[...source.matchAll(/from\s*["']yugajs\/addons\/([a-z0-9-]+)["']/g)].map((match) =>
        match[1]!.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase())
      ),
    ])
  );

/**
 * `--upgrade`: rewrites yugajs 0.5 code for 0.6, and lists what it can't.
 */
const upgradeRun = (files: string[], dry: boolean, write: (text: string) => void): number => {
  const j: JSCodeshift = createRequire(import.meta.url)("jscodeshift");
  const passes = localModules(j);
  const sources = new Map<string, string>();
  for (const file of files) {
    sources.set(file, readFileSync(file, "utf8"));
  }
  const addons = importedAddons([...sources.values()]);
  let changed = 0;
  let failed = 0;
  const todos: string[] = [];
  const listed = new Map<Reason, string[]>();
  // NOTE: The many places that may well be fine: one line per file, after the rest.
  const maybe: string[] = [];
  const needs = new Set<string>();
  const results: [string, string][] = [];
  // NOTE: All read before any is written: a module is followed as it was.
  for (const [path, source] of sources) {
    const name = relative(process.cwd(), path);
    try {
      const result = upgrade({ path, source }, { jscodeshift: j }, passes, addons);
      if (result.output !== undefined) {
        changed++;
        results.push([path, result.output]);
      }
      todos.push(...result.todos.map(({ line, message }) => `  ${name}:${line} ${message}`));
      const sure = new Set<number>();
      for (const { reason, line } of result.listed) {
        if (reason !== "member") {
          sure.add(line);
          listed.set(reason, [...(listed.get(reason) ?? []), `${name}:${line}`]);
        }
      }
      const lines = result.listed
        .filter(({ reason, line }) => reason === "member" && !sure.has(line))
        .map(({ line }) => line)
        .toSorted((a, b) => a - b);
      if (lines.length > 0) {
        maybe.push(
          `  ${name}: ${reasons.member}: ${lines.length === 1 ? "line" : "lines"} ${lines.join(", ")}`
        );
      }
      for (const addon of result.needs) {
        needs.add(addon);
      }
    } catch (error) {
      failed++;
      write(`Couldn't upgrade ${name}: ${(error as Error).message}\n`);
    }
  }
  if (!dry) {
    for (const [path, output] of results) {
      writeFileSync(path, output);
    }
  }
  const missing = [...needs].filter((addon) => !addons.has(addon)).toSorted();
  write(
    [
      "",
      `${dry ? "Would change" : "Changed"} ${changed} ${changed === 1 ? "file" : "files"}, ${files.length - changed - failed} unchanged, ${failed} failed.`,
      ...(missing.length > 0
        ? [
            `The new code calls ${missing.join(" and ")}: check that your factory has ${missing.length === 1 ? "that addon" : "those addons"}.`,
          ]
        : []),
      ...(todos.length > 0 ? ["", "TODO(yuga) comments added:", ...todos] : []),
      ...(listed.size > 0
        ? [
            "",
            "Check these by hand, they may run and give another result:",
            ...[...listed].flatMap(([reason, places]) => [
              `  ${reasons[reason]}:`,
              `    ${places.join("\n    ")}`,
            ]),
          ]
        : []),
      ...(maybe.length > 0
        ? [
            "",
            "A property of an unknown type is given as a date here: where it is an object or array, count its month from 1:",
            ...maybe,
          ]
        : []),
      "",
      `Then run the TypeScript compiler and read ${upgradeGuide}`,
      "",
    ].join("\n")
  );
  return failed > 0 ? 1 : 0;
};

const run = async (argv: string[], write: (text: string) => void): Promise<number> => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dry: { type: "boolean", short: "d", default: false },
      module: { type: "string", short: "m" },
      upgrade: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help || positionals.length === 0) {
    write(usage);
    return values.help ? 0 : 1;
  }

  // NOTE: The module is next to the first `extend` call, or where `--module` says. With no `extend`
  // it is next to the first file that uses Day.js: Day.js's core methods are addons in yugajs.
  ignoredPaths.clear();
  const left = new Set<string>();
  const files = filesOf(positionals, left);
  // NOTE: One passed by name too was read.
  for (const named of positionals) {
    left.delete(resolve(named));
  }
  for (const line of leftLines(left)) {
    write(`${line}\n`);
  }
  if (values.upgrade) {
    return upgradeRun(files, values.dry, write);
  }
  const given = values.module === undefined ? undefined : resolve(values.module);
  // NOTE: Read before the run writes anything.
  const printing = usagesOf(files);
  const { installs, users, wrappers } = installsOf(files, given, printing);
  // NOTE: A run that finds no Day.js use writes no module, even with `--module`.
  const uses = installs.length > 0 || users.length > 0;
  const several =
    new Set([...files, ...(given === undefined ? [] : [given])].map(packageOf)).size > 1;
  let plans: Plan[] = [];
  let modules: Record<string, string> | undefined;
  let foreign: Record<string, Record<string, string>> | undefined;
  let module: string | undefined;
  if (several) {
    ({ plans, modules, foreign } = perPackage(
      files,
      installs,
      users,
      wrappers,
      given,
      positionals
    ));
    module = plans.length === 1 ? plans[0]!.module : undefined;
  } else if (uses) {
    const extending = installs.filter(({ needed }) => !needed);
    const first = firstInstall(extending) ?? firstInstall(users);
    const importers = [...extending, ...users].map(({ file }) => file);
    module =
      given ?? (first && (earlierModule(importers, positionals) ?? placeOf(first.file, files)));
    if (module !== undefined) {
      plans = [{ module, installs }];
    }
  }
  const directory = plans.find(
    (plan) => existsSync(plan.module) && statSync(plan.module).isDirectory()
  );
  if (directory) {
    write(
      `${directory.module} is a directory: choose a file with --module, nothing was changed.\n`
    );
    return 1;
  }
  const written = plans.map(planned);
  // NOTE: Written first: when one can't be, no file of the run was changed.
  for (const { module: path, outcome, source, missing } of written) {
    if (
      (outcome === "write" ||
        outcome === "update" ||
        (outcome === "edited" && missing.length > 0)) &&
      !values.dry
    ) {
      try {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, source);
      } catch (error) {
        write(`Couldn't write ${path}: ${(error as Error).message}. Nothing was changed.\n`);
        return 1;
      }
    }
  }

  // NOTE: jscodeshift is CommonJS, its Runner is not part of the package's main export.
  const {
    run: runJscodeshift,
  }: {
    run: (
      transform: string,
      paths: string[],
      options: Record<string, string | string[] | boolean | number | object | undefined>
    ) => Promise<{ ok: number; nochange: number; skip: number; error: number }>;
  } = createRequire(import.meta.url)("jscodeshift/src/Runner.js");
  const folder = mkdtempSync(`${tmpdir()}/yugajs-migrate-`);
  const log = `${folder}/findings.jsonl`;
  appendFileSync(log, "");
  let result;
  let findings;
  try {
    // NOTE: `transform.ts` from a checkout, `transform.js` next to the built `cli.js` in the package.
    result = await runJscodeshift(
      fileURLToPath(
        new URL(`./transform.${import.meta.url.endsWith(".ts") ? "ts" : "js"}`, import.meta.url)
      ),
      // NOTE: Listed again: the module just written is one of them.
      filesOf(positionals),
      {
        parser: "tsx",
        extensions: "js,jsx,ts,tsx,mjs,cjs,mts,cts",
        ignorePattern: ["**/node_modules/**"],
        dry: values.dry,
        module: modules === undefined ? module : given,
        modules,
        foreign,
        wrappers,
        files,
        usage: printing,
        // NOTE: Node.js loads the transform itself (`require` of an ES module, types stripped in a
        // checkout), Babel's require hook isn't needed.
        babel: false,
        verbose: 0,
        log,
      }
    );
    // NOTE: The notes of the modules count with those of the files, when they are written.
    for (const { module: path, outcome } of written) {
      if (outcome === "write") {
        const notes = plans.find((plan) => plan.module === path)!.installs;
        for (const { elsewhere } of notes) {
          if (elsewhere) {
            appendFileSync(
              log,
              `${JSON.stringify({ file: path, line: 0, code: "custom-plugin" })}\n`
            );
          }
        }
      }
    }
    findings = readFileSync(log, "utf8");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }

  // NOTE: A module that exists gets no new comments: what they would say is printed.
  const carried = written.flatMap(({ module: path, outcome, findings: notes }) =>
    outcome === "write"
      ? notes
      : plans
          .find((plan) => plan.module === path)!
          .installs.filter(({ elsewhere }) => elsewhere)
          .map(({ skipped, file, line }) =>
            elsewhereNote(skipped!, `${relative(process.cwd(), file)}:${line}`)
          )
  );
  write(
    [
      "",
      `${values.dry ? "Would change" : "Changed"} ${result.ok} ${result.ok === 1 ? "file" : "files"}, ${result.nochange + result.skip} unchanged, ${result.error} failed.`,
      ...written.flatMap((each) => moduleLines(each, values.dry)),
      ...summarize(findings),
      ...outsideLines(outsideImporters(files, wrappers, module), module),
      ...(carried.length > 0
        ? ["Not carried over to the module:", ...carried.map((finding) => `  ${finding}`)]
        : []),
      "",
      "Your package.json is untouched: remove dayjs and add yugajs (for example `pnpm remove dayjs && pnpm add yugajs`).",
      "Search for TODO(yuga) to review the differences, see https://yuga.igan.dev/start/from-dayjs/",
      ...(files.some((path) => typescriptSource.test(path)) ? [invalidNote] : []),
      "",
    ].join("\n")
  );
  // NOTE: A hand-written module that lacks addons needs attention: the converted files import it.
  const lacking = written.some(
    ({ outcome, missing }) =>
      (outcome === "hand-written" || outcome === "edited") && missing.length > 0
  );
  return result.error > 0 || lacking ? 1 : 0;
};

/**
 * The codemod's CLI: returns the exit code, never throws.
 *
 * @param write - Where the output goes, stdout by default.
 */
export const main = async (
  argv: string[],
  write: (text: string) => void = (text) => void process.stdout.write(text)
): Promise<number> => {
  try {
    return await run(argv, write);
  } catch (error) {
    write(`@yugajs/codemod failed: ${(error as Error).stack ?? String(error)}\n`);
    return 1;
  }
};
