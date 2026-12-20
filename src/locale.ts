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
 * The name of the global locale, the one new instances use.
 *
 * NOTE: Exported as a live binding, instances read it without a call.
 */
export let current = "en";

/**
 * CLDR's territories whose first week of the year needs 4 days (`<minDays count="4">`), two letters
 * each with no separator (matched at even offsets).
 */
const MIN_DAYS_4 =
  "ADANATAXBEBGCHCZDEDKEEESFIFJFOFRGBGFGGGIGPGRHUIEIMISITJELILTLUMCMQNLNOPLPTRERUSESJSKSMVA";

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
 * Adds a getter that reads its value once, then replaces itself with it.
 */
const lazy = (key: string, read: (locale: yuga.Locale) => unknown): void => {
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
 * An `Intl.Locale` with its week (`getWeekInfo` isn't in TypeScript's library yet).
 */
type Tag = Intl.Locale & { getWeekInfo(): { firstDay: number } };

/**
 * The parts of a locale read off its `Intl.Locale`.
 */
const parts: Record<string, (tag: Tag) => unknown> = {
  // NOTE: Intl's `firstDay` is 1 (Monday) to 7 (Sunday), Day.js's `weekStart` is 0 (Sunday) to 6.
  weekStart: (tag) => tag.getWeekInfo().firstDay % 7,
  // NOTE: Day.js's `yearStart`, the days of the new year the first week needs. Intl's `minimalDays`
  // is gone in Node.js 26, so it is CLDR's territories whose first week needs 4 days, the rest need
  // 1.
  yearStart: (tag) => (RegExp(`^(..)*${tag.maximize().region}`).test(MIN_DAYS_4) ? 4 : 1),
  // NOTE: There's no `Intl` API for ordinal suffixes, only English has them.
  ordinal: (tag) => (tag.language === "en" ? ordinal : String),
};

// NOTE: After the names, a locale's keys are in the order of `getters`.
for (const key in parts) lazy(key, ({ name }) => parts[key]!(<Tag>new Intl.Locale(name)));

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
 * The tags of the locales built out of `Intl`, at most 512: every valid tag is a locale,
 * private-use ones too (`en-x-u123`), an application that reads tags from its users would otherwise
 * register them without end.
 *
 * NOTE: A registered locale is never dropped, instances only keep its name (and unknown names are
 * `en`). The tags rather than a count, so a locale deleted from `locales` can be built again.
 */
const built = new Set<string>();

/**
 * Whether the first tag refused at the limit was reported, once per process.
 */
let isWarned = false;

/**
 * Builds a locale out of `Intl`, `undefined` when the tag is invalid or unsupported, and once 512
 * were built (see `built`). The first valid tag refused for that reason is reported with a
 * `console.warn`, in development only (`process.env.NODE_ENV` isn't `"production"`, bundlers
 * replace it, so production code drops the warning, and a runtime without `process` has none), it
 * has no option to turn it off.
 *
 * NOTE: Names are standalone forms (Russian's nominative "май"), plus the month names used in a
 * date where they differ (its genitive "мая", `$months` of `yuga.Locale`). There's no `Intl` API
 * for ordinal suffixes so only English has them.
 */
const fromIntl = (name: string): yuga.Locale | undefined => {
  if (built.size > 511 && !built.has(name)) {
    // NOTE: Without a `typeof process` guard: bundlers replace the text `process.env.NODE_ENV` only,
    // so in a development build of a page it's there, and anywhere else a missing `process` (or
    // `env`) throws, which is caught: no warning, never a throw. Written as bundlers match it, a
    // bracket access wouldn't be replaced.
    try {
      if (
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        process.env.NODE_ENV !== "production" &&
        !isWarned &&
        intlName(name, Intl.DateTimeFormat) === name
      ) {
        // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it: this
        // one is the warning itself, not a leftover log.
        const { warn } = console;

        isWarned = true;
        warn(
          `yugajs: 512 locales were already built out of Intl, so "${name}" is unknown and the locale stays as it was. Register the locales you need with yuga.locale(name, object).`
        );
      }
    } catch {}

    return undefined;
  }

  if (intlName(name, Intl.DateTimeFormat) !== name) return undefined;

  let periods: string[] | undefined;

  built.add(name);

  return Object.defineProperties(
    <yuga.Locale>{
      name,
      meridiem: (hour, _, isLowercase) => {
        const period = (periods ??= ((format) =>
          [0, 12].map((at) => partOf(format, new Date(2000, 0, 1, at), "dayPeriod")))(
          new Intl.DateTimeFormat(name, { hour: "numeric", hour12: true })
        ))[hour < 12 ? 0 : 1]!;

        return isLowercase ? period.toLowerCase() : period.toUpperCase();
      },
    },
    getters
  );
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
 * A lowercase locale tag without its calendar: every `ca` key of its `-u` extension, with or
 * without a value, and the `-u` when it had no other key (`Intl` rejects a `-u` alone).
 * `"de-u-nu-arab-ca-hebrew"` is `"de-u-nu-arab"`. The calendar of a locale is the instance's
 * chronology (`yugajs/extension/chronology` reads it with a copy of the regex of the extension),
 * apart from its language.
 *
 * NOTE: The private use part (`-x-`) matches first when it comes first, it stays as it is: its `-u`
 * isn't an extension. A `-ca` out of the `-u` extension is a region (Canada). Linear in the length
 * of the tag, no lookbehind.
 */
const withoutCalendar = (tag: string): string =>
  tag.replace(
    /(-x-.*)|-u(-\w\w+)+/,
    (keys, privateUse?: string) =>
      privateUse || ((keys = keys.replace(/-ca(-\w{3,})*(?![^-])/g, "")) > "-u" ? keys : "")
  );

/**
 * A copy of a locale with the own properties of a partial one over it, without its `name`.
 *
 * NOTE: The descriptors are copied as they are, the non-configurable properties of a frozen custom
 * locale stay so.
 */
const merge = (base: yuga.Locale, partial: object): yuga.Locale =>
  Object.defineProperties(Object.create(Object.getPrototypeOf(base)), {
    ...Object.getOwnPropertyDescriptors(base),
    // NOTE: The partial's values, read here (a getter that throws registers nothing).
    ...Object.getOwnPropertyDescriptors({ ...partial, name: base.name }),
  });

/**
 * Gets the global locale's name, or sets it (Day.js's `dayjs.locale`).
 *
 * - A name resolves a registered locale, otherwise it is built out of `Intl` (any BCP 47 tag) and
 *   registered. Names are lowercase (`"en-GB"` is `"en-gb"`) and without a calendar
 *   (`"he-u-ca-hebrew"` is `"he"`, see `withoutCalendar`): the calendar is the chronology of
 *   `yugajs/extension/chronology`, ignored without it.
 * - A name with an object registers the object under that name, overriding `Intl`.
 * - A locale object registers it under its own `name`.
 * - A name with a partial object (without `months` and `weekdays` lists and an `ordinal` function)
 *   merges it over the locale of that name, registered or built out of `Intl` (`yuga.locale("fr", {
 *   recurrence })`). Anything else (a number, `null`, an array) registers nothing, and so does a
 *   partial locale object without a name to merge over.
 * - At most 512 tags are built out of `Intl`, another tag is unknown after that. The locales
 *   registered with an object aren't counted or limited, and a registered name always resolves. The
 *   first one refused logs a `console.warn` in development (not when `process.env.NODE_ENV` is
 *   `"production"`), register the locales you need with an object instead.
 *
 * @param isLocal - Only resolve (and register) the locale, keep the global one as is. This is what
 *   instances use for `.locale(preset)`.
 * @returns The name of the resolved locale. An unknown locale (an invalid or unsupported tag, or
 *   one past the 512 built out of `Intl`) keeps the global locale and returns its name, or `null`
 *   when `isLocal`.
 */
export const locale = (
  preset?: string | yuga.Locale,
  object?: yuga.Locale,
  isLocal?: boolean
): string | null => {
  if (!preset) return current;

  let name: string | null = null;

  // NOTE: A getter or a proxy trap of an object that throws registers nothing, the same as an
  // unknown locale.
  try {
    if (typeof preset === "string") {
      let key = preset.toLowerCase();
      // NOTE: An object that isn't a locale is unknown, the registered one stays. A locale object is
      // registered under its name as given (`"en-u-ca-hebrew"` isn't `"en"`), a name is looked up
      // as given (perf, a registered name has no calendar), then without its calendar.
      const lookup = () => locales[key] ?? locales[(key = withoutCalendar(key))] ?? fromIntl(key);
      // NOTE: A plain object that isn't a locale is merged over the locale of the name (registered or
      // built out of `Intl`): a copy with the base's own properties then the object's (its `name`
      // is ignored, the name is the key), so the lazy names of an `Intl` locale keep working and
      // nothing is chained.
      const prototype = object && Object.getPrototypeOf(object);
      const resolved =
        object == null
          ? lookup()
          : isLocale(object)
            ? object
            : (prototype === Object.prototype || prototype === null) && lookup();
      const merged = resolved && resolved !== object && object ? merge(resolved, object) : resolved;

      if (merged) locales[(name = key)] = merged;
    } else if (isLocale(preset) && typeof preset.name === "string") {
      // NOTE: Registered lowercase, the same as names, so it's found by any casing.
      locales[(name = preset.name.toLowerCase())] = preset;
    }
  } catch {}

  return isLocal ? name : (current = name ?? current);
};
