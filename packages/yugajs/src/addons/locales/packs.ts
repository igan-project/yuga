/**
 * A word pack that is loaded when it is needed: `() => import("./fr.js")`, a module whose default
 * export is a partial locale (the pack of a language, merged over the locale by
 * `yuga.locale.load`).
 */
export type PackLoader = () => Promise<{ default: object }>;

/**
 * A module of the loaders of an addon's packs, imported when the first pack is wanted: the module
 * `() => import("./packs.js")` has, its default export is the loaders keyed by canonical language
 * tag.
 */
export type PackMap = () => Promise<{ default: Record<string, PackLoader> }>;

/**
 * The pack maps of every addon that has packs, keyed by addon. Filled by `registerPacks`, read by
 * `yuga.locale.load`.
 */
export const packs: Record<string, PackMap> = Object.create(null);

/**
 * The hook an addon with word packs calls when it is installed, `registerPacks("recurrence", () =>
 * import("./packs.js"))`, for `yuga.locale.load(tag)` to load its pack of the tag's language with
 * the ones of the other addons. The map (`export default { fr: () =>
 * import("../../locale/recurrence/fr.js") }`) is lazy too, and has a literal `import()` for each
 * pack, so a bundler splits the map and each pack into chunks of their own: the addon's bundle
 * holds neither, an app that never loads a pack pays for a line.
 *
 * @param addon - The addon's name, a second call with it replaces the first.
 * @param map - Imports the module of the loaders, keyed by canonical language tag.
 */
export const registerPacks = (addon: string, map: PackMap): void => {
  packs[addon] = map;
};
