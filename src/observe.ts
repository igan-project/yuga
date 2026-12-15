/**
 * The key a source of observables answers to: `Symbol.observable` when a polyfill defined it,
 * otherwise the string `"@@observable"`, the fallback RxJS uses too.
 *
 * NOTE: Read once, when the module loads. Nothing here ever defines `Symbol.observable`, a global
 * side effect a date library shouldn't have.
 */
export const observableKey: string | symbol =
  (typeof Symbol === "function" && (Symbol as unknown as { observable?: symbol }).observable) ||
  "@@observable";

/**
 * A function that stops something, once.
 */
export type Stop = (() => void) & { [Symbol.dispose]?(): void };

/**
 * Makes a stop function that calls `fn` the first time only, so stopping twice does nothing.
 *
 * It is disposable (`using`) when the runtime has `Symbol.dispose`: it then has a
 * `[Symbol.dispose]` that does the same. Without the symbol it is a plain function, no polyfill
 * needed.
 */
export const stopper = (fn: () => void): Stop => {
  let stopped = false;
  const stop: Stop = () => {
    if (!stopped) {
      stopped = true;
      fn();
    }
  };

  if (typeof Symbol === "function" && Symbol.dispose) stop[Symbol.dispose] = stop;

  return stop;
};

/**
 * A subscriber: a function, or an observer object of which only `next` is ever used.
 */
export type Subscriber<T extends unknown[]> = ((...args: T) => void) | { next?(...args: T): void };

/**
 * Turns a function or an observer object (`{ next }`) into a function. An observer without a `next`
 * (or anything else) becomes a function that does nothing.
 */
export const toCallback = <T extends unknown[]>(
  fnOrObserver: Subscriber<T> | null | undefined
): ((...args: T) => void) => {
  if (typeof fnOrObserver === "function") return fnOrObserver;

  const next = fnOrObserver?.next;

  return typeof next === "function" ? (...args) => next.apply(fnOrObserver, args) : () => {};
};

/**
 * Calls each subscriber in order with `args`. A subscriber that throws doesn't stop the others and
 * doesn't make the caller throw: its error is rethrown later, with `queueMicrotask`, so it still
 * reaches the console and error trackers (the way `EventTarget` does).
 */
export const notify = <T extends unknown[]>(
  subscribers: readonly ((...args: T) => void)[],
  ...args: T
): void => {
  for (const subscriber of subscribers) {
    try {
      subscriber(...args);
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }
};
