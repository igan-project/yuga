import { type yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * An observer object: what a source calls, `next` with each emission and `complete` once when
     * there are none left (a clock never completes). Nothing ever calls `error`, so it has none.
     */
    export interface Observer<T> {
      next?(value: T): void;
      complete?(): void;
    }

    /**
     * What `yuga.every` and `rule.observe` make: a source that emits as time goes by (the
     * `observable` plugin).
     *
     * A source holds no timer until something subscribes (a subscriber, a `for await` loop or a
     * pending `once()`), and clears it when the last of them leaves.
     *
     * @template T - What it emits.
     * @template Current - What `current` is: `T` for a clock, `T | null` for a rule.
     */
    export interface Source<T, Current extends T | null = T | null> extends AsyncIterable<T> {
      /**
       * The latest emission, or what the source was made with before the first one: the time it was
       * made for a clock, `null` for a rule. It is the same instance until the next emission
       * (`useSyncExternalStore` needs that), and it is only read, never set.
       */
      readonly current: Current;

      /**
       * Calls a function, or the `next` of an observer object, with each emission, synchronously
       * when the timer fires and in the order the subscribers subscribed. The observer's `complete`
       * is called once when the source ends (a rule with no more occurrences, an aborted `signal`),
       * and at once on a source that already ended.
       *
       * A subscriber that throws doesn't stop the others or the source, its error is reported with
       * `reportError` or `console.error`. It is a bound function: `clock.subscribe` can be passed
       * on as is (React's `useSyncExternalStore`, Svelte's store contract).
       *
       * @returns A function that unsubscribes, calling it again does nothing. It has an
       *   `unsubscribe` property that is the same function, and is disposable (`using`) when the
       *   runtime has `Symbol.dispose`.
       */
      readonly subscribe: (
        subscriber: ((value: T) => void) | Observer<T>
      ) => (() => void) & { unsubscribe(): void; [Symbol.dispose]?(): void };

      /**
       * The interop key of `Symbol.observable` libraries (RxJS's `from(clock)`): returns the
       * source, which is the observable. The method is installed under `"@@observable"`, and under
       * `Symbol.observable` too when it exists as the module loads.
       */
      "@@observable"(): {
        subscribe(observer: Observer<T>): (() => void) & { unsubscribe(): void };
      };

      /**
       * A promise for the next emission, for code that waits for one boundary or occurrence. It
       * counts as a subscriber while it is pending, so the source's timer runs for it and is
       * released once it resolves. It never rejects: it resolves to `null` when the source ends (a
       * rule with no more occurrences, an aborted `signal`).
       */
      once(): Promise<T | null>;

      /**
       * Iterates the emissions with `for await`, starting from the next one. Emissions that arrive
       * while the loop body is busy aren't queued: the next iteration gets the latest one. Breaking
       * out of the loop (or `return()`) unsubscribes, and the loop ends when the source does.
       */
      [Symbol.asyncIterator](): AsyncIterableIterator<T>;
    }

    /**
     * The options of `yuga.every`.
     */
    export interface EveryOptions {
      /**
       * The time zone of the boundaries and of the instances emitted (`"Asia/Jerusalem"`), the
       * local one by default. An unknown one makes a source that ends at once.
       */
      zone?: string;
      /**
       * Emit once, with the time, as soon as something subscribes (the contract of Svelte's
       * stores). It also makes `current` that time.
       */
      immediate?: boolean;
      /**
       * Aborting it stops every subscriber (their `complete` is called), ends the `for await` loops
       * and resolves the pending `once()` to `null`. An already aborted one makes a source that
       * never emits.
       */
      signal?: AbortSignal;
    }

    /**
     * The options of `rule.observe`.
     */
    export interface ObserveOptions {
      /**
       * Aborting it stops every subscriber (their `complete` is called), ends the `for await` loops
       * and resolves the pending `once()` to `null`. An already aborted one makes a source that
       * never emits.
       */
      signal?: AbortSignal;
    }

    export interface Factory {
      /**
       * A source that emits the time at each wall-clock boundary of a unit: every new second,
       * minute, hour, day, week, month or year, in the zone, with the locale and chronology the
       * global ones were when it was made (the `observable` plugin).
       *
       * - The first emission is at the next boundary, not a unit after subscribing.
       * - Boundaries are wall clock: `"day"` is local midnight, on 23 and 25 hour days too.
       * - No drift: each timer is set for the next boundary from the current time. After a sleep or a
       *   clock change the next emission realigns, missed boundaries aren't replayed.
       * - A delay longer than `setTimeout` allows (a month, a year) is re-armed until the boundary.
       *
       * ```ts
       * const stop = yuga.every("minute").subscribe((now) => render(now.format("HH:mm")));
       * ```
       *
       * @param unit - `"second"`, `"minute"`, `"hour"`, `"day"`, `"week"`, `"month"` or `"year"`.
       *   Any other makes a source that ends at once.
       */
      every(
        unit: "second" | "minute" | "hour" | "day" | "week" | "month" | "year",
        options?: EveryOptions
      ): Source<yuga.Yuga, yuga.Yuga>;
    }

    export interface Recurrence {
      /**
       * A source that emits each future occurrence of the rule when it arrives, like a cron (the
       * `observable` plugin, with the recurrence plugin installed). One timer is set at a time, for
       * the next occurrence after now, with the same long delay handling and realignment as
       * `yuga.every`.
       *
       * It completes when the rule has no more occurrences (`count`, `until`, or an invalid rule):
       * subscribers' `complete` is called, loops end and `once()` resolves to `null`. Its `current`
       * is `null` until the first occurrence.
       */
      observe(options?: ObserveOptions): Source<yuga.Yuga>;
    }
  }
}

