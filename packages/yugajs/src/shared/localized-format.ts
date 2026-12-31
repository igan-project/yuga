// cspell:ignore hanidec
import type { yuga } from "yugajs";
import { intlName, intlTag } from "../addons/locales/intl-name.js";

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
  FULL: "dddd, MMMM D, YYYY",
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
  // NOTE: Not a token: `LLLL` without the time, a plain date's.
  FULL: ["full", undefined],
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
  const parts = new Intl.DateTimeFormat(name, {
    calendar: "gregory",
    dateStyle,
    timeStyle,
  }).formatToParts(sample);

  const hours12 = parts.some(({ type }) => type === "dayPeriod");

  return parts
    .map(({ type, value }) => {
      const padded = value.length > 1;

      switch (type) {
        case "year":
          return "YYYY";
        case "month": {
          // NOTE: `hanidec`'s digits (`-u-nu-hanidec`'s "三") aren't digits to Unicode, they're
          // read as the others are.
          const number = /-nu-hanidec/i.test(name)
            ? value.replace(
                /[〇一二三四五六七八九]/g,
                (digit) => `${"〇一二三四五六七八九".indexOf(digit)}`
              )
            : value;

          // NOTE: Month names that are numbers (Japanese's "5") are the number, the text around it
          // (Korean "5월" is a month and a suffix) stays as it is.
          return /\p{Nd}/u.test(number)
            ? number
                .replace(/\p{Nd}+/u, (digits) => (digits[1] ? "MM" : "M"))
                .replace(/[^M]+/g, "[$&]")
            : "MMMM";
        }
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
          // NOTE: Apple's data (Safari on macOS) puts a left-to-right mark before Urdu's time,
          // and isolates around some parts, CLDR's has none. Other marks are CLDR's (Arabic's
          // short date has a right-to-left mark around each "/").
          return /[a-z]/i.test(value)
            ? `[${value}]`
            : value.replace(
                /^ur/i.test(name) ? /[\u200e\u200f\u2068\u2069]/g : /[\u2068\u2069]/g,
                ""
              );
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
 * @param locale - A registered locale (`yuga.locales[name]`).
 * @param token - `"LT"`, `"LTS"`, `"L"`, `"LL"`, `"LLL"` or `"LLLL"`, or the short form of one of
 *   them (`"l"`, `"ll"`, `"lll"`, `"llll"`).
 */
export const templateFor = (locale: yuga.Locale, token: string): string => {
  let templates = resolved.get(locale);

  if (!templates) resolved.set(locale, (templates = {}));

  const cached = templates[token];

  if (cached) return cached;

  const { formats } = <yuga.Locale & { formats?: Partial<Record<string, string>> }>locale;
  const long = token.toUpperCase();
  const own = formats?.[token];

  if (own) return (templates[token] = own);
  if (token === long) {
    // NOTE: A locale `Intl` has no data for (a custom locale's "x_y") uses `en`'s templates, the
    // same as Day.js.
    const name = intlName(intlTag(locale));

    return (templates[token] =
      formats?.[long] ?? (name === "en" ? english[long]! : derive(name, long)));
  }

  return (templates[token] = templateFor(locale, long).replace(
    /(\[[^\]]{1,256}])|(MMMM|MM|DD|dddd)/g,
    (_, text?: string, short?: string) => text ?? short!.slice(1)
  ));
};
