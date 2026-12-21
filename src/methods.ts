import type { Yuga } from "./index.js";

/**
 * The addons made by `defineAddon`, so `augment` can leave them alone.
 */
export const defined: WeakSet<object> = new WeakSet();

/**
 * The holders of the methods of core's class that addons wrap (`yuga.$.previous`), `augment`
 * refreshes them.
 */
export const coreMethods: Record<string, { f: Function }> = Object.create(null);

/**
 * The methods of a class by name.
 */
export const methodsOf = (Class: typeof Yuga): Record<string, Function> =>
  <Record<string, Function>>(<unknown>Class.prototype);

/**
 * What `yugajs/addons/augment` needs of every factory: the classes made by `with` (weakly, so a
 * factory nobody uses is collected) and the functions to run on a class made later.
 */
export const augmented: {
  /**
   * The classes of the factories made by `with`.
   */
  all: WeakRef<typeof Yuga>[];
  /**
   * What `augment` was given, each one runs on a class once it is installed.
   */
  fns: ((Class: typeof Yuga) => void)[];
} = { all: [], fns: [] };
