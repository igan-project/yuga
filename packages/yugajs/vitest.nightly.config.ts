import { defineConfig } from "vitest/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { nightBase, nightlyNows, parseNight, zones } from "./vitest.nightly.ts";
import { unit, unitTests } from "./vitest.unit.ts";

// NOTE: The nightly run (`pnpm test:nightly`, `.circleci/nightly.yml`): the unit tests on other days,
// in other time zones, with other fast-check seeds and in a shuffled order, each failing test
// retried. A failure that depends on the day, the time zone, the seed or the order is a bad test (or
// a bug), one that passes on a retry is flaky: `.circleci/junit.ts` reports it to Test Insights.
//
// One project per time zone and "now" (see `zones` and `nightlyNows` in `vitest.nightly.ts`), named
// `nightly:<zone>:<now>`, the same every night so each test's history builds up in the reports.
// `YUGA_NIGHT` (`YYYY-MM-DD`, today in UTC by default) picks the instants and the seeds, and
// `YUGA_ZONE` runs one time zone only (each CircleCI job's). The log's first lines give the
// instants, the seeds and the command that replays the run:
//
//   YUGA_NIGHT=2026-12-25 YUGA_ZONE=UTC pnpm test:nightly [--project "nightly:UTC:leap-day"]
//
// Each project sets `TZ` (Node.js applies it when the worker sets it, before any test file runs),
// and `YUGA_NOW` and `FC_SEED` for `tests/unit/setup.ts`. Vitest takes `sequence.seed` from the
// root config only, so every project of a run shares one order: the night's and the time zone's,
// another in each time zone's job.
const text = process.env["YUGA_NIGHT"] || new Date().toISOString().slice(0, 10);
const night = parseNight(text);
const only = process.env["YUGA_ZONE"];
const names = Object.keys(zones);

// NOTE: A date that isn't one, or a time zone the run doesn't have, would run other days, or
// nothing, and pass. Either fails before any test runs.
if (!night) throw new Error(`YUGA_NIGHT: "${text}" isn't a date (YYYY-MM-DD).`);

if (only !== undefined && !names.includes(only))
  throw new Error(`YUGA_ZONE: "${only}" isn't a time zone of the nightly run (\`zones\`).`);

const base = nightBase(night);
const seed = base * 100 + (only === undefined ? 0 : names.indexOf(only) + 1);
const projects = (only === undefined ? names : [only]).flatMap((zone) =>
  nightlyNows(zone, night).map(({ name, instant }, index) => ({
    resolve: unit.resolve,
    test: {
      // NOTE: The library's tests only, not the nightly run's own (`tests/ci/nightly.test.ts`).
      include: unitTests,
      setupFiles: unit.test.setupFiles,
      name: `nightly:${zone}:${name}`,
      env: { TZ: zone, YUGA_NOW: instant, FC_SEED: String(base * 100 + index) },
      sequence: { shuffle: { tests: true } },
      retry: 2,
    },
  }))
);

const replay = `YUGA_NIGHT=${night}${only === undefined ? "" : ` YUGA_ZONE=${only}`} pnpm test:nightly`;

/**
 * The run's instants, seeds and replay command: printed first, and written to `YUGA_NIGHTLY_META`
 * when it's set (each CircleCI job's, for the issues of `.circleci/issues.ts`).
 */
const meta = () => {
  console.log(
    [
      `Nightly run of ${night}, --sequence.seed=${seed}. Replay: ${replay}`,
      ...projects.map(
        ({ test: { name, env } }) => `  ${name}: YUGA_NOW=${env.YUGA_NOW} FC_SEED=${env.FC_SEED}`
      ),
    ].join("\n")
  );

  const file = process.env["YUGA_NIGHTLY_META"];

  if (!file) return;

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    JSON.stringify({
      night: night.toString(),
      seed,
      replay,
      projects: Object.fromEntries(
        projects.map(({ test: { name, env } }) => [
          name,
          { zone: env.TZ, now: env.YUGA_NOW, fcSeed: env.FC_SEED },
        ])
      ),
    })
  );
};

export default defineConfig({
  test: {
    projects,
    sequence: { shuffle: { files: true, tests: true }, seed },
    // NOTE: `meta` from a reporter, so it runs once (Vitest loads the config twice). CI passes
    // `--outputFile.junit` (one report per time zone) and `FLAKY_JUNIT_FILE`. The Flakiness.io report
    // is CI's only (`CIRCLECI`), a local run doesn't write it.
    reporters: [
      { onInit: meta },
      "default",
      "../../.circleci/junit.ts",
      "./tests/shared/unique-names.ts",
      ...(process.env["CIRCLECI"] ? ["../../.circleci/flakiness.ts"] : []),
    ],
  },
});
