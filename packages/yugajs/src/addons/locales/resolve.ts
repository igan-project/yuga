import type { yuga } from "yugajs";
import { locales } from "./registry.js";

/**
 * Whether `Intl` has data for a locale name (not English's fallback for a name it has none of).
 */
export const hasIntlData = (name: string): boolean => {
  try {
    return !!Intl.DateTimeFormat.supportedLocalesOf(name)[0];
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return false;
  }
};

/**
 * Whether an object has what `format` reads of a locale: its `months` and `weekdays`, and its
 * `ordinal`. Anything else (a number, a partial object) is an unknown locale.
 */
const isLocale = (object: unknown): object is yuga.Locale =>
  Array.isArray((<yuga.Locale>object)?.months) &&
  Array.isArray((<yuga.Locale>object).weekdays) &&
  typeof (<yuga.Locale>object).ordinal === "function";

/**
 * Resolves a locale (Day.js's `dayjs.locale`).
 *
 * - A registered name resolves its locale (names are lowercase, `"en-GB"` is `"en-gb"`), `en` is the
 *   one registered by default. Any other name is built by `resolve` out of `Intl` (any BCP 47 tag)
 *   and registered.
 * - A name with a locale object registers the object under that name.
 * - A locale object registers it under its own `name`.
 * - A name with a partial object (without `months` and `weekdays` lists and an `ordinal` function) is
 *   merged over the locale of that name by `resolve` too (`yuga.define({ locales: { fr: {
 *   recurrence } } })`). Anything else (a number, `null`, an array) registers nothing.
 *
 * Only resolves and registers, a factory keeps its own current locale (see `yuga.locale`). The
 * locales built out of `Intl` go to the registry every factory shares, the objects (and the partial
 * ones merged over a locale) to `scope`.
 *
 * @param resolve - Builds a locale that isn't registered (`resolveLocale` of the addon).
 * @param scope - Where a locale object is registered and names are looked up first: the registry
 *   (`yuga.define`), or a factory's own locales.
 * @returns The name of the resolved locale, `null` for an unknown one.
 */
export const locale = (
  resolve: (
    name: string,
    partial?: Partial<yuga.Locale>,
    table?: Record<string, yuga.Locale>
  ) => [name: string, locale: yuga.Locale] | undefined,
  preset?: string | yuga.Locale,
  object?: yuga.Locale,
  scope: Record<string, yuga.Locale> = locales
): string | null => {
  let name: string | null = null;

  if (typeof preset === "string") {
    const key = preset.toLowerCase();

    // NOTE: perf, a registered name is the common call: it's already there, nothing to store and no
    // pair to make.
    if (object == null && scope[key]) return key;

    // NOTE: A locale object is registered under the name as given (`"en-u-ca-hebrew"` isn't
    // `"en"`).
    const found: [string, yuga.Locale] | undefined = isLocale(object)
      ? [key, object]
      : resolve(key, object, scope);

    // NOTE: Only a locale built out of `Intl` is new to the registry: one found in the scope (a
    // factory's packed copy) stays there.
    if (found) {
      name = found[0];
      if (object != null) scope[name] = found[1];
      else if (!scope[name]) locales[name] = found[1];
    }
  } else if (isLocale(preset)) {
    // NOTE: Registered lowercase, the same as names, so it's found by any casing.
    scope[(name = preset.name.toLowerCase())] = preset;
  }

  return name;
};
