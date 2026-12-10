import { yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Locale {
      /**
       * The templates of the localized formats (`LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL`), the same as
       * Day.js's locales' `formats`. They win over the ones derived from `Intl`. A short form (`l`,
       * `ll`, `lll`, `llll`) is its long one with shorter names (`MMM`, `ddd`) and numbers (`M`,
       * `D`), unless it has a template of its own.
       *
       * Available with `yugajs/extension/localized-format`.
       */
      formats?: Partial<Record<string, string>>;
    }
  }
}

type Formats = Record<string, string>;

/**
 * Day.js's `en` templates.
 */
const english: Formats = {
  LT: "h:mm A",
  LTS: "h:mm:ss A",
  L: "MM/DD/YYYY",
  LL: "MMMM D, YYYY",
  LLL: "MMMM D, YYYY h:mm A",
  LLLL: "dddd, MMMM D, YYYY h:mm A",
};

/**
 * The `Intl` styles of each long token: the date's, then the time's.
 */
const styles: Record<
  string,
  [Intl.DateTimeFormatOptions["dateStyle"], Intl.DateTimeFormatOptions["timeStyle"]]
> = {
  LT: [undefined, "short"],
  LTS: [undefined, "medium"],
  L: ["short", undefined],
  LL: ["long", undefined],
  LLL: ["long", "short"],
  LLLL: ["full", "short"],
};

/**
 * A moment with one digit wherever there can be (March 5th, 9:07:03), so padded parts are found.
 */
const sample = new Date(2000, 2, 5, 9, 7, 3);

/**
 * A template out of the parts of `Intl`'s format, in the locale's order.
 *
 * NOTE: Years are 4 digits (`YYYY`) even where `dateStyle: "short"` has 2, the same as Day.js's
 * `L`. Text with letters is bracketed, so it isn't read as tokens.
 */
const derive = (name: string, token: string): string => {
  const [dateStyle, timeStyle] = styles[token]!;
  let parts: Intl.DateTimeFormatPart[];

  try {
    parts = new Intl.DateTimeFormat(name, {
      calendar: "gregory",
      dateStyle,
      timeStyle,
    }).formatToParts(sample);
  } catch {
    // NOTE: Names `Intl` rejects (a custom locale's "x_y") use `en`'s templates, the same as Day.js.
    return english[token]!;
  }

  const hours12 = parts.some(({ type }) => type === "dayPeriod");

  return parts
    .map(({ type, value }) => {
      const padded = value.length > 1;

      switch (type) {
        case "year":
          return "YYYY";
        case "month":
          // NOTE: Month names that are numbers (Japanese's "5") are the number.
          return dateStyle === "short" || /\d/.test(value) ? (padded ? "MM" : "M") : "MMMM";
        case "day":
          return padded ? "DD" : "D";
        case "weekday":
          return "dddd";
        case "hour":
          return (hours12 ? "h" : "H").repeat(padded ? 2 : 1);
        case "minute":
          return "mm";
        case "second":
          return "ss";
        case "dayPeriod":
          return "A";
        default:
          return /[a-z]/i.test(value) ? `[${value}]` : value;
      }
    })
    .join("");
};

/**
 * The templates of each locale, by token.
 */
const resolved = new WeakMap<yuga.Locale, Formats>();

/**
 * The template of a token in a locale: its own `formats`, `en`'s, or `Intl`'s. A short form is its
 * long one with shorter names and numbers, the same as Day.js. Built once per locale and token.
 *
 * Used by `yugajs/extension/locale-data` (`longDateFormat`).
 */
export const templateFor = (locale: yuga.Locale, token: string): string => {
  let templates = resolved.get(locale);

  if (!templates) resolved.set(locale, (templates = {}));

  const cached = templates[token];

  if (cached) return cached;

  const { formats, name } = locale;
  const long = token.toUpperCase();
  const own = formats?.[token];

  if (own) return (templates[token] = own);
  if (token === long) {
    return (templates[token] =
      formats?.[long] ?? (name === "en" ? english[long]! : derive(name, long)));
  }

  return (templates[token] = templateFor(locale, long).replace(
    /(\[[^\]]{1,256}])|(MMMM|MM|DD|dddd)/g,
    (_, text?: string, short?: string) => text ?? short!.slice(1)
  ));
};

/**
 * The formats already expanded, by locale: at most 256 each, when full every format of the locale
 * is dropped.
 *
 * NOTE: A `Map`, a format can have the name of a property of `Object.prototype` (`"toLocaleString"`
 * has an `l`).
 */
const expanded = new WeakMap<yuga.Locale, Map<string, string>>();

const REGEX_TOKEN = /(\[[^\]]{1,256}])|(LTS?|l{1,4}|L{1,4})/g;

/**
 * Day.js's `localizedFormat`: the `LT`, `LTS`, `L`, `LL`, `LLL` and `LLLL` tokens, and their short
 * forms (`l`, `ll`, `lll`, `llll`), in formatting and parsing.
 *
 * - `en` has Day.js's templates, other locales' come from `Intl` (`dateStyle` and `timeStyle`), with
 *   4-digit years. A locale's `formats` win.
 * - Parsing (with `yugajs/extension/custom-parse-format`, installed before or after) expands the
 *   tokens in the format first through `yuga.$.parseFormat`, the same as Day.js's
 *   `customParseFormat`. The weekday names of `LLLL` are checked by its weekday tokens (unknown
 *   names are invalid).
 *
 * ```ts
 * import { localizedFormat } from "yugajs/extension/localized-format";
 *
 * yuga.extend(localizedFormat);
 * yuga("2024-05-15T10:20").format("LLL"); // "May 15, 2024 10:20 AM"
 * ```
 */
export const localizedFormat: yuga.Extension<undefined> = () => {
  ["LT", "LTS", "L", "LL", "LLL", "LLLL", "l", "ll", "lll", "llll"].forEach((token) =>
    yuga.$.formatToken(token, (instance, locale, format) =>
      format(instance, templateFor(locale, token), locale)
    )
  );

  // NOTE: Composes with the hooks of other extensions (`hook`): it expands the format the one set
  // before returns. Most formats have no localized token, they skip the locale.
  yuga.$.hook("parseFormat", (previous) => (format, config) => {
    const { locale: preset } = config;

    format = previous?.(format, config) ?? format;

    if (!/l/i.test(format)) return format;

    // NOTE: The locale of a string parsable is the same as core's (`localeNameOf`).
    const locale =
      yuga.locales[(preset && yuga.locale(preset, undefined, true)) || yuga.locale()] ?? yuga.en;
    let formats = expanded.get(locale);

    if (!formats) expanded.set(locale, (formats = new Map()));

    let result = formats.get(format);

    if (result === undefined) {
      if (formats.size > 255) formats.clear();

      formats.set(
        format,
        (result = format.replace(REGEX_TOKEN, (token, text?: string) =>
          text ? token : templateFor(locale, token)
        ))
      );
    }

    return result;
  });
};
