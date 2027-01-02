// cspell:ignore gener Tháng sexta feira
import { defineAddon, type yuga, type Addon } from "yugajs";
import { format as formatAddon } from "yugajs/addons/format";
import { getWeekTokens } from "../../shared/week-tokens.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the customParseFormat addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      customParseFormat: {
        Requires: Id;
        /**
         * Strings with a format, and the strictness of reading them, are invalid and ignored
         * without the addon (see `yuga.$.parseFormatted`).
         */
        Options: {
          /**
           * The format of a string parsable (`"DD/MM/YYYY HH:mm"`), or a list of formats where one
           * that reads the whole text wins over one that reads only its start.
           */
          format?: string | readonly string[] | undefined;
          /**
           * Strict format parsing, a string that doesn't format back to itself is invalid (see
           * `format`).
           */
          strict?: boolean | undefined;
        };

        Factory: {
          /**
           * Create an instance from a string in a format (Day.js's `customParseFormat`), and
           * optionally in a locale (for the names of months and weekdays, and the instance's
           * locale).
           *
           * Tokens: `Y YYYY YY M MM MMM MMMM D DD Do d dd ddd dddd w ww H HH h hh m mm s ss S SS
           * SSS A a Q Z ZZ X x`, text in brackets is literal. Missing fields default the same as
           * Day.js: a string without a year, month and day is today, otherwise the year is the
           * current one, the month is January when the string has a year and the current one
           * without, the day is the 1st and the time is midnight, strings that don't match are
           * invalid, and so are unknown weekday and month names.
           *
           * A list of formats keeps the first that reads the whole text, else the first that parses
           * (with strict parsing, the first that parses). Strict parsing (`true` as the last
           * argument) makes strings that don't format back to themselves invalid: overflowing
           * values (`"2024-02-30"`) and weekdays that don't match the date.
           *
           * @example
           *   yuga("15/05/2024", "DD/MM/YYYY");
           *
           * @example
           *   yuga("15 mai 2024", "D MMMM YYYY", "fr");
           *
           * @example
           *   yuga("2024-02-30", "YYYY-MM-DD", true).isValid(); // false
           *
           * @example
           *   yuga("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]);
           */
          (
            parsable: yuga.Readable<Ids>,
            format: string | readonly string[],
            locale?: string,
            strict?: boolean
          ): yuga.Yuga.Unchecked<Ids>;
          (
            parsable: yuga.Readable<Ids>,
            format: string | readonly string[],
            strict: boolean
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * Create an instance in a time zone from a string in a format, read in the time zone.
           */
          tz: (
            parsable: yuga.Readable<Ids>,
            format: string | readonly string[],
            zone: string
          ) => yuga.Yuga.Unchecked<Ids>;

          /**
           * Create an instance with `utc: true` from a string in a format (see the factory).
           */
          utc: (
            parsable?: yuga.Readable<Ids>,
            format?: string | readonly string[],
            locale?: string | boolean,
            strict?: boolean
          ) => yuga.Yuga.Unchecked<Ids>;
        };

        Utils: {
          /**
           * The regex of each built-in format parsing token, every token has a single capturing
           * group. A longer token is read before a shorter one that shares its prefix (`YYYY`
           * before `YY`), whatever the order of the keys. Addons add tokens with `parseTokens`
           * instead.
           *
           * NOTE: Formats are compiled once and cached, changes only apply to formats not used yet.
           *
           * Available with `yugajs/addons/custom-parse-format`.
           */
          readonly tokensMap: Readonly<Record<string, string>>;

          /**
           * The year of a two-digit year (`YY`) as written, `"69"` is 1969 and `"68"` is 2068 by
           * default (the same as Day.js and Moment.js). Replace it to change the pivot, Day.js's
           * `parseTwoDigitYear` option.
           *
           * Available with `yugajs/addons/custom-parse-format`.
           */
          parseTwoDigitYear(input: string): number;
        };
      };
    }
  }
}

/**
 * A compiled format: the regex that matches it, the token of each capturing group, the format for
 * the strict check, the `parseTokens` handler of each capturing group, whether the format ends with
 * its last token (nothing literal after it), and for a format with month or weekday names, its
 * parser in each locale.
 */
type Parser = [
  regex: RegExp,
  tokens: string[],
  strict: string,
  applies: (NonNullable<yuga.Utils["parseTokens"]>[string][1] | undefined)[],
  ends: boolean,
  localized?: Localized | undefined,
];

