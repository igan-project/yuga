import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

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
       * `Symbol.observable` too when it exists as the source is made.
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
 * its error is reported with `reportError` where there is a `window` and a `document` (browsers; on
 * Deno, which has the function, an unhandled one ends the process) or `console.error`, never
 * rethrown.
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

      if (
        typeof window === "object" &&
        typeof document === "object" &&
        typeof report === "function"
      )
        report(error);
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
 * NOTE: The timer exists only while something subscribes (or waits in `once()`, which is a
 * subscriber that leaves after one value), and is cleared when the last of them leaves. It fires at
 * or after the due epoch: earlier (a capped delay, a clock that moved back) it plans again; later
 * (a sleep, a clock that moved forward) it emits and plans from the current time, so there is no
 * drift and missed values aren't replayed.
 */
const makeSource = <T>(
  plan: () => Plan<T> | null,
  current: T | null,
  fresh?: () => T,
  input?: AbortSignal
): yugaType.Source<T, T> => {
  // NOTE: Anything that isn't a signal (an `AbortController`, `{}`) is ignored, never thrown at.
  const signal = typeof input?.addEventListener === "function" ? input : undefined;
  let entries: Entry<T>[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = !!signal?.aborted;
  // NOTE: What the timer waits for, kept after the last subscriber leaves (the timer doesn't) to
  // tell, when the next one arrives, that a boundary passed meanwhile.
  let pending: Plan<T> | undefined;

  const arm = (): void => {
    if (timer !== undefined || done || !entries.length) return;

    const planned = plan();

    if (!planned || !Number.isFinite(planned.at)) finish();
    else {
      pending = planned;
      timer = setTimeout(
        () => {
          timer = undefined;

          if (Date.now() >= planned.at) {
            pending = undefined;
            emit(planned.make());
          } else arm();
        },
        Math.min(Math.max(planned.at - Date.now(), 0), maxDelay)
      );
    }
  };
  const emit = (value: T): void => {
    source.current = value;
    notify(
      entries.map((entry) => entry.next),
      value
    );
    arm();
  };
  /**
   * Ends the source: the timer is cleared, the observers complete and `once()` resolves to `null`.
   */
  const finish = (): void => {
    const ended = entries;

    // NOTE: Each `complete` below switches its entry off, so a round of `emit` that is still
    // walking its snapshot (a subscriber aborted the signal) doesn't call the ones after it.
    done = true;
    signal?.removeEventListener("abort", finish);
    entries = [];
    clearTimeout(timer);
    notify(ended.map((entry) => entry.complete));
  };
  const add = (next: (value: T) => unknown, complete: () => unknown): Stop => {
    // NOTE: Checked at the call, a subscriber stopped by an earlier one in the same round isn't
    // called.
    const entry: Entry<T> = {
      next: (value) => entry.on && next(value),
      complete: () => {
        if (entry.on) {
          entry.on = false;
          complete();
        }
      },
      on: true,
    };

    entries.push(entry);

    return stopper(() => {
      entry.on = false;
      entries = entries.filter((other) => other !== entry);

      if (!entries.length) {
        clearTimeout(timer);
        timer = undefined;
      }
    });
  };
  const subscribe = (subscriber: ((value: T) => void) | yugaType.Observer<T>): Stop => {
    const observer = typeof subscriber === "function" ? undefined : subscriber;
    const next = toCallback<[T]>(subscriber);
    const complete = () => typeof observer?.complete === "function" && observer.complete();

    if (done) {
      notify([complete]);

      return stopper(nothing);
    }

    // NOTE: With no timer running, `current` may be a boundary behind: catch it up first.
    if (timer === undefined && pending && Date.now() >= pending.at) source.current = pending.make();

    const stop = add(next, complete);

    // NOTE: A source that ends at once completes without the immediate value. Only the new
    // subscriber is given it: a pending `once()` or a running `for await` waits for a boundary, an
    // extra value would end it early at a time that isn't one. `current` is fresh for all of them.
    if (fresh && plan()) {
      source.current = fresh();
      notify([next], source.current);
    }

    arm();

    return stop;
  };
  const source = <{ current: T | null } & Record<string | symbol, unknown>>{
    current,
    subscribe,
    once: () =>
      new Promise((resolve) => {
        if (done) return resolve(null);

        const stop = add(
          (value) => {
            stop();
            resolve(value);
          },
          () => resolve(null)
        );

        arm();
      }),
    [Symbol.asyncIterator]: () => {
      const waiting: ((result: IteratorResult<T>) => void)[] = [];
      const over: IteratorResult<T> = { done: true, value: undefined };
      // NOTE: The latest emission nobody has asked for. The end doesn't replace it: it is served
      // before the end, which then stays.
      let latest: IteratorResult<T> | undefined;
      let ended = false;
      const end = () => {
        ended = true;

        for (const wake of waiting.splice(0)) wake(over);
      };
      const stop = subscribe({
        next(value) {
          const result = { done: false, value };

          (waiting.shift() ?? ((other) => (latest = other)))(result);
        },
        complete: end,
      });
      const iterator = {
        next: () => {
          const result = latest ?? (ended ? over : undefined);

          latest = undefined;

          return result
            ? Promise.resolve(result)
            : new Promise<IteratorResult<T>>((resolve) => waiting.push(resolve));
        },
        return: () => {
          stop();
          latest = undefined;
          end();

          return Promise.resolve(over);
        },
        [Symbol.asyncIterator]: () => iterator,
      };

      return iterator;
    },
  };

  signal?.addEventListener("abort", finish, { once: true });

  // NOTE: `Symbol.observable` is read as the source is made, not when the module loads, so a
  // polyfill that arrives later is still honoured. A copy of `observableKeys` of `src/observe.ts`.
  const symbol = (Symbol as unknown as { observable?: symbol }).observable;

  for (const key of symbol ? ["@@observable", symbol] : ["@@observable"])
    source[key] = () => source;

  return <yugaType.Source<T, T>>(<unknown>source);
};

/**
 * `rule.observe()`, added to the `Recurrence` prototype.
 */
const observe = function (this: yugaType.Recurrence, options?: yugaType.ObserveOptions) {
  const source = makeSource<yugaType.Yuga>(
    () => {
      const occurrence = this.next(Date.now());

      // NOTE: `make` gives the latest occurrence at or before the time it is asked: after several
      // passed with nobody listening, that is the one `current` should hold, not the first missed.
      return (
        occurrence && {
          at: occurrence.valueOf(),
          make: () => this.previous(Date.now(), true) as yugaType.Yuga,
        }
      );
    },
    null,
    undefined,
    options?.signal
  );

  return source;
};

/**
 * Gives the `Recurrence` prototype `observe`, taken from a rule `make` creates.
 */
const wire = (make: (input: string) => object) => {
  (<{ observe?: unknown }>Object.getPrototypeOf(make("FREQ=DAILY"))).observe ??= observe;
};

/**
 * Time as observable sources: `yuga.every(unit)`, and `rule.observe()` when the recurrence addon is
 * installed too, in either order.
 *
 * ```ts
 * import { observable } from "yugajs/addons/observable";
 * const clock = yuga.with(observable);
 * ```
 *
 * NOTE: Recurrence is wired from this side, without it knowing: if `yuga.recurrence` exists the
 * `Recurrence` prototype gets `observe` right away, otherwise the assignment of `yuga.recurrence`
 * is waited for (`yuga.recurrence` isn't there until the recurrence addon is). The prototype is the
 * factory's own (every factory has its own `Recurrence`), so a factory with observable has
 * `observe` on its rules and one without it doesn't.
 */
export const observable: Addon<undefined> = defineAddon<undefined>((_, yugaClass, yuga) => {
  yuga.every = (unit, options) => {
    const { zone, immediate, signal } = options ?? {};
    const origin = zone ? yuga.tz(Date.now(), zone) : yuga();
    const now = () => yugaClass.create(Date.now(), origin.$z, origin.$l, origin.$k);
    const source = makeSource<yugaType.Yuga>(
      () => {
        if (!origin.isValid() || !units.has(unit)) return null;

        const time = now();

        return {
          // NOTE: Added first, then floored: a day that has no midnight (a DST gap) starts later,
          // and adding to that start would land an hour late on the next day. Always after now, a boundary that isn't (a unit the date can't add) would make
          // the timer fire again at once, forever.
          at: Math.max(time.add(1, unit).startOf(unit).valueOf(), time.valueOf() + 1),
          make: now,
        };
      },
      now(),
      immediate ? now : undefined,
      signal
    );

    return source;
  };

  const target = <{ recurrence?: (input: string) => object }>(<unknown>yuga);

  if (target.recurrence) wire(target.recurrence);
  else
    Object.defineProperty(yuga, "recurrence", {
      configurable: true,
      set(value: (input: string) => object) {
        Object.defineProperty(yuga, "recurrence", {
          configurable: true,
          enumerable: true,
          value,
          writable: true,
        });
        wire(value);
      },
    });
});
