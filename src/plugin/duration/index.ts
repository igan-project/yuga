import type { yuga as yugaType } from "yugajs";
import type { RelativeTimeNumeric } from "yugajs/extension/relative-time";
import { relativeWords, unitWords } from "yugajs/extension/relative-time";

declare module "yugajs" {
  export namespace yuga {
    /**
     * Every spelling of the units a duration has: `Unit` without the quarter and the date (the day
     * of the month), in any of its forms (`"h"`, `"hour"`, `"hours"`, `"Hours"`, `"HOURS"`).
     *
     * NOTE: A duration has no length for a quarter or a date, `yuga.duration(1, "quarter")` and
     * `yuga.duration({ quarters: 1 })` are `NaN` milliseconds (the same as Day.js), so the types
     * leave them out. Days are `d`, `day` or `days`.
     */
    export type DurationUnit =
      | DurationUnit.Short
      | DurationUnit.Long
      | DurationUnit.Plural
      | Capitalize<DurationUnit.Long | DurationUnit.Plural>
      | Uppercase<DurationUnit.Long | DurationUnit.Plural>;

    export namespace DurationUnit {
      export type Short = Exclude<yugaType.Unit.Short, "q" | "D">;

      export type Long = yugaType.Unit.Map[Short];

      export type Plural = `${Long}s`;
    }

    /**
     * The options of a duration's `humanize`.
     */
    export interface HumanizeOptions {
      /**
       * Add the "in" / "ago" (`"in 2 hours"`, `"2 hours ago"` when negative).
       */
      withSuffix?: boolean;
      /**
       * Words or counts (`"a minute"`, `"1 minute"` or `"minutes"`), the one `relativeTime` was
       * installed with when omitted (see `RelativeTimeNumeric`).
       */
      numeric?: RelativeTimeNumeric;
      /**
       * `false` skips the thresholds of `relativeTime`: the largest whole unit of the duration,
       * `"45 minutes"` rather than `"an hour"` (`{ hours: 1, minutes: 30 }` is `"an hour"`). Under
       * a second is `"a few seconds"` (`Intl` locales count it, `"0 seconds"`). `true` by default.
       */
      round?: boolean;
    }

    /**
     * The parts of a duration by unit (`{ hours: 1, minutes: 30 }`), any spelling of a unit
     * (`hours`, `hour`, `h`) the same as Day.js.
     *
     * NOTE: Without the quarter and the date spellings (`quarters`, `q`, `date`, `D`), a duration
     * with one is `NaN` milliseconds at runtime, the same as Day.js (see `DurationUnit`).
     */
    export type DurationObject = {
      [K in DurationUnit]?: number;
    };

    /**
     * What `yuga.duration` and `duration.add` take: a number (of milliseconds, or of a unit), an
     * object, an ISO 8601 string (`"P1DT2H"`), a `Temporal.Duration` or another duration.
     */
    export type DurationInput = number | string | DurationObject | Temporal.Duration | Duration;

    export interface Factory {
      /**
       * A duration of a number of a unit (milliseconds by default), an object, an ISO 8601 string,
       * a `Temporal.Duration` or another duration, Day.js's `duration` plugin.
       *
       * A number is balanced into parts (`duration(90, "minutes")` is 1 hour 30 minutes), an object
       * or string keeps its parts as given (`duration({ minutes: 90 }).minutes()` is 90).
       *
       * NOTE: Passing a duration is a yugajs addition (Day.js gives `NaN`).
       *
       * @example
       *   yuga.duration({ hours: 1, minutes: 30 }).asMinutes(); // 90
       */
      duration(value?: DurationInput, unit?: DurationUnit): Duration;

      /**
       * Whether a value is a duration.
       */
      isDuration(value: unknown): value is Duration;
    }

    export interface Yuga {
      /**
       * Adds a duration: years and months, then weeks and days, then the time, the same as adding
       * each part.
       *
       * NOTE: Day.js drops a duration's weeks, yugajs adds them.
       */
      // NOTE: `number | Duration` rather than a second overload, the class's own `add` takes a number
      // (parameters of methods are bivariant) and would stop being assignable to this interface.
      add(duration: number | Duration): yugaType.Yuga;
      /**
       * Subtracts a duration, `add` with every part negated.
       */
      subtract(duration: number | Duration): yugaType.Yuga;
    }

