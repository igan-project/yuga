import type { yuga } from "yugajs";
import { fields, names } from "./date-options.js";
import { difference, keyOf, patternText, writePattern } from "./date-pattern.js";
import { cached } from "./formatters.js";
import { thinOf } from "./thin-space.js";

/**
 * What a range formatter resolves to, and where the dash is between thin spaces (by the place the
 * dates differ the most in) with the pack's `t` it was read with.
 */
const supported = (tag: string): boolean => Intl.DateTimeFormat.supportedLocalesOf(tag).length > 0;

const extension = /-u-.*/i;

/**
 * A tag without its extension, lowercase.
 */
const plain = (tag: string): string => tag.replace(extension, "").toLowerCase();

const resolvedOf = new WeakMap<
  Intl.DateTimeFormat,
  {
    resolved: Intl.ResolvedDateTimeFormatOptions;
    t: Parameters<typeof thinOf>[0];
    thin: ReturnType<typeof thinOf>;
  }
>();

/**
 * Whether the pack's range patterns are right for the formatter's locale: the pack's own, or a
 * region of it where the engine writes the same range as for the pack's. A pack given to another
 * region (`en`'s for `en-GB`) then never changes what's right there.
 */
const holds = (
  format: Intl.DateTimeFormat,
  start: number,
  end: number,
  used: Intl.DateTimeFormatOptions | undefined,
  tag: string | undefined
): boolean => {
  if (!tag) return true;

  const { locale, timeZone } = format.resolvedOptions();

  if (plain(locale) === plain(tag) || !supported(tag)) return true;

  // NOTE: The pack's own locale with its own calendar and digits, the options and extension asked for.
  const own = tag.replace(extension, "") + (extension.exec(locale)?.[0] ?? "");
  const settings = <Intl.DateTimeFormatOptions>{ timeZone, ...(used ?? { dateStyle: "medium" }) };
  const reference = cached(
    `own range ${own} ${JSON.stringify(settings)}`,
    () => new Intl.DateTimeFormat(own, settings)
  );

  return reference.formatRange(start, end) === format.formatRange(start, end);
};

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
  used: Intl.DateTimeFormatOptions | undefined,
  tag: string | undefined
): string => {
  let text = holds(format, start, end, used, tag)
    ? patternText(format, start, end, patterns, options)
    : undefined;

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
 * era, another locale than the instance's, or the engine writes the date otherwise than for the
 * pack's own locale (`tag`): another region, calendar or numbering system.
 */
const dateText = (
  date: yuga.Yuga,
  locales: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions | undefined,
  patterns: yuga.RangeRules | undefined,
  tags: string[],
  tag: string | undefined
): string | undefined => {
  try {
    if (!patterns || !date.isValid() || typeof locales !== "string") return undefined;

    // NOTE: The patterns are the pack's locale's, with its own hour cycle. Asked for by its name, or
    // by the one `Intl` writes it under (a parent's, where an engine has no data of the region).
    const asked = plain(locales);

    if (!tags.some((name) => plain(name) === asked)) return undefined;
    if (/-u.*-hc-/i.test(locales)) return undefined;

    const { timeZoneId: timeZone, calendarId: calendar } = date.toTemporal();
    const settings: Record<string, Intl.DateTimeFormatOptions[keyof Intl.DateTimeFormatOptions]> = {
      timeZone,
    };

    if (calendar !== "iso8601") settings["calendar"] = calendar;

    let fielded = false;
    let parts = "";

    for (let at = 0; at < names.length; at++) {
      const name = names[at]!;
      const value = options?.[<keyof Intl.DateTimeFormatOptions>name];

      if (value === undefined) continue;
      if (/^(?:hour(?:12|Cycle)|era)$/.test(name)) return undefined;

      settings[name] = value;
      if (at < fields) fielded = true;
      parts += `\0${at} ${typeof value} ${String(value)}`;
    }

    // NOTE: `Temporal` refuses a `timeZone` option.
    if (options?.timeZone !== undefined) return undefined;

    if (!fielded) {
      for (const name of ["year", "month", "day", "hour", "minute", "second"])
        settings[name] = "numeric";
      settings["timeZoneName"] ??= "short";
    }

    const format = cached(
      `pack ${locales} ${timeZone} ${calendar}${parts}`,
      () => new Intl.DateTimeFormat(locales, settings)
    );
    const time = date.valueOf();
    const own = tag ?? locales;

    // NOTE: perf, the pack's own locale with the date's and the options' defaults is the formatter
    // the patterns were made from, nothing to compare. An engine without data of the pack's locale
    // was asked for its parent.
    if (
      (locales.toLowerCase() !== own.toLowerCase() ||
        calendar !== "iso8601" ||
        options?.calendar !== undefined ||
        options?.numberingSystem !== undefined) &&
      supported(own)
    ) {
      const { calendar: _, numberingSystem: __, ...rest } = settings;
      const reference = cached(
        `own date ${own} ${timeZone}${parts}`,
        () => new Intl.DateTimeFormat(own, rest)
      );

      if (reference.format(time) !== format.format(time)) return undefined;
    }

    // NOTE: perf, what a formatter resolves to is read once, as for a range.
    const resolved = resolvedDates.get(format) ?? format.resolvedOptions();
    resolvedDates.set(format, resolved);

    if (calendar !== "iso8601" && resolved.calendar !== calendar) return undefined;

    // NOTE: `.d` is the text without a field, a time zone name asked for follows it.
    const style = fielded ? keyOf(resolved, options) : `.d${options?.timeZoneName ?? ""}`;
    const pattern = patterns[style];

    if (!pattern) return undefined;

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
