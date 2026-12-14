import { yuga } from "yugajs";

/**
 * The week of the year in the instance's locale (`w` of `yugajs/extension/weeks`).
 */
// NOTE: The same as `localeWeek` of `yugajs/extension/weeks`, duplicated the same as `weekYear` below.
const localeWeek = (instance: yuga.Yuga, locale: yuga.Locale): number =>
  yuga.$.weekOfYear(instance, yuga.$.weekStart(locale), yuga.$.yearStart(locale));

/**
 * The year a week belongs to, derived from its number: week 1 in December is the next year's, a
 * week of 52 or more in January the previous year's.
 */
// NOTE: The same as `weekYear` of `yugajs/extension/weeks`, duplicated because importing that module
// would load the whole extension for two small functions (see the helper policy in
// `src/extension/index.ts`).
const weekYear = (instance: yuga.Yuga, week: number): number => {
  // NOTE: The ISO year and month, the weeks are the same in every calendar.
  const [y, M] = <[number, number]>yuga.$.isoWallOf(instance);

  return M === 11 && week === 1 ? y + 1 : M === 0 && week > 51 ? y - 1 : y;
};

/**
 * Day.js's `advancedFormat` tokens that the core doesn't format (`Q` and `Do` are in the core, `w`,
 * `ww`, `W` and `WW` in `yugajs/extension/weeks`):
 *
 * - `X` Unix seconds, `x` Unix milliseconds.
 * - `k` `kk` the hour from 1 to 24.
 * - `wo` the ordinal week of the locale.
 * - `gggg` the year of the locale's week, `GGGG` the year of the ISO week.
 * - `z` the short time zone name, `zzz` the long one (always in `en-US`).
 */
export const advancedFormat: yuga.Extension<undefined> = () => {
  yuga.$.formatToken("X", ({ $e }) => Math.floor($e / 1e3));
  yuga.$.formatToken("x", ({ $e }) => $e);
  yuga.$.formatToken("k", ({ h }) => h || 24);
  yuga.$.formatToken("kk", ({ h }) => String(h || 24).padStart(2, "0"));
  // NOTE: Day.js-style locales wrap ordinals in brackets (`[20th]`), the same as `Do`.
  yuga.$.formatToken("wo", (instance, locale) =>
    String(locale.ordinal(localeWeek(instance, locale), "W")).replace(/^\[|]$/g, "")
  );
  yuga.$.formatToken("gggg", (instance, locale) =>
    weekYear(instance, localeWeek(instance, locale))
  );
  yuga.$.formatToken("GGGG", (instance) => weekYear(instance, yuga.$.weekOfYear(instance, 1, 4)));
  // NOTE: The time zone's name in `en-US`, the same as Day.js (see `offsetName`).
  yuga.$.formatToken("z", (instance) => instance.offsetName());
  yuga.$.formatToken("zzz", (instance) => instance.offsetName("long"));
};
