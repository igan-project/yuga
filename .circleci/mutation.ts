// NOTE: The mutation runs of CircleCI (`mutation.yml` weekly, `mutation-static.yml` monthly), split
// in parts that each fit a job's maximum runtime (1 hour on CircleCI's Free plan):
//
//   node ../../.circleci/mutation.ts <default|static> <concurrency> <parts> <part>   (in `packages/yugajs`)
//
// `default` is `pnpm mutation` (no static mutants), `static` is `pnpm mutation:static` (all of them,
// see `stryker.config.json`). `<part>` is 1 to `<parts>`. Every file Stryker mutates is in exactly
// one part, a big one split by lines. The parts are balanced by each file's cost: its lines, or what
// `mutation-costs.json` says (each run writes the costs it measured to `reports/mutation/costs.json`,
// to tune it). Stryker fails a run only when it can't run, never on the score (`break` is null).
//
// A run past `MUTATION_MINUTES` (50 by default) is interrupted before CircleCI would kill the job:
// Stryker saves the results it has to its incremental file, the job caches it and passes, and the
// next run tests what is left. Results are kept for mutants of this part only, so a part whose files
// changed (a source change moves pieces between parts) starts them over.
import { spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

/**
 * A file to mutate, or a range of its lines, and its cost.
 */
export interface Piece {
  readonly file: string;
  readonly from: number;
  readonly to: number;
  readonly cost: number;
}

/**
 * The lines where a file can be split: where a top-level statement (or the comment before it)
 * starts, a member of a top-level class, interface or namespace, and a statement of an addon's
 * `defineAddon` function (the recurrence addon's is most of its file, too much for one part).
 * Stryker mutates a node only when a range holds all of it, so a cut inside a function would leave
 * its own mutants (its body removed, say) in no part. A class or namespace body has none; an
 * addon's function has that one, which every test of the addon catches. The source is formatted
 * (`oxfmt`): such a line starts at the first column (a member at the third, a statement of an addon
 * at the fifth), after a blank line.
 */
export function statements(text: string): number[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  let members = false;
  let addon = false;

  for (const [index, line] of lines.entries()) {
    const blank = index > 0 && lines[index - 1] === "";

    // NOTE: A top-level line of code (not a comment) says whether the lines after it are members, or
    // an addon's statements.
    if (/^[^\s})\]*/]/.test(line)) {
      members = /^(export )?(default )?(declare )?(abstract )?(class|interface|namespace)\b/.test(
        line
      );
      addon = /\bdefineAddon\b.*\(\{?$/.test(line);
    }

    if (blank && /^[^\s})\]*]/.test(line)) starts.push(index + 1);
    else if (blank && members && /^ {2}[^\s})\]*]/.test(line)) starts.push(index + 1);
    else if (blank && addon && /^ {4}[^\s})\]*]/.test(line)) starts.push(index + 1);
  }

  return starts;
}

/**
 * The weight of each line: 0 in a type-only top-level statement (`declare`, `interface`, `type`),
 * which has no mutants, 1 elsewhere.
 */
export function weights(text: string): number[] {
  const lines = text.split("\n");
  let weight = 1;

  return lines.map((line) => {
    if (/^[^\s})\]*/]/.test(line))
      weight = /^(export )?(declare |interface |type )/.test(line) ? 0 : 1;

    return weight;
  });
}

/**
 * The pieces of the files: a file whole, or one that costs more than `limit` split at its
 * statements (see `statements`), each piece as many of them as fit in `limit`. A statement that
 * costs more is a piece alone. A file's cost is spread over its lines by their `weights`.
 */
