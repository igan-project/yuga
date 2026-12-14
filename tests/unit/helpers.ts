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

    for (const run of slows) {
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
