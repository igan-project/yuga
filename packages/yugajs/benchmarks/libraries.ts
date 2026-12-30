import { type Yuga, yuga } from "yugajs";
import { TZDate, tz } from "@date-fns/tz";
import * as dateFnsFunctions from "date-fns";
import { fr } from "date-fns/locale";
import dayjs, { type Dayjs } from "dayjs";
import "dayjs/locale/fr.js";
import { DateTime, Settings } from "luxon";
import moment, { type Moment } from "moment";
import "moment/locale/fr.js";
import { Bench, type Task } from "tinybench";
import type { TestContext } from "vitest";

// NOTE: Benchmarks measure the production build: Vitest sets `NODE_ENV` to `"test"`, which keeps
// yugajs's development-only guards (a warning probe on `date.locale(tag)`, the inspect hooks) on
// the measured paths, and each reads `process.env` (bundlers replace it, Node.js doesn't).
process.env["NODE_ENV"] = "production";

// NOTE: Day.js's plugins are installed by each benchmark file, and yugajs's addons by building a
// factory with `yuga.with(...)`, only the ones its benchmarks use: a plugin wraps core methods
// (`advancedFormat` wraps `format`, `utc` wraps parsing and offsets), installing one a file doesn't
// use would slow every benchmark in it. Vitest runs each file in its own module graph, so one
// file's plugins don't reach another's.

// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

/**
 * NOTE: Vitest turns module exports into getters, destructure these once outside of the benchmarked
 * functions so the getter isn't part of the measurement.
 */
export const libraries: {
  yuga: typeof yuga;
  dayjs: typeof dayjs;
  DateTime: typeof DateTime;
  Settings: typeof Settings;
  moment: typeof moment;
} = { yuga, dayjs, DateTime, Settings, moment };

/**
 * NOTE: date-fns is plain functions over native `Date` (no instance, nothing to install), its whole
 * package plus `@date-fns/tz` and the French locale. Time zones go through `@date-fns/tz`'s
 * `TZDate`, a `Date` whose fields read in its time zone, which every function accepts. Its
 * benchmarks call these on the fixtures' own `Date`s, or on a `new TZDate(+date, zone)`.
 */
export const dateFns: typeof dateFnsFunctions & {
  TZDate: typeof TZDate;
  tz: typeof tz;
  fr: typeof fr;
} = { ...dateFnsFunctions, TZDate, tz, fr };

export const fixtures: {
  iso: string;
  date: Date;
  later: Date;
  zone: string;
  monthEnd: Date;
  dstDay: Date;
} = {
  iso: "2024-05-15T10:20:30.000Z",
  date: new Date(2024, 4, 15, 10, 20, 30, 40),
  later: new Date(2024, 4, 16, 10, 20, 30, 40),
  // NOTE: A time zone other than the system's, with DST.
  zone: "Europe/Berlin",
  monthEnd: new Date(2024, 0, 31, 10, 20, 30, 40),
  // NOTE: The day before the US springs forward, a DST day in the system time zone of the US.
  dstDay: new Date(2024, 2, 9, 2, 30),
};

/**
 * A date as an instance of each library with instances: yugajs, Day.js, luxon and Moment.js.
 */
type Instances<Y = Yuga> = [Y, Dayjs, DateTime, Moment];

/**
 * Each library's instance of a date, in the system's time zone, built once by a benchmark file
 * outside of its benchmarked functions.
 */
export const instances = <Y = Yuga>(value: Date, factory?: (value: Date) => Y): Instances<Y> => [
  factory ? factory(value) : <Y>yuga(value),
  dayjs(value),
  DateTime.fromJSDate(value),
  moment(value),
];

/**
 * Each library's instance in UTC, from `instances` (Day.js needs its `utc` plugin).
 */
export const inUTC = <Y extends { utc(): object }>([
  yugaDate,
  dayjsDate,
  luxonDate,
  momentDate,
]: Instances<Y>): Instances<Y> => [
  <Y>yugaDate.utc(),
  dayjsDate.utc(),
  luxonDate.toUTC(),
  momentDate.clone().utc(),
];

/**
 * Each library's instance in French, from `instances`.
 */
