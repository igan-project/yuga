import { defineAddon, type yuga, type Addon } from "yugajs";
import { format } from "yugajs/addons/format";
import { templateFor } from "../../helpers/localized-format.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A locale's data, Day.js's `localeData` object.
     */
    export interface LocaleData<Ids extends string = never> {
      /**
       * The month names, January first. With an instance, that instance's month name (`MMMM`).
       */
      months(): string[];
      months(instance: yuga.Yuga<Ids>): string;

      /**
       * The short month names. With an instance, that instance's short month name (`MMM`).
       */
      monthsShort(): string[];
      monthsShort(instance: yuga.Yuga<Ids>): string;

      /**
       * The weekday names, Sunday first. With an instance, that instance's weekday name (`dddd`).
       */
      weekdays(): string[];
      weekdays(instance: yuga.Yuga<Ids>): string;

      /**
       * The short weekday names. With an instance, that instance's short weekday name (`ddd`).
       */
      weekdaysShort(): string[];
      weekdaysShort(instance: yuga.Yuga<Ids>): string;

      /**
       * The minimal weekday names. With an instance, that instance's minimal weekday name (`dd`).
       */
      weekdaysMin(): string[];
      weekdaysMin(instance: yuga.Yuga<Ids>): string;

      /**
       * The first day of the week, 0 is Sunday.
       */
      firstDayOfWeek(): number;

      /**
       * The template of a localized format (`"LT"`, `"LTS"`, `"L"`, `"LL"`, `"LLL"`, `"LLLL"`, and
       * their short forms), `null` for any other token.
       */
      longDateFormat(token: string): string | null;

      /**
       * The meridiem of an hour (`"AM"` / `"PM"` by default).
       */
      meridiem(hour: number, minute: number, isLowercase: boolean): string;

      /**
       * The ordinal of a number (`"1st"` in English).
       */
      ordinal(number: number, token?: string): string | number;
    }

    /**
     * What the localeData addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      localeData: {
        Yuga: {
          /**
           * The data of the instance's locale: names, first day of the week, formats, meridiem and
           * ordinal. `months(instance)` and its siblings return the name for that instance.
           *
           * Available with `yugajs/addons/locale-data`.
           */
          localeData(): yuga.LocaleData<Ids>;
        };
        Factory: {
          /**
           * The data of the global locale (Day.js's `localeData`). Its `months()` and siblings
           * ignore an instance and return the list of names.
           */
          localeData(): yuga.LocaleData<Ids>;

          /**
           * The month names of the global locale, January first.
           */
          months(): string[];

          /**
           * The short month names of the global locale.
           */
          monthsShort(): string[];

          /**
           * The weekday names of the global locale, Sunday first, or starting on the locale's first
           * day of the week with `localeOrder`.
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
           * Merges a partial locale into a loaded locale (a locale already used, registered, or
           * `en`), so instances in it (new or existing) see the change, and returns it. Does
           * nothing (and returns `null`, where Day.js returns `undefined`) for a locale that isn't
           * loaded, and for an update that leaves no locale (`months` that aren't a list): the
           * locale stays as it was. No partial changes nothing.
           *
           * Objects (`formats`) are merged, anything else is replaced. Names of `Intl` locales are
           * replaced too, with plain properties.
           *
           * ```ts
           * yuga.updateLocale("en", { months: ["Jan.", "Feb.", …] });
           * ```
           */
          updateLocale(name: string, partial: Partial<Locale<Ids>>): Locale<Ids> | null;
        };
      };
    }
  }
}

/**
 * The accessors of the names, by method: the locale's own list, the long list it is cut from, the
 * length to cut it to, and the token of an instance's name.
 */
const accessors = {
  months: ["months", "months", 0, "MMMM"],
  monthsShort: ["monthsShort", "months", 3, "MMM"],
  weekdays: ["weekdays", "weekdays", 0, "dddd"],
  weekdaysShort: ["weekdaysShort", "weekdays", 3, "ddd"],
  weekdaysMin: ["weekdaysMin", "weekdays", 2, "dd"],
} as const;