    /**
     * An amount of time, immutable. Lengths are fixed (a week is 7 days, a year 365 days and a
     * month 365 / 12 days), the same as Day.js.
     */
    export interface Duration {
      /**
       * A part of the duration: `milliseconds` is the total modulo 1000, `weeks` the total divided
       * by 7 days (truncated), others are the part (balanced for a number, as given for an
       * object).
       */
      get(unit: DurationUnit): number;
      milliseconds(): number;
      seconds(): number;
      minutes(): number;
      hours(): number;
      days(): number;
      weeks(): number;
      months(): number;
      years(): number;

      /**
       * The whole duration in a unit (`duration(90, "minutes").as("hours")` is 1.5).
       */
      as(unit: DurationUnit): number;
      asMilliseconds(): number;
      asSeconds(): number;
      asMinutes(): number;
      asHours(): number;
      asDays(): number;
      asWeeks(): number;
      asMonths(): number;
      asYears(): number;
      /**
       * The milliseconds, so durations compare and subtract.
       */
      valueOf(): number;

      /**
       * A new duration with a value added (a number of the unit, an object, a string or a
       * duration), balanced like a number.
       */
      add(value: DurationInput, unit?: DurationUnit): Duration;
      subtract(value: DurationInput, unit?: DurationUnit): Duration;

      /**
       * The duration with tokens `Y YY YYYY M MM D DD H HH m mm s ss SSS` and `[escaped text]`,
       * `"YYYY-MM-DDTHH:mm:ss"` by default.
       *
       * NOTE: A part the duration doesn't have is `0` (Day.js prints "undefined").
       */
      format(template?: string): string;
      /**
       * ISO 8601 (`"P1DT2H"`), weeks become days, `"P0D"` when empty.
       */
      toISOString(): string;
      toJSON(): string;
      /**
       * The duration in words (`"2 hours"`, `"in 2 hours"`), Day.js's `humanize` with the
       * thresholds of `relativeTime`.
       *
       * NOTE: Months and years use the fixed lengths, Day.js measures them from today.
       *
       * @param withSuffix - Add the "in" / "ago" (`"in 2 hours"`, `"2 hours ago"` when negative),
       *   or the options (`{ withSuffix, numeric, round }`).
       */
      humanize(withSuffix?: boolean | HumanizeOptions): string;
      /**
       * The locale name of the duration (`humanize` uses it), the global locale when it was
       * created.
       */
      locale(): string;
      locale(preset: string | yugaType.Locale): Duration;
      clone(): Duration;
      /**
       * A `Temporal.Duration` with the same parts. A number's balanced parts are all of the same
       * sign.
       *
       * NOTE: Temporal needs whole years, months, weeks and days (a `RangeError` otherwise, as it
       * is for parts of different signs, an invalid duration is empty); fractions of hours, minutes
       * and seconds go to the smaller parts.
       */
      toTemporal(): Temporal.Duration;
      /**
       * The whole duration in words, every part, in the duration's locale with
       * `Intl.DurationFormat` (`"1 hr, 30 min"`, `"2 heures et 30 minutes"`, `"1:30:00"`).
       * `humanize` is one rounded unit instead.
       *
       * The parts are `toTemporal`'s: a number's are balanced, an object's are as given (its weeks
       * stay weeks), a negative duration has one sign. Parts `Intl` can't take (a fraction of
       * years, months, weeks or days, or parts of different signs) are balanced from the
       * milliseconds instead, the fixed lengths of `as`. An invalid duration, and one too long for
       * `Intl`, is the locale's `invalidDate`.
       *
       * NOTE: Throws a `TypeError` where `Intl.DurationFormat` is missing (Node 23+, Chrome 129+,
       * Safari 16.4+, Firefox 136+), and what `Intl` throws for invalid options. A zero duration is
       * `""` in every style but `digital`, the same as `Intl` (`{ secondsDisplay: "always" }` is
       * `"0 sec"`). The microseconds and nanoseconds of a `Temporal.Duration` are kept as a
       * fraction of its milliseconds, `{ microseconds: 1500 }` is `"1 ms, 500 μs"`.
       *
       * @example
       *   yuga.duration({ hours: 1, minutes: 30 }).toLocaleString({ style: "long" }); // "1 hour, 30 minutes"
       *   yuga.duration(5400000).toLocaleString({ style: "digital" }); // "1:30:00"
       *
       * @param options - `Intl.DurationFormat`'s, `style` is `"short"` by default.
       */
      toLocaleString(options?: Intl.DurationFormatOptions): string;
    }
  }
}