export const inFrench = <Y, F>(
  [, dayjsDate, luxonDate, momentDate]: Instances<Y>,
  yugaFrench: F
): Instances<F> => [
  yugaFrench,
  dayjsDate.locale("fr"),
  luxonDate.setLocale("fr"),
  momentDate.clone().locale("fr"),
];

/**
 * Reads one field of a benchmark's result, so the work a library defers is timed for every library:
 * yugajs builds the fields of a new instance when one is read (Moment.js reads its `Date`'s getters
 * then), Day.js and luxon when the instance is created. A result nobody reads would leave yugajs's
 * work out and charge the others for theirs. A date of any library reads its day of the month,
 * anything else (a string, a number, a duration) is returned as it is.
 */
// NOTE: Bound once, `settle` runs in every benchmarked function (see `libraries`).
const LuxonDateTime = DateTime;

const settle = <T>(result: T): T | number => {
  if (typeof result !== "object" || result === null) return result;
  // NOTE: date-fns's native `Date`s and `@date-fns/tz`'s `TZDate`s.
  if (result instanceof Date) return result.getDate();
  // NOTE: Day.js and Moment.js (yugajs: `day` is a property).
  if (typeof (<{ day?: number | (() => number) }>result).day === "number")
    return (<T & { day: number }>result).day;
  if (typeof (<{ date?: () => number }>result).date === "function") {
    return (<T & { date(): number }>result).date();
  }
  // NOTE: luxon's `DateTime`.
  if (result instanceof LuxonDateTime) return result.day;
  // NOTE: js-joda's `ZonedDateTime`, `LocalDateTime` and `LocalDate` (an `Instant` has no fields).
  if (typeof (<{ dayOfMonth?: () => number }>result).dayOfMonth === "function") {
    return (<T & { dayOfMonth(): number }>result).dayOfMonth();
  }

  return result;
};

/**
 * Collects garbage when `gc` is exposed (it is in the benchmark project), so a group of benchmarks
 * starts without the garbage of the one before (its own warmup makes new garbage).
 */
const collect = (): void => (<{ gc?: () => void }>globalThis).gc?.();

/**
 * NOTE: `BENCH_CHECK=1` (`pnpm bench:check`, CI's `test-bundle` job) calls every benchmarked
 * function once and measures nothing, so a benchmark that throws fails the pull request that breaks
 * it: most are compiled from strings or use other libraries' types loosely, the type check doesn't
 * see them.
 */
const checking = Boolean(process.env["BENCH_CHECK"]);

let differing: Set<string> | undefined;

/**
 * Under `BENCH_CHECK`, the dates and texts a benchmark of this file returns must be the same in
 * every library, so each does the same work. Numbers aren't compared (yugajs's months count from
 * 1), nor the benchmarks named in `except`.
 */
export const sameResults = (...except: string[]): void => {
  differing = new Set(except);
};

/**
 * What a benchmarked function returns.
 */
type Result = object | string | number | boolean | null | undefined | void;

const comparable = (result: Result): string | undefined => {
  if (typeof result === "string") return result;
  if (typeof result !== "object" || result === null) return undefined;
  // NOTE: Temporal's objects throw on `valueOf`.
  if ("epochMilliseconds" in result) return String(result.epochMilliseconds);

  return String(result.valueOf());
};

const runOnce = async (name: string, fns: Record<string, () => Result>): Promise<void> => {
  const results = await Promise.all(
    Object.entries(fns).map(async ([library, fn]) => [library, await fn()] as const)
  );

  if (!differing || differing.has(name)) return;

  const compared = results.flatMap(([library, result]) => {
    const value = comparable(result);

    return value === undefined ? [] : [[library, value] as const];
  });

  if (new Set(compared.map(([, value]) => value)).size > 1) {
    throw new Error(
      `The libraries' results differ: ${JSON.stringify(Object.fromEntries(compared))}`
    );
  }
};

