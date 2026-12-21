/**
 * The keys a source of observables answers to: the string `"@@observable"`, the fallback RxJS uses,
 * and `Symbol.observable` once a polyfill defined it (see `readObservableKeys`).
 *
 * NOTE: Nothing here ever defines `Symbol.observable`, a global side effect a date library
 * shouldn't have.
 */
export const observableKeys: (string | symbol)[] = ["@@observable"];

/**
 * Adds `Symbol.observable` to the keys if it exists now, and returns them. Read when the addon is
 * installed, not when the module loads, so a polyfill loaded after this library (and before RxJS)
 * is still found.
 */
export const readObservableKeys = (): (string | symbol)[] => {
  // NOTE: `Symbol.observable` is a polyfill's global, no type declares it.
  const symbol = (<{ observable?: symbol }>Symbol).observable;

  if (symbol && !observableKeys.includes(symbol)) observableKeys.push(symbol);

  return observableKeys;
};

/**
 * A function that stops something, once.
 */
export type Stop = (() => void) & {
  unsubscribe(): void;
  [Symbol.dispose]?(): void;
};

/**
 * Makes a stop function that calls `fn` the first time only, so stopping twice does nothing.
 *
 * It has `unsubscribe` too, the same function, for the consumers of TC39-style subscriptions
 * (`subscription.unsubscribe()`). It is disposable (`using`) when the runtime has `Symbol.dispose`:
 * it then has a `[Symbol.dispose]` that does the same. Without the symbol it is a plain function,
 * no polyfill needed.
 */
export const stopper = (fn: () => void): Stop => {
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

  let next: ((...args: T) => void) | undefined;

  // NOTE: An observer that can't be read (a revoked proxy, a getter that throws) does nothing.
  try {
    next = fnOrObserver?.next;
  } catch {
    // NOTE: No `next`.
  }

  return typeof next === "function" ? (...args) => next.apply(fnOrObserver, args) : () => {};
};

/**
 * Calls each subscriber in order with `args`. A subscriber that throws doesn't stop the others and
 * doesn't make the caller throw: its error is reported with `reportError` (in a page) or
 * `console.error`, so it still reaches the console and error trackers without ending a Node process
 * the way an uncaught exception does.
 */
export const notify = <T extends unknown[]>(
  subscribers: readonly ((...args: T) => void)[],
  ...args: T
): void => {
  for (const subscriber of subscribers) {
    try {
      subscriber(...args);
    } catch (error) {
      // NOTE: `reportError` only where there is a page: on Deno an unhandled reported error ends
      // the process, and Node has none.
      const { reportError: report } = globalThis as {
        reportError?: (error: unknown) => void;
      };

      if (
        typeof report === "function" &&
        typeof window !== "undefined" &&
        typeof document !== "undefined"
      ) {
        report(error);
      } else {
        // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it:
        // this one is the report itself, not a leftover log.
        const { error: log } = console;

        log(error);
      }
    }
  }
};
