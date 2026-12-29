import { resetAncestors } from "@/addons/locales/ancestor.js";
import { expect, onTestFinished, vi } from "vitest";
import { yuga, type yuga as Types } from "@/index.js";
import { forgetSystemZone } from "@/internal.js";
import { chainOf } from "@/shared/locale-chain.js";

/**
 * The clock of `checkRatio`, the one in the tests (compared only to itself), read before a test
 * fakes the timers (`vi.useFakeTimers` fakes `performance` too).
 */
// oxlint-disable-next-line no-restricted-properties -- both sides of `checkRatio` are timed on the same machine.
const now = performance.now.bind(performance);

/**
 * The milliseconds since `start`, to the nanosecond: a timer ticks in whole 0.1 ms (a browser's,
 * coarser when cross-origin isolated), and the difference of two large floats adds noise below that
 * (`100.00000000005` for `100`), which would put a run that took exactly `ratio` times as long past
 * it.
 */
const since = (start: number): number => Math.round((now() - start) * 1e6) / 1e6;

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
  slow: ((index: number) => void) | ((index: number) => void)[],
  fast: (index: number) => void,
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
      base = since(start);
    }

    let worst = 0;

    // NOTE: Past the ratio, the rest of the list isn't run (this try failed).
    for (const run of slows) {
      if (worst > ratio) break;
      let taken = 0;

      start = now();

      for (let left = count; left && taken <= ratio * base; left--) {
        run(index++);
        taken = since(start);
      }

      // NOTE: Rounded too: `3 / 0.3` is `10.000000000000002`.
      worst = Math.max(worst, Math.round((taken / base) * 1e6) / 1e6);
    }

    best = Math.min(best, worst);
  }

  expect(
    best,
    "the time of the slow run over the fast one (past the ratio, at least)"
  ).toBeLessThanOrEqual(ratio);
};

type Inspect = <T>(value: T) => string;

const { process } = <
  typeof globalThis & {
    process?: {
      env?: Record<string, string | undefined>;
      versions?: { node?: string };
      getBuiltinModule?(id: "node:util"): { inspect: Inspect };
    };
  }
>globalThis;

/**
 * Whether the tests run in Node.js (a browser has no `process`).
 */
export const isNode: boolean = Boolean(process?.versions?.node);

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

/**
 * Sets the system's time zone for the rest of the test, for the tests of a time zone's transitions
 * through the system's (an instance without a time zone of its own): the unit project runs in any
 * (`YUGA_TZ`). Node.js reads a runtime change of `TZ` (`Date`, `Intl` and `Temporal.Now`), yugajs's
 * cached id is forgotten, the test's end sets both back. A browser can't change its time zone (the
 * browser project's context pins it), there the test fails unless it's already the one asked for.
 */
export const useSystemZone = (zone: string): void => {
  const env = process?.env;

  // NOTE: Already set (a property sets it in each run), the end of the test sets it back once.
  if (env && env["TZ"] !== zone) {
    const before = env["TZ"];

    env["TZ"] = zone;
    // NOTE: yugajs caches the id of the system's time zone, a stale one can read a wall clock at
    // another epoch (#264, https://github.com/igan-project/yuga/issues/264).
    forgetSystemZone();
    onTestFinished(() => {
      if (before === undefined) delete env["TZ"];
      else env["TZ"] = before;
      forgetSystemZone();
    });
  }

  expect(Temporal.Now.timeZoneId(), "the system's time zone").toBe(zone);
};

/**
 * Makes yugajs's cached system time zone `zone` while the live one (`Date`, `Intl` and
 * `Temporal.Now`) stays the runner's, by stubbing where the id is read from once. A module that
 * still reads the live zone then disagrees with core.
 */
export const stubSystemZone = (zone: string | undefined): void => {
  const stub = vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue(<string>zone);
  // NOTE: core only trusts the id when `Date` has the same offsets, the stubbed `Date` has them.
  const offset = vi.spyOn(Date.prototype, "getTimezoneOffset").mockImplementation(function (
    this: Date
  ) {
    return (
      -new Temporal.ZonedDateTime(BigInt(this.getTime()) * 1_000_000n, <string>zone)
        .offsetNanoseconds / 6e10
    );
  });

  forgetSystemZone();
  yuga.tz.guess();
  stub.mockRestore();
  offset.mockRestore();
  onTestFinished(forgetSystemZone);
};

/**
 * Makes the system's time zone `zone` for `Date` (and `Intl`) while `Temporal` doesn't know it
 * (`Etc/Unknown`): core then reads every offset from `Date` (the Date-backed fallback), the same
 * rules as a named `zone`. The test's end sets both back.
 */
export const useDateBackedZone = (zone: string): void => {
  useSystemZone(zone);

  const stub = vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue("Etc/Unknown");

  forgetSystemZone();
  onTestFinished(() => {
    stub.mockRestore();
    forgetSystemZone();
  });
};

type Pack = Types.Pack;
const entries = import.meta.glob<{ default: yuga.LocalePack }>("../../src/locale/*.ts");

/**
 * The factory with the packs of a tag, from the entry of the first of its chain that has one
 * (`en-KE` has `en-001`'s): what a browser needs for the same text as CLDR's.
 */
export const packed = async <F extends { locale: (tag: string, packs: readonly Pack[]) => F }>(
  factory: F,
  tag: string
): Promise<F> => {
  const found = chainOf(tag)
    .map((name) => entries[`../../src/locale/${name}.ts`])
    .find((load) => load !== undefined);

  return factory.locale(tag, found ? (await found()).default.packs : []);
};

/**
 * What `Intl.DateTimeFormat` is in an older ICU while `run` runs: it says it supports every tag,
 * has the data of the ones it knows and resolves the others to their language (`en-FR` to `en`,
 * what the GTK build of WebKit does). It formats as the engine does.
 */
export const inOlder = <T>(known: string[], run: () => T): T => {
  const original = Intl.DateTimeFormat;

  class Older extends original {
    static override supportedLocalesOf = (tag: Intl.LocalesArgument): string[] => [<string>tag];
    private readonly tag: string;

    constructor(tag: string, options?: Intl.DateTimeFormatOptions) {
      super(tag, options);
      this.tag = tag;
    }

    override resolvedOptions(): Intl.ResolvedDateTimeFormatOptions {
      // NOTE: A formatter made without a locale is the engine's own.
      if (typeof this.tag !== "string") return super.resolvedOptions();

      const [name = ""] = this.tag.split("-u-");

      return {
        ...super.resolvedOptions(),
        locale: known.includes(name.toLowerCase()) ? this.tag : name.replace(/-.*/, ""),
      };
    }
  }

  Intl.DateTimeFormat = <never>Older;
  resetAncestors();

  try {
    return run();
  } finally {
    Intl.DateTimeFormat = original;
    resetAncestors();
  }
};

/**
 * A hand-written words pack of a parent, its names are the engine's for `tag`.
 */
export const parentPack = (
  tag: string,
  serves: string
): { kind: string; tag: string; serves: string } => ({ kind: "words", tag, serves });

/**
 * The offset in minutes, rounded to 15 minutes as Day.js's `utcOffset()`, `NaN` when invalid.
 */
export const utcOffsetOf = ({ offset }: { offset: string | null }): number => {
  if (offset === null) return NaN;

  const [hours = 0, minutes = 0, seconds = 0] = offset.slice(1).split(":").map(Number);
  const total = (offset.startsWith("-") ? -1 : 1) * (hours * 3600 + minutes * 60 + seconds);

  return -Math.round(-total / 900) * 15 + 0;
};