/**
 * The parsers of a format with names: each locale's, and apart the last one's locale and parser,
 * the next string is usually in it.
 */
type Localized = [all: WeakMap<yuga.Locale, Parser>, locale?: yuga.Locale, parser?: Parser];

/**
 * What a factory's parsing needs: its utilities, its class' `create` and its compiled formats.
 *
 * NOTE: The compiled formats depend on the factory's tokens (`parseTokens`, `tokensMap`), each
 * factory has its own, and `compiled` counts them.
 */
interface Context {
  $: yuga.Utils<Id>;
  create: yuga.YugaClass["create"];
  parsers: Record<string, Parser>;
  compiled: number;
}

/**
 * The tokens that are only parsed, `format` can't write them.
 */
const PARSE_ONLY = /^(?:S|SS|Y|X|x)$/;

/**
 * The characters with a meaning in a regex, escaped in literal text and in the names of tokens.
 */
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

// NOTE: A context's `parsers` are its compiled formats, the prototype is `null` so formats such as
// "constructor" are safe to use. Formats are compiled once, changes to `tokensMap` and `parseTokens`
// don't apply to formats already used (until the cache is full). `compiled` is how many there are,
// at most 1000: when full every format is dropped, the ones still in use are compiled again (the
// same as core's templates). perf, counted in `compile` so a cached format costs nothing more, and
// the formats are deleted rather than replaced: `parsers` stays a constant, which is faster to read.

/**
 * A word in a parsed string (a month name, it can start with a digit: Japanese "5月"), and words
 * separated by spaces (a meridiem: `Intl`'s aren't 2 Latin letters, "ДП", "午後", "a. m.", Hebrew's
 * "יום א׳" weekdays).
 *
 * NOTE: At most 64 characters a word and 5 words, the longest names are 24 and 3 (`Intl`'s and
 * Day.js's): a name past them was never read. Unbounded, a format that fails backtracked through
 * every way to share the words between its names, `"dddd A H"` was quadratic in the length of the
 * string and three names cubic.
 */
const letters = "[^\\d\\s\\-_:/,()]{1,64}";
const word = `(\\d?${letters})`;
const words = `(${letters}(?:\\s${letters}){0,4})`;

// NOTE: The order of the keys is for reading only, `compile` sorts the names longest first (`YYYY`
// before `YY`).
const tokensMap: Record<string, string> = {
  YYYY: "([+-]\\d{6}|\\d{4})",
  YY: "(\\d{2})",
  Y: "([+-]?\\d+)",
  MMMM: word,
  MMM: word,
  MM: "(\\d{2})",
  M: "(\\d{1,2})",
  Do: "(\\d{1,2})[^\\d\\s]*",
  DD: "(\\d{2})",
  D: "(\\d{1,2})",
  Q: "([1-4])",
  dddd: words,
  ddd: words,
  dd: words,
  d: "([0-6])",
  HH: "(\\d{2})",
  H: "(\\d{1,2})",
  hh: "(\\d{2})",
  h: "(\\d{1,2})",
  mm: "(\\d{2})",
  m: "(\\d{1,2})",
  ss: "(\\d{2})",
  s: "(\\d{1,2})",
  SSSSSSSSS: "(\\d{9})",
  SSSSSSSS: "(\\d{8})",
  SSSSSSS: "(\\d{7})",
  SSSSSS: "(\\d{6})",
  SSSSS: "(\\d{5})",
  SSSS: "(\\d{4})",
  SSS: "(\\d{3})",
  SS: "(\\d{2})",
  S: "(\\d)",
  A: words,
  a: words,
  ZZ: "([+-]\\d\\d(?::?\\d\\d)?|Z)",
  Z: "([+-]\\d\\d(?::?\\d\\d)?|Z)",
  X: "(-?\\d+(?:\\.\\d+)?)",
  x: "(-?\\d+)",
};

/**
 * The month or weekday names that `word` and `words` may not read ("de gener", "Tháng 1", "10月",
 * "sexta-feira": with a space, digit or separator after the first character), as alternatives of a
 * regex in either case, longest first: `""` for none.
 */
