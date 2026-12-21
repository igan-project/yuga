import { defineAddon, type yuga, type Addon } from "yugajs";
import { coreMethods, defined, methodsOf } from "../../methods.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A function of `yuga.augment`: it gets core's class and the root factory. A type error for an
     * addon (the brand of `Addon` is `never` here).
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
           * is `with`). Each function is called with core's class and the root factory, so every
           * factory sees what it changes, the ones made before too (their classes extend core's),
           * whichever factory `augment` is called on. For a local fix before a patched release, or
           * to reshape the whole library.
           *
           * It changes core's own class, which every factory inherits. The methods an addon
           * installs (`format`, …) belong to that addon's factories, so `augment` doesn't change
           * them: to change one, write an addon with `defineAddon` that wraps the method
           * (`previous`).
           *
           * - A last argument that isn't a function is the options, see `AugmentOptions`.
           * - Addons can't be passed (a type error, and at runtime they're skipped): install them
           *   with `with`.
           * - A function that throws is caught and reported with a `console.warn` in development, the
           *   rest still run.
           * - In development (`process.env.NODE_ENV` isn't `"production"`) the first call that
           *   doesn't turn it off logs one warning.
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

/**
 * Adds `yuga.augment`, an escape hatch that changes core's class and the root factory for every
 * factory. `yugajs/addons/augment`. It doesn't change the methods other addons installed, wrap
 * those with an addon made by `defineAddon`.
 *
 * NOTE: Without it a factory has no `augment`, install addons with `with`.
 */
export const augment: Addon<undefined, "augment"> = defineAddon<undefined, "augment">(
  (_, Class, factory) => {
    // NOTE: A factory made by `with` is a subclass of core's own class, whichever factory it is
    // installed on, and core's class holds the root factory.
    const core = <typeof Class & { f: yuga.Factory }>(<unknown>Object.getPrototypeOf(Class));

    // NOTE: Changes core's class and the root factory, so every factory sees it (a factory's class
    // extends core's). A function that throws is caught and reported, and the rest still run. An
    // addon is skipped, `defineAddon` made it for `with`.
    factory.augment = (...args: unknown[]): void => {
      // NOTE: Development only, and never a throw: `process.env.NODE_ENV` is written the way
      // bundlers replace it (the same as `fromIntl`'s warning), a runtime without `process` has no
      // warning, and a production bundle has no code of any warning left. `warn` is taken apart so
      // the bundle has no `console.` call.
      try {
        const last = args[args.length - 1];

        if (
          // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
          process.env.NODE_ENV !== "production" &&
          !isAugmentWarned &&
          (typeof last === "function" ? undefined : <yuga.AugmentOptions | null>last)?.warn !==
            false
        ) {
          const { warn } = console;

          isAugmentWarned = true;
          warn(
            "yugajs: `augment` is an escape hatch that changes every factory, install addons with `with`."
          );
        }
      } catch {}

      for (const fn of args) {
        if (typeof fn !== "function" || defined.has(fn)) continue;

        const report = (error: unknown) => {
          try {
            if (
              // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
              process.env.NODE_ENV !== "production"
            ) {
              const { warn } = console;

              warn("yugajs: a function of `augment` threw.", fn, error);
            }
          } catch {}
        };

        try {
          // NOTE: A promise that rejects is reported the same, not left unhandled.
          Promise.resolve(fn(core, core.f)).catch(report);
        } catch (error) {
          report(error);
        }
      }

      // NOTE: Addons that wrap a method of core's class see the new one.
      for (const name in coreMethods) coreMethods[name]!.f = methodsOf(<never>core)[name]!;
    };
  }
);
