#!/usr/bin/env node
import { appendFileSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const usage = `Usage: yugajs-codemod <paths...> [--dry]

Moves Day.js code to yugajs: rewrites the imports, the plugin setup and the types, and leaves
"// TODO(yuga): ..." where the behavior differs.

  <paths>      Files or folders (.js .jsx .ts .tsx .mjs .cjs .mts .cts), node_modules is skipped.
  --dry, -d    Don't write anything, only show what would change.
  --help, -h   Show this.
`;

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
  const folder = mkdtempSync(`${tmpdir()}/yugajs-codemod-`);
  const log = `${folder}/findings.jsonl`;
  appendFileSync(log, "");
  const result = await run(fileURLToPath(new URL("./transform.ts", import.meta.url)), positionals, {
    parser: "tsx",
    extensions: "js,jsx,ts,tsx,mjs,cjs,mts,cts",
    ignorePattern: ["**/node_modules/**"],
    dry: values.dry,
    babel: true,
    verbose: 0,
    log,
  });
  const findings = readFileSync(log, "utf8");
  rmSync(folder, { recursive: true, force: true });

  process.stdout.write(
    [
      "",
      `${values.dry ? "Would change" : "Changed"} ${result.ok} ${result.ok === 1 ? "file" : "files"}, ${result.nochange + result.skip} unchanged, ${result.error} failed.`,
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