const unreadOf = (...lists: (readonly string[] | undefined)[]): string =>
  lists
    .flat()
    .filter((name) => /.[\d\s\-_:/,()]/.test(name!))
    .toSorted((a, b) => b!.length - a!.length)
    .map((name) => name!.replace(REGEX_SPECIAL, "\\$&"))
    .join("|")
    .replace(/\p{L}/gu, (letter) => `(?:${letter.toLowerCase()}|${letter.toUpperCase()})`);

/**
 * Compiles a format into the regex used to match it, text in brackets is literal (`"[at] HH:mm"`).
 * The tokens of `parseTokens` and the built-in ones are read longest first, whatever order they
 * were added in (`EE` before `E`, and `YYYY` before a custom `YYY`).
 *
 * NOTE: Text after the format is ignored, the same as Day.js and Moment.js (`"2024-05-15 extra"`).
 */
const compile = (format: string, context: Context, months = "", weekdays = ""): Parser => {
  const { $, parsers } = context;
  const custom = $.parseTokens ?? {};
  const map = $.tokensMap;
  const tokens: string[] = [];
  const applies: Parser[3] = [];
  let strict = "";
  let ends = false;
  let named = false;

  if (++context.compiled > 1000) {
    for (const key in parsers) delete parsers[key];
    context.compiled = 1;
  }

  // NOTE: Each bracket, token or other character in turn, tokens come before single characters.
  const source = format.replace(
    new RegExp(
      `\\[([^\\]]{0,256})]|${[...Object.keys(custom), ...Object.keys(map)]
        // NOTE: Sorted before escaping, an escaped name is longer. Empty names would match
        // everywhere.
        .filter(Boolean)
        .toSorted((a, b) => b.length - a.length)
        .map((name) => name.replace(REGEX_SPECIAL, "\\$&"))
        .join("|")}|[^]`,
      "g"
    ),
    (part, literal?: string) => {
      // NOTE: The addons' tokens don't replace the built-in ones.
      const own = literal === undefined && map[part] === undefined ? custom[part] : undefined;
      let pattern = literal === undefined ? (map[part] ?? own?.[0]) : undefined;

      if (/^(MMMM?|d{2,4})$/.test(part)) {
        const names = part[0] === "M" ? months : weekdays;

        named = true;
        // NOTE: The locale's other names are tried first.
        if (names) pattern = pattern!.replace("(", `(${names}|`);
      }

      // NOTE: The format for the strict check, the tokens `format` can't write are placeholders.
      strict += PARSE_ONLY.test(part) ? "[\0]" : part;

      ends = pattern !== undefined;

      if (pattern === undefined) return (literal ?? part).replace(REGEX_SPECIAL, "\\$&");

      tokens.push(part);
      applies.push(own?.[1]);

      return pattern;
    }
  );

  return [
    new RegExp(`^${source}`),
    tokens,
    strict,
    applies,
    ends,
    named ? [new WeakMap()] : undefined,
  ];
};

/**
 * The lowercase names of each list of names, and of the first `length` letters of each, built once.
 */
const lowercased = new WeakMap<object, Record<number, string[]>>();

/**
 * The index of a lowercase name in a list of names (or in their first `length` letters),
 * case-insensitively. `-1` when unknown.
 */
const indexOfName = (lower: string, names: readonly string[] | undefined, length = 0): number => {
  if (!names) return -1;

  let cache = lowercased.get(names);

  if (!cache) lowercased.set(names, (cache = {}));

  return (cache[length] ??= names.map((value) =>
    value.slice(0, length || undefined).toLowerCase()
  )).indexOf(lower);
};

/**
 * The meridiems of each locale and whether they're after noon, built once per locale from what
 * `format` gives for every hour (`AM` / `PM` without a `meridiem`), for `A` (its `meridiem` with
 * `lower` false) and for `a` (`lower` true), as Day.js does.
 */
const meridiems = new WeakMap<
  yuga.Locale,
  [upper: Map<string, boolean>, lower: Map<string, boolean>]
>();

/**
 * Whether a meridiem is after noon in a locale, case-insensitively (Day.js's `customParseFormat`
 * matches the locale's `meridiem` too). `undefined` when it isn't one of the locale's.
 */
