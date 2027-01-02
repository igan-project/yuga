import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import {
  notify,
  observableKeys,
  readObservableKeys,
  stopper,
  toCallback,
  type Stop,
  type Subscriber,
} from "./observe.js";

// NOTE: The declaration RxJS and `symbol-observable` ship, type-only and compatible with theirs: it
// makes `Symbol.observable` a known key without a project having either installed.
declare global {
  interface SymbolConstructor {
    readonly observable: symbol;
  }
}

/**
 * What an `AbortSignal` is read by, spelled out: the global is `DOM`'s (or `@types/node`'s), and an
 * app without them compiles these types too.
 */
interface AbortSignalLike {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void, options?: object): void;
  removeEventListener(type: "abort", listener: () => void, options?: object): void;
}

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
     * `observable` addon).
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
       * `Symbol.observable` too when it exists as the source is made (RxJS or a polyfill defines
       * it; it isn't in Node).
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
       * local one by default. An unknown one makes a source that ends at once, its `current` an
       * invalid date (as `yuga.tz` gives).
       */
      zone?: string | undefined;
      /**
       * Emit once, with the time, as soon as something subscribes (the contract of Svelte's
       * stores). It also makes `current` that time.
       */
      immediate?: boolean | undefined;
      /**
       * Aborting it stops every subscriber (their `complete` is called), ends the `for await` loops
       * and resolves the pending `once()` to `null`. An already aborted one makes a source that
       * never emits.
       */
      signal?: AbortSignalLike | undefined;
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
      signal?: AbortSignalLike | undefined;
    }

    /**
     * What the observable addon adds to the types of a factory that has it: `every`, `subscribe`,
     * and with the recurrence addon too, `observe` on the rules.
     */
    export interface AddonKinds<Ids extends string> {
      observable: {
        Requires: Id;
        Factory: {
          /**
           * A source that emits the time at each wall-clock boundary of a unit: every new second,
           * minute, hour, day, week, month or year, in the zone, with the locale and chronology the
           * global ones were when it was made (the `observable` addon).
           *
           * - The first emission is at the next boundary, not a unit after subscribing.
           * - Boundaries are wall clock: `"day"` is local midnight, on 23 and 25 hour days too.
           * - No drift: each timer is set for the next boundary from the current time. After a sleep
           *   or a clock change the next emission realigns, missed boundaries aren't replayed.
           * - A delay longer than `setTimeout` allows (a month, a year) is re-armed until the
           *   boundary.
           *
           * ```ts
           * const render = (text: string) => console.log(text);
           * const stop = yuga.every("minute").subscribe((now) => render(now.format("HH:mm")));
           * ```
           *
           * @param unit - `"second"`, `"minute"`, `"hour"`, `"day"`, `"week"`, `"month"` or
           *   `"year"`. Any other makes a source that ends at once.
           */
          every<Zone extends string>(
            unit: "second" | "minute" | "hour" | "day" | "week" | "month" | "year",
            options?: EveryOptions & { zone?: string extends Zone ? never : Zone | undefined }
          ): Source<yuga.Yuga<Ids>, yuga.Yuga<Ids>>;
          // NOTE: A zone from a `string` variable may be unknown.
          every(
            unit: "second" | "minute" | "hour" | "day" | "week" | "month" | "year",
            options?: EveryOptions
          ): Source<yuga.Yuga.Unchecked<Ids>, yuga.Yuga.Unchecked<Ids>>;
        };
        // oxlint-disable-next-line typescript/no-empty-object-type
        ZonedRecurrence: "recurrence" extends Ids
          ? {
              /**
               * A source that emits each future occurrence of the rule when it arrives, like a cron
               * (the `observable` addon, with the recurrence addon installed). One timer is set at
               * a time, for the next occurrence after now, with the same long delay handling and
               * realignment as `yuga.every`.
               *
               * It completes when the rule has no more occurrences (`count`, `until`, or an invalid
               * rule): subscribers' `complete` is called, loops end and `once()` resolves to
               * `null`. Its `current` is `null` until the first occurrence.
               */
              observe(options?: ObserveOptions): Source<yuga.Yuga<Ids>>;
            }
          : {};
        // oxlint-disable-next-line typescript/no-empty-object-type
        DateRecurrence: "recurrence" extends Ids
          ? {
              /**
               * As a zoned rule's `observe`, with dates: each arrives at the start of the day in
               * the default time zone.
               */
              observe(options?: ObserveOptions): Source<yuga.PlainDate<Ids>>;
            }
          : {};
        // oxlint-disable-next-line typescript/no-empty-object-type
        DateTimeRecurrence: "recurrence" extends Ids
          ? {
              /**
               * As a zoned rule's `observe`, with date-times: each arrives at that clock time in
               * the default time zone.
               */
              observe(options?: ObserveOptions): Source<yuga.PlainDateTime<Ids>>;
            }
          : {};
        Yuga: {
          /**
           * Subscribes to the instances made from this instance (the `observable` addon).
           *
           * Every method called on it that returns a new instance (`add`, `subtract`, `set`,
           * `startOf`, `endOf`, `tz`, `utc`, `locale`…) calls the subscribers, synchronously and in
           * the order they subscribed, before it returns, with `(next, previous)`: the new instance
           * and this one. Getters and formatting return no instance and notify nothing. `clone()`
           * returns a new instance, so it notifies.
           *
           * By default only the direct results notify, the new instance inherits nothing. With `{
           * deep: true }` every instance made from a result carries the subscription too.
           *
           * A subscriber that throws doesn't stop the method or the other subscribers, its error is
           * reported with `reportError` (in a page) or `console.error`. An invalid date is passed
           * like any other. A frozen or non-extensible instance can't be subscribed to: the
           * returned function does nothing.
           *
           * Only the calls made on the subscribed instance notify. The `interval` addon reads its
           * bounds without notifying, but an addon that calls these methods on an instance you
           * passed it (for example `recurrence`) may.
           *
           * It also takes an observer object, `{ next }` (only `next` is used), so instances work
           * with `Symbol.observable` libraries such as RxJS's `from(day)`.
           *
           * @param callback Called with `(next, previous)`, or an observer object with a `next`
           *   method.
           * @param options `deep` follows the instances made from the results too.
           * @returns A function that unsubscribes, calling it again does nothing. It has an
           *   `unsubscribe` property that is the same function, and is disposable (`using`) when
           *   the runtime has `Symbol.dispose`.
           */
          subscribe(
            callback:
              | ((next: yuga.Yuga<Ids>, previous: yuga.Yuga<Ids>) => void)
              | { next?(next: yuga.Yuga<Ids>): void },
            options?: { deep?: boolean | undefined }
          ): Stop;
          /**
           * The interop key of `Symbol.observable` libraries (RxJS's `from(day)`): returns this
           * instance, which is the observable.
           */
          "@@observable"(): {
            subscribe(observer: { next?(next: yuga.Yuga<Ids>): void }): Stop;
          };
          /**
           * The same, under the key of `Symbol.observable` (RxJS's `InteropObservable`).
           *
           * NOTE: The method exists only when the symbol does as the addon is installed (RxJS or a
           * polyfill defines it, Node doesn't): use `"@@observable"` otherwise.
           */
          [Symbol.observable](): {
            subscribe(observer: { next?(next: yuga.Yuga<Ids>): void }): Stop;
          };
        };
      };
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
  next(value: T): void;
  complete(): void;
  on: boolean;
}

