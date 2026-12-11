import { yuga } from "yugajs";
import { templateFor } from "yugajs/extension/localized-format";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A locale's data, Day.js's `localeData` object.
     */
    export interface LocaleData {
      /**
       * The month names, January first. With an instance, that instance's month name (`MMMM`).
       */
      months(): string[];
      months(instance: yuga.Yuga): string;

      /**
       * The short month names. With an instance, that instance's short month name (`MMM`).
       */
      monthsShort(): string[];
      monthsShort(instance: yuga.Yuga): string;

      /**
       * The weekday names, Sunday first. With an instance, that instance's weekday name (`dddd`).
       */
      weekdays(): string[];
      weekdays(instance: yuga.Yuga): string;

      /**
       * The short weekday names. With an instance, that instance's short weekday name (`ddd`).
       */
      weekdaysShort(): string[];
      weekdaysShort(instance: yuga.Yuga): string;

      /**
       * The minimal weekday names. With an instance, that instance's minimal weekday name (`dd`).
       */
      weekdaysMin(): string[];
      weekdaysMin(instance: yuga.Yuga): string;

      /**
       * The first day of the week, 0 is Sunday.
       */
      firstDayOfWeek(): number;

      /**
       * The template of a localized format (`"LT"`, `"LTS"`, `"L"`, `"LL"`, `"LLL"`, `"LLLL"`, and
       * their short forms), `undefined` for any other token.
       */
      longDateFormat(token: string): string | undefined;

      /**
       * The meridiem of an hour (`"AM"` / `"PM"` by default).
       */
      meridiem(hour: number, minute: number, isLowercase: boolean): string;

      /**
       * The ordinal of a number (`"1st"` in English).
       */
      ordinal(number: number, token?: string): string | number;
    }

    export interface Yuga {
      /**
       * The data of the instance's locale: names, first day of the week, formats, meridiem and
       * ordinal. `months(instance)` and its siblings return the name for that instance.
       *
       * Available with `yugajs/extension/locale-data`.
       */
      localeData(): yuga.LocaleData;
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
class Data implements yuga.LocaleData {
  declare months: yuga.LocaleData["months"];
  declare monthsShort: yuga.LocaleData["monthsShort"];
  declare weekdays: yuga.LocaleData["weekdays"];
  declare weekdaysShort: yuga.LocaleData["weekdaysShort"];
  declare weekdaysMin: yuga.LocaleData["weekdaysMin"];

  constructor(
    readonly $locale: yuga.Locale,
    readonly $global: boolean
  ) {}

  firstDayOfWeek(): number {
    return this.$locale.weekStart ?? 0;
  }

  longDateFormat(token: string): string | undefined {
    return typeof token === "string" && /^(LTS?|L{1,4})$/i.test(token)
      ? templateFor(this.$locale, token)
      : undefined;
  }

  meridiem(hour: number, minute: number, isLowercase: boolean): string {
    // NOTE: Numbers, a value that isn't one is `NaN` (PM).
    hour = yuga.$.number(hour);
    minute = yuga.$.number(minute);

    const period = hour < 12 ? "AM" : "PM";

    return this.$locale.meridiem
      ? this.$locale.meridiem(hour, minute, isLowercase)
      : isLowercase
        ? period.toLowerCase()
        : period;
  }

  ordinal(number: number, token?: string): string | number {
    return this.$locale.ordinal(yuga.$.number(number), token);
  }
}

Object.entries(accessors).forEach(([name, [own, long, length, token]]) => {
  (<Record<string, unknown>>(<unknown>Data.prototype))[name] = function (
    this: Data,
    instance?: yuga.Yuga
  ) {
    // NOTE: Day.js's global `months(instance)` ignores the instance, the same as `yuga.months`.
    // Anything but an instance is no instance.
    if (yuga.isYuga(instance) && !this.$global) return instance.format(token);

    const names = this.$locale[own];

    // NOTE: Always a copy, a locale's list isn't handed out.
    return Array.isArray(names)
      ? [...names]
      : this.$locale[long].map((full) => String(full).slice(0, length));
  };
});

/**
 * Day.js's `localeData` instance method. `longDateFormat` reads the templates of
 * `yugajs/extension/localized-format` (install it for the `LT`… format tokens).
 *
 * NOTE: Called on a config (`{}`, the global locale), it is the global locale's data without an
 * instance, `yugajs/plugin/locale-data` uses it for `yuga.localeData()`.
 *
 * ```ts
 * import { localeDataExtension } from "yugajs/extension/locale-data";
 *
 * yuga.extend(localeDataExtension);
 * yuga("2024-05-15").locale("fr").localeData().months(); // ["janvier", …]
 * ```
 */
export const localeDataExtension: yuga.Extension<undefined> = (_, Yuga) => {
  Yuga.prototype.localeData = function (this: yuga.Yuga): yuga.LocaleData {
    return new Data(yuga.$.localeOf(this), !yuga.isYuga(this));
  };
};
