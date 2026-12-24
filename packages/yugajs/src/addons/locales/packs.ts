/**
 * A word pack that is loaded when it is needed: `() => import("./fr.js")`, a module whose default
 * export is a partial locale (the pack of a language, merged over the locale by
 * `yuga.locale(tag)`).
 */
export type PackLoader = () => Promise<{ default: object }>;

/**
 * A module of the loaders of an addon's packs, imported when the first pack is wanted: the module
 * `() => import("./packs.js")` has, its default export is the loaders keyed by canonical language
 * tag.
 */
export type PackMap = () => Promise<{ default: Record<string, PackLoader> }>;

/**
 * The pack maps of the addons each factory has, keyed by factory and addon. Filled by
 * `registerPacks` when an addon is installed, read by `yuga.locale(tag)`: a factory loads the packs
 * of the addons it has, and no others.
 */
const maps = new WeakMap<object, Record<string, PackMap>>();

/**
 * The pack maps of the addons of a factory (the locales addon registers its own when it is
 * installed, so a factory that asks has some).
 */
export const packsOf = (factory: object): Record<string, PackMap> => maps.get(factory)!;

/**
 * The hook an addon with word packs calls when it is installed, `registerPacks(factory,
 * "recurrence", () => import("./packs.js"))`, for `yuga.locale(tag)` to load its pack of the tag's
 * language with the ones of the factory's other addons. The map (`export default { fr: () =>
 * import("../../locale/recurrence/fr.js") }`) is lazy too, and has a literal `import()` for each
 * pack, so a bundler splits the map and each pack into chunks of their own: the addon's bundle
 * holds neither, an app that never loads a pack pays for a line.
 *
 * @param factory - The factory the addon is installed on.
 * @param addon - The addon's name, a second call with it replaces the first.
 * @param map - Imports the module of the loaders, keyed by canonical language tag.
 */
export const registerPacks = (factory: object, addon: string, map: PackMap): void => {
  const own = maps.get(factory) ?? maps.set(factory, Object.create(null)).get(factory)!;

  own[addon] = map;
};
