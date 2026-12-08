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
 * Every locale already resolved or registered, keyed by lowercase name (Day.js's `Ls`). The
 * prototype is `null` so names such as "constructor" are safe to look up.
 */
export const locales: Record<string, yuga.Locale> = Object.create(null);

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
 * A locale with the month names used in a date (`$months`, `$monthsShort`), Russian's genitive
 * "мая" next to the standalone "май". Only `Intl` locales have them, and only when they differ.
 *
 * NOTE: Day.js's `months.f` (and `months.s`), its locale files make `months` a function for those.
 */
export type Formats = yuga.Locale & {
  $months?: readonly string[] | undefined;
  $monthsShort?: readonly string[] | undefined;
};

/**
 * A part of a date as an `Intl` format writes it (the month name, the day period).
 */
const partOf = (format: Intl.DateTimeFormat, date: Date | number, type: string): string =>
  format.formatToParts(date).find((part) => part.type === type)!.value;

/**
 * The getters of `Intl` locales, shared by all of them (they read the locale's `name`). By index:
 * the long and short months, the long, short and narrow weekdays, the short and long months in a
 * date (the month part of a date with its day), then `weekStart`, `yearStart` and `ordinal`.
 *
 * NOTE: perf, building formatters and `Intl.Locale`s is slow, each part is built on its first read
 * (most locales are only used for a few tokens). It then replaces its getter, a plain property is
 * as fast to read as the parts of other locales. The names in a date aren't enumerable, so
 * spreading an `Intl` locale into a custom one doesn't keep them.
 */
const getters: PropertyDescriptorMap = {};

[
  "months",
  "monthsShort",
  "weekdays",
  "weekdaysShort",
  "weekdaysMin",
  "$monthsShort",
  "$months",
  "weekStart",
  "yearStart",
  "ordinal",
].forEach((key, index) => {
  getters[key] = {
    configurable: true,
    enumerable: index < 5 || index > 6,
    get(this: Formats) {
      const { name } = this;
      let value: unknown;

      if (index > 6) {
        const tag = <Intl.Locale & { getWeekInfo(): { firstDay: number } }>new Intl.Locale(name);

        value =
          index > 8
            ? tag.language === "en"
              ? ordinal
              : String
            : index > 7
              ? // NOTE: Day.js's `yearStart`, the days of the new year the first week needs. Intl's
                // `minimalDays` is gone in Node.js 26, so it is CLDR's territories whose first week
                // needs 4 days, the rest need 1.
                RegExp(`^(..)*${tag.maximize().region}`).test(MIN_DAYS_4)
                ? 4
                : 1
              : // NOTE: Intl's `firstDay` is 1 (Monday) to 7 (Sunday), Day.js's `weekStart` is 0
                // (Sunday) to 6.
                tag.getWeekInfo().firstDay % 7;
      } else {
        // NOTE: Months of 2000 and the week starting on Sunday, January 2nd 2000.
        const isMonth = index < 2 || index > 4;
        const type = isMonth ? "month" : "weekday";
        const format = new Intl.DateTimeFormat(name, {
          [type]: index % 2 ? "short" : index === 4 ? "narrow" : "long",
          day: index > 4 ? "numeric" : undefined,
        });
        const names = Array.from({ length: isMonth ? 12 : 7 }, (_, at) =>
          partOf(format, isMonth ? new Date(2000, at) : new Date(2000, 0, at + 2), type)
        );

        value =
          // NOTE: Narrow names are ambiguous in some languages ("S" is both Sunday and Saturday),
          // those use the first 2 letters of the short names instead ("Su", "Sa"), the same as most
          // Day.js locales.
          index === 4 && new Set(names).size < 7
            ? this.weekdaysShort!.map((short) => short.slice(0, 2))
            : // NOTE: The names in a date are only kept when they differ from the standalone ones,
              // and aren't numbers (Czech's short month in a date is "1", Japanese's long one too).
              index > 4 &&
                (/\d/.test(names.join()) ||
                  names.join() === this[index > 5 ? "months" : "monthsShort"]!.join())
              ? undefined
              : names;
      }

      Object.defineProperty(this, key, { value, writable: true });

      return value;
    },
  };
});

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
 * The tags of the locales built out of `Intl`, at most 512: every valid tag is a locale,
 * private-use ones too (`en-x-u123`), an application that reads tags from its users would otherwise
 * register them without end.
 *
 * NOTE: A registered locale is never dropped, instances only keep its name (and unknown names are
 * `en`). The tags rather than a count, so a locale deleted from `locales` can be built again.
 */
const built = new Set<string>();

/**
 * Builds a locale out of `Intl`, `undefined` when the tag is invalid or unsupported, and once 512
 * were built (see `built`).
 *
 * NOTE: Names are standalone forms (Russian's nominative "май"), plus the month names used in a
 * date where they differ (its genitive "мая", see `Formats`). There's no `Intl` API for ordinal
 * suffixes so only English has them.
 */
const fromIntl = (name: string): yuga.Locale | undefined => {
  try {
    if (
      (built.size > 511 && !built.has(name)) ||
      !Intl.DateTimeFormat.supportedLocalesOf(name).length
    )
      return undefined;
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return undefined;
  }

  let periods: string[] | undefined;

  built.add(name);

  return Object.defineProperties(
    <Formats>{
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
 * Gets the global locale's name, or sets it (Day.js's `dayjs.locale`).
 *
 * - A name resolves a registered locale, otherwise it is built out of `Intl` (any BCP 47 tag) and
 *   registered. Names are lowercase (`"en-GB"` is `"en-gb"`).
 * - A name with an object registers the object under that name, overriding `Intl`.
 * - A locale object registers it under its own `name`.
 * - At most 512 tags are built out of `Intl`, another tag is unknown after that. The locales
 *   registered with an object aren't counted or limited, and a registered name always resolves.
 *
 * @param isLocal - Only resolve (and register) the locale, keep the global one as is. This is what
 *   instances use for `.locale(preset)`.
 * @returns The name of the resolved locale. An unknown locale (an invalid or unsupported tag, or
 *   one past the 512 built out of `Intl`) keeps the global locale and returns its name, or
 *   `undefined` when `isLocal`.
 */
export const locale = (
  preset?: string | yuga.Locale,
  object?: yuga.Locale,
  isLocal?: boolean
): string | undefined => {
  if (!preset) return current;

  let name: string | undefined;

  if (typeof preset === "string") {
    const key = preset.toLowerCase();
    const resolved = object ?? locales[key] ?? fromIntl(key);

    if (resolved) locales[(name = key)] = resolved;
  } else {
    // NOTE: Registered lowercase, the same as names, so it's found by any casing.
    locales[(name = preset.name.toLowerCase())] = preset;
  }

  return isLocal ? name : (current = name ?? current);
};