const day = 864e5;
// NOTE: The short unit, the plural (the getters), the long one (`relativeWords`) and the length.
const units = <const>[
  ["y", "years", "year", day * 365],
  ["M", "months", "month", (day * 365) / 12],
  ["w", "weeks", "week", day * 7],
  ["d", "days", "day", day],
  ["h", "hours", "hour", 36e5],
  ["m", "minutes", "minute", 6e4],
  ["s", "seconds", "second", 1e3],
  ["ms", "milliseconds", "millisecond", 1],
];
const lengths: Record<string, number> = {};
const longLengths: Record<string, number> = {};
// NOTE: The width of each format token, `YYYY` and `SSS` are the longer ones.
const tokens: Record<string, [string, number]> = { YYYY: ["y", 4], SSS: ["ms", 3] };

for (const [key, , name, length] of units) {
  lengths[key] = length;
  longLengths[name] = length;
}

for (const [key, letter] of <const>[
  ["y", "Y"],
  ["M", "M"],
  ["d", "D"],
  ["h", "H"],
  ["m", "m"],
  ["s", "s"],
]) {
  tokens[letter] = [key, 0];
  tokens[letter + letter] = [key, 2];
}

// NOTE: The same as Day.js's pattern, `P1Y2M3W4DT5H6M7S` with decimals and signs.
const isoPattern =
  /^(-|\+)?P(?:([-+]?[0-9,.]*)Y)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)W)?(?:([-+]?[0-9,.]*)D)?(?:T(?:([-+]?[0-9,.]*)H)?(?:([-+]?[0-9,.]*)M)?(?:([-+]?[0-9,.]*)S)?)?$/;
const formatPattern = /\[([^\]]{1,256})]|YYYY|YY|Y|M{1,2}|D{1,2}|H{1,2}|m{1,2}|s{1,2}|SSS/g;
/**
 * Rounds toward zero, `0` for `-0.5` (not `-0`).
 */
const truncate = (value: number): number => Math.trunc(value) + 0;

/**
 * A part of an ISO 8601 string (`"5H"`), nothing for zero.
 */
const isoPart = (value: number, suffix: string): string =>
  value ? `${value < 0 ? -value : value}${suffix}` : "";

// NOTE: Parts by short unit (`y M w d h m s ms`).
type Parts = Partial<Record<string, number>>;

let factory: yugaType.Factory;

// NOTE: The length of any spelling of a unit, normalized the same as the methods' (`"Days"`).
const lengthOf = (unit: string): number => lengths[<string>factory.$.unit(unit)]!;

// NOTE: perf, building `Intl` formatters is slow, they're built on first use and cached by locale
// and options. When the cache is full every formatter is dropped (the same as the core's templates).
const formatters = new Map<string, Intl.DurationFormat>();

// NOTE: The options of `Intl.DurationFormat`, the key of a formatter is their values read one by
// one (`JSON.stringify` drops getters, inherited options and `NaN`, and depends on the order).
const optionNames = ["localeMatcher", "numberingSystem", "style", "fractionalDigits"];

for (const unit of [...units.map(([, plural]) => plural), "microseconds", "nanoseconds"]) {
  optionNames.push(unit, `${unit}Display`);
}

/**
 * The cached `Intl.DurationFormat` of a locale and options. A locale `Intl` has no data for (a
 * custom one, `"x_y"` or `"custom"`) is English rather than the host's.
 */
