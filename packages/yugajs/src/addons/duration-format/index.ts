import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { locales } from "yugajs/addons/locales";
import { takePacks } from "../../shared/packs.js";
import { decimalsOf } from "../locales/decimals.js";
import { cldrText, intlName, supportedTag } from "../locales/intl-name.js";

// NOTE: `T` when it is `DurationTrim` words split by spaces or commas, else `DurationTrim` (a wrong
// literal is an error), and any `string` for a wide `T`.
type TrimWords<T extends string> = T extends ""
  ? T
  : T extends yugaType.DurationTrim
    ? T
    : T extends `${infer A}${" " | ","}${infer B}`
      ? A extends yugaType.DurationTrim | ""
        ? TrimWords<B> extends never
          ? never
          : T
        : never
      : never;
type TrimOf<T extends string> = string extends T
  ? string
  : [T] extends [TrimWords<T>]
    ? T
    : yugaType.DurationTrim;

declare module "yugajs" {
  export namespace yuga {
    /**
     * The decimal places `duration.format` takes, `Intl.DurationFormat`'s `fractionalDigits`.
     */
    export type DurationPrecision = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

    /**
     * The unit words of one style of `toLocaleString`, by unit (`y` year, `M` month, `w` week, `d`
     * day, `h` hour, `m` minute, `s` second, `S` millisecond, `u` microsecond, `n` nanosecond): a
     * pattern with the number as `{0}` (`"{0} Min."`), or one by plural category. `L` has the list
     * joiners: of two, the first, the middle and the last of more.
     */
    export type DurationFormatStyle = {
      [unit: string]: string | { [category: string]: string } | string[];
    };

    /**
     * What a duration-format pack (`yugajs/locale/duration/de`) holds: the text of CLDR for the
     * styles `l`ong, `s`hort and `n`arrow where the engine's own data differs (Apple's, in
     * Safari).
     */
    export interface DurationFormatWords {
      l?: DurationFormatStyle;
      s?: DurationFormatStyle;
      n?: DurationFormatStyle;
    }

    /**
     * The words of `trim`: which zero units to drop.
     */
    export type DurationTrim = "large" | "small" | "both" | "mid" | "final" | "all";

    /**
     * The settings of `duration.format(template, precision, settings)`, moment-duration-format's.
     * `P` is the precision's type: a `number` is taken (checked when formatting), a literal has to
     * be a `DurationPrecision`. `T` is the `trim` string's type: a `string` is taken, a literal has
     * to be `DurationTrim` words, split by spaces or commas (`"large mid"`).
     */
    export interface DurationFormatSettings<
      P extends number = number,
      T extends string = string,
      Ids extends string = never,
    > {
      /**
       * The template (when it isn't the first argument), or a function that returns it, called with
       * the settings as `this` (`this.duration` is the duration).
       */
      template?:
        | string
        | ((this: DurationFormatSettings<number, string, Ids>) => string)
        | undefined;
      /**
       * Decimal places of the last unit, an integer from 0 to 9 (`Intl.DurationFormat`'s
       * `fractionalDigits`), `0` by default; anything else is the default. Past them the number is
       * cut, or rounded by `roundingMode`.
       */
      precision?:
        | (number extends yuga.Unbranded<P>
            ? number
            : P extends DurationPrecision
              ? P
              : DurationPrecision)
        | undefined;
      /**
       * How the last unit is rounded to `precision` (Temporal's): `"trunc"` (toward zero, the
       * default, `Intl.DurationFormat`'s), `"floor"` (toward -Infinity), `"ceil"` (toward
       * +Infinity), `"expand"` (away from zero), or to the nearest with the tie going to
       * `"halfTrunc"` (toward zero), `"halfFloor"`, `"halfCeil"`, `"halfExpand"` (away from zero,
       * `Math.round`'s for a positive duration) or `"halfEven"`. A rounding up carries into the
       * units above (59.6 seconds of `"m:ss"` is `"1:00"` with `"halfExpand"`, `"59"` by default,
       * where `trim` drops the minutes). Anything else is the default.
       */
      roundingMode?:
        | "ceil"
        | "floor"
        | "expand"
        | "trunc"
        | "halfCeil"
        | "halfFloor"
        | "halfExpand"
        | "halfTrunc"
        | "halfEven"
        | undefined;
      /**
       * Which zero units to drop: `"large"` (the leading ones, the default), `"small"` (the
       * trailing ones), `"both"`, `"mid"` (the ones between), `"final"` (the last one, when it is
       * the only one), `"all"` (all of them), `false` for none, or several (`"large mid"`, an
       * array). `"all"` by default with `largest` or `maxValue`. A literal has to be these words
       * (`DurationTrim`), split by spaces or commas (not checked in the first argument of
       * `format`); any `string` type-checks and an unknown word is none.
       */
      trim?: boolean | null | (T & TrimOf<T>) | readonly (T & TrimOf<T>)[] | undefined;
      /**
       * Tokens (`"h"`, `"d m"`) trimming stops at, the same as a `*` before them in the template.
       * Any string, as the tokens of a template are.
       */
      stopTrim?: string | string[] | null | undefined;
      /**
       * Only the largest units: `largest: 2` of `"1 day, 2 hours, 3 minutes"` is `"1 day, 2
       * hours"`.
       *
       * NOTE: A count of units, moment-duration-format's. `largest` of `preciseDiff`
       * (`yugajs/addons/precise-diff`) is a unit instead (`"month"`).
       */
      largest?: number | null | undefined;
      /**
       * A duration under it is `"< 1 min"`: the value in the smallest unit.
       */
      minValue?: number | null | undefined;
      /**
       * A duration over it is `"> 2 hrs"`: the value in the largest unit.
       */
      maxValue?: number | null | undefined;
      /**
       * The thousands separators of the locale. `true` by default.
       */
      useGrouping?: boolean | undefined;
      /**
       * A unit name written in the template (`"[hrs]"`) agrees with the value (`"hr"` for one).
       * `true` by default.
       */
      usePlural?: boolean | undefined;
      /**
       * The text on the left of a token is its unit (`"hours: h"`), on the right by default.
       */
      useLeftUnits?: boolean | undefined;
      /**
       * Pads the largest unit to the length of its token. By default it is its value's length,
       * unless the token is longer than one character.
       */
      forceLength?: boolean | null | undefined;
      /**
       * The locale of the numbers and the unit names, the duration's by default.
       */
      userLocale?: string | null | undefined;
      /**
       * The duration, set for a template function.
       */
      readonly duration?: Duration | undefined;
    }

