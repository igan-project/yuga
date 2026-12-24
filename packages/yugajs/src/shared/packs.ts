/**
 * The kinds of pack each factory takes, keyed by factory. Filled by `takePacks` when an addon is
 * installed, read by `yuga.locale(tag, packs)`: a factory keeps the packs of the addons it has, and
 * ignores the others.
 */
const kinds = new WeakMap<object, Set<string>>();

/**
 * The hook an addon with packs calls when it is installed, `takePacks(factory, "recurrence")`: the
 * factory then keeps the packs of that kind (`yugajs/locale/recurrence/*`) it is given.
 *
 * @param factory - The factory the addon is installed on.
 * @param kind - The kind of pack the addon reads: `words`, `duration`, `range` or `recurrence`.
 */
export const takePacks = (factory: object, kind: string): void => {
  (kinds.get(factory) ?? kinds.set(factory, new Set()).get(factory)!).add(kind);
};

/**
 * Whether the factory has an addon that reads this kind of pack (the locales addon, the only
 * caller, always has taken `words`).
 */
export const takesPack = (factory: object, kind: string): boolean => kinds.get(factory)!.has(kind);