const formatterOf = (name: string, options?: Intl.DurationFormatOptions): Intl.DurationFormat => {
  let key = name;

  // NOTE: A value has its `=`, a missing option isn't the string "undefined".
  if (options) {
    for (const option of optionNames) {
      const value = (<Record<string, unknown>>options)[option];

      key += `\0${value === undefined ? "" : `=${<string>value}`}`;
    }
  }

  let formatter = formatters.get(key);

  if (!formatter) {
    // NOTE: Not a fallback, the error says what's missing (rather than "not a constructor").
    if (!Intl.DurationFormat) throw new TypeError("Intl.DurationFormat is not supported");
    if (formatters.size > 255) formatters.clear();

    let locale = "en";

    try {
      if (Intl.DurationFormat.supportedLocalesOf(name).length) locale = name;
    } catch {
      // NOTE: A malformed tag (`"x_y"`) throws a `RangeError`.
    }

    formatters.set(key, (formatter = new Intl.DurationFormat(locale, options)));
  }

  return formatter;
};

// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
interface Duration extends yugaType.Duration {}
// oxlint-disable-next-line typescript/no-unsafe-declaration-merging
class Duration {
  // NOTE: perf, set once by `balance` or `assign` (no initial empty object).
  declare $ms: number;
  declare $d: Parts;
  $locale: string;

  constructor(input: unknown, unit: string | undefined, locale: string) {
    this.$locale = locale;

    // NOTE: A number of a unit is a number of milliseconds.
    if (unit) input = <number>input * lengthOf(unit);
    // NOTE: A duration is rebalanced from its milliseconds, the same as Day.js's `clone`.
    else if (input instanceof Duration) input = input.$ms;

    // NOTE: perf, the other inputs are parsed outside, a small constructor is inlined (and its
    // object optimized away when unused).
    if (input === undefined || typeof input === "number")
      this.balance(input === undefined ? 0 : <number>input);
    else this.assign(partsOf(input));
  }

  /**
   * Sets the parts as given, the total is each part's length (`NaN` for an unknown unit). No parts
   * is an invalid duration: `NaN` milliseconds.
   */
  private assign(parts: Parts | undefined): void {
    let total = parts ? 0 : NaN;

    for (const key in parts) total += (parts[key] || 0) * <number>lengths[key];

    // NOTE: perf, `$ms` before `$d` the same as `balance`, one shape for every duration.
    this.$ms = total;
    this.$d = parts ?? {};
  }

  /**
   * Splits milliseconds into years, months, days, hours, minutes, seconds and milliseconds, each
   * rounded toward zero.
   *
   * NOTE: perf, unrolled with one object shape.
   */
  private balance(ms: number): void {
    this.$ms = ms;

    const y = truncate(ms / <number>lengths["y"]);
    ms %= <number>lengths["y"];
    const M = truncate(ms / <number>lengths["M"]);
    ms %= <number>lengths["M"];
    const d = truncate(ms / day);
    ms %= day;
    const h = truncate(ms / 36e5);
    ms %= 36e5;
    const m = truncate(ms / 6e4);
    ms %= 6e4;
    const s = truncate(ms / 1e3);

    this.$d = { y, M, d, h, m, s, ms: ms % 1e3 };
  }

  get(unit: yugaType.DurationUnit): number {
    return part(this, <string>factory.$.unit(unit));
  }

  as(unit: yugaType.DurationUnit): number {
    return this.$ms / lengthOf(unit);
  }

  valueOf(): number {
    return this.$ms;
  }

  add(input: yugaType.DurationInput, unit?: yugaType.DurationUnit, isSubtract?: boolean): Duration {
    const another = unit
      ? <number>input * lengthOf(unit)
      : new Duration(input, undefined, this.$locale).$ms;

    return new Duration(this.$ms + another * (isSubtract ? -1 : 1), undefined, this.$locale);
  }

  subtract(input: yugaType.DurationInput, unit?: yugaType.DurationUnit): Duration {
    return this.add(input, unit, true);
  }

  format(template?: string): string {
    return (template || "YYYY-MM-DDTHH:mm:ss").replace(formatPattern, (match, escaped) => {
      if (escaped) return <string>escaped;

      const [key, width] = tokens[match]!;

      return String(this.$d[key] ?? 0).padStart(width, "0");
    });
  }

