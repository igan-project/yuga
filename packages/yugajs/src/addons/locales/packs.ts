/**
 * A word pack that is loaded when it is needed: `() => import("./fr.js")`, a module whose default
 * export is a partial locale (the pack of a language, merged over the locale by
 * `yuga.locale.load`).
 */
export type PackLoader = () => Promise<{ default: object }>;

/**
 * The packs of every addon that has them, `addon` then the canonical tag of the language (what `new
 * Intl.Locale(tag).baseName` gives: `fr`, `zh-Hant`) to the pack's loader. Filled by
 * `registerPacks`, read by `yuga.locale.load`.
 */
export const packs: Record<string, Record<string, PackLoader>> = Object.create(null);

/**
 * The hook an addon with word packs calls when it is installed, `registerPacks("recurrence", { fr:
 * () => import("../../recurrence/fr.js") })`, for `yuga.locale.load(tag)` to load its pack of the
 * tag's language with the ones of the other addons. Write a literal `import()` for each pack, so a
 * bundler splits each into a chunk of its own, the addon's bundle holds no pack.
 *
 * @param addon - The addon's name, a second call with it replaces the first.
 * @param loaders - The loaders, keyed by canonical language tag.
 */
export const registerPacks = (addon: string, loaders: Record<string, PackLoader>): void => {
  packs[addon] = loaders;
};
