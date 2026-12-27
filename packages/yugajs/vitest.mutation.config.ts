import { defineConfig } from "vitest/config";
import { unit } from "./vitest.unit.ts";

// NOTE: The Vitest config of mutation testing (`stryker.config.json`, `pnpm mutation`): the unit
// project alone. Stryker's Vitest runner has no browser mode, the bundle tests import `dist` (not
// the mutated source), and benchmarks and type tests check no behavior.
export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    setupFiles: [...unit.test.setupFiles, "tests/unit/mutation-setup.ts"],
    // NOTE: Tests that sweep a cap skip when it's set: instrumented, they take over Vitest's 5 s.
    // NOTE: `CONFLICT_RUNS`: the random pairs of the conflicts test of `recurrence.test.ts` (800 by
    // default), 8 s a run uninstrumented and 15 times that instrumented, over half of part 1's dry run.
    env: { ...unit.test.env, MUTATION: "1", CONFLICT_RUNS: "100" },
    // NOTE: Instrumented, the slowest tests (the property sweeps of chronology, a rule's COUNT up to
    // 9999) take far longer than the default 5 s: on CircleCI one passed 30 s and failed a part's
    // initial run, and a mutant counts as caught when a test only times out. A mutant that never ends
    // is caught by Stryker's own timeout, from each test's measured time. Mutation runs only, the
    // other projects keep 5 s.
    testTimeout: 120_000,
  },
});
