// NOTE: The coverage gate of the `test` job (`ci.yml`), after its Smarter Testing run
// (`circleci testsuite run "unit"`, see `test-suites.yml`). Vitest's own check (`perFile` thresholds,
// `vitest.config.ts`) fails on any subset of the test files, which is what CircleCI runs on a rerun
// of failed tests or a split, so that run turns it off (`COVERAGE_THRESHOLDS=0`) and this checks
// the same rule on the coverage summary instead: every source file of the coverage's `include` (minus
// its `exclude`) has the thresholds of `vitest.unit.ts` in statements, branches, functions and
// lines. A source file the summary lacks fails too, as Vitest's `all` coverage reports it with 0%.
//
// It only gates a full run, the coverage of a subset says nothing about the files it didn't run: it
// compares the test files of the JUnit report with the unit project's (`vitest list`), and skips
// with a log line (exit 0) when the report lacks one, or lacks the report altogether.
//
//   node .circleci/coverage.ts [--junit test-results/unit.xml] [--summary coverage/coverage-summary.json]
import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { matchesGlob, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { coverageExclude, coverageInclude, coverageThresholds } from "../vitest.unit.ts";

export type Metric = keyof typeof coverageThresholds;
export type Summary = Readonly<Record<string, Readonly<Partial<Record<Metric, { pct: number }>>>>>;

const metrics = Object.keys(coverageThresholds) as readonly Metric[];

/**
 * The source files the coverage counts, relative to `root` with forward slashes.
 */
export const sourceFiles = (root: string): string[] =>
  coverageInclude
    .flatMap((pattern) => globSync(pattern, { cwd: root }))
    .map((file) => file.replaceAll(sep, "/"))
    .filter((file) => !coverageExclude.some((pattern) => matchesGlob(file, pattern)))
    .toSorted();

/**
 * The files under a threshold, one line each: the file and every metric below its threshold. A file
 * the summary lacks (or lacks a metric of) is one.
 */
export const failures = (
  summary: Summary,
  files: readonly string[],
  root: string,
  thresholds: Readonly<Record<Metric, number>> = coverageThresholds
): string[] => {
  const byFile = new Map(
    Object.entries(summary).map(([path, entry]) => [
      relative(root, path).replaceAll(sep, "/"),
      entry,
    ])
  );

  return files.flatMap((file) => {
    const entry = byFile.get(file);

    if (!entry) {
      return [`${file}: not in the coverage summary (no test imports it)`];
    }

    const low = metrics.flatMap((metric) => {
      const pct = entry[metric]?.pct;

      return typeof pct === "number" && pct >= thresholds[metric]
        ? []
        : [`${metric} ${pct === undefined ? "missing" : `${pct}%`} < ${thresholds[metric]}%`];
    });

    return low.length > 0 ? [`${file}: ${low.join(", ")}`] : [];
  });
};

/**
 * The test files of a JUnit report: its `<testsuite name="…">`s (Vitest names each one after its
 * file).
 */
export const reportedFiles = (xml: string): Set<string> =>
  new Set(
    [...xml.matchAll(/<testsuite name="([^"]*)"/g)].map(([, name]) =>
      (name ?? "").replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&apos;", "'")
    )
  );

/**
 * The test files the report lacks, none for a full run.
 */
export const missingFiles = (all: readonly string[], reported: ReadonlySet<string>): string[] =>
  all.filter((file) => !reported.has(file));

/**
 * The unit project's test files, `vitest list` without its project label.
 */
const listUnitFiles = (root: string): string[] =>
  execFileSync("pnpm", ["exec", "vitest", "list", "--filesOnly", "--project=unit"], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
  })
    .split("\n")
    .map((line) => line.replace(/^\[unit\] /, "").trim())
    .filter(Boolean);

/**
 * A command line option's value, or its fallback.
 */
const arg = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(name);

  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};

const main = (): number => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const junit = arg("--junit", "test-results/unit.xml");
  const summaryFile = arg("--summary", "coverage/coverage-summary.json");

  if (!existsSync(junit)) {
    console.log(`coverage: skipped, no JUnit report at ${junit} (the tests didn't run).`);

    return 0;
  }

  const missing = missingFiles(listUnitFiles(root), reportedFiles(readFileSync(junit, "utf8")));

  if (missing.length > 0) {
    console.log(
      `coverage: skipped, not a full run (${missing.length} unit test files weren't run, e.g. ${missing[0]}): the thresholds gate full runs only.`
    );

    return 0;
  }

  if (!existsSync(summaryFile)) {
    console.error(`coverage: no coverage summary at ${summaryFile} (a full run writes it).`);

    return 1;
  }

  const summary = JSON.parse(readFileSync(summaryFile, "utf8")) as Summary;
  const files = sourceFiles(root);
  const failed = failures(summary, files, root);

  if (failed.length > 0) {
    console.error(
      `coverage: ${failed.length} of ${files.length} source files are under a threshold:`
    );

    for (const line of failed) {
      console.error(`  ${line}`);
    }

    return 1;
  }

  console.log(`coverage: all ${files.length} source files meet the thresholds.`);

  return 0;
};

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.exitCode = main();
}