const isAfternoon = (
  input: string,
  localeData: yuga.Locale,
  lower: boolean
): boolean | undefined => {
  let periods = meridiems.get(localeData);

  if (!periods) {
    meridiems.set(localeData, (periods = [new Map(), new Map()]));
    // NOTE: Some locales name more than two periods (Day.js's `ru` has times of day), the first
    // hour with a word decides it, so the hours go backwards.
    for (let hour = 24; hour--;) {
      for (const isLower of [false, true]) {
        periods[+isLower]!.set(
          (localeData.meridiem?.(hour, 0, isLower) ?? (hour < 12 ? "am" : "pm")).toLowerCase(),
          hour > 11
        );
      }
    }
  }

  return periods[+lower]!.get(input.toLowerCase());
};

/**
 * The index of a month name, case-insensitively, among the names of the token first and the other
 * names second (`MMM` also reads "May" and "September"), then the names used in a date (Russian's
 * "мая" next to "май"), the same as Day.js's `customParseFormat`. `-1` when unknown.
 */
const monthIndexOf = (name: string, token: string, localeData: yuga.Locale) => {
  // NOTE: Limit, the names are the locale's Gregorian ones. The names of another calendar's months
  // (the Persian "اسفند") aren't read, use numbers (`D M YYYY`) with a `chronology`.
  const { months, monthsShort } = localeData;
  const lower = name.toLowerCase();
  // NOTE: Locales without short names read the first 3 letters of the names, the same as `MMM`.
  const short = () =>
    monthsShort ? indexOfName(lower, monthsShort) : indexOfName(lower, months, 3);
  let index = token === "MMM" ? short() : indexOfName(lower, months);

  // NOTE: perf, the names in a date are only read (and built) for names that aren't standalone.
  if (index < 0) index = token === "MMM" ? indexOfName(lower, months) : short();
  if (index < 0) index = indexOfName(lower, localeData.$months);
  if (index < 0) index = indexOfName(lower, localeData.$monthsShort);

  return index;
};

/**
 * Whether a name is one of the locale's weekdays (long, short or minimal), case-insensitively.
 *
 * NOTE: Locales without short or minimal names read the first 3 (or 2) letters of the long names.
 */
const isWeekday = (name: string, { weekdays, weekdaysShort, weekdaysMin }: yuga.Locale) => {
  const lower = name.toLowerCase();

  return (
    indexOfName(lower, weekdays) > -1 ||
    (weekdaysShort ? indexOfName(lower, weekdaysShort) : indexOfName(lower, weekdays, 3)) > -1 ||
    (weekdaysMin ? indexOfName(lower, weekdaysMin) : indexOfName(lower, weekdays, 2)) > -1
  );
};

/**
 * The name a token read that `known` accepts: its words, or for the last token of a format fewer of
 * them, the longest first (text after the format is ignored: "AM UTC" is "AM", "Monday morning" is
 * "Monday"). `undefined` for none.
 *
 * NOTE: At most 4 shorter names of at most 5 words (see `words`).
 */
const nameOf = (
  raw: string,
  last: boolean,
  known: (name: string) => boolean
): string | undefined => {
  for (let name = raw; ; name = name.replace(/\s\S*$/, "")) {
    if (known(name)) return name;
    if (!last || !/\s/.test(name)) return undefined;
  }
};

/**
 * The index each numeric token writes to in the wall-clock values (see `yuga.$.wall`).
 */
const tokenIndexes: Record<string, number> = {
  YYYY: 0,
  Y: 0,
  MM: 1,
  M: 1,
  Do: 2,
  DD: 2,
  D: 2,
  HH: 3,
  H: 3,
  hh: 3,
  h: 3,
  mm: 4,
  m: 4,
  ss: 5,
  s: 5,
  SSS: 6,
  SSSS: 6,
  SSSSS: 6,
  SSSSSS: 6,
  SSSSSSS: 6,
  SSSSSSSS: 6,
  SSSSSSSSS: 6,
};

/**
 * The text of the offset (`Z` / `ZZ`) of the last format `fromMatch` read, `undefined` when it has
 * none (see `yuga.$.offset`).
 */
let written: string | undefined;

/**
 * Whether the format `parseOne` last matched read all of the text, trailing whitespace aside.
 */
let whole = false;

/**
 * Whether the last name `fromMatch` read left words of its capture unread (`"PM UTC"`).
 */
let dropped = false;

/**
 * Reads the epoch milliseconds out of a matched format, `NaN` when a value is invalid.
 *
 * Fields the format doesn't have default the same as Day.js's `customParseFormat` (and Moment.js):
 * without a year, the year (and without a month, the month and the date) is the current one,
 * otherwise the month and date are the first. The time defaults to midnight.
 */
