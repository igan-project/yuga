import { defineAddon, type yuga, type Addon } from "yugajs";
import { coreMethods, defined, onFactory } from "../../methods.js";
import type { Yuga } from "../../index.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A function of `yuga.augment`: it gets the class and the factory it changes (core's, then each
     * factory's). A type error for an addon (the brand of `Addon` is `never` here).
     */
    export type Augmenter = ((yugaClass: yuga.YugaClass, yugaFactory: yuga.Factory) => void) & {
      readonly $addon?: never;
    };

    /**
     * The options of `yuga.augment`.
     */
    export interface AugmentOptions {
      /**
       * `false` turns off the warning the first call logs in development.
       */
      warn?: boolean;
    }

    /**
     * What the augment addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      augment: {
        Factory: {
          /**
           * An escape hatch that changes yuga for every factory, not the way to add features (that
           * is `with`). Each function is called with the class and the factory of core (the root
           * factory), then with the class of every factory made since the addon was installed, and
           * a copy of its factory, the ones that come later too, once each. It changes every
           * method: core's, and the ones addons installed (`format`, `add` of `duration`, …). For a
           * local fix before a patched release, or to reshape the whole library.
           *
           * - A function gets the real class, so `new Class()`, `instanceof Class` and `extends
           *   Class` work. A method it wraps or replaces on a class is the outermost one the class
           *   has, so each call goes through the wrapper once, whatever addons wrapped the method
           *   before.
           * - A method it adds goes on core once, every factory inherits it. What it sets on a
           *   factory's class for a name that class didn't have is dropped, core has it.
           * - `delete Class.prototype.format` removes an addon's method from every factory that has
           *   it, a call then falls back to core's method of that name, or is a `TypeError` when
           *   core has none.
           * - Only factories made after the addon was installed (`with(augment)`, anywhere in the
           *   program) are reached: one made before it is not tracked, so install it first. In
           *   development, the first call that doesn't pass `{ warn: false }` logs one warning when
           *   such factories exist.
           * - Statics set on a factory's class and what a function does after an `await` aren't
           *   applied to the factories (the first lands on core's class only, the second on the
           *   class that call got, uncleaned): keep a function synchronous.
           * - A factory a function creates (`f.with(...)`) doesn't get that function, so it ends.
           * - A last argument that isn't a function is the options, see `AugmentOptions`.
           * - Addons can't be passed (a type error, and at runtime they're skipped): install them
           *   with `with`.
           * - A function that throws (or returns a rejected promise) is caught and reported once with
           *   a `console.warn` in development, the rest still run. `augment` never throws.
           * - In development (`process.env.NODE_ENV` isn't `"production"`) the first call that
           *   doesn't pass `{ warn: false }` logs one warning, an escape hatch.
           * - New methods need types: declare them on `yuga.YugaMembers` (instance methods) or
           *   `yuga.FactoryMembers` (members of the factory) with `declare module "yugajs"`.
           *   Replacing an existing method needs none.
           *
           * @example
           *   yuga.augment(
           *     (Class) => {
           *       Class.prototype.isWeekend = function () {
           *         return this.day() % 6 === 0;
           *       };
           *     },
           *     { warn: false }
           *   );
           */
          augment(
            ...args: [Augmenter, ...Augmenter[]] | [Augmenter, ...Augmenter[], AugmentOptions]
          ): void;
        };
      };
    }
  }
}

// NOTE: Whether the escape hatch warning was logged already, once per process.
let isAugmentWarned = false;
// NOTE: Whether the warning of factories made before the addon was logged already.
let isEarlyWarned = false;

type Class = typeof Yuga;

interface Entry {
  readonly fn: (yugaClass: Class, yugaFactory: yuga.Factory) => void;
  /**
   * Reported once, a function that throws for every factory isn't a flood.
   */
  isReported: boolean;
  /**
   * While it runs, a factory it creates doesn't get it, so it ends.
   */
  isRunning: boolean;
}

// NOTE: The functions of every call, so a factory made later gets them, in order.
const entries: Entry[] = [];
// NOTE: Weak, a factory no one holds is freed. Pruned when it grows, not only when `augment` is
// called.
let refs: WeakRef<Class>[] = [];
let limit = 64;
// NOTE: The functions a class has run, once each.
const applied = new WeakMap<Class, Set<Entry>>();

const report = (entry: Entry, error: unknown) => {
  try {
    if (
      // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
      process.env.NODE_ENV !== "production" &&
      !entry.isReported
    ) {
      const { warn } = console;

      entry.isReported = true;
      warn("yugajs: a function of `augment` threw.", entry.fn, error);
    }
  } catch {}
};

