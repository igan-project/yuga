import { Yuga, type yuga as yugaType } from "yugajs";
import { localeDataExtension } from "./instance.js";

export { localeDataExtension } from "./instance.js";

declare module "yugajs" {
  export namespace yuga {
    export interface Factory {
      /**
       * The data of the global locale (Day.js's `localeData`). Its `months()` and siblings ignore
       * an instance and return the list of names.
       */
      localeData(): yuga.LocaleData;

      /**
       * The month names of the global locale, January first.
       */
      months(): string[];

      /**
       * The short month names of the global locale.
       */
      monthsShort(): string[];

      /**
       * The weekday names of the global locale, Sunday first, or starting on the locale's first day
       * of the week with `localeOrder`.
       */
      weekdays(localeOrder?: boolean): string[];

      /**
       * The short weekday names of the global locale (see `weekdays`).
       */
      weekdaysShort(localeOrder?: boolean): string[];

      /**
       * The minimal weekday names of the global locale (see `weekdays`).
       */
      weekdaysMin(localeOrder?: boolean): string[];

      /**
       * Merges a partial locale into a loaded locale (a locale already used, registered, or `en`),
       * so instances in it (new or existing) see the change, and returns it. Does nothing (and
       * returns `null`, where Day.js returns `undefined`) for a locale that isn't loaded, and for
       * an update that leaves no locale (`months` that aren't a list): the locale stays as it was.
       * No partial changes nothing.
       *
       * Objects (`formats`) are merged, anything else is replaced. Names of `Intl` locales are
       * replaced too, with plain properties.
       *
       * ```ts
       * yuga.updateLocale("en", { months: ["Jan.", "Feb.", …] });
       * ```
       */
      updateLocale(name: string, partial: Partial<Locale>): Locale | null;
    }
  }
}

/**
 * Day.js's `localeData` and `updateLocale` plugins: the global locale's data and names
 * (`yuga.localeData()`, `yuga.months()`, `yuga.weekdays()`…), and `yuga.updateLocale`. Also
 * installs `localeDataExtension` (same entry), the `.localeData()` instance method.
 *
 * ```ts
 * import { localeData } from "yugajs/addons/locale-data";
 *
 * yuga.plug(localeData);
 * yuga.weekdays(true); // ["Sunday", …] (starting on the locale's first day)
 * ```
 */
export const localeData: yugaType.Plugin<undefined> = (_, yuga) => {
  yuga.extend(localeDataExtension);

  // NOTE: Called on a config, `localeData` is the global locale's, no instance is created.
  yuga.localeData = () => Yuga.prototype.localeData.call(<Yuga>{});

  (["months", "monthsShort", "weekdays", "weekdaysShort", "weekdaysMin"] as const).forEach(
    (name) => {
      yuga[name] = (localeOrder?: boolean) => {
        const data = yuga.localeData();
        const list = data[name]();

        // NOTE: Starting on the locale's first day of the week, Day.js's `localeOrder`.
        return localeOrder ? list.map((__, at) => list[(at + data.firstDayOfWeek()) % 7]!) : list;
      };
    }
  );

  yuga.updateLocale = (name, partial) => {
    const key = typeof name === "string" ? name.toLowerCase() : "";
    const locale = yuga.locales[key];

    if (!locale) return null;

    // NOTE: A new locale object replaces the old one (instances look it up by name), so the caches
    // keyed by the locale (localized formats, meridiems) start over. Its own properties are copied
    // as they are, `Intl` locales' lazy names stay lazy (getters), and their getters are replaced
    // by the update, so a name list is never assigned. The copy is configurable, so a frozen locale
    // (or one with fixed properties) can be updated.
    const descriptors = Object.getOwnPropertyDescriptors(locale);

    Object.values(descriptors).forEach((descriptor) => (descriptor.configurable = true));

    const updated = Object.defineProperties({}, descriptors);

    // NOTE: No partial (or one that isn't an object) updates nothing.
    for (const [property, value] of Object.entries(partial ?? {})) {
      const own = (<Record<string, unknown>>(<unknown>locale))[property];

      Object.defineProperty(updated, property, {
        value:
          own &&
          value &&
          typeof own === "object" &&
          typeof value === "object" &&
          !Array.isArray(own)
            ? { ...own, ...value }
            : value,
        writable: true,
        configurable: true,
        enumerable: true,
      });

      // NOTE: The month names used in a date (Russian's genitive) are `Intl`'s, new standalone names
      // are used there too.
      if ((property === "months" || property === "monthsShort") && `$${property}` in updated) {
        Object.defineProperty(updated, `$${property}`, { value: undefined, writable: true });
      }
    }

    // NOTE: An update that leaves no locale (`months: 1`) is ignored, the registered one stays.
    const result = <yugaType.Locale>updated;

    return Array.isArray(result.months) &&
      Array.isArray(result.weekdays) &&
      typeof result.ordinal === "function" &&
      yuga.locale(key, <yugaType.Locale>updated, true)
      ? <yugaType.Locale>updated
      : null;
  };
};
