import type { Yuga } from "./index.js";

/**
 * The addons made by `defineAddon`, so `augment` can leave them alone.
 */
export const defined: WeakSet<object> = new WeakSet();

/**
 * The holders of the methods of core's class that addons wrap (`yuga.$.previous`). They hold core's
 * own method as it was before `augment`, which changes the outermost method a factory's class has
 * once, so a wrapper that calls its `previous` isn't augmented twice.
 */
export const coreMethods: Record<string, { f: Function }> = Object.create(null);

/**
 * The methods of a class by name.
 *
 * NOTE: The cast goes through `unknown`, a class has no index signature to compare with.
 */
export const methodsOf = (Class: typeof Yuga): Record<string, Function> =>
  <Record<string, Function>>(<unknown>Class.prototype);

/**
 * Called with the class of every factory `with` makes, once its addons are installed. Only the
 * `augment` addon sets it, so a program without it keeps no registry of factories and pays one
 * read.
 */
export const onFactory: { f?: (Class: typeof Yuga) => void; n?: number } = {};
// NOTE: `n` is read in development only (`augment` warns): the factories `with` made before `augment` was installed.