/**
 * Runs a function on a class once. Core's class (the root factory) gets it as it is. A factory's
 * class gets the real class too, then what the run created for a name the class didn't have is
 * dropped (core's run covers it, and a wrapper of core's method there would wrap twice): its own
 * statics and methods. The factory it gets is a copy that reads the factory's members, what it sets
 * on it isn't kept (the members of the root factory are core's run).
 */
const run = (Class: Class, entry: Entry, isCore: boolean) => {
  const done = applied.get(Class) ?? new Set();

  applied.set(Class, done);

  if (done.has(entry) || entry.isRunning) return;

  done.add(entry);
  entry.isRunning = true;

  const targets = isCore ? [] : [Class, Class.prototype];
  const before = targets.map((target) => new Set(Reflect.ownKeys(target)));

  try {
    // NOTE: A promise that rejects is reported the same, not left unhandled.
    Promise.resolve(entry.fn(Class, isCore ? Class.f : Object.create(Class.f))).catch((error) =>
      report(entry, error)
    );
  } catch (error) {
    report(entry, error);
  } finally {
    entry.isRunning = false;

    for (const [at, target] of targets.entries())
      for (const key of Reflect.ownKeys(target))
        if (!before[at]!.has(key)) Reflect.deleteProperty(target, key);
  }
};

const prune = () => {
  refs = refs.filter((ref) => ref.deref());
  limit = Math.max(64, refs.length * 2);
};

const register = (Child: Class) => {
  try {
    refs.push(new WeakRef(Child));

    if (refs.length > limit) prune();

    for (const entry of entries.slice()) run(Child, entry, false);
  } catch {}
};

/**
 * Adds `yuga.augment`, an escape hatch that changes every method of every factory, core's and the
 * addons', once each. `yugajs/addons/augment`.
 *
 * NOTE: Without it a factory has no `augment` and core keeps no registry of factories, install
 * addons with `with`.
 */
export const augment: Addon<undefined, "augment"> = defineAddon<undefined, "augment">(
  (_, Class, factory) => {
    // NOTE: A factory made by `with` is a subclass of core's own class, whichever factory it is
    // installed on, and core's class holds the root factory.
    const core = <Class>Object.getPrototypeOf(Class);

    onFactory.f = register;

    factory.augment = (...args: (yuga.Augmenter | yuga.AugmentOptions)[]): void => {
      // NOTE: Development only, and never a throw: `process.env.NODE_ENV` is written the way
      // bundlers replace it (the same as `fromIntl`'s warning), a runtime without `process` has no
      // warning, and a production bundle has no code of any warning left. `warn` is taken apart so
      // the bundle has no `console.` call.
      try {
        const last = args[args.length - 1];
        const shouldWarn =
          (typeof last === "function" ? undefined : <yuga.AugmentOptions | null>last)?.warn !==
          false;

        if (
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          process.env.NODE_ENV !== "production" &&
          !isAugmentWarned &&
          shouldWarn
        ) {
          const { warn } = console;

          isAugmentWarned = true;
          warn(
            "yugajs: `augment` is an escape hatch that changes every factory, install addons with `with`."
          );
        }

        if (
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          process.env.NODE_ENV !== "production" &&
          !isEarlyWarned &&
          shouldWarn &&
          onFactory.n
        ) {
          const { warn } = console;

          isEarlyWarned = true;
          warn(
            `yugajs: ${onFactory.n} factor${onFactory.n === 1 ? "y was" : "ies were"} made before \`augment\` was installed, it isn't reached, install \`augment\` before building other factories.`
          );
        }
      } catch {}

      // NOTE: What an addon wraps through `previous` is core's method as it is now, so the
      // outermost method of each class is the one a function changes, once.
      for (const name of Object.getOwnPropertyNames(core.prototype)) {
        const { value } = Object.getOwnPropertyDescriptor(core.prototype, name)!;

        if (typeof value === "function" && name !== "constructor")
          coreMethods[name] ??= { f: value };
      }

      for (const fn of args) {
        // NOTE: An addon is skipped, `defineAddon` made it for `with`. The same function twice
        // runs once.
        if (typeof fn !== "function" || defined.has(fn) || entries.some((e) => e.fn === fn))
          continue;

        const entry: Entry = { fn: <Entry["fn"]>fn, isReported: false, isRunning: false };

        entries.push(entry);
        run(core, entry, true);

        // NOTE: A snapshot, a function that makes factories doesn't make this loop longer. Pruned
        // first: `deref` keeps a class alive for the rest of the job, so the ones left are there.
        prune();

        for (const ref of refs.slice()) run(ref.deref()!, entry, false);
      }
    };
  }
);