// NOTE: perf, a class with its methods on the prototype, a call only creates one small object.
class Data implements yuga.LocaleData<"localeData"> {
  declare months: yuga.LocaleData<"localeData">["months"];
  declare monthsShort: yuga.LocaleData<"localeData">["monthsShort"];
  declare weekdays: yuga.LocaleData<"localeData">["weekdays"];
  declare weekdaysShort: yuga.LocaleData<"localeData">["weekdaysShort"];
  declare weekdaysMin: yuga.LocaleData<"localeData">["weekdaysMin"];

  constructor(
    readonly $locale: yuga.Locale<"localeData">,
    readonly $global: boolean,
    readonly $factory: yuga.Factory<"localeData">
  ) {}

  firstDayOfWeek(): number {
    return this.$factory.$.weekStart(this.$locale);
  }

  longDateFormat(token: string): string | null {
    return typeof token === "string" && /^(LTS?|L{1,4})$/i.test(token)
      ? templateFor(this.$locale, token)
      : null;
  }

  meridiem(hour: number, minute: number, isLowercase: boolean): string {
    // NOTE: Numbers, a value that isn't one is `NaN` (PM).
    hour = this.$factory.$.number(hour);
    minute = this.$factory.$.number(minute);

    const period = hour < 12 ? "AM" : "PM";

    return this.$locale.meridiem
      ? this.$locale.meridiem(hour, minute, isLowercase)
      : isLowercase
        ? period.toLowerCase()
        : period;
  }

  ordinal(number: number, token?: string): string | number {
    return this.$locale.ordinal(this.$factory.$.number(number), token);
  }
}

Object.entries(accessors).forEach(([name, [own, long, length, token]]) => {
  (<Data & Record<string, unknown>>Data.prototype)[name] = function (
    this: Data,
    instance?: yuga.Yuga<Id>
  ) {
    // NOTE: Day.js's global `months(instance)` ignores the instance, the same as `yuga.months`.
    // Anything but an instance is no instance.
    if (this.$factory.isYuga(instance) && !this.$global) return instance.format(token);

    const names = this.$locale[own];

    // NOTE: Always a copy, a locale's list isn't handed out.
    return Array.isArray(names)
      ? [...names]
      : this.$locale[long].map((full) => String(full).slice(0, length));
  };
});

type Id = "localeData" | "format" | "locales";

/**
 * Day.js's `localeData` and `updateLocale` plugins: the global locale's data and names
 * (`yuga.localeData()`, `yuga.months()`, `yuga.weekdays()`…), and `yuga.updateLocale`. Also adds
 * the `.localeData()` instance method.
 *
 * ```ts
 * import { localeData } from "yugajs/addons/locale-data";
 *
 * const data = yuga.with(localeData);
 * data.weekdays(true); // ["Sunday", …] (starting on the locale's first day)
 * data("2024-05-15").locale("fr").localeData().months(); // ["janvier", …]
 * ```
 */
export const localeData: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, Yuga, yuga) => {
    // NOTE: `longDateFormat` reads the templates of `yugajs/addons/localized-format` (install it for
    // the `LT`… format tokens).
    Yuga.prototype.localeData = function (this: yuga.Yuga): yuga.LocaleData {
      return new Data(yuga.$.localeOf(this), !yuga.isYuga(this), yuga);
    };

    // NOTE: Called on a config, `localeData` is the global locale's, no instance is created.
    yuga.localeData = () => Yuga.prototype.localeData.call(<yuga.Yuga>{});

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
        const own = (<typeof locale & Record<string, unknown>>locale)[property];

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
      const result = <yuga.Locale>updated;

      return Array.isArray(result.months) &&
        Array.isArray(result.weekdays) &&
        typeof result.ordinal === "function" &&
        yuga.locale(key, <yuga.Locale>updated, true)
        ? <yuga.Locale>updated
        : null;
    };
  },
  [format]
);
