import { yuga } from "yugajs";
import { weekYear } from "../../helpers/week-year.js";

/**
 * The week of the year in the instance's locale (`w` of `yugajs/addons/weeks`).
 */
// NOTE: The same as `localeWeek` of `yugajs/addons/weeks`, duplicated because importing that module
// would load the whole addon for a small function.
const localeWeek = (instance: yuga.Yuga, locale: yuga.Locale): number =>
  yuga.$.weekOfYear(instance, yuga.$.weekStart(locale), yuga.$.yearStart(locale));

/**
 * Day.js's `advancedFormat` tokens that the core doesn't format (`Q` and `Do` are in the core, `w`,
 * `ww`, `W` and `WW` in `yugajs/addons/weeks`):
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
    weekYear(instance, yuga.$.weekStart(locale), yuga.$.yearStart(locale))
  );
  yuga.$.formatToken("GGGG", (instance) => weekYear(instance, 1, 4));
  // NOTE: The time zone's name in `en-US`, the same as Day.js (see `offsetName`).
  yuga.$.formatToken("z", (instance) => instance.offsetName());
  yuga.$.formatToken("zzz", (instance) => instance.offsetName("long"));
};
