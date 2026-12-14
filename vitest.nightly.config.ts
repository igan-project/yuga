import { defineConfig } from "vitest/config";
import { nightlyNows, parseNight, zones } from "./vitest.nightly.ts";
import { unit } from "./vitest.unit.ts";

// NOTE: The nightly run (`pnpm test:nightly`, `.circleci/nightly.yml`): the unit tests on other days,
// in other time zones, with other fast-check seeds and in a shuffled order, each failing test
// retried. A failure that depends on the day, the time zone, the seed or the order is a bad test (or
// a bug), one that passes on a retry is flaky: `.circleci/junit.ts` reports it to Test Insights.
//
// One project per time zone and "now" (see `zones` and `nightlyNows` in `vitest.nightly.ts`), named
// `nightly:<zone>:<now>-<local date>`. `YUGA_NIGHT` (`YYYY-MM-DD`, today in UTC by default) picks
// everything else, so a night is replayed by passing its date, and a run by picking its project:
//
//   YUGA_NIGHT=2026-12-25 pnpm test:nightly --project "nightly:UTC:*"
//
// Each project sets `TZ` (Node.js applies it when the worker sets it, before any test file runs),
// and `YUGA_NOW` and `FC_SEED` for `tests/unit/setup.ts`. The shuffle's seed is the night's, the
// same for every project: Vitest takes `sequence.seed` from the root config only.
const text = process.env["YUGA_NIGHT"] || new Date().toISOString().slice(0, 10);
const night = parseNight(text);

// NOTE: A date that isn't one would run other days, or none, and pass. It fails before any test runs.
if (!night) throw new Error(`YUGA_NIGHT: "${text}" isn't a date (YYYY-MM-DD).`);

const base = night.year * 10_000 + night.month * 100 + night.day;
const projects = Object.keys(zones).flatMap((zone) =>
  nightlyNows(zone, night).map(({ name, instant }, index) => ({
    resolve: unit.resolve,
    test: {
      include: unit.test.include,
      setupFiles: unit.test.setupFiles,
      name: `nightly:${zone}:${name}`,
      env: { TZ: zone, YUGA_NOW: instant, FC_SEED: String(base * 100 + index) },
      sequence: { shuffle: { tests: true } },
      retry: 2,
    },
  }))
);

export default defineConfig({
  test: {
    projects,
    sequence: { shuffle: { files: true, tests: true }, seed: base },
    // NOTE: CI passes `--outputFile.junit` (one report per time zone) and `FLAKY_JUNIT_FILE`.
    reporters: ["default", "./.circleci/junit.ts"],
  },
});