const fromMatch = (
  [, tokens, , applies, ends]: Parser,
  match: RegExpExecArray,
  timeZone: string | undefined,
  config: yuga.Config,
  { $, create }: Context,
  locale: yuga.Locale | undefined
): number => {
  // NOTE: The config is one per instance, a format before this one may have left some.
  (<{ $n?: number }>config).$n = 0;
  const wall: (number | undefined)[] = [];

  written = undefined;
  dropped = false;

  let later: [apply: NonNullable<Parser[3][number]>, raw: string][] | undefined;
  let pm: boolean | undefined;
  let offset: number | undefined;
  let stamp: number | undefined;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    const raw = match[index + 1] ?? "";
    const value = parseInt(raw, 10);
    const apply = applies[index];
    const at = tokenIndexes[token];

    if (apply) {
      (later ??= []).push([apply, raw]);
    } else if (at === 1 || at === 2) {
      // NOTE: A zero month or day is one the format doesn't have (the first, or today's without a
      // year), the same as Day.js. "00" doesn't roll back, strict parsing still rejects it.
      wall[at] = value ? value - +(at === 1) : undefined;
    } else if (at === 6 && raw.length > 3) {
      // NOTE: The milliseconds, and the nanoseconds past them for the instance (see core).
      const digits = raw.padEnd(9, "0");

      wall[6] = +digits.slice(0, 3);
      (<{ $n?: number }>config).$n = +digits.slice(3);
    } else if (at !== undefined) {
      // NOTE: There is no year `-000000` (`-0`), whichever token reads it.
      wall[at] = at === 0 && Object.is(value, -0) ? NaN : value;
    } else if (token === "X" || token === "x") {
      // NOTE: Epoch milliseconds out of range are invalid, the same as a number parsable. The other
      // tokens are still read, an offset after it (`X Z`) is kept.
      stamp = $.parse({ parsable: +raw * (token === "X" ? 1e3 : 1) }, timeZone);
    } else if (token === "A" || token === "a") {
      const localeData = (locale ??= $.localeOf(config));
      const name = nameOf(
        raw,
        ends && !tokens[index + 1],
        (text) => isAfternoon(text, localeData, token === "a") !== undefined
      );

      if (name === undefined) return NaN;
      dropped ||= name !== raw;
      pm = isAfternoon(name, localeData, token === "a");
    } else if (token === "Z" || token === "ZZ") {
      written = raw;
      offset = (raw[0] === "-" ? -1 : 1) * (+raw.slice(1, 3) * 60 + +raw.slice(3).slice(-2));
    } else if (token === "MMM" || token === "MMMM") {
      const month = monthIndexOf(raw, token, (locale ??= $.localeOf(config)));

      if (month < 0) return NaN;
      wall[1] = month;
    } else if (token[0] === "d") {
      // NOTE: The weekday doesn't set the date, strict parsing checks it against the date.
      const localeData = (locale ??= $.localeOf(config));

      if (token[1]) {
        const name = nameOf(raw, ends && !tokens[index + 1], (text) => isWeekday(text, localeData));

        if (name === undefined) return NaN;
        dropped ||= name !== raw;
      }
    } else if (token === "S" || token === "SS") {
      // NOTE: "5" is 500ms and "05" is 50ms.
      wall[6] = value * (token === "S" ? 100 : 10);
    } else if (token === "YY") {
      wall[0] = $.parseTwoDigitYear(raw);
    } else if (token === "Q") {
      wall[1] = (value - 1) * 3;
    }
  }

  // NOTE: The wall clock now of a plain value being read (`yugajs/addons/plain`): a timestamp or a
  // `Z` is a moment, no wall clock, and an offset is ignored.
  const { $wall } = <{ $wall?: number | undefined }>(<object>$);
  const isPlain = $wall !== undefined;

  if (isPlain && (stamp !== undefined || written === "Z")) return NaN;
  if (stamp !== undefined) return stamp;

  const [year, month, date] = wall;
  // NOTE: Only read without a year, the rest default to the start of the year (or month).
  // NOTE: Today's fields depend on the time zone and chronology, not the locale's text.
  // Use core's system zone (read once) and `Date.now` so fake timers apply.
  const now =
    year === undefined
      ? ((today) => [today.year, today.month - 1, today.day])(
          create($wall ?? Date.now(), timeZone, undefined, $.calendar.chronology?.(config))
        )
      : [];
  const values = [
    year ?? now[0]!,
    month ?? now[1] ?? 0,
    date ?? (month === undefined ? now[2] : 1) ?? 1,
    wall[3] ?? 0,
    wall[4] ?? 0,
    wall[5] ?? 0,
    wall[6] ?? 0,
  ];

  // NOTE: A weekday name alone doesn't say which date.
  if (tokens[0] && tokens.every((token) => token[0] === "d")) return NaN;
  if (later)
    for (const [apply, raw] of later)
      apply(values, raw, (locale ??= $.localeOf(config)), config, wall);
  // NOTE: 12 AM is midnight and 12 PM is noon, hours past 12 are already 24-hour (Day.js, Moment.js).
  if (pm !== undefined && values[3]! < 13) values[3] = (values[3]! % 12) + (pm ? 12 : 0);

  // NOTE: In the config's chronology with `yugajs/addons/chronology`.
  const toEpoch = (zone: string | undefined) =>
    $.calendar.fromWall?.(config, values, zone) ?? $.fromWall(values, zone);

  return offset === undefined || isPlain ? toEpoch(timeZone) : toEpoch("UTC") - offset * 6e4;
};

