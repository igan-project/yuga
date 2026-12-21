#!/usr/bin/env node
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
               first dayjs.extend call). The extend calls move into it, and every dayjs import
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
 * The first pass: the `extend` calls of every file, in order. A file that doesn't parse is left to
 * the run, which reports it.
 */
const installsOf = (files: string[]): Install[] => {
  const jscodeshift = createRequire(import.meta.url)("jscodeshift") as typeof import("jscodeshift");
  const api = {
    jscodeshift,
    j: jscodeshift,
    stats: () => {},
    report: () => {},
  };
  const collect: Install[] = [];
  for (const path of files) {
    try {
      transform({ path, source: readFileSync(path, "utf8") }, api, { collect });
    } catch {
      // The run reports it.
    }
  }
  return collect;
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

export const main = async (argv: string[]): Promise<number> => {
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
    process.stdout.write(usage);
    return values.help ? 0 : 1;
  }

  // NOTE: jscodeshift is CommonJS, its Runner is not part of the package's main export.
  const { run } = createRequire(import.meta.url)("jscodeshift/src/Runner.js") as {
    run: (
      transform: string,
      paths: string[],
      options: Record<string, unknown>
    ) => Promise<{ ok: number; nochange: number; skip: number; error: number }>;
  };
  // NOTE: The module is next to the first `extend` call, or where `--module` says (then it is made
  // even with no `extend`). Without either, the files import yugajs itself.
  const installs = installsOf(filesOf(positionals));
  const first = installs[0];
  const module =
    values.module !== undefined ? resolve(values.module) : first && defaultModule(first.file);
  const source = module === undefined ? undefined : buildModule(installs);
  if (module !== undefined && existsSync(module) && readFileSync(module, "utf8") !== source) {
    process.stdout.write(
      `${module} already exists: choose another path with --module, nothing was changed.\n`
    );
    return 1;
  }
  const folder = mkdtempSync(`${tmpdir()}/yugajs-codemod-`);
  const log = `${folder}/findings.jsonl`;
  appendFileSync(log, "");
  const result = await run(fileURLToPath(new URL("./transform.ts", import.meta.url)), positionals, {
    parser: "tsx",
    extensions: "js,jsx,ts,tsx,mjs,cjs,mts,cts",
    ignorePattern: ["**/node_modules/**"],
    dry: values.dry,
    module,
    babel: true,
    verbose: 0,
    log,
  });
  if (module !== undefined && source !== undefined && !values.dry) {
    writeFileSync(module, source);
  }
  const findings = readFileSync(log, "utf8");
  rmSync(folder, { recursive: true, force: true });

  process.stdout.write(
    [
      "",
      `${values.dry ? "Would change" : "Changed"} ${result.ok} ${result.ok === 1 ? "file" : "files"}, ${result.nochange + result.skip} unchanged, ${result.error} failed.`,
      ...(module === undefined
        ? []
        : [`${values.dry ? "Would write" : "Wrote"} the configured module ${module}`]),
      ...summarize(findings),
      "",
      "Your package.json is untouched: remove dayjs and add yugajs (for example `pnpm remove dayjs && pnpm add yugajs`).",
      "Search for TODO(yuga) to review the differences, see https://yuga.igan.dev/start/from-dayjs/",
      "",
    ].join("\n")
  );
  return result.error > 0 ? 1 : 0;
};

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  process.exitCode = await main(process.argv.slice(2));
}