const nothing = () => {};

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
  input?: AbortSignalLike
): yugaType.Source<T, T> => {
  const signal = input;
  const aborted = !!input?.aborted;

  let entries: Entry<T>[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = aborted;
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
  const listen = (method: "addEventListener" | "removeEventListener", once?: object): void => {
    if (once) signal?.[method]("abort", finish, once);
    else signal?.[method]("abort", finish);
  };

  /**
   * Ends the source: the timer is cleared, the observers complete and `once()` resolves to `null`.
   */
  const finish = (): void => {
    const ended = entries;

    // NOTE: Each `complete` below switches its entry off, so a round of `emit` that is still
    // walking its snapshot (a subscriber aborted the signal) doesn't call the ones after it.
    done = true;
    listen("removeEventListener");
    entries = [];
    clearTimeout(timer);
    notify(ended.map((entry) => entry.complete));
  };
  const add = (next: (value: T) => void, complete: () => void): Stop => {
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
  const source = <{ current: T | null }>{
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

  listen("addEventListener", { once: true });

  // NOTE: `Symbol.observable` is read as the source is made, not when the module loads, so a
  // polyfill that arrives later is still honoured. A copy of `observableKeys` of `observe.ts` next to it.
  // NOTE: `Symbol.observable` is a polyfill's global, no type declares it.
  const symbol = (<{ observable?: symbol }>Symbol).observable;

  for (const key of symbol ? ["@@observable", symbol] : ["@@observable"])
    (<typeof source & Record<string | symbol, () => typeof source>>source)[key] = () => source;

  return <typeof source & yugaType.Source<T, T>>source;
};

/**
 * `rule.observe()`, added to the `Recurrence` prototype.
 */
const observe = function (
  this: yugaType.Recurrence<never, "zoned"> & {
    $k?: string;
    $ms: (occurrence: yugaType.Yuga) => number;
  },
  options?: yugaType.ObserveOptions
) {
  const signal = options?.signal;

  const source = makeSource<yugaType.Yuga>(
    () => {
      let occurrence = this.next(Date.now());

      // NOTE: A clock time without a zone that a time change repeats has happened already.
      while (occurrence && this.$k && this.$ms(occurrence) <= Date.now()) {
        occurrence = this.next(occurrence);
      }

      // NOTE: `make` gives the latest occurrence at or before the time it is asked: after several
      // passed with nobody listening, that is the one `current` should hold, not the first missed.
      return (
        occurrence && {
          at: this.$ms(occurrence),
          make: () => this.previous(Date.now(), true) as yugaType.Yuga,
        }
      );
    },
    null,
    undefined,
    signal
  );

  return source;
};

/**
 * One subscription (`subscribe` subscribes to the instances made from an instance), shared by every
 * instance it is attached to.
 */
interface Subscription {
  fn: (next: yugaType.Yuga, previous: yugaType.Yuga) => void;
  deep: boolean;
  on: boolean;
}

/**
 * The subscriptions of one instance.
 */
interface State {
  entries: Subscription[];
  /**
   * Whether a wrapper is running: the methods it calls on the same instance don't notify again.
   */
  busy: boolean;
}

/**
 * Adds the subscriptions to an instance, wrapping its methods the first time.
 */
const attach = (
  factory: yugaType.Factory,
  states: WeakMap<object, State>,
  that: yugaType.Yuga,
  entries: Subscription[]
): State => {
  let state = states.get(that);

  if (!state) {
    state = { entries: [], busy: false };
    states.set(that, state);

    const own = state;
    const seen = new Set<string>(["constructor", "subscribe", ...observableKeys.map(String)]);

    // NOTE: Own properties of this instance only, taken now so the methods of addons installed
    // before the first subscription are covered, and the prototype is never patched.
    for (
      let proto: object | null = Object.getPrototypeOf(that);
      proto && proto !== Object.prototype;
      proto = Object.getPrototypeOf(proto)
    ) {
      for (const key of Object.getOwnPropertyNames(proto)) {
        if (seen.has(key)) continue;
        seen.add(key);

        if (typeof Object.getOwnPropertyDescriptor(proto, key)?.value !== "function") continue;

        Object.defineProperty(that, key, {
          configurable: true,
          writable: true,
          value(
            this: yugaType.Yuga,
            ...args: Parameters<yugaType.Yuga[yugaType.MethodName<yugaType.Yuga>]>
          ) {
            // NOTE: Looked up when called, so a method an addon replaced after subscribing is
            // the one that runs. From the instance, not the receiver: an object made from this one
            // (`Object.create(day)`) would find this wrapper again and never stop.
            const method = Object.getPrototypeOf(that)[key];

            // NOTE: Another receiver (`day.add.call(other, 1)`) isn't this instance changing.
            if (own.busy || this !== that) return method.apply(this, args);

            // NOTE: Busy until the subscribers have run too, so one that calls a method of this
            // instance doesn't notify again.
            own.busy = true;

            try {
              const result = method.apply(this, args);

              if (result !== this && factory.isYuga(result)) {
                // NOTE: A snapshot, a subscriber added by a subscriber (it pushes onto the
                // instance's list) is for the next notification, and can't make this one endless.
                const active = own.entries.filter((entry) => entry.on);
                own.entries = [...active];

                // NOTE: Each one is checked just before it is called, so a subscriber that stops a
                // later one during this notification keeps it from being called.
                for (const entry of active)
                  if (entry.on) notify([entry.fn], <yugaType.Yuga>result, this);

                const deep = active.filter((entry) => entry.on && entry.deep);

                // NOTE: Without a deep subscription the result is left alone, with no wrappers.
                // A frozen result can't take them.
                if (deep.length && Object.isExtensible(result))
                  attach(factory, states, <yugaType.Yuga>result, deep);
              }

              return result;
            } finally {
              own.busy = false;
            }
          },
        });
      }
    }
  }

  // NOTE: Not the ones it already has, a result returned again would call them once per time.
  for (const entry of entries) if (!state.entries.includes(entry)) state.entries.push(entry);

  return state;
};

/**
 * The method under the observable keys: the instance is its own observable.
 */
function self(this: yugaType.Yuga) {
  return this;
}

/**
 * Gives the `Recurrence` prototype `observe`, taken from a rule `make` creates.
 */
const wire = (make: (input: string) => object) => {
  // NOTE: The type of the rules' `observe` (`yugaType.Recurrence`) is bound to the addons installed,
  // not to this implementation (`typeof observe`), so the prototype is typed by the implementation.
  (<{ observe?: typeof observe }>Object.getPrototypeOf(make("FREQ=DAILY"))).observe ??= observe;
};

/**
 * Time as observable sources: `yuga.every(unit)`, and `rule.observe()` when the recurrence addon is
 * installed too, in either order. And `subscribe(callback, { deep })` on an instance, which calls
 * the callback with the instances made from it, plus the `observable` key libraries like RxJS look
 * for.
 *
 * ```ts
 * import { observable } from "yugajs/addons/observable";
 * const clock = yuga.with(observable);
 * ```
 *
 * NOTE: The prototype's methods are not patched, so an instance nobody subscribed to costs nothing.
 * Subscribing wraps the methods on that instance only.
 *
 * NOTE: Recurrence is wired from this side, without it knowing: if `yuga.recurrence` exists the
 * `Recurrence` prototype gets `observe` right away, otherwise the assignment of `yuga.recurrence`
 * is waited for (`yuga.recurrence` isn't there until the recurrence addon is). The prototype is the
 * factory's own (every factory has its own `Recurrence`), so a factory with observable has
 * `observe` on its rules and one without it doesn't.
 */
// NOTE: The ids of a factory with the addon: its own, and `bounds` that it installs.
type Id = "observable" | "bounds";

export const observable: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "observable",
  requires: [bounds],
  install({ Class: yugaClass, yuga }) {
    const states = new WeakMap<object, State>();

    Object.assign(yugaClass.prototype, {
      subscribe(
        this: yugaType.Yuga,
        callback: Subscriber<[yugaType.Yuga, yugaType.Yuga]>,
        options?: { deep?: boolean | undefined }
      ): Stop {
        const entry: Subscription = {
          fn: toCallback(callback),
          deep: !!options?.deep,
          on: true,
        };

        // NOTE: A frozen or sealed instance can't take the wrappers: nothing is registered and the
        // stop function does nothing.
        if (!Object.isExtensible(this)) return stopper(() => {});

        const state = attach(yuga, states, this, [entry]);

        return stopper(() => {
          entry.on = false;
          // NOTE: Dropped here so the subscribed instance lets go of it, the instances a deep
          // subscription reached skip it (`on`) and drop it at their next notification.
          state.entries = state.entries.filter((other) => other.on);
        });
      },
    });

    for (const key of readObservableKeys()) Object.assign(yugaClass.prototype, { [key]: self });

    yuga.every = (unit: Parameters<typeof yuga.every>[0], options?: yugaType.EveryOptions) => {
      const { zone, immediate, signal } = options ?? {};
      const origin = <yugaType.Yuga>(zone == null ? yuga() : yuga.tz(Date.now(), zone));
      const now = () => yugaClass.create(Date.now(), origin.$z, origin.$l, origin.$k);
      const source = makeSource<yugaType.Yuga<Id>>(
        () => {
          if (!origin.isValid() || !units.has(unit)) return null;

          const time = now();
          const epoch = time.valueOf();
          // NOTE: The first instant after the unit of the time, not a unit later floored: in the 30
          // minutes repeated on Lord Howe, an hour later is still in the same hour.
          let at = time.endOf(unit).valueOf() + 1;

          // NOTE: A fall back over midnight (Goose Bay, 00:01 to 23:01) repeats the date before,
          // whose end already passed: the next boundary starts a later unit. Bounded: a unit the
          // date can't add ends the source, a time that isn't after now would fire forever.
          for (let n = 1; at <= epoch && n < 4; n++)
            at = time
              .add(<0>n, unit)
              .startOf(unit)
              .valueOf();

          return at > epoch ? { at, make: now } : null;
        },
        // NOTE: In an unknown zone, the invalid date `yuga.tz` gives (its `$z` alone would be read as
        // the system's).
        origin.isValid() ? now() : origin,
        immediate ? now : undefined,
        signal
      );

      return source;
    };

    const target = <Partial<Pick<yugaType.Factory<"recurrence">, "recurrence">>>yuga;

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
  },
});