export function pieces(
  files: ReadonlyArray<{
    readonly file: string;
    readonly cost: number;
    readonly weights: ReadonlyArray<number>;
    readonly statements: ReadonlyArray<number>;
  }>,
  limit: number
): Piece[] {
  return files.flatMap(({ file, cost, weights: perLine, statements: starts }) => {
    const lines = perLine.length;
    const total = perLine.reduce((sum, weight) => sum + weight, 0);
    // NOTE: The cost of lines `from` to `to - 1` (1-based).
    const costOf = (from: number, to: number) =>
      total &&
      (cost * perLine.slice(from - 1, to - 1).reduce((sum, weight) => sum + weight, 0)) / total;
    const result: Piece[] = [];
    let from = 1;

    if (cost <= limit) return [{ file, from: 1, to: lines, cost }];

    for (const [index, start] of starts.entries()) {
      const next = starts[index + 1] ?? lines + 1;

      // NOTE: Cuts before `start` when the statement from it would take the piece past the limit.
      if (start > from && costOf(from, next) > limit) {
        result.push({ file, from, to: start - 1, cost: costOf(from, start) });
        from = start;
      }
    }

    result.push({ file, from, to: lines, cost: costOf(from, lines + 1) });

    return result;
  });
}

/**
 * The pieces in `count` parts of about the same cost: the costliest piece first, each into the
 * cheapest part so far (the first one on a tie). The same input always gives the same parts.
 */
export function partition(all: ReadonlyArray<Piece>, count: number): Piece[][] {
  const parts = Array.from({ length: count }, () => {
    const placed: Piece[] = [];

    return { cost: 0, pieces: placed };
  });
  const sorted = all.toSorted(
    (a, b) => b.cost - a.cost || a.file.localeCompare(b.file) || a.from - b.from
  );

  for (const piece of sorted) {
    const cheapest = parts.reduce((best, part) => (part.cost < best.cost ? part : best));

    cheapest.cost += piece.cost;
    cheapest.pieces.push(piece);
  }

  return parts.map((part) =>
    part.pieces.toSorted((a, b) => a.file.localeCompare(b.file) || a.from - b.from)
  );
}

/**
 * The pieces of a part as Stryker's `--mutate` patterns: a file, or a file's lines.
 */
export function patterns(part: ReadonlyArray<Piece>, lines: (file: string) => number): string[] {
  return part.map(({ file, from, to }) =>
    from === 1 && to === lines(file) ? file : `${file}:${from}-${to}`
  );
}

/**
 * Every file `stryker.config.json` mutates, its lines and its cost.
 */
function sources(costs: Readonly<Record<string, number>>) {
  return globSync("src/**/*.ts")
    .filter((file) => !file.startsWith("src/declarations/") && !file.endsWith(".d.ts"))
    .toSorted()
    .map((file) => {
      const text = readFileSync(file, "utf8");
      const perLine = weights(text);

      return {
        file,
        lines: perLine.length,
        cost: costs[file] ?? perLine.reduce((sum, weight) => sum + weight, 0),
        weights: perLine,
        statements: statements(text),
      };
    });
}

/**
 * The mutants tested of those to test, on the last progress line of a chunk of Stryker's output.
 * null when it has none.
 */
export function progress(output: string): { tested: number; total: number } | null {
  const last = [...output.matchAll(/(\d+)\/(\d+) (?:Mutants )?tested/g)].at(-1);

  return last ? { tested: Number(last[1]), total: Number(last[2]) } : null;
}

/**
 * A run's exit code and what it says it tested. Running out of time is no failure, as long as it
 * tested something (the next run goes on from there).
 */
export function outcome(run: {
  readonly status: number | null;
  readonly interrupted: boolean;
  readonly tested: number;
  readonly total: number;
}): { code: number; message: string } {
  const { status, interrupted, tested, total } = run;
  const count = `${tested} of ${total} mutants tested (${total ? Math.floor((tested / total) * 100) : 0}%)`;

  // NOTE: Stryker's last progress line can be behind (10 s), or missing for a quick run.
  if (status === 0) return { code: 0, message: "Finished: every mutant of the part has a result." };

  if (!interrupted) return { code: status ?? 1, message: `Stryker failed: ${count}.` };

  return tested
    ? {
        code: 0,
        message: `Stopped at the time limit: ${count}. Their results are saved, the next run goes on from there.`,
      }
    : { code: 1, message: "Stopped at the time limit before any mutant was tested." };
}

/**
 * Runs Stryker in `packages/yugajs`, interrupting it after `minutes`: on SIGINT it saves what it
 * has to its incremental file. Its script, not `pnpm`, which would pass the signal on twice (the
 * second one makes Stryker quit without saving).
 */