/**
 * A benchmark comparing the libraries that have an equivalent (keyed by name: yugajs, dayjs, luxon,
 * moment, date-fns and js-joda), in a short time so the whole suite stays fast. Each result is read
 * (see `settle`). Libraries without an equivalent are left out, a single one runs on its own.
 *
 * NOTE: A group of two or more libraries also has the `baseline` floor (see `idle`), the given
 * `floor` or, by default, one call of an empty function through the harness. Only the report
 * (`REPORT=1`) knows the floor, other reporters would rank it as the fastest task, and the profile
 * pass would graph an empty function.
 *
 * NOTE: `iterations` is the fewest samples of a task, 64 by default (a task also runs for `time`,
 * so a fast one still takes many more). A call of hundreds of milliseconds takes 64 of them over a
 * test's 60 s limit on a slow machine, so such a benchmark gives fewer.
 */
export const compare = (
  fns: Record<string, () => void>,
  time = 50,
  floor?: () => void,
  iterations?: number
): ((context: TestContext) => Promise<void>) => {
  if (checking) return ({ task: { name } }) => runOnce(name, fns);

  const floored =
    import.meta.env["REPORT"] && !import.meta.env["VITEST_REPORT_PROFILE"]
      ? Object.keys(fns).length > 1
      : false;
  const timed = floored ? (floor ?? idle) : undefined;

  return async ({ bench, signal }) => {
    collect();
    const measured = timed && (await measure(timed, time, signal));
    const [first, ...rest] = [
      ...(measured ? [bench.from("baseline", () => measured)] : []),
      ...Object.entries(fns).map(([name, fn]) => bench(name, task(fn))),
    ];

    if (!first) return;
    collect();
    const options = iterations ? { time, iterations } : { time };

    if (rest.length) await bench.compare(first, ...rest, options);
    else await first.run(options);
  };
};

/**
 * A benchmarked function: the call and the read of its result (see `settle`).
 *
 * NOTE: Every task, the floor too, is called from this one site, warmed below with more functions
 * than V8 can inline at a call site. A site that only ever saw the floor would inline its empty
 * loop away (~0.4 ns per call, against ~4 ns through the shared site).
 */
const task =
  <T>(fn: () => T): (() => T | number) =>
  () =>
    settle(fn());

const warmers = [() => 0, () => "", () => null, () => ({}), () => [], () => true];

for (const fn of warmers) task(fn)();

// NOTE: tinybench's own call of a task is warmed the same way, or the first floor, the only task
// that site has seen, would be inlined away too.
const warm = new Bench({ iterations: 16, time: 0, warmup: false });

for (const [index, fn] of warmers.entries()) warm.add(String(index), task(fn));
await warm.run();

type Completed = Extract<Task["result"], { state: "completed" }>;

/**
 * How many times `measure` times the floor, each after a garbage collection (odd, for a median).
 */
const rounds = 3;

/**
 * Times a function on its own, as vitest's own provider would (a tinybench `Bench` with the same
 * clock), for a task measured apart from its group (`bench.from`), and keeps the median of its
 * rounds.
 *
 * NOTE: tinybench warms every task of a group before it times any, so a task timed in the group
 * also takes the garbage of the others' warmups. Timed here, after a garbage collection, the floor
 * only takes its own.
 *
 * NOTE: The floor and the tasks must be measured by the same estimator, as the report takes the
 * floor's time off every task's. Every task is one round, so the floor is one round too, but the
 * median of three: the typical round, as a task's is, that one hiccup of the machine (the CPU's
 * frequency, a neighbor on a shared runner) cannot move. The fastest of the rounds, kept before,
 * sat below where every task is measured: it made every net time too high, and a getter that costs
 * no more than the loop around it (luxon's) beat the floor by up to 10%. The rounds are ranked by
 * `throughput.mean`, the number the report reads (`hz`) and takes the floor's time from (`1 / hz`),
 * not by `latency.mean`, which can rank them differently. With fewer completed rounds (aborted or
 * failed), the middle of what is left would be the slower of two, so there is no floor: the group
 * runs without the baseline task and the report subtracts nothing.
 */
