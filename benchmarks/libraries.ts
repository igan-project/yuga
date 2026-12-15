import { type Yuga, yuga } from "yugajs";
import { TZDate, tz } from "@date-fns/tz";
import * as dateFnsFunctions from "date-fns";
import { fr } from "date-fns/locale";
import dayjs, { type Dayjs } from "dayjs";
import "dayjs/locale/fr.js";
import { DateTime, Settings } from "luxon";
import moment, { type Moment } from "moment";
import "moment/locale/fr.js";
import type { TestContext } from "vitest";

// NOTE: Day.js's plugins and yugajs's extensions are installed by each benchmark file, only the
// ones its benchmarks use: a plugin wraps core methods (`advancedFormat` wraps `format`, `utc` wraps
// parsing and offsets), installing one a file doesn't use would slow every benchmark in it. Vitest
// runs each file in its own module graph, so one file's plugins don't reach another's.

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
type Instances = [Yuga, Dayjs, DateTime, Moment];

/**
 * Each library's instance of a date, in the system's time zone, built once by a benchmark file
 * outside of its benchmarked functions.
 */
export const instances = (value: Date): Instances => [
  yuga(value),
  dayjs(value),
  DateTime.fromJSDate(value),
  moment(value),
];

/**
 * Each library's instance in UTC, from `instances` (Day.js needs its `utc` plugin).
 */
export const inUTC = ([yugaDate, dayjsDate, luxonDate, momentDate]: Instances): Instances => [
  yugaDate.utc(),
  dayjsDate.utc(),
  luxonDate.toUTC(),
  momentDate.clone().utc(),
];

/**
 * Each library's instance in French, from `instances`.
 */
export const inFrench = ([yugaDate, dayjsDate, luxonDate, momentDate]: Instances): Instances => [
  yugaDate.locale("fr"),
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

export const settle = (result: unknown): unknown => {
  if (typeof result !== "object" || result === null) return result;
  // NOTE: date-fns's native `Date`s and `@date-fns/tz`'s `TZDate`s.
  if (result instanceof Date) return result.getDate();
  // NOTE: yugajs, Day.js and Moment.js.
  if (typeof (<{ date?: unknown }>result).date === "function") {
    return (<{ date: () => number }>result).date();
  }
  // NOTE: luxon's `DateTime`.
  if (result instanceof LuxonDateTime) return result.day;
  // NOTE: js-joda's `ZonedDateTime`, `LocalDateTime` and `LocalDate` (an `Instant` has no fields).
  if (typeof (<{ dayOfMonth?: unknown }>result).dayOfMonth === "function") {
    return (<{ dayOfMonth: () => number }>result).dayOfMonth();
  }

  return result;
};

/**
 * A benchmark comparing the libraries that have an equivalent (keyed by name: yugajs, dayjs, luxon,
 * moment, date-fns and js-joda), in a short time so the whole suite stays fast. Each result is read
 * (see `settle`). Libraries without an equivalent are left out, a single one runs on its own.
 */
export const compare =
  (fns: Record<string, () => unknown>, time = 50) =>
  async ({ bench }: TestContext): Promise<void> => {
    const [first, ...rest] = Object.entries(fns).map(([name, fn]) =>
      bench(name, () => settle(fn()))
    );

    if (!first) return;
    if (rest.length) await bench.compare(first, ...rest, { time });
    else await first.run({ time });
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
  (fn: () => unknown): (() => unknown) =>
  () => {
    let result: unknown;

    for (let index = 0; index < calls; index++) result = settle(fn());

    return result;
  };

for (const fn of [() => 0, () => "", () => null, () => ({}), () => [], () => true]) repeat(fn)();

/**
 * The harness's own cost, run as the task named `baseline` in each batch's group of two or more
 * libraries (a single-library batch runs on its own, as `compare` documents). `vitestReport({
 * floor: "baseline" })` (`vitest.config.ts`, a `@igan/vitest-report` option, off by default) makes
 * the report compare by net time, the task's time taken off every other task's.
 *
 * It goes through the same loop and `settle` as every batch and returns a constant: the result of
 * the batch's subject (`yugajs`, else the first library), made once, so `settle` walks the same
 * chain for it as for the subject's own results. Measured per call (Node, polymorphic call site),
 * `settle` costs ~1.5 ns for `undefined` or a number, ~2 ns for a `Date`, ~3.5 ns for luxon's
 * `DateTime` and ~5.5-6 ns for a Day.js, Moment.js, yugajs or js-joda result (that includes the
 * field read). The floor of an empty function would miss that, 2-4 ns of a 100-call sample's tens
 * of nanoseconds per call. The other libraries' results can still walk a longer or shorter chain
 * than the subject's, a difference the floor cannot cover for all of them at once.
 *
 * NOTE: The constant is made on the first call (the warmup), not when the batch is defined, so it
 * sees the same state (time zone, locale) as the libraries' own first calls. It is read inside the
 * function the loop calls, not captured as a constant of its own: a function returning a constant
 * let V8 collapse the loop into ~1 ns per call, below the cost of a real call.
 */
const baselineOf = (fns: Record<string, () => unknown>): (() => unknown) => {
  const subject = fns["yugajs"] ?? Object.values(fns)[0];
  let constant: unknown;
  let made = false;
  const make = (): unknown => {
    made = true;
    try {
      constant = subject?.();
    } catch {
      constant = undefined;
    }

    return constant;
  };

  return repeat(() => (made ? constant : make()));
};

/**
 * The same as `compare`, for operations too fast to time one at a time (a few nanoseconds against
 * the timer's ~25 ns per sample): each sample makes `calls` calls, the times are per 100 calls.
 *
 * NOTE: The `baseline` runs first, before the allocating tasks, so it does not pay for their
 * garbage collection.
 */
export const batch = (
  fns: Record<string, () => unknown>,
  time?: number
): ((context: TestContext) => Promise<void>) => {
  const tasks = Object.fromEntries(Object.entries(fns).map(([name, fn]) => [name, repeat(fn)]));
  return compare(
    Object.keys(tasks).length > 1 ? { baseline: baselineOf(fns), ...tasks } : tasks,
    time
  );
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

export const compile = (source: string, value: unknown): (() => unknown) =>
  (<($: unknown) => () => unknown>new Function("$", `return () => ${source}; // ${compiled++}`))(
    value
  );
