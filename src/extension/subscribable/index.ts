import { yuga } from "yugajs";
import {
  notify,
  observableKey,
  stopper,
  toCallback,
  type Stop,
  type Subscriber,
} from "../../observe.js";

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
       * rethrown later with `queueMicrotask`. An invalid date is passed like any other.
       *
       * It also takes an observer object, `{ next }` (only `next` is used), so instances work with
       * `Symbol.observable` libraries such as RxJS's `from(day)`.
       *
       * @param callback Called with `(next, previous)`, or an observer object with a `next` method.
       * @param options `deep` follows the instances made from the results too.
       * @returns A function that unsubscribes, calling it again does nothing. It is disposable
       *   (`using`) when the runtime has `Symbol.dispose`.
       */
      subscribe(
        callback:
          | ((next: yuga.Yuga, previous: yuga.Yuga) => void)
          | { next?(next: yuga.Yuga): void },
        options?: { deep?: boolean }
      ): (() => void) & { [Symbol.dispose]?(): void };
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
const attach = (states: WeakMap<object, State>, that: yuga.Yuga, entries: Entry[]): void => {
  let state = states.get(that);

  if (!state) {
    state = { entries: [], busy: false };
    states.set(that, state);

    const own = state;
    const seen = new Set<string>(["constructor", "subscribe", String(observableKey)]);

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

        const method = Object.getOwnPropertyDescriptor(proto, key)?.value;

        if (typeof method !== "function") continue;

        Object.defineProperty(that, key, {
          configurable: true,
          writable: true,
          value(this: yuga.Yuga, ...args: unknown[]) {
            if (own.busy) return method.apply(this, args);

            own.busy = true;
            let result: unknown;

            try {
              result = method.apply(this, args);
            } finally {
              own.busy = false;
            }

            if (result !== this && yuga.isYuga(result)) {
              const active = own.entries.filter((entry) => entry.on);
              own.entries = active;
              notify(
                active.map((entry) => entry.fn),
                result,
                this
              );
              attach(
                states,
                result,
                active.filter((entry) => entry.deep)
              );
            }

            return result;
          },
        });
      }
    }
  }

  state.entries.push(...entries);
};

/**
 * Adds `subscribe(callback, { deep })`, and the `observable` key libraries like RxJS look for.
 *
 * NOTE: The prototype's methods are not patched, so an instance nobody subscribed to costs nothing.
 * Subscribing wraps the methods on that instance only.
 */
export const subscribable: yuga.Extension<undefined> = (_, yugaClass) => {
  const states = new WeakMap<object, State>();

  Object.assign(yugaClass.prototype, {
    subscribe(
      this: yuga.Yuga,
      callback: Subscriber<[yuga.Yuga, yuga.Yuga]>,
      options?: { deep?: boolean }
    ): Stop {
      const entry: Entry = { fn: toCallback(callback), deep: !!options?.deep, on: true };

      attach(states, this, [entry]);

      return stopper(() => {
        entry.on = false;
        // NOTE: Dropped here so the subscribed instance lets go of it, the instances a deep
        // subscription reached skip it (`on`) and drop it at their next notification.
        const state = states.get(this);

        if (state) state.entries = state.entries.filter((other) => other.on);
      });
    },
    [observableKey](this: yuga.Yuga) {
      return this;
    },
  });
};