/**
 * Reads a string in one format, strictly when the config asks: the string must format back to
 * itself (Day.js's check), with the text the parse-only tokens (`S SS Y X x`) matched as literals,
 * `format` can't write them.
 */
const parseOne = (
  input: string,
  template: string,
  config: yuga.Config,
  timeZone: string | undefined,
  context: Context
): number => {
  const { $, create, parsers } = context;
  const format = $.parseFormat?.(template, config) ?? template;
  let parser: Parser;
  let match: RegExpExecArray | null;
  // NOTE: perf, resolved once for every name of the locale (the weekday, the month, the meridiem),
  // and not at all for formats of numbers.
  let locale: yuga.Locale | undefined;

  try {
    parser = parsers[format] ??= compile(format, context);

    const localized = parser[5];

    // NOTE: A format with names is compiled again for a locale with names of its own ("de gener",
    // "Tháng 1", "10月", "sexta-feira"), a locale defined again is a new object.
    if (localized) {
      locale = $.localeOf(config);

      if (locale !== localized[1]) {
        let own = localized[0].get(locale);

        if (!own) {
          const { months, monthsShort, $months, $monthsShort } = locale;
          const { weekdays, weekdaysShort, weekdaysMin } = locale;
          const month = unreadOf(months, monthsShort, $months, $monthsShort);
          const day = unreadOf(weekdays, weekdaysShort, weekdaysMin);

          own = compile(format, context, month, day);
          localized[0].set(locale, own);
        }

        localized[1] = locale;
        localized[2] = own;
      }

      parser = localized[2]!;
    }

    match = parser[0].exec(input);
  } catch {
    // NOTE: A format too long for a regex (a megabyte of tokens) reads nothing. The engine compiles
    // a regex when it first runs, so that throws in `exec`.
    return NaN;
  }

  // NOTE: Strings that don't start with the format are invalid, the same as `customParseFormat`.
  if (!match) return NaN;

  const epoch = fromMatch(parser, match, timeZone, config, context, locale);

  // NOTE: The offset of a format that read a date, a format that fails on a name after its `Z`
  // leaves none. Set before the strict check: `yugajs/addons/parse-zone` checks again at it.
  if (epoch === epoch) $.offset = written;
  whole = !dropped && !input.slice(match[0].length).trim();

  if (!config.strict || epoch !== epoch) return epoch;

  // NOTE: A plain value ignores the offset, the check writes zero's in the form of the one read.
  const ignored = (<{ $wall?: number | undefined }>(<object>$)).$wall !== undefined && written;

  let at = 0;
  const raws = parser[1].flatMap((token, index) =>
    PARSE_ONLY.test(token) ? match[index + 1]! : []
  );
  const strict = parser[2].replace(/\0/g, () => raws[at++]!);

  // NOTE: A locale may keep the name of the locale it extends. Format with its registered key,
  // or let create use the factory's locale if the config doesn't pick one.
  const key = $.localeName!(<string>config.locale) ?? undefined;

  const text = (<yuga.Yuga<Id>>(
    create(epoch, timeZone, key, $.calendar.chronology?.(config), (<{ $n?: number }>config).$n)
  )).format(strict);

  return String(config.parsable) ===
    (ignored ? text.replaceAll(ignored.replace(/\d/g, "0").replace("-", "+"), ignored) : text)
    ? epoch
    : NaN;
};

