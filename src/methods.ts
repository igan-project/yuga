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
