/**
 * The property of an object or of a prototype of it, `undefined` when it has none: what an addon
 * that overrides a getter reads the one before from, without calling it.
 */
export const propertyOf = (target: object, name: string): PropertyDescriptor | undefined => {
  for (let at: object | null = target; at; at = Object.getPrototypeOf(at)) {
    const property = Object.getOwnPropertyDescriptor(at, name);

    if (property) return property;
  }

  return undefined;
};