type Id = "customParseFormat" | "format" | "locales";

/**
 * Day.js's `customParseFormat`: strings in a format, `yuga(string, format, locale?, strict?)`, a
 * list of formats, and the same in `yuga.utc` and `yuga.tz(string, format, zone)`. Strings with a
 * format are invalid without it.
 *
 * - Tokens: `Y YYYY YY M MM MMM MMMM D DD Do d dd ddd dddd H HH h hh m mm s ss S SS SSS A a Q Z ZZ X
 *   x` (`w ww` with `yugajs/addons/weeks`), text in brackets is literal. Month, weekday and
 *   meridiem names are read in the locale, case-insensitively.
 * - A month or weekday is read as the locale writes it, whatever it has (spaces, digits, "-"). A
 *   meridiem reads at most 5 words of at most 64 UTF-16 code units each (the longest of `Intl` and
 *   Day.js are 3 words and 24 units): a registered locale with longer ones doesn't parse them. Text
 *   after the format is ignored, after a name too (`"10:00 AM UTC"` in `"hh:mm A"`).
 * - In a list of formats, the first that reads the whole text (trailing whitespace aside) wins over
 *   one that reads only its start, else the first that parses. Day.js takes the first that parses.
 *   With strict parsing it is the first that parses.
 * - Missing fields default the same as Day.js: a string without a year, month and day is today,
 *   otherwise the year is the current one, the month is January when the string has a year and the
 *   current one without, the day is the 1st and the time is midnight, strings that don't match are
 *   invalid, and so are unknown weekday and month names.
 * - Strict parsing (`true` as the last argument) makes strings that don't format back to themselves
 *   invalid: overflowing values (`"2024-02-30"`) and weekdays that don't match the date.
 * - A weekday with no date doesn't move the date: it stays today, as in Day.js (Moment moves to that
 *   weekday of the current week), and strict parsing rejects a weekday that isn't that date's.
 * - Addons add tokens with `yuga.$.parseTokens` and rewrite formats with `yuga.$.parseFormat`
 *   (`yugajs/addons/localized-format`'s `L`, `LT`…).
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { customParseFormat } from "yugajs/addons/custom-parse-format";
 *
 * const yuga = base.with(customParseFormat);
 * yuga("15/05/2024", "DD/MM/YYYY");
 * ```
 */
export const customParseFormat: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "customParseFormat",
  requires: [formatAddon],
  when: {
    // NOTE: Reading `w` and `ww` is the weeks addon's code, see `shared/week-tokens.ts`.
    weeks({ yuga }) {
      getWeekTokens()?.(yuga);
    },
  },
  install({ Class, yuga: { $ } }) {
    const context: Context = {
      $,
      create: Class.create,
      parsers: Object.create(null),
      compiled: 0,
    };

    Object.assign($, {
      tokensMap,
      // NOTE: The same pivot as Day.js and Moment.js, "69" is 1969 and "68" is 2068.
      parseTwoDigitYear: (input: string) => +input + (+input > 68 ? 1900 : 2000),
      parseFormatted(input: string, config: yuga.Config, timeZone: string | undefined): number {
        const { format } = config;

        if (typeof format === "string") return parseOne(input, format, config, timeZone, context);

        // NOTE: The first format that reads the whole text, else the first that parses, none is
        // invalid (an empty list too). Strict parsing takes the first that parses. No format
        // (`undefined`) reads nothing, the same as core without the addon.
        let first = NaN;
        let offset: typeof $.offset;
        let nanoseconds: number | undefined;

        if (Array.isArray(format)) {
          for (const item of format) {
            const epoch = parseOne(input, item, config, timeZone, context);

            if (epoch !== epoch) continue;
            if (config.strict || whole) return epoch;

            if (first !== first) {
              first = epoch;
              offset = $.offset;
              nanoseconds = (<{ $n?: number }>config).$n;
            }
          }
        }

        if (first === first) {
          $.offset = offset;
          (<{ $n?: number }>config).$n = nanoseconds;
        }

        return first;
      },
    });
  },
});
