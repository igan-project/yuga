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
       * Development warnings: `true` silences every key of the call, a list silences only the keys
       * in it, `false` or absent warns for all. It doesn't silence the warning of a key already
       * applied with a different function.
       */
      quiet?: boolean | readonly string[] | undefined;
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
           * - A property (`daysInMonth`) is a getter: replace it with `Object.defineProperty`, which
           *   reaches the factories the same way.
           * - A method it adds goes on core once, every factory inherits it. What it sets on a
           *   factory's class for a name that class didn't have is dropped, core has it.
           * - `delete Class.prototype.format` removes an addon's method from every factory that has
           *   it, a call then falls back to core's method of that name, or is a `TypeError` when
           *   core has none.
           * - Only factories made after the addon was installed (`with(augment)`, anywhere in the
           *   program) are reached: one made before it is not tracked, so install it first. In
           *   development, the first call with a key that isn't quiet logs one warning, listing the
           *   keys, when such factories exist.
           * - Statics set on a factory's class and what a function does after an `await` aren't
           *   applied to the factories (the first lands on core's class only, the second on the
           *   class that call got, uncleaned): keep a function synchronous.
           * - A factory a function creates (`f.with(...)`) doesn't get that function, so it ends.
           * - The functions run in the key order of the object, each under its key (an ordinary
           *   string). The key is what makes a call repeatable: a later call with a key already
           *   applied with the same function does nothing, with a different function it is skipped
           *   (reload to apply the new one, or use another key) and, in development, warns whatever
           *   `quiet` says.
           * - `quiet: true` silences the development warnings of every key of the call, `quiet:
           *   ["fix-2551"]` only the keys listed, `false` or no options warns for all.
           * - Addons can't be passed (a type error, and at runtime they're skipped): install them
           *   with `with`.
           * - A function that throws reaches the caller (of `augment`, or of the `with` that made the
           *   factory), like a callback of `Array.prototype.map`, and isn't kept: factories made
           *   later don't get it, and its key can be used again. What it changed before it threw,
           *   or on factories it had already reached, stays.
           * - In development (`process.env.NODE_ENV` isn't `"production"`) each key that isn't quiet
           *   logs one warning when it is applied, naming the key: an escape hatch.
           * - New methods need types: declare them on `yuga.YugaMembers` (instance methods) or
           *   `yuga.FactoryMembers` (members of the factory) with `declare module "yugajs"`.
           *   Replacing an existing method needs none.
           *
           * @example
           *   yuga.augment(
           *     {
           *       "is-weekend": (Class) => {
           *         Object.assign(Class.prototype, {
           *           isWeekend(this: import("yugajs").yuga.Yuga) {
           *             return this.dayOfWeek > 5;
           *           },
           *         });
           *       },
           *     },
           *     { quiet: true }
           *   );
           */
          augment(augmenters: Record<string, Augmenter>, options?: AugmentOptions): void;
        };
      };
    }
  }
}

// NOTE: Whether the warning of factories made before the addon was logged already.
let isEarlyWarned = false;

type Class = typeof Yuga;

interface Entry {
  /**
   * The key the function was applied under.
   */
  readonly key: string;
  readonly fn: (yugaClass: Class, yugaFactory: yuga.Factory) => void;
  /**
   * While it runs, a factory it creates doesn't get it, so it ends.
   */
  isRunning: boolean;
}

// NOTE: The functions of every call, so a factory made later gets them, in order.
let entries: Entry[] = [];
// NOTE: Weak, a factory no one holds is freed. Pruned when it grows, not only when `augment` is
// called.
let refs: WeakRef<Class>[] = [];
let limit = 64;
// NOTE: The functions a class has run, once each.
const applied = new WeakMap<Class, Set<Entry>>();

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
    entry.fn(Class, isCore ? Class.f : Object.create(Class.f));
  } catch (error) {
    // NOTE: A function that throws isn't kept: no later factory gets it, and its key is free. It
    // can be gone already, when it ran again inside its own run on another class.
    entries = entries.filter((other) => other !== entry);

    throw error;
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
  refs.push(new WeakRef(Child));

  if (refs.length > limit) prune();

  for (const entry of entries.slice()) run(Child, entry, false);
};