    /**
     * What the durationFormat addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      durationFormat: {
        Requires: Id;
        Locale: {
          /**
           * The text of `duration.toLocaleString()` in CLDR's words, from a pack
           * (`yugajs/locale/duration/de`); without it, the engine's own.
           */
          duration?: DurationFormatter;
        };
        Duration: {
          /**
           * The duration with a template, moment-duration-format's `format` (`"h [hrs], m [min]"`
           * is `"1 hr, 1 min"`), the `duration-format` addon. It replaces the plain `format`.
           *
           * The tokens are `y M w d h m s S` (repeated to pad, `hh`), `[escaped text]` and a `*`
           * before a token to stop trimming at it. `__` and `_` in the text are the unit's name in
           * the duration's locale, the long and the short one (`"h __"` is `"1 hour"`, `"2
           * hours"`). The units in the template are the only ones shown, the rest is carried into
           * them (`format("m")` of 2 hours is `"120"`), and the last one is cut to `precision`
           * decimals (`roundingMode` rounds it). Without a template it is the largest units the
           * duration has (`"2:03:00"`, `"10 years, 3 months"`).
           *
           * NOTE: Installing the addon replaces the `duration` addon's `format` (Day.js's tokens
           * `YYYY MM DD HH mm ss SSS`, `"YYYY-MM-DDTHH:mm:ss"` by default) for every duration: the
           * same template means something else (`format("HH:mm:ss")` of 30 seconds is `"30"`, not
           * `"00:00:30"`), as the addon is meant to.
           *
           * NOTE: A year is 365 days and a month 365 / 12 days as everywhere in `duration`
           * (moment-duration-format has moment's 365.2425 and 30.436875). Numbers and unit names
           * are `Intl`'s: `_` is its short name ("hr", "min") and not moment-duration-format's
           * ("hrs", "mins"). An invalid duration is `"Invalid Duration"`, as the plain `format`'s.
           * The settings of its own number formatter (`useToLocaleString`, `groupingSeparator`,
           * `decimalSeparator`, `grouping`) are left out. Where moment-duration-format is wrong,
           * this isn't: the last unit is cut and not rounded by default (`"59"` for 59.6 seconds of
           * `"m:ss"`, as `Intl.DurationFormat` cuts it), the rounding is exact, `trim` looks at the
           * value that is printed (not its floor), milliseconds carry into seconds, a padded number
           * isn't grouped, `undefined` settings are not set, and every `__` and `_` of a text is a
           * name.
           *
           * @example
           *   ```ts
           *   yuga.duration(3661, "seconds").format("h [hrs], m [min]"); // "1 hr, 1 min"
           *   yuga.duration(123, "minutes").format("h [hrs]", 2); // "2.05 hrs"
           *   yuga.duration(2, "hours").format("m"); // "120"
           *   ```
           *
           *   NOTE: Arguments that aren't what they should be are the defaults (a template that isn't a
           *   string or a function, a setting of the wrong type), and the numbers are clamped to what
           *   `Intl` takes: a precision of 0 to 9, a token of at most 21 digits.
           *
           * @param template - By the size of the duration when omitted.
           * @param precision - Decimal places of the last unit.
           * @param settings - See `DurationFormatSettings`.
           */
          format<P extends number = DurationPrecision, T extends string = string>(
            template?:
              | string
              | DurationFormatSettings<P, NoInfer<T>, Ids>
              | ((this: DurationFormatSettings<number, string, Ids>) => string),
            precision?: DurationFormatSettings<P>["precision"] | DurationFormatSettings<P, T, Ids>,
            settings?: DurationFormatSettings<P, T, Ids>
          ): string;
          /**
           * The whole duration in words, every part, in the duration's locale with
           * `Intl.DurationFormat` (`"1 hr, 30 min"`, `"2 heures et 30 minutes"`, `"1:30:00"`), the
           * `duration-format` addon. `humanize` is one rounded unit instead.
           *
           * The parts are `toTemporal`'s: a number's are balanced, an object's are as given (its
           * weeks stay weeks), a negative duration has one sign. Parts `Intl` can't take (a
           * fraction of years, months, weeks or days, or parts of different signs) are balanced
           * from the milliseconds instead, the fixed lengths of `as`. An invalid duration, and one
           * too long for `Intl`, is the locale's `invalidDate`.
           *
           * NOTE: Where `Intl.DurationFormat` is missing (before Node 23, Chrome 129, Safari 16.4,
           * Firefox 136) it is `format()` (the largest units, `"1:30:00"`), and options `Intl`
           * rejects (`{ style: "bogus" }`, anything that isn't an object) are the default ones. A
           * zero duration is `""` in every style but `digital`, the same as `Intl` (`{
           * secondsDisplay: "always" }` is `"0 sec"`). The microseconds and nanoseconds of a
           * `Temporal.Duration` are kept as a fraction of its milliseconds, `{ microseconds: 1500
           * }` is `"1 ms, 500 μs"`.
           *
           * @example
           *   yuga.duration({ hours: 1, minutes: 30 }).toLocaleString("en", { style: "long" }); // "1 hour, 30 minutes"
           *   yuga.duration(5400000).toLocaleString("en", { style: "digital" }); // "1:30:00"
           *
           * @param locales - The duration's locale by default.
           * @param options - `Intl.DurationFormat`'s, `style` is `"short"` by default.
           */
          toLocaleString(
            locales?: Intl.LocalesArgument,
            options?: Intl.DurationFormatOptions
          ): string;
        };
      };
    }
  }
}