async function stryker(args: string[], minutes: number, replay: string) {
  const child = spawn(
    process.execPath,
    ["node_modules/@stryker-mutator/core/bin/stryker.js", ...args],
    {
      stdio: ["ignore", "pipe", "inherit"],
    }
  );
  let interrupted = false;
  let last = { tested: 0, total: 0 };
  const timers = [
    setTimeout(() => {
      interrupted = true;
      console.log(`\n${replay}\nTime limit of ${minutes} minutes, interrupting Stryker.`);
      child.kill("SIGINT");
    }, minutes * 60_000),
    setTimeout(() => child.kill("SIGKILL"), (minutes + 3) * 60_000),
  ];

  child.stdout.on("data", (chunk: Buffer) => {
    process.stdout.write(chunk);
    last = progress(chunk.toString()) ?? last;
  });

  const status = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });

  for (const timer of timers) clearTimeout(timer);

  return { status, interrupted, ...last };
}

async function main([mode, concurrency, total, selected]: string[]): Promise<number> {
  const count = Number(total);
  const part = Number(selected);

  if (
    (mode !== "default" && mode !== "static") ||
    !Number.isInteger(Number(concurrency)) ||
    !Number.isInteger(count) ||
    !Number.isInteger(part) ||
    part < 1 ||
    part > count
  ) {
    console.error(
      "Usage: node ../../.circleci/mutation.ts <default|static> <concurrency> <parts> <part>"
    );

    return 2;
  }

  const costs: Record<string, number> = existsSync("../../.circleci/mutation-costs.json")
    ? JSON.parse(readFileSync("../../.circleci/mutation-costs.json", "utf8"))
    : {};
  const files = sources(costs);
  const cost = files.reduce((sum, file) => sum + file.cost, 0);
  const parts = partition(pieces(files, cost / count), count);
  const lengths = new Map(files.map(({ file, lines }) => [file, lines]));
  const mutate = patterns(parts[part - 1]!, (file) => lengths.get(file)!).join(",");
  const script = mode === "static" ? "mutation:static" : "mutation";
  const config = mode === "static" ? ["stryker.static.config.mjs"] : [];
  const start = performance.now();

  const replay = `Part ${part} of ${count}. Replay: pnpm ${script} --mutate '${mutate}'`;

  console.log(replay);

  const run = await stryker(
    ["run", ...config, "--concurrency", concurrency!, "--mutate", mutate],
    Number(process.env["MUTATION_MINUTES"] || 50),
    replay
  );
  const { code, message } = outcome(run);
  const incremental = "reports/stryker-incremental.json";

  // NOTE: An interrupted run writes no report, its results so far are in the incremental file.
  if (run.interrupted && existsSync(incremental)) {
    mkdirSync("reports/mutation", { recursive: true });
    copyFileSync(incremental, "reports/mutation/partial.json");
  }

  writeCosts((performance.now() - start) / 1000);
  // NOTE: The replay command again: CircleCI keeps the end of a long step's output only, and
  // `issues.ts` reads it from there.
  console.log(`\n${replay}\nPart ${part} of ${count}. ${message}`);

  return code;
}

/**
 * Writes `reports/mutation/costs.json`, what the run measured: the part's time and each file's
 * mutants (static ones apart, each reruns the whole unit project), to tune `mutation-costs.json`.
 */
function writeCosts(seconds: number) {
  const report = "reports/mutation/mutation.json";

  if (!existsSync(report)) return;

  const {
    files,
  }: {
    files: Record<string, { mutants: ReadonlyArray<{ static?: boolean; status: string }> }>;
  } = JSON.parse(readFileSync(report, "utf8"));
  const perFile = Object.fromEntries(
    Object.entries(files).map(([file, { mutants }]) => [
      file,
      {
        mutants: mutants.length,
        static: mutants.filter((mutant) => mutant.static).length,
        ignored: mutants.filter((mutant) => mutant.status === "Ignored").length,
      },
    ])
  );

  mkdirSync("reports/mutation", { recursive: true });
  writeFileSync(
    "reports/mutation/costs.json",
    `${JSON.stringify({ seconds, files: perFile }, null, 2)}\n`
  );
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
