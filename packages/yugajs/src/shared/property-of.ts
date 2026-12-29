import { coreMethods } from "../methods.js";

/**
 * The property of an object or of a prototype of it, `undefined` when it has none: what an addon
 * that overrides a getter reads the one before from, without calling it.
 *
 * NOTE: Core's is its own getter as it was before `augment`, as a method's (`coreMethods`).
 */
export const propertyOf = (target: object, name: string): PropertyDescriptor | undefined => {
  for (let at: object | null = target; at; at = Object.getPrototypeOf(at)) {
    const property = Object.getOwnPropertyDescriptor(at, name);

    if (property)
      return coreMethods[name] && Object.getPrototypeOf(at) === Object.prototype
        ? { ...property, get: <() => number | string | boolean | null>coreMethods[name].f }
        : property;
  }

  return undefined;
};