// NOTE: The factory of a duration, the class is shared by every factory (`$f` of `duration`).
const factoryOf = (
  value: yugaType.Duration<"duration">
): yugaType.Factory<"duration" | "locales"> =>
  (<yugaType.Duration<"duration"> & { $f: yugaType.Factory<"duration" | "locales"> }>value).$f;

// NOTE: perf, building `Intl` formatters is slow, they're built on first use and cached by locale
// and options. When the cache is full every formatter is dropped (the same as the core's templates).
const formatters = new Map<string, Intl.DurationFormat>();

// NOTE: The options of `Intl.DurationFormat`, the key of a formatter is their values read one by
// one (`JSON.stringify` drops getters, inherited options and `NaN`, and depends on the order).
const optionNames = ["localeMatcher", "numberingSystem", "style", "fractionalDigits"];

for (const unit of [
  "years",
  "months",
  "weeks",
  "days",
  "hours",
  "minutes",
  "seconds",
  "milliseconds",
  "microseconds",
  "nanoseconds",
]) {
  optionNames.push(unit, `${unit}Display`);
}

/**
 * The cached `Intl.DurationFormat` of a locale and options, `undefined` for options `Intl` rejects
 * (or can't read). A locale `Intl` has no data for (a custom one, `"x_y"` or `"custom"`) is English
 * rather than the host's.
 */
const formatterOf = (
  name: string,
  options?: Intl.DurationFormatOptions
): Intl.DurationFormat | undefined => {
  let key = name;

  try {
    // NOTE: A value has its `=`, a missing option isn't the string "undefined".
    if (options) {
      for (const option of optionNames) {
        const value = (<typeof options & Record<string, string | number>>options)[option];

        key += `\0${value === undefined ? "" : `=${<string>value}`}`;
      }
    }

    let formatter = formatters.get(key);

    if (!formatter) {
      formatter = new Intl.DurationFormat(intlName(name, Intl.DurationFormat), options);
      if (formatters.size > 255) formatters.clear();
      formatters.set(key, formatter);
    }

    return formatter;
  } catch {
    return undefined;
  }
};