/**
 * Adds `yuga.augment`, an escape hatch that changes every method of every factory, core's and the
 * addons', once each. `yugajs/addons/augment`.
 *
 * NOTE: Without it a factory has no `augment` and core keeps no registry of factories, install
 * addons with `with`.
 */
export const augment: Addon<undefined, "augment"> = defineAddon<undefined, "augment">({
  id: "augment",
  install({ Class, yuga: factory }) {
    // NOTE: A factory made by `with` is a subclass of core's own class, whichever factory it is
    // installed on, and core's class holds the root factory.
    const core: Class = Object.getPrototypeOf(Class);

    onFactory.f = register;

    factory.augment = (
      augmenters: Record<string, yuga.Augmenter>,
      options?: yuga.AugmentOptions
    ): void => {
      // NOTE: A non-object is ignored.
      if (typeof augmenters !== "object" || !augmenters) return;

      // NOTE: What an addon wraps through `previous` is core's method as it is now, so the
      // outermost method of each class is the one a function changes, once.
      for (const name of Object.getOwnPropertyNames(core.prototype)) {
        const { value, get } = Object.getOwnPropertyDescriptor(core.prototype, name)!;
        const own = value ?? get;

        if (typeof own === "function" && name !== "constructor") coreMethods[name] ??= { f: own };
      }

      // NOTE: Plain data for the development warnings below, the factories made before are counted
      // before a function can make more.
      const early = onFactory.n;
      const added: string[] = [];
      const conflicts: string[] = [];

      for (const key of Object.keys(augmenters)) {
        const fn = augmenters[key];

        // NOTE: An addon is skipped, `defineAddon` made it for `with`.
        if (typeof fn !== "function" || defined.has(fn)) continue;

        const known = entries.find((e) => e.key === key);

        if (known) {
          // NOTE: The same function again is silent, another one is skipped and reported.
          if (known.fn !== fn) conflicts.push(key);

          continue;
        }

        const entry: Entry = { key, fn: <Entry["fn"]>fn, isRunning: false };

        added.push(key);
        entries.push(entry);
        run(core, entry, true);

        // NOTE: A snapshot, a function that makes factories doesn't make this loop longer. Pruned
        // first: `deref` keeps a class alive for the rest of the job, so the ones left are there.
        prune();

        for (const ref of refs.slice()) run(ref.deref()!, entry, false);
      }

      // NOTE: Development only: `process.env.NODE_ENV` is written the way
      // bundlers replace it (the same as `fromIntl`'s warning), a runtime without `process` has no
      // warning, and a production bundle has no code of any warning left. `warn` is taken apart so
      // the bundle has no `console.` call.
      try {
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        if (process.env.NODE_ENV !== "production") {
          const { warn } = console;
          const quiet = options?.quiet;
          const loud = added.filter((key) =>
            Array.isArray(quiet) ? !quiet.includes(key) : quiet !== true
          );

          for (const key of conflicts)
            warn(
              `yuga.augment "${key}" is already applied with a different function; it was skipped (reload to apply the new one, or use another key)`
            );

          for (const key of loud)
            warn(
              `yuga.augment "${key}": an escape hatch that changes every factory, install addons with \`with\`.`
            );

          if (!isEarlyWarned && early && loud.length) {
            isEarlyWarned = true;
            warn(
              `yuga.augment ${loud.map((key) => `"${key}"`).join(", ")}: ${early} factor${early === 1 ? "y was" : "ies were"} made before \`augment\` was installed, it isn't reached, install \`augment\` before building other factories.`
            );
          }
        }
      } catch {}
    };
  },
});
