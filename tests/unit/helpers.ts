import { expect } from "vitest";
import { yuga } from "@/index.js";

/**
 * Wall-clock values in a time zone other than the system's.
 */
export const zoned = (wall: string, zone: string): yuga.Yuga =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));

/**
 * The `Temporal` cache of an instance, `undefined` until it's built.
 */
export const temporalCache = (instance: yuga.Yuga): unknown =>
  (instance as unknown as { $d: unknown }).$d;

/**
 * The clock of `checkRatio`, the one in the tests (compared only to itself), read before a test
 * fakes the timers (`vi.useFakeTimers` fakes `performance` too).
 */
// oxlint-disable-next-line no-restricted-properties -- both sides of `checkRatio` are timed on the same machine.
const now = performance.now.bind(performance);

/**
 * Checks that `slow` takes at most `ratio` times as long as `fast` on this machine: a check of how
 * the time grows (with the input, or past the range of dates), not of how fast the machine is. Each
 * is given a new index per call, for inputs a cache hasn't seen.
 *
 * `fast` runs until it adds up to 10 ms (a browser's timer can be 1 ms coarse), then `slow` runs as
 * many times, or until it takes `ratio` times as long. The best of five tries: a pause (GC, a
 * loaded runner) slows one try, a slow path every one of them.
 *
 * `slow` can be a list, each one is checked against the same `fast` runs.
 *
 * For a linear path, `slow` is `fast`'s input 8 times as long and `ratio` 24: linear is 8,
 * quadratic 64.
 */
export const checkRatio = (
  slow: ((index: number) => unknown) | ((index: number) => unknown)[],
  fast: (index: number) => unknown,
  ratio: number
): void => {
  // NOTE: Not under mutation testing (`MUTATION`, see `vitest.mutation.config.ts`), the same as the
  // cap sweeps of `recurrence.test.ts`: `mutation-setup.ts` freezes `performance.now` at 0, so `fast`
  // would double its runs up to 2 ** 20 (seconds, synchronous, past Vitest's timeout) and the ratio
  // would be 0 / 0, NaN. A mutant that makes a path slower is caught by Stryker's own timeout.
  if (import.meta.env["MUTATION"]) return;

  const slows = Array.isArray(slow) ? slow : [slow];
  let index = 0;
  let best = Infinity;

  for (let tries = 0; tries < 5 && best > ratio; tries++) {
    let count = 0;
    let start = now();
    let base = 0;

    // NOTE: Doubles the runs of `fast` (with the time of the earlier ones) until they add up to 10 ms.
    while (base < 10 && count < 2 ** 20) {
      for (let left = Math.max(count, 1); left; left--) fast(index++);
      count = Math.max(count * 2, 1);
      base = now() - start;
    }

    let worst = 0;

    // NOTE: Past the ratio, the rest of the list isn't run (this try failed).
    for (const run of slows) {
      if (worst > ratio) break;
      let taken = 0;

      start = now();

      for (let left = count; left && taken <= ratio * base; left--) {
        run(index++);
        taken = now() - start;
      }

      worst = Math.max(worst, taken / base);
    }

    best = Math.min(best, worst);
  }

  expect(
    best,
    "the time of the slow run over the fast one (past the ratio, at least)"
  ).toBeLessThanOrEqual(ratio);
};

type Inspect = (value: unknown) => string;

const { process } = <
  {
    process?: {
      versions?: { node?: string };
      getBuiltinModule?(id: "node:util"): { inspect: Inspect };
    };
  }
>(<unknown>globalThis);

/**
 * Node.js's `util.inspect` (what `console.log` prints), typed here since the project doesn't load
 * Node.js's types. `null` in a browser, so the tests that read it run in Node.js only
 * (`describe.runIf(inspect)`). In a Node.js without `process.getBuiltinModule` (before 20.16 and
 * 22.3) they fail rather than skip.
 */
export const inspect: Inspect | null = process?.versions?.node
  ? (process.getBuiltinModule?.("node:util").inspect ??
    (() => {
      throw new Error("util.inspect needs process.getBuiltinModule (Node.js 20.16 or 22.3)");
    }))
  : null;
