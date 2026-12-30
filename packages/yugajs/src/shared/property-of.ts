import { coreMethods } from "../methods.js";

/**
 * The property of an object or of a prototype of it, which has it: what an addon that overrides a
 * getter reads the one before from, without calling it.
 *
 * NOTE: Core's is its own getter as it was before `augment`, as a method's (`coreMethods`).
 */
export const propertyOf = (target: object, name: string): PropertyDescriptor => {
  const property = Object.getOwnPropertyDescriptor(target, name);

  if (!property) return propertyOf(<object>Object.getPrototypeOf(target), name);

  return coreMethods[name] && Object.getPrototypeOf(target) === Object.prototype
    ? { ...property, get: <() => number | string | boolean | null>coreMethods[name].f }
    : property;
};