  toISOString(): string {
    const { y = 0, M = 0, w = 0, h = 0, m = 0, ms = 0 } = this.$d;
    // NOTE: Day.js's rules: weeks are days, zero parts are left out, milliseconds are decimals of
    // the seconds, and a negative part makes the whole string negative.
    const d = (+this.$d["d"]! || 0) + w * 7;
    let s = this.$d["s"] || 0;

    if (ms) s = Math.round((s + ms / 1e3) * 1e3) / 1e3;

    const time = isoPart(h, "H") + isoPart(m, "M") + isoPart(s, "S");
    const result = `${y < 0 || M < 0 || d < 0 || h < 0 || m < 0 || s < 0 ? "-" : ""}P${isoPart(y, "Y")}${isoPart(M, "M")}${isoPart(d, "D")}${time && "T"}${time}`;

    return result === "P" || result === "-P" ? "P0D" : result;
  }

  toJSON(): string {
    return this.toISOString();
  }

  humanize(withSuffix?: boolean | yugaType.HumanizeOptions): string {
    const ms = this.$ms;
    const options = typeof withSuffix === "object" && withSuffix ? withSuffix : undefined;
    const suffix = options ? options.withSuffix : withSuffix;
    const numeric = options?.numeric;

    // NOTE: An invalid duration is the locale's invalid text, the same as with the thresholds.
    if (options?.round === false && ms === ms) {
      const size = Math.abs(ms);

      // NOTE: The largest whole unit, the same as the balanced parts (weeks are days).
      for (const [key, , , length] of units) {
        if (key === "w" || key === "ms" || size < length) continue;

        const count = Math.trunc(size / length);

        return unitWords(
          count === 1 ? key : key + key,
          count,
          ms > 0,
          this.$locale,
          !suffix,
          numeric
        );
      }

      return unitWords("s", 0, ms > 0, this.$locale, !suffix, numeric);
    }

    // NOTE: perf, the duration is the difference, fixed lengths need no instances. The thresholds
    // are `relativeTime`'s.
    return relativeWords(
      (unit) => ms / <number>longLengths[unit],
      this.$locale,
      !suffix,
      numeric ? { numeric } : undefined
    );
  }

  locale(): string;
  locale(preset: string | yugaType.Locale): Duration;
  locale(preset?: string | yugaType.Locale): string | Duration {
    if (!preset) return this.$locale;

    // NOTE: Rebalanced from the milliseconds, the same as Day.js.
    return new Duration(
      this.$ms,
      undefined,
      factory.locale(preset, undefined, true) ?? this.$locale
    );
  }

  clone(): Duration {
    return new Duration(this.$ms, undefined, this.$locale);
  }

  toTemporal(): Temporal.Duration {
    const { $d: d } = this;
    // NOTE: Numbers, a string part (`{ hours: "1" }`) would be concatenated with the spill.
    const time = [d["h"], d["m"], d["s"], d["ms"]].map((value) => +value! || 0);
    // NOTE: A fraction of hours, minutes, seconds or milliseconds spills into the next smaller part
    // (a microsecond, then a nanosecond), rounded to kill floating point noise.
    const factors = [60, 60, 1e3, 1e3, 1e3];
    const result: number[] = [];
    let spill = 0;

    for (let index = 0; index < 6; index++) {
      const value = (time[index] ?? 0) + spill;
      const whole = truncate(value);

      result.push(index === 5 ? Math.round(value) : whole);
      spill = Math.round((value - whole) * factors[index]! * 1e6) / 1e6;
    }

    return Temporal.Duration.from({
      years: d["y"] || 0,
      months: d["M"] || 0,
      weeks: d["w"] || 0,
      days: d["d"] || 0,
      hours: result[0]!,
      minutes: result[1]!,
      seconds: result[2]!,
      milliseconds: result[3]!,
      microseconds: result[4]!,
      nanoseconds: result[5]!,
    });
  }

  toLocaleString(options?: Intl.DurationFormatOptions): string {
    const formatter = formatterOf(this.$locale, options);
    const ms = this.$ms;

    // NOTE: `NaN` (the same as `humanize`) and infinite milliseconds have no parts.
    if (ms - ms === 0) {
      try {
        return formatter.format(this.toTemporal());
      } catch {
        // NOTE: Parts Temporal can't hold, balanced from the milliseconds (`{ days: 1.5 }` is a day
        // and 12 hours). A duration too long for Temporal throws again.
        try {
          return formatter.format(new Duration(ms, undefined, this.$locale).toTemporal());
        } catch {}
      }
    }

    return (factory.locales[this.$locale] ?? factory.en).invalidDate ?? "Invalid Date";
  }
}

