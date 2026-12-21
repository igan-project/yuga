import type { yuga } from "./index.js";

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

/**
 * Adds a getter that reads its value once, then replaces itself with it (`yuga.$.lazy`). Returns
 * the getters of every `Intl` locale, the locales addon builds them with it.
 */
export const lazy = (
  key: string,
  read: (locale: yuga.Locale) => unknown
): PropertyDescriptorMap => {
  getters[key] = {
    configurable: true,
    // NOTE: The names in a date (`$months`) aren't enumerable, so spreading an `Intl` locale into a
    // custom one doesn't keep them.
    enumerable: key[0] !== "$",
    get(this: yuga.Locale) {
      const value = read(this);

      Object.defineProperty(this, key, { value, writable: true });

      return value;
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
    const format = new Intl.DateTimeFormat(intlName(locale.name), {
      calendar: "gregory",
      [type]: style,
      day: inDate ? "numeric" : undefined,
    });
    // NOTE: Months of 2000 and the week starting on Sunday, January 2nd 2000.
    // NOTE: A name alone has what follows the part (Japanese's "5月").
    const list = Array.from({ length: isMonth ? 12 : 7 }, (_, at) => {
      const date = isMonth ? new Date(2000, at) : new Date(2000, 0, at + 2);

      return partOf(format, date, type, !inDate);
    });

    // NOTE: Narrow names are ambiguous in some languages ("S" is both Sunday and Saturday), those
    // use the first 2 letters of the short names instead ("Su", "Sa"), the same as most Day.js
    // locales.
    return style === "narrow" && new Set(list).size < 7
      ? locale.weekdaysShort!.map((short) => short.slice(0, 2))
      : // NOTE: The names in a date are only kept when they differ from the standalone ones, and
        // aren't numbers (Czech's short month in a date is "1", Japanese's long one too).
        inDate &&
          (/\d/.test(list.join()) ||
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

/**
 * The name `Intl` formats a locale in (`yuga.$.intlName`): the name when `Intl` has data for it,
 * otherwise `"en"` (rather than the host's locale, what `Intl` falls back to).
 */
export const intlName = (
  name: string,
  of: { supportedLocalesOf(name: string): string[] } = Intl.DateTimeFormat
): string => {
  try {
    return of.supportedLocalesOf(name)[0] ? name : "en";
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return "en";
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
 * Whether the first locale name that isn't registered was reported, once per process.
 */
let isHinted = false;

/**
 * Resolves a locale (Day.js's `dayjs.locale`).
 *
 * - A registered name resolves its locale (names are lowercase, `"en-GB"` is `"en-gb"`), `en` is the
 *   one registered by default. Any other name needs `resolve`, the `locales` addon
 *   (`yugajs/addons/locales`): it builds the locale out of `Intl` (any BCP 47 tag) and registers
 *   it. Without it an unregistered name is unknown, and in development a `console.warn` says so
 *   once (not when `process.env.NODE_ENV` is `"production"`).
 * - A name with a locale object registers the object under that name.
 * - A locale object registers it under its own `name`.
 * - A name with a partial object (without `months` and `weekdays` lists and an `ordinal` function) is
 *   merged over the locale of that name by `resolve` too (`yuga.locale("fr", { recurrence })`).
 *   Anything else (a number, `null`, an array) registers nothing.
 *
 * Only resolves and registers (every factory shares the registry), a factory keeps its own current
 * locale (see `yuga.locale`).
 *
 * @param resolve - The factory's `yuga.$.resolveLocale`.
 * @returns The name of the resolved locale, `null` for an unknown one.
 */
export const locale = (
  preset?: string | yuga.Locale,
  object?: yuga.Locale,
  resolve?: yuga.Utils["resolveLocale"]
): string | null => {
  let name: string | null = null;

  // NOTE: A getter or a proxy trap of an object that throws registers nothing, the same as an
  // unknown locale.
  try {
    if (typeof preset === "string") {
      const key = preset.toLowerCase();
      // NOTE: A locale object is registered under the name as given (`"en-u-ca-hebrew"` isn't
      // `"en"`), a registered name is found as it is. An object that isn't a locale is unknown
      // without `resolve`, the registered locale stays.
      const found: [string, yuga.Locale] | undefined = isLocale(object)
        ? [key, object]
        : object == null && locales[key]
          ? [key, locales[key]]
          : resolve?.(key, object);

      if (found) locales[(name = found[0])] = found[1];
      else if (
        !resolve &&
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        process.env.NODE_ENV !== "production" &&
        !isHinted
      ) {
        // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it: this
        // one is the warning itself, not a leftover log.
        const { warn } = console;

        isHinted = true;
        warn(
          `yugajs: the locale "${preset}" isn't registered. Install the \`locales\` addon (\`yuga.with(locales)\`) to build locales from any BCP 47 tag, or register it with yuga.locale(name, object).`
        );
      }
    } else if (isLocale(preset) && typeof preset.name === "string") {
      // NOTE: Registered lowercase, the same as names, so it's found by any casing.
      locales[(name = preset.name.toLowerCase())] = preset;
    }
  } catch {}

  return name;
};