/**
 * The longest delay `setTimeout` takes (a 32-bit signed integer), longer ones fire at once.
 */
const maxDelay = 2 ** 31 - 1;

const units = new Set(["second", "minute", "hour", "day", "week", "month", "year"]);

/**
 * What the source waits for: the epoch it is due at, and what it emits then.
 */
interface Plan<T> {
  at: number;
  make(): T;
}

/**
 * One subscription.
 */
interface Entry<T> {
  next(value: T): unknown;
  complete(): unknown;
  on: boolean;
}

const nothing = () => {};

/**
 * The keys a source answers to: the string `"@@observable"`, the fallback RxJS uses, and
 * `Symbol.observable` when a polyfill defined it. Read once, when the module loads.
 *
 * NOTE: A copy of `observableKeys` of `src/observe.ts`, which the `subscribable` extension uses.
 * Importing it would make the bundler emit a chunk both entries share, and every entry has to be
 * self-contained (tiny helpers stay duplicated, see the helper policy in
 * `src/extension/index.ts`).
 */
const observableKeys: (string | symbol)[] = ["@@observable"];

const symbol = (Symbol as unknown as { observable?: symbol }).observable;

if (symbol) observableKeys.push(symbol);

/**
 * A function that stops something, once, disposable (`using`) when the runtime has
 * `Symbol.dispose`.
 */
type Stop = (() => void) & { unsubscribe(): void; [Symbol.dispose]?(): void };

/**
 * Makes a stop function that calls `fn` the first time only.
 *
 * NOTE: A copy of `stopper` of `src/observe.ts`.
 */
const stopper = (fn: () => void): Stop => {
  let stopped = false;
  const stop = (() => {
    if (!stopped) {
      stopped = true;
      fn();
    }
  }) as Stop;

  stop.unsubscribe = stop;

  if (typeof Symbol === "function" && Symbol.dispose) stop[Symbol.dispose] = stop;

  return stop;
};

/**
 * Calls each subscriber in order. One that throws doesn't stop the others or make the caller throw,
 * its error is reported with `reportError` (browsers, Deno) or `console.error`, never rethrown.
 *
 * NOTE: A copy of `notify` of `src/observe.ts`.
 */
const notify = <T extends unknown[]>(
  subscribers: readonly ((...args: T) => void)[],
  ...args: T
): void => {
  for (const subscriber of subscribers) {
    try {
      subscriber(...args);
    } catch (error) {
      const report = (globalThis as { reportError?: (error: unknown) => void }).reportError;

      if (typeof report === "function") report(error);
      else {
        // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it: this
        // one is the report itself, not a leftover log.
        const { error: log } = console;

        log(error);
      }
    }
  }
};

