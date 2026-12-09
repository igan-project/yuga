import type { yuga as yugaType } from "yugajs";
import { duration } from "yugajs/plugin/duration";

declare module "yugajs" {
  export namespace yuga {
    export interface Duration {
      /**
       * The whole duration in words, every part, in the duration's locale with
       * `Intl.DurationFormat` (`"1 hr, 30 min"`, `"2 heures et 30 minutes"`, `"1:30:00"`), the
       * `duration-format` plugin. `humanize` is one rounded unit instead.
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

let factory: yugaType.Factory;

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

/**
 * `Duration#toLocaleString` (see `yuga.Duration`).
 */
function toLocaleString(this: yugaType.Duration, options?: Intl.DurationFormatOptions): string {
  const name = this.locale();
  const formatter = formatterOf(name, options);
  const ms = this.valueOf();

  // NOTE: `NaN` (the same as `humanize`) and infinite milliseconds have no parts.
  if (ms - ms === 0) {
    try {
      return formatter.format(this.toTemporal());
    } catch {
      // NOTE: Parts Temporal can't hold, balanced from the milliseconds (`{ days: 1.5 }` is a day
      // and 12 hours). A duration too long for Temporal throws again.
      try {
        return formatter.format(factory.duration(ms).toTemporal());
      } catch {}
    }
  }

  return (factory.locales[name] ?? factory.en).invalidDate ?? "Invalid Date";
}

/**
 * Formats durations, `duration.toLocaleString(options)` with `Intl.DurationFormat`. Installs the
 * `duration` plugin.
 *
 * ```ts
 * import { durationFormat } from "yugajs/plugin/duration-format";
 * yuga.plug(durationFormat);
 * ```
 */
export const durationFormat: yugaType.Plugin<undefined> = (_, yuga) => {
  yuga.plug(duration);
  factory = yuga;
  // NOTE: The duration's own prototype, the plugin doesn't export its class.
  (<Record<string, unknown>>Object.getPrototypeOf(yuga.duration())).toLocaleString = toLocaleString;
};
