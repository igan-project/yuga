// NOTE: Mutation testing only (`vitest.mutation.config.ts`). A mutant that slows the code down
// would fail the tests that time a call (`performance.now() - start` under a bound, or the ratio of
// two timings in `duration-format.test.ts`) and count as caught, when no test checks what it
// changed. A frozen clock makes every timing 0 ms, those tests then check only their results. A
// mutant that never ends is still caught, by Stryker's timeout. Vitest reads its own clock before
// this runs. (fast-check's seed is already fixed for every run, see `setup.ts`.)
Object.defineProperty(performance, "now", { configurable: true, value: () => 0 });
