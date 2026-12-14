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
    env: { ...unit.test.env, MUTATION: "1" },
    // NOTE: Instrumented, the slowest tests (the property sweeps of chronology) take longer than the
    // default 5 s. Mutation runs only, the other projects keep 5 s.
    testTimeout: 10_000,
  },
});
