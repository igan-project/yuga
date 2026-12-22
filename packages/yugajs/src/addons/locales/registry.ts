import type { yuga } from "yugajs";
import { intlName } from "./intl-name.js";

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
  read: (locale: yuga.Locale) => yuga.Locale[keyof yuga.Locale]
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
    // NOTE: Greek's standalone months are genitive in CLDR ("Δεκεμβρίου"), Apple's data (Safari on
    // macOS) has the nominative ones, the `dateStyle` of a date has CLDR's.
    const isGreek = key === "months" && /^el\b/.test(locale.name);
    const format = new Intl.DateTimeFormat(
      intlName(locale.name),
      isGreek
        ? { calendar: "gregory", dateStyle: "long" }
        : { calendar: "gregory", [type]: style, day: inDate ? "numeric" : undefined }
    );
    // NOTE: Months of 2000 and the week starting on Sunday, January 2nd 2000.
    // NOTE: A name alone has what follows the part (Japanese's "5月").
    const list = Array.from({ length: isMonth ? 12 : 7 }, (_, at) => {
      const date = isMonth ? new Date(2000, at) : new Date(2000, 0, at + 2);

      return partOf(format, date, type, !inDate && !isGreek);
    });

    // NOTE: Apple's data (Safari on macOS) capitalizes Russian's short weekdays ("Пт", CLDR's is
    // "пт"), has Arabic's without the article ("جمعة", CLDR's is the long name), and spells
    // British English's September "Sep" (CLDR's is "Sept"), and Russian's short March, June and July in
    // a date are the whole genitive ("июня", CLDR's is "июн.").
    const lang = locale.name.split("-")[0]!;

    // cspell:disable
    // NOTE: Older data (WebKit on Linux) spells Bengali's January and February with a long final
    // vowel ("জানুয়ারী"), CLDR's is a short one ("জানুয়ারি").
    // cspell:enable
    if (isMonth && lang === "bn")
      list.forEach((name, at) => (list[at] = name.replace(/য়ারী$/, "য়ারি")));
    if (style === "short" && type === "weekday" && lang === "ar") return locale.weekdays;
    if (style === "short" && type === "weekday" && lang === "ru")
      return list.map((name) => name.toLowerCase());
    if (key.endsWith("onthsShort") && locale.name === "en-gb") list[8] = "Sept";
    if (key === "$monthsShort" && lang === "ru")
      return list.map((name) => name.replace(/^(мар|июн|июл)[а-я]+$/, "$1."));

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
 *   merged over the locale of that name by `resolve` too (`yuga.locale("fr", { recurrence })`).
 *   Anything else (a number, `null`, an array) registers nothing.
 *
 * Only resolves and registers (every factory shares the registry), a factory keeps its own current
 * locale (see `yuga.locale`).
 *
 * @param resolve - Builds a locale that isn't registered (`resolveLocale` of the addon).
 * @returns The name of the resolved locale, `null` for an unknown one.
 */
export const locale = (
  resolve: (
    name: string,
    partial?: Partial<yuga.Locale>
  ) => [name: string, locale: yuga.Locale] | undefined,
  preset?: string | yuga.Locale,
  object?: yuga.Locale
): string | null => {
  let name: string | null = null;

  if (typeof preset === "string") {
    const key = preset.toLowerCase();
    // NOTE: A locale object is registered under the name as given (`"en-u-ca-hebrew"` isn't
    // `"en"`), a registered name is found as it is.
    const found: [string, yuga.Locale] | undefined = isLocale(object)
      ? [key, object]
      : object == null && locales[key]
        ? [key, locales[key]]
        : resolve(key, object);

    if (found) locales[(name = found[0])] = found[1];
  } else if (isLocale(preset)) {
    // NOTE: Registered lowercase, the same as names, so it's found by any casing.
    locales[(name = preset.name.toLowerCase())] = preset;
  }

  return name;
};
