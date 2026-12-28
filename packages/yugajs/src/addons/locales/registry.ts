// cspell:ignore hanidec март
import type { yuga } from "yugajs";
import { intlName, intlTag } from "./intl-name.js";

/**
 * English ordinals ("1st", "2nd", "3rd", "11th"), the same suffixes as Day.js's `en` (without the
 * brackets it wraps them in).
 */
const ordinal = (number: number): string => {
  const suffixes = ["th", "st", "nd", "rd"];
  const value = number % 100;

  return number + (suffixes[(value - 20) % 10] || suffixes[value] || "th");
};

/**
 * Every locale already resolved or registered, keyed by lowercase name (Day.js's `Ls`). It has no
 * `Object.prototype` in its chain, so names such as "constructor" are safe to look up.
 *
 * NOTE: perf, its prototype is an empty object with a `null` prototype rather than `null` itself:
 * an object with a `null` prototype is a dictionary from the start, and a lookup in it is ~3 ns
 * slower (one is in every `format`, even of an invalid instance).
 */
export const locales: Record<string, yuga.Locale> = Object.create(Object.create(null));

/**
 * A part of a date as an `Intl` format writes it (the month name, the day period). With `rest`,
 * what comes after it too (Japanese's "月" in "5月"), not what comes before (Dzongkha's "སྤྱི་" is a
 * literal before the month part, that has it too).
 */
const partOf = (
  format: Intl.DateTimeFormat,
  date: Date | number,
  type: string,
  rest?: boolean
): string => {
  const parts = format.formatToParts(date);
  const at = parts.findIndex((part) => part.type === type);

  return (rest ? parts.slice(at) : [parts[at]!]).map((part) => part.value).join("");
};

/**
 * The getters of `Intl` locales, shared by all of them (they read the locale's `name`), in the
 * order of a locale's keys: the names (see `names`), then `weekStart`, `yearStart` and `ordinal`.
 *
 * NOTE: perf, building formatters and `Intl.Locale`s is slow, each part is built on its first read
 * (most locales are only used for a few tokens). It then replaces its getter, a plain property is
 * as fast to read as the parts of other locales.
 */
const getters: PropertyDescriptorMap = {};

// NOTE: Whether a locale under the one that has `key`, names in a date (`$months`), gives its own
// names (`months`): those are used in a date too, as with a copy.
const overridden = (locale: object, key: string): boolean => {
  for (
    let level: object | null = locale;
    level && !Object.hasOwn(level, key);
    level = <object | null>Object.getPrototypeOf(level)
  )
    if (Object.hasOwn(level, key.slice(1))) return true;

  return false;
};

// NOTE: An assignment, over an accessor: the same as over a writable property.
function assign(this: object, key: string, value: yuga.Locale[keyof yuga.Locale]): void {
  Object.defineProperty(
    this,
    key,
    Object.hasOwn(this, key)
      ? { value, writable: true }
      : { value, writable: true, enumerable: true, configurable: true }
  );
}

/**
 * The names in a date of an `Intl` locale or a pack: an accessor, `undefined` for a locale that
 * inherits it and has its own names. Nothing is written to that locale.
 */
export const namesInDate = (
  key: string,
  value: yuga.Locale[keyof yuga.Locale],
  holder?: object
): PropertyDescriptor => ({
  configurable: true,
  // NOTE: perf, the locale that has it is checked first, it's what `format` reads.
  get(this: yuga.Locale) {
    return this === holder || !overridden(this, key) ? value : undefined;
  },
  set(this: yuga.Locale, next: yuga.Locale[keyof yuga.Locale]) {
    assign.call(this, key, next);
  },
});

/**
 * Adds a getter that reads its value once, then replaces itself with it (`yuga.$.lazy`). Returns
 * the getters of every `Intl` locale, the locales addon builds them with it.
 */