/**
 * `Duration#toLocaleString` (see `yuga.Duration`).
 */
function toLocaleString(
  this: yugaType.Duration<"duration" | "locales">,
  requested?: Intl.LocalesArgument,
  options?: Intl.DurationFormatOptions
): string {
  const factory = factoryOf(this);
  // NOTE: Not `localeName`, `null` when invalid: its invalid date is the locale's.
  const own = (<yugaType.Duration & { readonly $locale: string }>this).$locale;
  // NOTE: Of a list (or an `Intl.Locale`) the first one `Intl` has, as `Intl` itself picks, else
  // the first. None for an empty list.
  const asked =
    requested === undefined || typeof requested === "string"
      ? requested
      : (supportedTag(requested, Intl.DurationFormat) ??
        (<(string | Intl.Locale)[]>[]).concat(requested).map(String)[0]);
  // NOTE: A locale asked for has its own pack's words when the factory has one by that name. The
  // name is read as `locale(name)` reads it: a factory merges its packs into a locale when its name
  // is first read, one not read yet would have no pack's words.
  const name = asked === undefined ? own : (factory.$.localeName!(asked) ?? asked);
  const tag = factory.$.intlOf!(name);
  // NOTE: A name that isn't registered (`Yuga.create` with any name) has no pack's builder.
  const build = (<{ duration?: yugaType.DurationFormatter } | undefined>factory.locales[name])
    ?.duration;
  const ms = this.valueOf();

  // NOTE: `NaN` (the same as `humanize`) and infinite milliseconds have no parts.
  if (ms - ms === 0) {
    // NOTE: Without `Intl.DurationFormat`, the largest units of `format`.
    if (!Intl.DurationFormat) return this.format();

    // NOTE: Options `Intl` rejects are the default ones, a locale it rejects is the duration's.
    const formatter =
      formatterOf(tag, options) ??
      formatterOf(tag) ??
      formatterOf(factory.$.intlOf!(own), options)!;

    // NOTE: A pack's (`build`, CLDR's words, see `build.ts`), otherwise what the engine
    // wrote, but as CLDR writes it where Apple's data (Safari on macOS) differs (see `cldrText`).
    // NOTE: A numbering system the caller asked for (`-u-nu-` or the option) isn't a pack's default.
    const native = !!options?.numberingSystem || /-nu-/i.test(name);
    const text = (total: Temporal.Duration): string =>
      build
        ? decimalsOf(name, build(formatter, total, native), tag)
        : cldrText(formatter.format(total), tag);

    try {
      return text(this.toTemporal()!);
    } catch {
      // NOTE: Parts Temporal can't hold (`null`), balanced from the milliseconds (`{ days: 1.5 }`
      // is a day and 12 hours). A duration too long for Temporal throws again.
      try {
        return text((<yugaType.Duration>factory.duration(ms)).toTemporal()!);
      } catch {}
    }
  }

  return factory.locales[name]?.invalidDate ?? "Invalid Date";
}

type Settings = yugaType.DurationFormatSettings<number, string, "duration">;

