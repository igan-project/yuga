import type { yuga } from "yugajs";
import { fields, names } from "./date-options.js";
import { difference, keyOf, patternText, writePattern } from "./date-pattern.js";
import { cached } from "./formatters.js";
import { thinOf } from "./thin-space.js";

/**
 * What a range formatter resolves to, and where the dash is between thin spaces (by the place the
 * dates differ the most in) with the pack's `t` it was read with.
 */
const resolvedOf = new WeakMap<
  Intl.DateTimeFormat,
  {
    resolved: Intl.ResolvedDateTimeFormatOptions;
    t: Parameters<typeof thinOf>[0];
    thin: ReturnType<typeof thinOf>;
  }
>();

/**
 * The text of a range: the one a date pack's pattern writes for the format and the dates, CLDR's in
 * every engine, else the engine's own with CLDR's thin spaces around the dash (the pack's `t`).
 */
const range = (
  format: Intl.DateTimeFormat,
  start: number,
  end: number,
  patterns: yuga.RangeRules,
  options: Intl.DateTimeFormatOptions | undefined,
  used: Intl.DateTimeFormatOptions | undefined
): string => {
  let text = patternText(format, start, end, patterns, options);

  if (text === undefined) {
    text = format.formatRange(start, end);

    let own = resolvedOf.get(format);
    const t = patterns["t"];

    // NOTE: perf, what a formatter resolves to is read once (`resolvedOptions` makes an object, the
    // key and the thin spaces are looked up in a few strings). A formatter has its own options and
    // its instance's locale, the same ones every time. The pack's `t` is the factory's, a factory
    // without the pack writes with the same formatter.
    if (!own || own.t !== t) {
      const resolved = format.resolvedOptions();

      own = { resolved, t, thin: thinOf(t, resolved, used) };
      resolvedOf.set(format, own);
    }

    const { timeZone, calendar } = own.resolved;

    if (
      own.thin(() =>
        difference(timeZone, (!used?.calendar && patterns["c"]) || calendar, start, end)
      )
    )
      text = text.replaceAll(" – ", "\u2009–\u2009");
  }

  return text;
};

const resolvedDates = new WeakMap<Intl.DateTimeFormat, Intl.ResolvedDateTimeFormatOptions>();

/**
 * A date's `toLocaleString` written by a date pack's pattern for the options, in the pack's locale:
 * CLDR's order, literals and widths with the engine's own names, or the pack's where those are
 * wrong. `undefined`, for the engine's whole text: no pattern for the options, an hour cycle, an
 * era, another locale than the pack's, a calendar that isn't the locale's own.
 */
const dateText = (
  date: yuga.Yuga,
  locales: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions | undefined,
  patterns: yuga.RangeRules | undefined,
  tags: string[]
): string | undefined => {
  try {
    if (!patterns || !date.isValid() || typeof locales !== "string") return undefined;

    // NOTE: The patterns are the pack's locale's, with its own hour cycle. Asked for by its name, or
    // by the one `Intl` writes it under (a parent's, where an engine has no data of the region).
    const asked = locales.replace(/-u-.*/i, "").toLowerCase();

    if (!tags.some((tag) => tag.toLowerCase() === asked)) return undefined;
    if (/-u.*-hc-/i.test(locales)) return undefined;

    const { timeZoneId: timeZone, calendarId: calendar } = date.toTemporal();
    const settings: Record<string, Intl.DateTimeFormatOptions[keyof Intl.DateTimeFormatOptions]> = {
      timeZone,
    };

    if (calendar !== "iso8601") settings["calendar"] = calendar;

    let fielded = false;
    let key = `pack ${locales} ${timeZone} ${calendar}`;

    for (let at = 0; at < names.length; at++) {
      const name = names[at]!;
      const value = options?.[<keyof Intl.DateTimeFormatOptions>name];

      if (value === undefined) continue;
      if (/^(?:hour(?:12|Cycle)|era)$/.test(name)) return undefined;

      settings[name] = value;
      if (at < fields) fielded = true;
      key += `\0${at} ${typeof value} ${String(value)}`;
    }

    // NOTE: `Temporal` refuses a `timeZone` option.
    if (options?.timeZone !== undefined) return undefined;

    const format = cached(key, () => {
      if (!fielded) {
        for (const name of ["year", "month", "day", "hour", "minute", "second"])
          settings[name] = "numeric";
        settings["timeZoneName"] ??= "short";
      }

      return new Intl.DateTimeFormat(locales, settings);
    });
    // NOTE: perf, what a formatter resolves to is read once, as for a range.
    const resolved = resolvedDates.get(format) ?? format.resolvedOptions();
    resolvedDates.set(format, resolved);

    if (calendar !== "iso8601" && resolved.calendar !== calendar) return undefined;

    // NOTE: `.d` is the text without a field, a time zone name asked for follows it.
    const style = fielded ? keyOf(resolved, options) : `.d${options?.timeZoneName ?? ""}`;
    const pattern = patterns[style];

    if (!pattern) return undefined;

    const time = date.valueOf();

    return writePattern(
      format,
      resolved,
      pattern,
      style,
      time,
      time,
      patterns,
      settings
    ).replaceAll("\u202f", " ");
  } catch {
    return undefined;
  }
};

/**
 * What writes a date pack's patterns. Every pack of `yugajs/locale/date/*` brings it (`write`), an
 * app without a pack has none of it.
 */
const dateWriter: yuga.DateWriter = { range, date: dateText };

export default dateWriter;
