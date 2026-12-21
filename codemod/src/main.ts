import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { buildModule, defaultModule, type Install } from "./module.ts";
import transform from "./transform.ts";

const usage = `Usage: yugajs-codemod <paths...> [--module <path>] [--dry]

Moves Day.js code to yugajs: rewrites the imports, the plugin setup and the types, and leaves
"// TODO(yuga): ..." where the behavior differs.

  <paths>      Files or folders (.js .jsx .ts .tsx .mjs .cjs .mts .cts), node_modules is skipped.
  --module, -m Where to write the configured module (default: yuga.ts, or yuga.js, next to the
               first dayjs.extend call, else the first file that uses Day.js). The extend calls move into it, and every dayjs import
               imports it.
  --dry, -d    Don't write anything, only show what would change.
  --help, -h   Show this.
`;

const extensions = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/**
 * The files under the paths the codemod reads, in a stable order, `node_modules` skipped.
 */
const filesOf = (paths: string[]): string[] => {
  const files: string[] = [];
  const visit = (path: string): void => {
    if (!existsSync(path)) {
      return;
    }
    if (statSync(path).isDirectory()) {
      for (const name of readdirSync(path).toSorted()) {
        if (name !== "node_modules") {
          visit(join(path, name));
        }
      }
    } else if (extensions.test(path)) {
      files.push(resolve(path));
    }
  };
  paths.forEach(visit);
  return files;
};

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

const installsOf = (files: string[]): { installs: Install[]; users: Install[] } => {
  const jscodeshift = createRequire(import.meta.url)("jscodeshift") as typeof import("jscodeshift");
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: noop,
    report: noop,
  };
  const collect: Install[] = [];
  const users: Install[] = [];
  for (const path of files) {
    // NOTE: A file that fails partway adds none of its installs, the run reports it.
    const own: Install[] = [];
    try {
      const output = transform({ path, source: readFileSync(path, "utf8") }, api, { collect: own });
      collect.push(...own);
      if (output !== undefined) {
        users.push({ file: path, line: 0, conditional: false });
      }
    } catch {
      // The run reports it.
    }
  }
  return { installs: collect, users };
};

/**
 * What the codemod flagged: the findings the transform logs, counted by kind.
 */
const summarize = (log: string): string[] => {
  const counts = new Map<string, number>();
  for (const line of log.split("\n").filter(Boolean)) {
    const { code } = JSON.parse(line) as { code: string };
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  return [
    `${total} TODO(yuga) ${total === 1 ? "comment" : "comments"} to review${total > 0 ? ":" : "."}`,
    ...[...counts].toSorted((a, b) => b[1] - a[1]).map(([code, count]) => `  ${count} x ${code}`),
  ];
};

const run = async (argv: string[], write: (text: string) => void): Promise<number> => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dry: { type: "boolean", short: "d", default: false },
      module: { type: "string", short: "m" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help || positionals.length === 0) {
    write(usage);
    return values.help ? 0 : 1;
  }

  // NOTE: The module is next to the first `extend` call, or where `--module` says. With no `extend`
  // it is next to the first file that uses Day.js: Day.js's core methods are addons in yugajs.
  const { installs, users } = installsOf(filesOf(positionals));
  const first = firstInstall(installs.filter(({ needed }) => !needed)) ?? firstInstall(users);
  const module =
    values.module !== undefined ? resolve(values.module) : first && defaultModule(first.file);
  const built = module === undefined ? undefined : buildModule(installs, module);
  if (module !== undefined && existsSync(module)) {
    if (statSync(module).isDirectory()) {
      write(`${module} is a directory: choose a file with --module, nothing was changed.\n`);
      return 1;
    }
    if (readFileSync(module, "utf8") !== built?.source) {
      write(`${module} already exists: choose another path with --module, nothing was changed.\n`);
      return 1;
    }
  }
  // NOTE: Written first: when it can't be, nothing else was changed.
  if (module !== undefined && built !== undefined && !values.dry) {
    try {
      mkdirSync(dirname(module), { recursive: true });
      writeFileSync(module, built.source);
    } catch (error) {
      write(`Couldn't write ${module}: ${(error as Error).message}. Nothing was changed.\n`);
      return 1;
    }
  }

  // NOTE: jscodeshift is CommonJS, its Runner is not part of the package's main export.
  const { run: runJscodeshift } = createRequire(import.meta.url)("jscodeshift/src/Runner.js") as {
    run: (
      transform: string,
      paths: string[],
      options: Record<string, unknown>
    ) => Promise<{ ok: number; nochange: number; skip: number; error: number }>;
  };
  const folder = mkdtempSync(`${tmpdir()}/yugajs-codemod-`);
  const log = `${folder}/findings.jsonl`;
  appendFileSync(log, "");
  let result;
  let findings;
  try {
    result = await runJscodeshift(
      fileURLToPath(new URL("./transform.ts", import.meta.url)),
      positionals,
      {
        parser: "tsx",
        extensions: "js,jsx,ts,tsx,mjs,cjs,mts,cts",
        ignorePattern: ["**/node_modules/**"],
        dry: values.dry,
        module,
        babel: true,
        verbose: 0,
        log,
      }
    );
    findings = readFileSync(log, "utf8");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }

  write(
    [
      "",
      `${values.dry ? "Would change" : "Changed"} ${result.ok} ${result.ok === 1 ? "file" : "files"}, ${result.nochange + result.skip} unchanged, ${result.error} failed.`,
      ...(module === undefined
        ? []
        : [`${values.dry ? "Would write" : "Wrote"} the configured module ${module}`]),
      ...summarize(findings),
      ...(built && built.findings.length > 0
        ? ["Not carried over to the module:", ...built.findings.map((finding) => `  ${finding}`)]
        : []),
      "",
      "Your package.json is untouched: remove dayjs and add yugajs (for example `pnpm remove dayjs && pnpm add yugajs`).",
      "Search for TODO(yuga) to review the differences, see https://yuga.igan.dev/start/from-dayjs/",
      "",
    ].join("\n")
  );
  return result.error > 0 ? 1 : 0;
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
    write(`yugajs-codemod failed: ${(error as Error).stack ?? String(error)}\n`);
    return 1;
  }
};