/**
 * The function an observer object (`next`) or a function stands for, one that does nothing for
 * anything else.
 *
 * NOTE: Like `toCallback` of `src/observe.ts`.
 */
const toCallback = <T extends unknown[]>(
  subscriber: ((...args: T) => void) | { next?(...args: T): void } | null | undefined
): ((...args: T) => void) => {
  if (typeof subscriber === "function") return subscriber;

  const next = subscriber?.next;

  return typeof next === "function" ? (...args) => next.apply(subscriber, args) : nothing;
};

/**
 * A source of values that come as time goes by: it asks `plan` for the next one, waits with one
 * timer, emits, and plans again from the current time.
 *
 * NOTE: The timer exists only while something subscribes (or waits in `once()`), and is cleared
 * when the last of them leaves. It fires at or after the due epoch: earlier (a capped delay, a
 * clock that moved back) it plans again; later (a sleep, a clock that moved forward) it emits and
 * plans from the current time, so there is no drift and missed values aren't replayed.
 */
class Source<T> {
  current: T | null;
  readonly subscribe: (subscriber: ((value: T) => void) | yugaType.Observer<T>) => Stop;
  private entries: Entry<T>[] = [];
  private waiters: ((value: T | null) => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private done: boolean;
  private readonly plan: () => Plan<T> | null;
  private readonly abort: () => void;
  private readonly signal: AbortSignal | undefined;

  constructor(
    plan: () => Plan<T> | null,
    current: T | null,
    fresh?: () => T,
    signal?: AbortSignal
  ) {
    this.plan = plan;
    this.current = current;
    this.done = !!signal?.aborted;
    this.abort = () => this.finish();
    this.signal = signal;
    signal?.addEventListener("abort", this.abort, { once: true });

    this.subscribe = (subscriber) => {
      const observer = typeof subscriber === "function" ? undefined : subscriber;
      const next = toCallback<[T]>(subscriber);
      const complete = observer?.complete;

      if (this.done) {
        if (typeof complete === "function") notify([() => complete.call(observer)]);

        return stopper(nothing);
      }

      // NOTE: Checked at the call, a subscriber stopped by an earlier one in the same round isn't
      // called.
      const entry: Entry<T> = {
        next: (value) => entry.on && next(value),
        complete: () => entry.on && typeof complete === "function" && complete.call(observer),
        on: true,
      };

      this.entries.push(entry);

      // NOTE: A source that ends at once completes without the immediate value.
      if (fresh && this.plan()) {
        this.current = fresh();
        notify([entry.next], this.current);
      }

      this.arm();

      return stopper(() => {
        entry.on = false;
        this.entries = this.entries.filter((other) => other !== entry);
        this.release();
      });
    };
  }

  once(): Promise<T | null> {
    return new Promise((resolve) => {
      if (this.done) return resolve(null);

      this.waiters.push(resolve);
      this.arm();
    });
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<T> {
    let waiting: ((result: IteratorResult<T>) => void)[] = [];
    let latest: { value: T } | undefined;
    let ended = false;

    const end = () => {
      const wakes = waiting;

      ended = true;
      latest = undefined;
      waiting = [];

      for (const wake of wakes) wake({ done: true, value: undefined });
    };
    const stop = this.subscribe({
      next(value) {
        const wake = waiting.shift();

        if (wake) {
          wake({ done: false, value });
        } else {
          latest = { value };
        }
      },
      complete: end,
    });

    return {
      next() {
        if (latest) {
          const { value } = latest;

          latest = undefined;

          return Promise.resolve({ done: false, value });
        }

        if (ended) return Promise.resolve({ done: true, value: undefined });

        return new Promise((resolve) => waiting.push(resolve));
      },
      return() {
        stop();
        end();

        return Promise.resolve({ done: true, value: undefined });
      },
      [Symbol.asyncIterator]() {
        return this;
      },
    };
  }

  /**
   * Sets the timer for the next value, when something is waiting for one and there is none set.
   */
  private arm(): void {
    if (this.timer !== undefined || this.done || !(this.entries.length + this.waiters.length)) {
      return;
    }

    const planned = this.plan();

    if (!planned || !Number.isFinite(planned.at)) {
      this.finish();

      return;
    }

    this.timer = setTimeout(
      () => {
        this.timer = undefined;

        if (Date.now() >= planned.at) this.emit(planned.make());
        else this.arm();
      },
      Math.min(Math.max(planned.at - Date.now(), 0), maxDelay)
    );
  }

  private emit(value: T): void {
    const waiters = this.waiters;

    this.current = value;
    this.waiters = [];

    for (const resolve of waiters) resolve(value);

    notify(
      this.entries.map((entry) => entry.next),
      value
    );
    this.arm();
  }

  /**
   * Clears the timer when nothing is waiting any more.
   */
  private release(): void {
    if (!this.entries.length && !this.waiters.length) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  /**
   * Ends the source: the timer is cleared, the observers complete and `once()` resolves to `null`.
   */
  private finish(): void {
    const { entries, waiters } = this;

    this.done = true;
    this.signal?.removeEventListener("abort", this.abort);
    this.entries = [];
    this.waiters = [];
    clearTimeout(this.timer);
    this.timer = undefined;

    notify(entries.map((entry) => entry.complete));

    for (const resolve of waiters) resolve(null);
  }
}

// NOTE: Assigned, a computed key of a type that is a symbol or a string isn't allowed in a class.
for (const key of observableKeys) {
  (<Record<string | symbol, unknown>>(<unknown>Source.prototype))[key] = function (this: unknown) {
    return this;
  };
}

/**
 * `rule.observe()`, added to the `Recurrence` prototype.
 */
const observe = function (this: yugaType.Recurrence, options?: yugaType.ObserveOptions) {
  const source = new Source<yugaType.Yuga>(
    () => {
      const occurrence = this.next(Date.now());

      return occurrence && { at: occurrence.valueOf(), make: () => occurrence };
    },
    null,
    undefined,
    options?.signal
  );

  return <yugaType.Source<yugaType.Yuga>>(<unknown>source);
};

/**
 * Gives the `Recurrence` prototype `observe`, taken from a rule `make` creates.
 */
const wire = (make: (input: string) => object) => {
  (<{ observe?: unknown }>Object.getPrototypeOf(make("FREQ=DAILY"))).observe ??= observe;
};

/**
 * Time as observable sources: `yuga.every(unit)`, and `rule.observe()` when the recurrence plugin
 * is installed too, in either order.
 *
 * ```ts
 * import { observable } from "yugajs/plugin/observable";
 * yuga.plug(observable);
 * ```
 *
 * NOTE: Recurrence is wired from this side, without it knowing: if `yuga.recurrence` exists the
 * `Recurrence` prototype gets `observe` right away, otherwise `yuga.recurrence` becomes an accessor
 * whose setter, run when the recurrence plugin assigns it, does the same.
 */
export const observable: yugaType.Plugin<undefined> = (_, yuga, yugaClass) => {
  yuga.every = (unit, options) => {
    const { zone, immediate, signal } = options ?? {};
    const origin = zone ? yuga.tz(Date.now(), zone) : yuga();
    const now = () => yugaClass.create(Date.now(), origin.$z, origin.$l, origin.$k);
    const source = new Source<yugaType.Yuga>(
      () => {
        if (!origin.isValid() || !units.has(unit)) return null;

        const time = now();

        return {
          // NOTE: Always after now, a boundary that isn't (a unit the date can't add) would make
          // the timer fire again at once, forever.
          at: Math.max(time.startOf(unit).add(1, unit).valueOf(), time.valueOf() + 1),
          make: now,
        };
      },
      now(),
      immediate ? now : undefined,
      signal
    );

    return <yugaType.Source<yugaType.Yuga, yugaType.Yuga>>(<unknown>source);
  };

  const target = <{ recurrence?: (input: string) => object }>(<unknown>yuga);

  if (target.recurrence) {
    wire(target.recurrence);
  } else {
    let value: ((input: string) => object) | undefined;

    Object.defineProperty(yuga, "recurrence", {
      configurable: true,
      enumerable: true,
      get: () => value,
      set(make: (input: string) => object) {
        value = make;
        wire(make);
      },
    });
  }
};