/**
 * The parts of an object, an ISO 8601 string or a `Temporal.Duration`, nothing for anything else.
 */
const partsOf = (input: unknown): Parts | undefined => {
  if (input instanceof Temporal.Duration) {
    return {
      y: input.years,
      M: input.months,
      w: input.weeks,
      d: input.days,
      h: input.hours,
      m: input.minutes,
      s: input.seconds,
      // NOTE: Sub-millisecond parts are a fraction of a millisecond.
      ms: input.milliseconds + input.microseconds / 1e3 + input.nanoseconds / 1e6,
    };
  }

  if (typeof input === "object" && input) {
    const parts: Parts = {};

    for (const key of Object.keys(input)) {
      parts[factory.$.unit(key) ?? key] = (<Parts>input)[key]!;
    }

    return parts;
  }

  // NOTE: perf, one match (not `test` then `exec`).
  const match = typeof input === "string" && isoPattern.exec(input);

  if (!match) return;

  // NOTE: A leading `-` negates every part (Day.js ignores it, `-P1D` is a day there).
  const sign = match[1] === "-" ? -1 : 1;
  const at = (index: number): number => (match[index] ? Number(match[index]) * sign + 0 : 0);

  // NOTE: perf, one object literal (one shape, no keyed stores).
  return { y: at(2), M: at(3), w: at(4), d: at(5), h: at(6), m: at(7), s: at(8) };
};

/**
 * A part of a duration by short unit: `ms` is the total modulo 1000 and `w` the total's weeks
 * (truncated), `0` for a missing, `NaN` or unknown one.
 */
const part = (duration: Duration, key: string): number =>
  (key === "ms"
    ? duration.$ms % 1e3
    : key === "w"
      ? truncate(duration.$ms / <number>lengths["w"])
      : duration.$d[key]) || 0;

// NOTE: The getters (`hours()`) and totals (`asHours()`) come from the list of units.
for (const [key, plural] of units) {
  const prototype = <Record<string, unknown>>(<unknown>Duration.prototype);

  prototype[plural] = function (this: Duration) {
    return part(this, key);
  };
  prototype[`as${plural[0]!.toUpperCase()}${plural.slice(1)}`] = function (this: Duration) {
    return this.$ms / <number>lengths[key];
  };
}

/**
 * Durations, Day.js's `duration` plugin: `yuga.duration()`, `yuga.isDuration()` and
 * `instance.add(duration)` / `instance.subtract(duration)`.
 *
 * ```ts
 * import { duration } from "yugajs/plugin/duration";
 * yuga.plug(duration);
 * ```
 *
 * NOTE: `humanize` uses the words and thresholds of `relativeTime`
 * (`yugajs/extension/relative-time`).
 */
export const duration: yugaType.Plugin<undefined> = (_, yuga) => {
  factory = yuga;
  yuga.duration = (input, unit) => new Duration(input, unit, yuga.locale());
  yuga.isDuration = (value): value is yugaType.Duration => value instanceof Duration;

  /**
   * The instance moved by the parts of a duration, in order: years, months, weeks, days (wall
   * clock), then the time as one absolute amount.
   *
   * NOTE: Raw parts rather than the getters, `weeks()` is the total's weeks (a duration of 10 days
   * has 1) and `milliseconds()` is the total modulo 1000. perf, no temporary arrays.
   */
  yuga.$.handlers.set(Duration, {
    add(instance, { $d: d }: Duration, sign) {
      let result = instance;

      if (d["y"]) result = result.add(d["y"] * sign, "y");
      if (d["M"]) result = result.add(d["M"] * sign, "M");
      if (d["w"]) result = result.add(d["w"] * sign, "w");
      if (d["d"]) result = result.add(d["d"] * sign, "d");

      return result.add(
        ((d["h"] || 0) * 36e5 + (d["m"] || 0) * 6e4 + (d["s"] || 0) * 1e3 + (d["ms"] || 0)) * sign
      );
    },
  });
};