const measure = async (fn: () => void, time: number, signal: AbortSignal) => {
  const results: Completed[] = [];

  for (let round = 0; round < rounds; round++) {
    if (round) collect();

    const floor = new Bench({ now: performance.now.bind(performance), signal, time });

    floor.add("baseline", task(fn));
    // oxlint-disable-next-line no-await-in-loop -- the rounds must not overlap
    await floor.run();

    const [timed] = floor.tasks;

    if (timed?.result.state === "completed") results.push(timed.result);
  }

  return results.length === rounds
    ? results.toSorted((a, b) => a.throughput.mean - b.throughput.mean)[rounds >> 1]
    : undefined;
};

/**
 * The number of calls in each sample of a `batch` benchmark.
 */
const calls = 100;

/**
 * A function calling another `calls` times.
 *
 * NOTE: Every batch shares this one loop, warmed below with more functions than V8 can inline at a
 * call site, so each call stays a real call: an inlined getter could otherwise be hoisted out of
 * the loop and run once. The call costs the same for every library.
 */
const repeat =
  <T>(fn: () => T): (() => T | number | undefined) =>
  () => {
    let result: T | number | undefined;

    for (let index = 0; index < calls; index++) result = settle(fn());

    return result;
  };

for (const fn of [() => 0, () => "", () => null, () => ({}), () => [], () => true]) repeat(fn)();

/**
 * The harness's own cost, run as the task named `baseline` in the group of every scenario of two or
 * more libraries (a single-library one runs on its own, as `compare` documents): one call of an
 * empty function (`idle`) in a plain scenario, the same empty function through the loop of every
 * batch (`baseline`) in a batch. `vitestReport({ floor: "baseline" })` (`vitest.config.ts`, a
 * `@igan/vitest-report` option, off by default) makes the report compare by net time, the task's
 * time taken off every other task's.
 *
 * NOTE: A plain scenario's floor covers the call and `settle`'s first check (it returns nothing), a
 * batch's the loop too. Each library's own result read is not subtracted and still differs by
 * library, per call about 1.3-3.7 ns for a number, `Date` or luxon result and about 5.3-5.9 ns for
 * a Day.js, Moment.js, yugajs or js-joda result, so the nets include that spread.
 */
const baseline = repeat(() => undefined);

/**
 * A plain scenario's floor, see `baseline`.
 */
const idle = (): undefined => undefined;

/**
 * The same as `compare`, for operations too fast to time one at a time (a few nanoseconds against
 * the timer's ~25 ns per sample): each sample makes `calls` calls, the times are per 100 calls.
 *
 * NOTE: The `baseline` is timed on its own, three rounds each after a garbage collection (`compare`
 * makes them when `gc` is exposed, as it is to the benchmark worker, `vitest.config.ts`), before
 * the group's warmup, so no library's garbage is collected during its samples, and the median round
 * joins the group as a task measured apart (`bench.from`, see `measure`). A getter that costs no
 * more than the loop around it (luxon's) ties the baseline within the noise of a round, above or
 * below it: no task is faster than the floor, only measured at another moment. (A per-task
 * `beforeAll` hook that collects right before the baseline made tinybench time the loop as nothing,
 * ~0.03 ns per call.)
 */
export const batch = (
  fns: Record<string, () => void>,
  time?: number
): ((context: TestContext) => Promise<void>) => {
  // NOTE: The check reads the results themselves, `repeat` returns what `settle` reads of them.
  if (checking) return compare(fns);

  const tasks = Object.fromEntries(Object.entries(fns).map(([name, fn]) => [name, repeat(fn)]));

  return compare(tasks, time, baseline);
};

/**
 * A benchmark function compiled from its own source, where `$` is the given value.
 *
 * NOTE: Closures created in a loop share their type feedback in V8, so the cases of a loop that
 * reads a different property each (`date[name]()`) slow each other down (the accesses become
 * polymorphic). Each compiled function has its own.
 *
 * NOTE: V8 caches `new Function` by its source, and functions compiled from the same source share
 * their feedback too, so every library's `$.date()` (and each of the system, UTC and time zone
 * cases) would share one call site that turns megamorphic across the suite. A counter in a comment
 * keeps every source unique.
 */
let compiled = 0;

export const compile = <T>(source: string, value: T): (() => void) =>
  (<($: T) => () => void>new Function("$", `return () => ${source}; // ${compiled++}`))(value);
