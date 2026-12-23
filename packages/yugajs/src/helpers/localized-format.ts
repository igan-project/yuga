import type { yuga } from "yugajs";
import { intlName } from "../addons/locales/intl-name.js";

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
 * Where Apple's data (Safari on macOS) writes a template differently from CLDR (Chromium, Firefox,
 * Node.js): the languages, what Apple writes and what CLDR writes. A template that already is
 * CLDR's has no match.
 */
// cspell:disable
const apple: [language: RegExp, apple: RegExp, cldr: string][] = [
  // NOTE: No space before the weekday ("2027年12月31日金曜日"), except in Traditional Chinese (a
  // Chinese locale's script and region, see `derive`: Taiwan's, not Hong Kong's or Macau's), where
  // CLDR has one.
  [/^(ja|zh(?!-hant-(?!hk|mo)))/i, /日 (?=d)/, "日"],
  // NOTE: Arabic's comma after the month, "في" between the date and the time.
  [/^ar/, /MMMM، /, "MMMM "],
  [/^ar/, /YYYY، (?=h)/, "YYYY في "],
  // NOTE: A plain space before the day period, Apple writes a no-break space.
  [/^ar/, /\u00a0(?=A)/, " "],
  // NOTE: Hindi's (not its Latin script's) day period after the time, "को" and "बजे" around it.
  [/^hi(?!-latn)/i, /A (h+:mm(:ss)?)/, "$1 A"],
  [/^hi(?!-latn)/i, /, (?=h)/, " को "],
  [/^hi(?!-latn)/i, /(?<=D.*A)$/, " बजे"],
  // NOTE: Urdu's day period after the time too.
  [/^ur/, /A (h+:mm(:ss)?)/, "$1 A"],
  [/^ta/, /A (h+:mm(:ss)?)/, "$1 A"],
  // NOTE: Polish has no "o" before the time, Swedish has "kl.", Vietnamese has no "ngày".
  [/^pl/, /\[ o ]/, " "],
  [/^sv/, /YYYY (?=H)/, "YYYY[ kl. ]"],
  [/^vi/, /\[ ngày ]/, " "],
  [/^vi/, /\[ngày ]/, ""],
  [/^vi/, /\[, ngày ]/, ", "],
  // NOTE: Arabic (Morocco) has no "في" before the 24 hour time, Catalan "a les", Canadian French
  // writes "23 h 05".
  [/^ar-MA/i, /YYYY (?=H)/, "YYYY في "],
  [/^ca/, /YYYY, (?=H)/, "YYYY, [a les ]"],
  [/^ca/, /YYYY(?=\[ a les ])/, "YYYY,"],
  [/^fr-CA/i, /(H+):mm(?!:)/, "$1[ h ]mm"],
  [/^fr-CA/i, /(H+):mm:ss/, "$1[ h ]mm[ min ]ss[ s]"],
  // NOTE: Croatian and Slovak space the parts of a numeric date, Slovak has "o" before the time and
  // no comma after the weekday.
  [/^(hr|sk|sr)/, /\.(?=[DMY])/g, ". "],
  [/^sk/, /YYYY, (?=H)/, "YYYY[ o ]"],
  [/^sk/, /dddd, /, "dddd "],
  // NOTE: The order of a numeric date: day first in the United States' Spanish, month first in
  // Odia, padded in Gujarati's and Telugu's CLDR (the other way round for Gujarati's short date).
  // NOTE: Older data (Safari on Linux) has no "a las" in Spanish, and English (Australia, United
  // Kingdom, India) has its comma after the weekday, not after the month.
  [/^es/, /^(?!.*dddd)(.*YYYY), (?=[hH])/, "$1[ a las ]"],
  [/^en-(au|gb|in)/i, /dddd (?=D)/, "dddd, "],
  [/^en-in/i, /MMMM, YYYY/, "MMMM YYYY"],
  // NOTE: Older data (Safari on Linux) has other words between the date and the time (Azerbaijani's
  // "at", Gujarati's "એ" and "વાગ્યે", Hindi's "baje"), or none (Māori, Pashto, Tajik, Marathi), and
  // spaces Cantonese's dates in CLDR.
  [/^az/, /\[ at ]/, "/"],
  [/^gu(?![a-z])/, /(?<=YYYY) એ /, " "],
  [/^gu(?![a-z])/, / વાગ્યે$/, ""],
  [/^hi-Latn/i, /\[ baje]/, "[ par]"],
  [/^mi/, /^(?!.*dddd)(.*YYYY) (?=h)/, "$1[ i ]"],
  [/^ps/, /D (?=[hH])/, "D[ په ]"],
  [/^tg/, /YYYY (?=H)/, "YYYY[ соати ]"],
  [/^yo/, /níti/, "ní"],
  [/^mr/, /^(?!.*dddd)(.*रोजी.*A)$/, "$1[ वाजता]"],
  [/^yue/, /日(?=[hHAd])|dddd(?=[hHA])/g, "$& "],
  [/^(ml|my)/, /YYYY[,၊] /g, "YYYY "],
  [/^sv-FI/i, /(?<=[Hm]):(?=[ms])/g, "."],
  [/^sv-FI/i, /^YYYY-MM-DD$/, "D.M.YYYY"],
  [/^sv-FI/i, /HH(?=\.)/, "H"],
  [/^hi-Latn/i, /dddd (D+ MMMM), YYYY/, "dddd, $1 YYYY"],
  [/^my/, /၊ (?=dddd)/, " "],
  [/^ml/, /(D+|dddd) (h+:mm.*)$/, "$1, $2[-ന്]"],
  [/^am/, /YYYY MMMM D, dddd/, "dddd D MMMM YYYY"],
  [/^(gu|kn)(?![a-z])/, /(?<![[h])h(?=:mm)/g, "hh"],
  [/^or/, /^(.*YYYY), (h:mm A)$/, "$2[ ଠାରେ ]$1"],
  [/^es-US/i, /^(M+)\/(D+)/, "$2/$1"],
  [/^or/, /^(D+)\/(M+)/, "$2/$1"],
  [/^(ga|gu)(?![a-z])/, /^DD\/MM/, "D/M"],
  [/^te(?![a-z])/, /^D-M-/, "DD-MM-"],
  // NOTE: The month first in Kannada, Gujarati's weekday first, Telugu's commas, Tamil's "அன்று".
  [/^(kn|or)/, /D MMMM YYYY/, "MMMM D, YYYY"],
  [/^es-US/i, /MMMM D, YYYY/, "D [de] MMMM [de] YYYY"],
  [/^gu(?![a-z])/, /(D+ MMMM, YYYY), (dddd)/, "$2, $1"],
  [/^te(?![a-z])/, /D MMMM YYYY, dddd/, "D, MMMM YYYY, dddd"],
  [/^te(?![a-z])/, /MMMM YYYY(?!,)/, "MMMM, YYYY"],
  [/^ta/, /YYYY, (?=[hH])/, "YYYY அன்று "],
];
// cspell:enable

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

  // NOTE: A Chinese locale is its script and region (`zh-TW` is `zh-Hant-TW`, `zh-Hant-CN` has the
  // same templates as Taiwan's), the rest of its tag (`-u-nu-arab`) stays.
  const likely = /^zh/i.test(name) ? new Intl.Locale(name).maximize().toString() : name;

  return apple.reduce(
    (template, [language, from, to]) =>
      language.test(likely) ? template.replace(from, to) : template,
    parts
      .map(({ type, value }) => {
        const padded = value.length > 1;

        switch (type) {
          case "year":
            return "YYYY";
          case "month":
            // NOTE: Month names that are numbers (Japanese's "5") are the number, the text around it
            // (Korean "5월" is a month and a suffix) stays as it is.
            return /\p{Nd}/u.test(value)
              ? value
                  .replace(/\p{Nd}+/u, (digits) => (digits[1] ? "MM" : "M"))
                  .replace(/[^M]+/g, "[$&]")
              : "MMMM";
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
      .join("")
  );
};

/**
 * The templates of each locale, by token.
 */
const resolved = new WeakMap<yuga.Locale, Formats>();

/**
 * The template of a token in a locale: its own `formats`, `en`'s, or `Intl`'s. A short form is its
 * long one with shorter names and numbers, the same as Day.js. Built once per locale and token.
 *
 * ```ts
 * import { yuga } from "yugajs";
 * import { templateFor } from "yugajs/helpers";
 *
 * templateFor(yuga.en, "LT"); // "h:mm A"
 * templateFor(yuga.en, "ll"); // "MMM D, YYYY"
 * ```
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
    const name = intlName(locale.name);

    return (templates[token] =
      formats?.[long] ?? (name === "en" ? english[long]! : derive(name, long)));
  }

  return (templates[token] = templateFor(locale, long).replace(
    /(\[[^\]]{1,256}])|(MMMM|MM|DD|dddd)/g,
    (_, text?: string, short?: string) => text ?? short!.slice(1)
  ));
};