export const lazy = (
  key: string,
  read: (locale: yuga.Locale) => yuga.Locale[keyof yuga.Locale]
): PropertyDescriptorMap => {
  const inDate = key[0] === "$";
  // NOTE: The values of the locales that inherit the getter, they are kept here and not written to
  // them (they can be frozen).
  const inherited = new WeakMap<object, yuga.Locale[keyof yuga.Locale]>();

  getters[key] = {
    configurable: true,
    // NOTE: The names in a date (`$months`) aren't enumerable, so spreading an `Intl` locale into a
    // custom one doesn't keep them.
    enumerable: key[0] !== "$",
    get(this: yuga.Locale) {
      const own = Object.hasOwn(this, key);

      if (!own && inDate && overridden(this, key)) return undefined;
      // NOTE: Also a frozen locale's own, which can't be replaced by its value.
      if (inherited.has(this)) return inherited.get(this);

      const value = read(this);

      // NOTE: The lists are read-only (`months[0] = "X"`), every factory shares them.
      if (Array.isArray(value)) Object.freeze(value);

      if (
        !own ||
        !Reflect.defineProperty(
          this,
          key,
          inDate ? namesInDate(key, value, this) : { value, writable: true }
        )
      )
        inherited.set(this, value);

      return value;
    },
    set(this: yuga.Locale, value: yuga.Locale[keyof yuga.Locale]) {
      assign.call(this, key, value);
    },
  };

  return getters;
};

/**
 * The lists of names of a locale: the key, what is named and the `Intl` style of the names. A key
 * that starts with `$` has the names used in a date (the month part of a date with its day) of the
 * key after the `$`.
 */
const names: [key: string, type: "month" | "weekday", style: "long" | "short" | "narrow"][] = [
  ["months", "month", "long"],
  ["monthsShort", "month", "short"],
  ["weekdays", "weekday", "long"],
  ["weekdaysShort", "weekday", "short"],
  ["weekdaysMin", "weekday", "narrow"],
  ["$monthsShort", "month", "short"],
  ["$months", "month", "long"],
];

names.forEach(([key, type, style]) =>
  lazy(key, (locale) => {
    const isMonth = type === "month";
    const inDate = key[0] === "$";
    // NOTE: The Gregorian calendar, some locales (fa, ps) default to another one. A custom locale
    // that inherits these getters (`Object.create(yuga.en)`) has `en`'s names when `Intl` has no
    // data for its name.
    const name = intlName(intlTag(locale));
    const format = new Intl.DateTimeFormat(name, {
      calendar: "gregory",
      [type]: style,
      day: inDate ? "numeric" : undefined,
    });
    // NOTE: Months of 2000 and the week starting on Sunday, January 2nd 2000.
    // NOTE: A name alone has what follows the part (Japanese's "5月").
    const listOf = (of: Intl.DateTimeFormat, rest: boolean): string[] =>
      Array.from({ length: isMonth ? 12 : 7 }, (_, at) =>
        partOf(of, isMonth ? new Date(2000, at) : new Date(2000, 0, at + 2), type, rest)
      );
    let list = listOf(format, !inDate);

    // NOTE: A short month that is only a number (Lithuanian's and Bulgarian's "03") isn't a name,
    // the one of a full date is CLDR's ("kov.", "март").
    if (key === "monthsShort" && /^[\p{Nd}〇一二三四五六七八九,]+$/u.test(list.join())) {
      list = listOf(
        new Intl.DateTimeFormat(name, {
          calendar: "gregory",
          year: "numeric",
          month: "short",
          day: "numeric",
          weekday: "long",
        }),
        false
      );
    }

    // NOTE: Narrow names are ambiguous in some languages ("S" is both Sunday and Saturday), those
    // use the first 2 letters of the short names instead ("Su", "Sa"), the same as most Day.js
    // locales.
    return style === "narrow" && new Set(list).size < 7
      ? locale.weekdaysShort!.map((short) => short.slice(0, 2))
      : // NOTE: The names in a date are only kept when they differ from the standalone ones, and
        // aren't numbers (Czech's short month in a date is "1", Japanese's long one too), in the digits
        // of any numbering system (`-u-nu-arab`'s; `一` is `hanidec`'s 1, January's).
        inDate &&
          (/\p{Nd}|一/u.test(list.join()) ||
            list.join() === locale[<"months" | "monthsShort">key.slice(1)]!.join())
        ? undefined
        : list;
  })
);

/**
 * The built-in English locale, the same as Day.js's `en`: the short names are sliced off the long
 * ones (`"Jan"`, `"Sun"`, `"Su"`) and weeks start on Sunday.
 *
 * NOTE: The names come from `Intl` the same as every other locale's, on first read (see `getters`).
 */
export const en: yuga.Locale = Object.defineProperties(<yuga.Locale>{ name: "en" }, {
  weekdays: getters["weekdays"]!,
  months: getters["months"]!,
});

en.ordinal = ordinal;
locales["en"] = en;
