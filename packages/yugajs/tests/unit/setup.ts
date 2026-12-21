// NOTE: Unit and browser project setup (see `vitest.config.ts`), the fast-check configuration of every
// property (`test.prop` from `@fast-check/vitest`, the shared arbitraries are in `arbitraries.ts`).
// The fixed seed makes every run generate the same values, `numRuns` is the default, most
// properties pick their own. Example-based tests keep Vitest's `it`: the `it` and `test` of
// `@fast-check/vitest` run a plain test `numRuns` times.
//
// A failing property prints its seed and the path of the shrunk counterexample:
//
//   Property failed after 12 tests
//   { seed: 20261202, path: "11:3:0", endOnFailure: true }
//   Counterexample: [8640000000000000, "UTC"]
//
// To replay it, pass both to that property, `test.prop([...], { seed: 20261202, path: "11:3:0" })`,
// it then runs the counterexample alone. To explore other values, change the seed here (or pass
// another `seed` to one property), and add what it finds to the property's `examples`.
//
// The nightly run (`vitest.nightly.config.ts`) sets the environment variables below, pull requests
// don't:
//
// - `FC_SEED`: another seed (the night's and the run's), replayed with the night's date.
// - `YUGA_NOW`: today's date and time (an ISO 8601 string), for the tests that read now. Only `Date`
//   is faked, timers and `performance` stay real. A test that fakes the timers itself replaces it,
//   and the next test gets it back.
import * as fc from "fast-check";
import { afterEach, beforeEach, vi } from "vitest";

const env: Record<string, string | undefined> =
  (<{ process?: { env: Record<string, string> } }>globalThis).process?.env ?? {};

fc.configureGlobal({ seed: Number(env["FC_SEED"]) || 20_261_202, numRuns: 100 });

const now = env["YUGA_NOW"] ? new Date(env["YUGA_NOW"]) : null;

if (now && !Number.isNaN(+now)) {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now });
  });

  afterEach(() => {
    vi.useRealTimers();
  });
}
