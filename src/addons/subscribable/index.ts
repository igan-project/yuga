import { defineAddon, type yuga, type Addon } from "yugajs";
import {
  notify,
  observableKeys,
  readObservableKeys,
  stopper,
  toCallback,
  type Stop,
  type Subscriber,
} from "../../observe.js";

// NOTE: The declaration RxJS and `symbol-observable` ship, type-only and compatible with theirs: it
// makes `Symbol.observable` a known key without a project having either installed.
declare global {
  interface SymbolConstructor {
    readonly observable: symbol;
  }
}

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Subscribes to the instances made from this instance (the `subscribable` extension).
       *
       * Every method called on it that returns a new instance (`add`, `subtract`, `set`, `startOf`,
       * `endOf`, `tz`, `utc`, `locale`…) calls the subscribers, synchronously and in the order they
       * subscribed, before it returns, with `(next, previous)`: the new instance and this one.
       * Getters and formatting return no instance and notify nothing. `clone()` returns a new
       * instance, so it notifies.
       *
       * By default only the direct results notify, the new instance inherits nothing. With `{ deep:
       * true }` every instance made from a result carries the subscription too.
       *
       * A subscriber that throws doesn't stop the method or the other subscribers, its error is
       * reported with `reportError` (in a page) or `console.error`. An invalid date is passed like
       * any other. A frozen or non-extensible instance can't be subscribed to: the returned
       * function does nothing.
       *
       * Only the calls made on the subscribed instance notify. The `interval` plugin reads its
       * bounds without notifying, but a plugin that calls these methods on an instance you passed
       * it (for example `recurrence`) may.
       *
       * It also takes an observer object, `{ next }` (only `next` is used), so instances work with
       * `Symbol.observable` libraries such as RxJS's `from(day)`.
       *
       * @param callback Called with `(next, previous)`, or an observer object with a `next` method.
       * @param options `deep` follows the instances made from the results too.
       * @returns A function that unsubscribes, calling it again does nothing. It has an
       *   `unsubscribe` property that is the same function, and is disposable (`using`) when the
       *   runtime has `Symbol.dispose`.
       */
      subscribe(
        callback:
          | ((next: yuga.Yuga, previous: yuga.Yuga) => void)
          | { next?(next: yuga.Yuga): void },
        options?: { deep?: boolean }
      ): Stop;
      /**
       * The interop key of `Symbol.observable` libraries (RxJS's `from(day)`): returns this
       * instance, which is the observable.
       */
      "@@observable"(): {
        subscribe(observer: { next?(next: yuga.Yuga): void }): Stop;
      };
      /**
       * The same, under the key of `Symbol.observable` (RxJS's `InteropObservable`), where a
       * polyfill defines it before the extension is installed.
       */
      [Symbol.observable](): {
        subscribe(observer: { next?(next: yuga.Yuga): void }): Stop;
      };
    }
  }
}

/**
 * One subscription, shared by every instance it is attached to.
 */
interface Entry {
  fn: (next: yuga.Yuga, previous: yuga.Yuga) => void;
  deep: boolean;
  on: boolean;
}

/**
 * The subscriptions of one instance.
 */
interface State {
  entries: Entry[];
  /**
   * Whether a wrapper is running: the methods it calls on the same instance don't notify again.
   */
  busy: boolean;
}

/**
 * Adds the subscriptions to an instance, wrapping its methods the first time.
 */
const attach = (
  factory: yuga.Factory,
  states: WeakMap<object, State>,
  that: yuga.Yuga,
  entries: Entry[]
): State => {
  let state = states.get(that);

  if (!state) {
    state = { entries: [], busy: false };
    states.set(that, state);

    const own = state;
    const seen = new Set<string>(["constructor", "subscribe", ...observableKeys.map(String)]);

    // NOTE: Own properties of this instance only, taken now so the methods of extensions installed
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
          value(this: yuga.Yuga, ...args: unknown[]) {
            // NOTE: Looked up when called, so a method an extension replaced after subscribing is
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
                for (const entry of active) if (entry.on) notify([entry.fn], result, this);

                const deep = active.filter((entry) => entry.on && entry.deep);

                // NOTE: Without a deep subscription the result is left alone, with no wrappers.
                // A frozen result can't take them.
                if (deep.length && Object.isExtensible(result))
                  attach(factory, states, result, deep);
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
function observable(this: yuga.Yuga) {
  return this;
}

/**
 * Adds `subscribe(callback, { deep })`, and the `observable` key libraries like RxJS look for.
 *
 * NOTE: The prototype's methods are not patched, so an instance nobody subscribed to costs nothing.
 * Subscribing wraps the methods on that instance only.
 */
export const subscribable: Addon<undefined> = defineAddon<undefined>((_, yugaClass, factory) => {
  const states = new WeakMap<object, State>();

  Object.assign(yugaClass.prototype, {
    subscribe(
      this: yuga.Yuga,
      callback: Subscriber<[yuga.Yuga, yuga.Yuga]>,
      options?: { deep?: boolean }
    ): Stop {
      const entry: Entry = {
        fn: toCallback(callback),
        deep: !!options?.deep,
        on: true,
      };

      // NOTE: A frozen or sealed instance can't take the wrappers: nothing is registered and the
      // stop function does nothing.
      if (!Object.isExtensible(this)) return stopper(() => {});

      const state = attach(factory, states, this, [entry]);

      return stopper(() => {
        entry.on = false;
        // NOTE: Dropped here so the subscribed instance lets go of it, the instances a deep
        // subscription reached skip it (`on`) and drop it at their next notification.
        state.entries = state.entries.filter((other) => other.on);
      });
    },
  });

  for (const key of readObservableKeys()) Object.assign(yugaClass.prototype, { [key]: observable });
});