// NOTE: By unit (`y M w d h m s S`, the order of a template's groups): the length in milliseconds
// (fixed, the same as `duration`), the long and the short English name (`usePlural` swaps the
// ones written in a template, `_` and `__` are `Intl`'s).
const units = <const>[
  [31536e6, "year", "yr"],
  [2628e6, "month", "mo"],
  [6048e5, "week", "wk"],
  [864e5, "day", "dy"],
  [36e5, "hour", "hr"],
  [6e4, "minute", "min"],
  [1e3, "second", "sec"],
  [1, "millisecond", "msec"],
];
const names = units.map(([, long, short]) => RegExp(`(${long}|${short})s?`));
// NOTE: The same order as `units`, then text: a run of characters that can't start a token or a
// literal (its `*`s before no token, not ending in one), a run of `*`s before no token, or any one
// character. `*` stops trimming at the token. `[^]`, not `.`, keeps the line terminators. Sticky,
// `parse` reads the literals.
// NOTE: perf, a run is one match: a match, and a token, per character took about 180 ms for a
// template of a million characters under coverage (under 1 ms now).
const pattern =
  /(\*?[Yy]+)|(\*?M+)|(\*?[Ww]+)|(\*?[Dd]+)|(\*?[Hh]+)|(\*?m+)|(\*?s+)|(\*?S+)|([^[YyMWwDdHhmsS]*[^[*YyMWwDdHhmsS]|\*+(?![YyMWwDdHhmsS])|[^])/y;
// NOTE: Text with the `[`s that can't start a literal, the ones too far from a `]`.
// NOTE: A run is one class repeated: JavaScriptCore gives up (`null`) on a group repeated a million
// times.
const unclosed = /[^YyMWwDdHhmsS]+/y;
const timeTemplates: Record<string, string> = { HMS: "h:mm:ss", HM: "h:mm", MS: "m:ss" };
// NOTE: What trim keeps for `"all"`, not the "all" of `"small"`.
const all = /^all|[^sm]all/;

// NOTE: A unit's token (`u` is -1 for text) with the text on its right (or left) and its length.
interface Token {
  u: number;
  n: number;
  s: boolean;
  x: string;
}

// NOTE: A unit of the output (the names are short, the minifier keeps them): its unit and token
// length, whether it is the first and the last one, the amount (`r`), its whole and decimal parts,
// the value (`v`) as a number, as text (`t`) and in English
// (`e`, no separators) and the options of the number.
interface Item {
  u: number;
  n: number;
  f: boolean;
  l: boolean;
  r: number;
  w: number;
  d: number;
  o: Intl.NumberFormatOptions;
  v: number;
  t: string;
  e: string;
}

const roundingModes = new Set([
  "ceil",
  "floor",
  "expand",
  "trunc",
  "halfCeil",
  "halfFloor",
  "halfExpand",
  "halfTrunc",
  "halfEven",
]);
const opposite: Record<string, string> = {
  ceil: "floor",
  floor: "ceil",
  halfCeil: "halfFloor",
  halfFloor: "halfCeil",
};
// NOTE: perf, templates are parsed once and cached (the same as the core's, a full cache is
// dropped), so are the number formatters.
const parsed = new Map<string, Token[]>();
const numbers = new Map<string, Intl.NumberFormat>();

/**
 * A token of text.
 */
const textOf = (x: string): Token => ({ u: -1, n: 0, s: false, x });

const parse = (template: string, left?: boolean): Token[] => {
  const key = (left ? "<" : ">") + template;
  let tokens = parsed.get(key);

  if (!tokens) {
    const raw: Token[] = [];
    let current = textOf("");

    tokens = [];

    // NOTE: The first `]` at least two characters after the last `[` (the length when there is
    // none), found again only past it: each `[` used to scan up to 256 characters for it.
    let close = 0;

    for (let index = 0; index < template.length;) {
      // NOTE: A literal is moment-duration-format's (the shortest, `]` can be its first character)
      // up to 256 characters, the core's bound: unbounded, an unclosed `[` scanned to the end
      // (quadratic).
      if (template[index] === "[") {
        if (close < index + 2) {
          close = template.indexOf("]", index + 2);
          if (close < 0) close = template.length;
        }

        if (close < template.length && close - index <= 257) {
          raw.push(textOf(template.slice(index + 1, close)));
          index = close + 1;
          continue;
        }

        // NOTE: perf, the text up to the first `[` that can be a literal is one token (a token per
        // `[` took 500 ms for a million of them under coverage).
        unclosed.lastIndex = index;

        // NOTE: A run the engine gives up on (`null`) is the rest of the text, the same as
        // `pattern`'s.
        let end = unclosed.exec(template) ? unclosed.lastIndex : template.length;

        // NOTE: A `*` before a token is the token's.
        if (end < template.length && template[end - 1] === "*") end--;

        end = Math.min(end, close < template.length ? close - 257 : template.length);

        raw.push(textOf(template.slice(index, end)));
        index = end;
        continue;
      }

      pattern.lastIndex = index;

      const match = pattern.exec(template);

      // NOTE: An engine that gives up (`null`, JavaScriptCore on a group repeated a million times)
      // leaves the rest as text rather than throwing, or starting over at 0 (a hang).
      if (!match) {
        raw.push(textOf(template.slice(index)));
        break;
      }

      const group = match.findIndex((value, at) => at && value);
      const text = match[group]!;
      const typed = group < 9;
      const star = typed && text.startsWith("*");

      raw.push(typed ? { u: group - 1, n: text.length - +star, s: star, x: "" } : textOf(text));
      index = pattern.lastIndex;
    }

    // NOTE: Text belongs to the unit before it (after it with `useLeftUnits`), the first (last)
    // text is a token of its own.
    for (const token of left ? raw.toReversed() : raw) {
      if (token.u < 0) {
        current.x = left ? token.x + current.x : current.x + token.x;
        continue;
      }

      if (current.u >= 0 || current.x) tokens.push(current);

      current = token;
    }

    if (current.u >= 0 || current.x) tokens.push(current);
    if (left) tokens.reverse();
    if (parsed.size > 255) parsed.clear();

    parsed.set(key, tokens);
  }

  return tokens;
};

/**
 * The strings of a setting that is one or a list of them, the rest is left out.
 */
const strings = (value: string | readonly string[] | null | undefined): string[] =>
  [value].flat().filter((item): item is string => typeof item === "string");

const numberFormat = (locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat => {
  const key = locale + JSON.stringify(options);
  let formatter = numbers.get(key);

  if (!formatter) {
    if (numbers.size > 255) numbers.clear();

    // NOTE: A locale `Intl` has no data for (`"custom"`) is English rather than the host's, the same
    // as `toLocaleString` (`yuga.$.intlName`).
    formatter = new Intl.NumberFormat(intlName(locale, Intl.NumberFormat), options);

    numbers.set(key, formatter);
  }

  return formatter;
};

/**
 * The template without one: the largest units the duration has (moment-duration-format's), it trims
 * both sides when the duration has several.
 */
function defaultTemplate(this: Settings): string {
  const one = <yugaType.Duration<"duration">>(
    factoryOf(<yugaType.Duration<"duration">>this.duration!).duration(
      Math.abs(this.duration!.valueOf())
    )
  );
  // NOTE: The balanced parts, the smallest and the largest one that isn't zero (no weeks).
  const parts = [
    one.years,
    one.months,
    0,
    one.days,
    one.hours,
    one.minutes,
    one.seconds,
    // NOTE: With the fraction of a millisecond, which `milliseconds` doesn't have.
    one.valueOf() % 1e3,
  ];
  const first = parts.findIndex(Boolean);
  const same = first === parts.findLastIndex(Boolean);

  if (first === 7) return "S __";
  if (first > 4) return "*_MS_";
  if (first === 4) return "_HMS_";
  if (same && first === 3) return "d __";
  if (same && first === 1) return "M __";
  if (same && first === 0) return "y __";

  this.trim ??= "both";

  return first === 3
    ? "w __, d __, h __"
    : first < 0
      ? "y __, d __, h __, m __, s __"
      : "y __, M __, d __";
}

/**
 * `Duration#format` (see `yuga.Duration`), moment-duration-format's.
 */
function format(
  this: yugaType.Duration<"duration" | "locales">,
  template?: string | Settings | ((this: Settings) => string),
  precision?: number | Settings,
  settings?: Settings
): string {
  const factory = factoryOf(this);
  // NOTE: The rest of the settings are nothing by default.
  const o: Settings = {
    template: defaultTemplate,
    usePlural: true,
    useGrouping: true,
    duration: this,
  };

  // NOTE: The arguments by type, in any order.
  for (const argument of [template, precision, settings]) {
    if (typeof argument === "number") o.precision = argument;
    else if (typeof argument === "object") {
      // NOTE: A setting that is `undefined` is not set (it doesn't replace the default).
      for (const [key, value] of Object.entries(argument ?? {})) {
        if (value !== undefined)
          (<Settings & Record<string, Settings[keyof Settings]>>o)[key] = value;
      }
    } else if (typeof argument === "string" || typeof argument === "function") {
      o.template = argument;
    }
  }

  // NOTE: The same text as the plain `format` and `toISOString`, no locale's: an invalid duration
  // has no size to format.
  if (!Number.isFinite(this.valueOf())) return this.toISOString();

  const locale = o.userLocale || (<yugaType.Duration & { readonly $locale: string }>this).$locale;
  const tag = factory.$.intlOf!(locale);
  const ms = this.valueOf();
  const negative = ms < 0;
  const left = o.useLeftUnits;
  // NOTE: The numbers as numbers (`NaN` is none, the same as a missing one).
  const largest = factory.$.number(o.largest);
  const maxValue = factory.$.number(o.maxValue);
  const minValue = factory.$.number(o.minValue);
  const wanted = factory.$.number(o.precision);
  // NOTE: An integer from 0 to 9, anything else is the default (0).
  const places = wanted >= 0 && wanted <= 9 && Number.isInteger(wanted) ? wanted : 0;
  // NOTE: The rounding of the size, Temporal's by sign (a negative duration's floor is the size's
  // ceil), the default (trunc) for an unknown one.
  const asked: string = o.roundingMode ?? "";
  const named = roundingModes.has(asked) ? asked : "trunc";
  const rounding = negative ? (opposite[named] ?? named) : named;
  // NOTE: Before trim, a template function may set it. A template that isn't a string is the
  // default one.
  let text: Settings["template"] | undefined = o.template;

  if (typeof text === "function") {
    text = text.call(o);
  }
  if (typeof text !== "string") text = defaultTemplate.call(o);

  const tokens = parse(
    text.replace(/_(HMS|HM|MS)_/g, (_, name: string) => <string>timeTemplates[name]),
    left
  );
  const stop: boolean[] = [];
  let trim: boolean | string | readonly string[] | null | undefined = o.trim;

  for (const token of tokens) if (token.s) stop[token.u] = true;
  if (o.stopTrim) {
    for (const token of parse(strings(o.stopTrim).join(""))) if (token.u >= 0) stop[token.u] = true;
  }

  const present = [...new Set(tokens.map((token) => token.u))].filter((u) => u >= 0).toSorted();

  if (!present.length) return tokens.map((token) => token.x).join("");

  if (Array.isArray(trim)) trim = strings(trim).join(" ");
  if (trim == null && (largest || maxValue)) trim = "all";
  if (trim == null || trim === true) trim = "large";

  // NOTE: A trim that isn't a string (`false`, a number) is none.
  const mode = typeof trim === "string" ? trim : "";
  const has = (word: RegExp): boolean => word.test(mode) || all.test(mode);
  // NOTE: Whether trim sees a unit as more than zero: what it prints (50 minutes in `"h"` is 1),
  // or its whole, for the limit of `minValue` and `maxValue`.
  const some = (item: Item): number => (!bubbled && (isMax || isMin) ? item.w : +item.e || 0);
  let forceLength = o.forceLength;
  let isMax = false;
  let isMin = false;
  let found = false;
  let bubbled = false;
  let rest = Math.abs(ms);

  const items = present.map((u, index): Item => {
    const length = units[u]![0];
    const raw = rest / length;
    const whole = Math.floor(raw);
    const last = index === present.length - 1;
    const item: Item = {
      u,
      n: tokens.find((token) => token.u === u)!.n,
      f: !index,
      l: last,
      r: raw,
      w: whole,
      d: last ? raw - whole : 0,
      o: {},
      v: 0,
      t: "",
      e: "",
    };

    if (!index && maxValue && raw > maxValue) isMax = true;
    if (last && minValue && Math.abs(ms / length) < minValue) isMin = true;
    if (!index && forceLength == null && item.n > 1) forceLength = true;

    rest -= whole * length;

    return item;
  });
  const value = (item: Item): void => {
    let minimum = 1;

    if (isMax && !bubbled) {
      item.w = item.f ? maxValue : 0;
      item.d = 0;
    }

    if (isMin && !bubbled) {
      item.w = item.l ? minValue : 0;
      item.d = 0;
    }

    item.v = item.l ? item.w + item.d : item.w;

    if (item.n > 1 && (forceLength || found)) {
      // NOTE: `Intl` pads to 21 digits at most.
      minimum = Math.min(item.n, 21);
    }

    // NOTE: The text in English without separators: its number is for the carry and the plural.
    const options: Intl.NumberFormatOptions = { minimumIntegerDigits: minimum };

    // NOTE: `Intl` rounds the last unit, exactly (a float would floor 4.35 `* 100` to 434).
    if (item.l) {
      options.minimumFractionDigits = options.maximumFractionDigits = places;
      options.roundingMode = <Intl.NumberFormatOptions["roundingMode"]>rounding;
    }

    item.o = options;
    item.e = numberFormat("en", { ...options, useGrouping: false }).format(item.v);
    // NOTE: The rounded value, for the text and the carry.
    if (item.l) item.v = +item.e;

    // NOTE: Not grouped when padded (`"0,015"` of 15 seconds in `ssss`, moment-duration-format's).
    item.t = decimalsOf(
      locale,
      numberFormat(tag, {
        ...options,
        useGrouping: o.useGrouping && String(Math.trunc(item.v)).length >= minimum,
      }).format(item.v),
      tag
    );

    if (!found && (+item.e > 0 || mode === "" || stop[item.u])) found = true;
  };

  for (const item of items) value(item);

  // NOTE: A rounded value that is a whole larger unit (59.6 seconds are `60`, a minute) is carried
  // into it, when the template has it.
  if (items.length > 1) {
    const byUnit: Item[] = [];

    for (const item of items) byUnit[item.u] = item;

    for (const small of [7, 6, 5, 4, 3, 1]) {
      const from = byUnit[small];

      if (!from) continue;

      for (let u = small - 1; u >= 0; u--) {
        const to = byUnit[u];

        if (to && parseInt(from.e, 10) === Math.ceil(units[u]![0] / units[small]![0])) {
          from.r = from.w = from.d = 0;
          to.r = Math.trunc(to.r) + 1;
          to.w++;
          to.d = 0;
          to.e = String(to.w);
          bubbled = true;
        }
      }
    }
  }

  if (bubbled) {
    found = false;

    for (const item of items) value(item);
  }

  let kept = items;

  if (largest || has(/large|both/)) {
    const index = kept.findIndex((item) => item.l || some(item) || stop[item.u]);

    kept = kept.slice(index);
  }

  if (largest && kept.length) kept = kept.slice(0, largest);

  if (has(/small|both/) && kept.length > 1) {
    kept = kept.slice(0, kept.findLastIndex((item) => some(item) || stop[item.u] || item.f) + 1);
  }

  if (has(/mid/)) {
    kept = kept.filter((item, index) => !index || index === kept.length - 1 || some(item));
  }

  // NOTE: A valid duration under `minValue` has its value (`some`), so only a zero or an invalid
  // one (no size, no minimum) is dropped.
  if (has(/final/) && kept.length === 1 && !some(kept[0]!)) {
    kept = [];
  }

  const shown: Item[] = [];

  for (const item of kept) shown[item.u] = item;

  let sign = negative;
  const output = tokens.map((token) => {
    if (token.u < 0) return token.x;

    const item = shown[token.u];

    if (!item) return "";

    let unit = token.x;
    let result = "";

    // NOTE: `__` and `_` are the unit's long and short names, `Intl` picks the plural.
    if (unit.includes("_")) {
      const label = (display: "long" | "short"): string =>
        numberFormat(tag, {
          ...item.o,
          style: "unit",
          unit: units[item.u]![1],
          unitDisplay: display,
        })
          .formatToParts(item.v)
          .find((part) => part.type === "unit")!.value;

      unit = unit.replace(/__?/g, (match) => label(match === "__" ? "long" : "short"));
    } else if (o.usePlural) {
      // NOTE: A name written in the template, in English (a name of another unit is left).
      const plural = parseInt(item.e, 10) !== 1 || item.e.includes(".");

      unit = unit.replace(names[item.u]!, (_, name: string) => name + (plural ? "s" : ""));
    }

    if (left) result += unit;

    if (isMax || isMin) {
      result += (negative ? isMax : isMin) ? "< " : "> ";
      isMax = isMin = false;
    }

    if (sign && (+item.e > 0 || mode === "" || stop[item.u])) {
      result += "-";
      sign = false;
    }

    // NOTE: Two digits of milliseconds are the first two of three (`9` is `00`, `999` is `99`).
    result +=
      token.u === 7 && item.n === 2
        ? String(Math.round(item.v)).padStart(3, "0").slice(0, 2)
        : item.t;

    return left ? result : result + unit;
  });

  // NOTE: The trailing separators are the ones after the last other character, `/[, :.]+$/`
  // scanned to the end from each separator (quadratic). Only separators are the leading ones.
  return output.join("").replace(/^[, :.]+|([^, :.])[, :.]+$/g, "$1");
}

type Id = "durationFormat" | "duration" | "locales";

/**
 * Formats durations, `duration.toLocaleString(locales, options)` with `Intl.DurationFormat` and
 * `duration.format(template)` with moment-duration-format's templates. Installs the `duration`
 * addon.
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { durationFormat } from "yugajs/addons/duration-format";
 * const yuga = base.with(durationFormat);
 * ```
 *
 * The packs of CLDR's words (`yugajs/locale/duration/de`) make every engine print the same text.
 * They are opt-in, durations work without them: `import de from "yugajs/locale/de-AT";
 * yuga.locale(de)` gives the factory the packs of the language (and region) with the packs of other
 * addons, or import one and pass it to `yuga.define({ locales: { de: pack } })`.
 */
export const durationFormat: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "durationFormat",
  requires: [duration, locales],
  install({ yuga: factory }) {
    const { duration: create } = factory;

    // NOTE: The factory keeps the duration packs it is given (`yuga.locale(tag, packs)`).
    takePacks(factory, "duration");
    // NOTE: The prototype of the factory's own duration class (`duration` makes one per factory), the
    // addon doesn't export its class. Nothing is shared with another factory.
    const prototype: yugaType.Duration<"durationFormat"> = Object.getPrototypeOf(create());

    // NOTE: Defined, not assigned: under SES's `lockdown()` the inherited
    // `Object.prototype.toLocaleString` is read-only, and an assignment over it throws.
    Object.defineProperty(prototype, "toLocaleString", {
      configurable: true,
      enumerable: true,
      writable: true,
      value: toLocaleString,
    });
    prototype.format = <typeof prototype.format>format;
  },
});
