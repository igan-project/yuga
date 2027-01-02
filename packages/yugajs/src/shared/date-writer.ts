import type { yuga } from "yugajs";
import { fields, names } from "./date-options.js";
import { difference, keyOf, patternText, writePattern } from "./date-pattern.js";
import { cached } from "./formatters.js";
import { type RangeWriter, setRangeWriter } from "./range-writer.js";
import { thinOf } from "./thin-space.js";

const extension = /-u-.*/i;

/**
 * A tag without its extension, lowercase.
 */
const plain = (tag: string): string => tag.replace(extension, "").toLowerCase();

/**
 * A tag with the likely script and region it doesn't write.
 */
const likely = (tag: string): Intl.Locale => new Intl.Locale(tag).maximize();

/**
 * Whether a pack of `tag` is made for a locale of its language: one of its script, whose region the
 * pack's `x` doesn't list. CLDR writes the listed ones otherwise; after a `+` they are the only
 * ones it writes the same.
 */
const madeFor = (locale: string, tag: string, x: string | undefined): boolean => {
  const asked = likely(locale);
  const own = likely(tag);

  if (asked.script !== own.script) return false;
  if (!x || asked.region === own.region) return true;

  const only = x[0] === "+";

  return ` ${only ? x.slice(1) : x} `.includes(` ${asked.region} `) === only;
};

const morning = Date.UTC(2024, 0, 5, 9, 3, 7);

// NOTE: perf, decided once for a formatter (one of a locale and options) and a pack.
const decided = new WeakMap<
  Intl.DateTimeFormat,
  { tag: string; x: string | undefined; holds: boolean }
>();

/**
 * Whether the patterns of a pack of `tag` are right for the formatter's locale: the pack is made
 * for it (CLDR writes it as the pack's own locale, `own`), and the calendar, digits and hour cycle
 * are the ones `own` has with the same settings. A pack given to another region (`fr`'s for
 * `fr-CA`) never changes what's right there.
 */
const holds = (
  format: Intl.DateTimeFormat,
  own: string,
  settings: Intl.DateTimeFormatOptions,
  tag: string,
  x: string | undefined
): boolean => {
  let known = decided.get(format);

  if (!known || known.tag !== tag || known.x !== x) {
    const resolved = format.resolvedOptions();
    const { timeZone } = resolved;
    const locale = plain(resolved.locale);
    let right = madeFor(locale, tag, x);

    if (right) {
      const reference = cached(
        `own ${own} ${timeZone} ${JSON.stringify(settings)}`,
        () => new Intl.DateTimeFormat(own, { ...settings, timeZone })
      );
      const other = reference.resolvedOptions();

      right =
        other.calendar === resolved.calendar &&
        other.numberingSystem === resolved.numberingSystem &&
        other.hourCycle === resolved.hourCycle &&
        // NOTE: Another name of the pack's locale (`kok-IN` of `kok`) has no list in `x`, and
        // CLDR writes a few of them otherwise: the text of a morning with its names tells.
        (likely(locale).region !== likely(tag).region ||
          reference.format(morning) === format.format(morning));
    }

    known = { tag, x, holds: right };
    decided.set(format, known);
  }

  return known.holds;
};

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

const rangeResolved = new WeakMap<Intl.DateTimeFormat, Intl.ResolvedDateTimeFormatOptions>();

/**
 * The text of a range with thin spaces around its dash. A date may write one too (`is`, between a
 * date and its time), which CLDR leaves as it is: the range's is the one between two whole dates.
 * Where that doesn't tell it, none.
 *
 * NOTE: Not by `formatRangeToParts`, which crashes Node.js (V8) on some ranges.
 */
const spaced = (format: Intl.DateTimeFormat, start: number, text: string): string => {
  const dash = " – ";
  const pieces = text.split(dash);
  // NOTE: The pieces of a date, the dashes of one and one more.
  const half = format.format(start).split(dash).length;

  return pieces.length === half * 2
    ? `${pieces.slice(0, half).join(dash)}\u2009–\u2009${pieces.slice(half).join(dash)}`
    : text;
};

/**
 * A calendar named by a locale tag.
 */
const named = /-u(-\w+)*-ca-/i;

const cldrTags = new Map<string, string | null>();

/**
 * Which calendar a text has: the one chosen (by the locale's `-u-ca-`, or `chosen`: the options,
 * the date or its chronology), else the locale's own. An engine's default may be another one than
 * CLDR's (Safari's `ar-SA` is Islamic): the pack of that locale (`cl`) names CLDR's (`c`), and this
 * is the tag that asks `Intl` for it. `undefined` where the locale's own is the one to write.
 */
const cldrTag = (
  locale: string,
  chosen: boolean | string | undefined,
  patterns: yuga.RangeRules | undefined
): string | undefined => {
  const calendar = patterns?.["c"];
  const own = patterns?.["cl"];

  if (!calendar || !own || chosen || named.test(locale)) return undefined;
  // NOTE: perf, decided once for a locale, `maximize` and a formatter take a few µs each.
  const key = `${locale} ${calendar} ${own}`;
  let tag = cldrTags.get(key);

  if (tag === undefined) {
    tag =
      likely(locale).baseName === likely(own).baseName &&
      new Intl.DateTimeFormat(locale).resolvedOptions().calendar !== calendar
        ? String(new Intl.Locale(locale, { calendar }))
        : null;
    if (cldrTags.size > 999) cldrTags.clear();
    cldrTags.set(key, tag);
  }

  return tag ?? undefined;
};

/**
 * The text of a range: the one a date pack's pattern writes for the format and the dates, CLDR's in
 * every engine, else the engine's own with CLDR's thin spaces around the dash (the pack's `t`). The
 * engine's whole text where the pack isn't made for the format's locale (`holds`), no `tag` for an
 * instance of the pack's own locale.
 */
const range: RangeWriter = (
  format,
  start,
  end,
  patterns,
  options,
  used,
  tag,
  chronology
): string => {
  // NOTE: perf, read once, `resolvedOptions` makes an object.
  const resolved = rangeResolved.get(format) ?? format.resolvedOptions();
  rangeResolved.set(format, resolved);

  const { locale } = resolved;

  // NOTE: A pack's patterns with an hour aren't made for an hour cycle of the tag (`-u-hc-`), nor for `h11`
  // and `h24` asked for: the engine's text, with CLDR's thin spaces. The cycle an engine picks for
  // `hour12` (`ja`'s `h11`) is the pack's to put right, and `Intl` leaves `hourCycle` out there.
  const cycled =
    !!resolved.hourCycle &&
    (/-hc-/.test(locale) ||
      (used?.hour12 === undefined && /h11|h24/.test(String(used?.hourCycle))));

  if (tag) {
    // NOTE: The pack's own locale with its own calendar and digits, the extension asked for.
    if (
      plain(locale) !== plain(tag) &&
      !holds(
        format,
        tag.replace(extension, "") + (extension.exec(locale)?.[0] ?? ""),
        used ?? { dateStyle: "medium" },
        tag,
        patterns["x"]
      )
    )
      return format.formatRange(start, end);
  }

  const chosen = chronology || named.test(locale) || !!used?.calendar;
  const cldr = cldrTag(locale, chosen, patterns);
  // NOTE: What writes the engine's own text, in CLDR's calendar (see `cldrTag`).
  const engine = cldr
    ? cached(
        `range ${cldr} ${resolved.timeZone} ${JSON.stringify(used)}`,
        () =>
          new Intl.DateTimeFormat(cldr, {
            ...(used ?? { dateStyle: "medium" }),
            timeZone: resolved.timeZone,
          })
      )
    : format;

  // NOTE: One date written for the two has the day period of the width asked for, the patterns the
  // abbreviated one of a range.
  if (used?.dayPeriod) {
    const one = engine.format(start);

    if (engine.formatRange(start, end) === one) return one;
  }

  // NOTE: The numbers of a pattern are in the pack's `c`: none for another calendar that was chosen,
  // an option's the patterns take themselves.
  const other = chosen && !used?.calendar && !!patterns["c"] && resolved.calendar !== patterns["c"];
  let text = cycled || other ? undefined : patternText(format, start, end, patterns, options);

  if (text === undefined) {
    text = engine.formatRange(start, end);

    let own = resolvedOf.get(format);
    const t = patterns["t"];

    // NOTE: perf, what a formatter resolves to is read once (`resolvedOptions` makes an object, the
    // key and the thin spaces are looked up in a few strings). A formatter has its own options and
    // its instance's locale, the same ones every time. The pack's `t` is the factory's, a factory
    // without the pack writes with the same formatter.
    if (!own || own.t !== t) {
      // NOTE: `keyOf` ends with the calendar where it isn't the locale's own.
      const foreign = keyOf(resolved, used).includes("@");

      own = { resolved, t, thin: thinOf(t, resolved, used, foreign) };
      resolvedOf.set(format, own);
    }

    const { timeZone, calendar } = own.resolved;

    // NOTE: `t` has no digit of its own for a narrow month, which CLDR spaces otherwise than a
    // short one in many locales: the engine's spaces.
    if (
      used?.month !== "narrow" &&
      own.thin(() => difference(timeZone, (!chosen && patterns["c"]) || calendar, start, end))
    )
      text = spaced(engine, start, text);
  }

  return text;
};

const resolvedDates = new WeakMap<Intl.DateTimeFormat, Intl.ResolvedDateTimeFormatOptions>();

/**
 * Settings without a calendar or numbering system: the pack's locale writes its own.
 */
const rest = (settings: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions => {
  const { calendar: _, numberingSystem: __, ...others } = settings;

  return others;
};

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
  tag: string | undefined,
  x: string | undefined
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
    const own = tag ?? locales.replace(extension, "");

    // NOTE: perf, the pack's own locale with the date's and the options' defaults is what the
    // patterns were made from, nothing to compare. Under a private use name too: an engine without
    // the script (Linux's WebKit, `kk-Arab`) would compare the language's own.
    if (
      (locales.replace(/-x-.*/i, "").toLowerCase() !== own.toLowerCase() ||
        calendar !== "iso8601" ||
        options?.calendar !== undefined ||
        options?.numberingSystem !== undefined) &&
      !holds(format, own, rest(settings), own, x)
    )
      return undefined;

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
    )?.replaceAll("\u202f", " ");
  } catch {
    return undefined;
  }
};

/**
 * `dateText` in CLDR's calendar where `cldrTag` has it: the engine's text of it where the pack has
 * no pattern.
 */
const calendared = (
  date: yuga.Yuga,
  locales: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions | undefined,
  patterns: yuga.RangeRules | undefined,
  tags: string[],
  packTag: string | undefined,
  intl: (locales: string) => Intl.LocalesArgument,
  rules: yuga.RangeRules | undefined,
  requested: Intl.LocalesArgument
): string | undefined => {
  const listed = (locale: Intl.LocalesArgument): boolean =>
    tags.some((name) => plain(name) === plain(String(locale)));

  // NOTE: An engine without data of a region is asked for a parent (Linux's WebKit writes
  // `zh-Hans-MY` as `zh-Hans`): the date's own locale all the same, not a parent asked for by name.
  if (!listed(locales) && (requested === undefined || listed(requested)))
    tags = [...tags, ...tags.map((name) => String(intl(name)))];

  // NOTE: The locale its patterns are of, as `Intl` is asked for it. The one asked for when the
  // instance's is the pack's own, under an extension or a private use name too: an engine without
  // its data is asked for a parent.
  const tag =
    packTag &&
    String(
      intl(
        packTag.toLowerCase() !== tags[0]!.replace(/-[ux]-.*/, "")
          ? packTag
          : String(locales).replace(/-[ux]-.*/i, "")
      )
    );
  const x = rules?.["x"];

  try {
    const asked =
      rules?.["c"] && typeof locales === "string" && date.isValid()
        ? cldrTag(locales, options?.calendar || date.toTemporal().calendarId !== "iso8601", rules)
        : undefined;

    if (asked) {
      const calendar = rules!["c"]!;
      const own = String(new Intl.Locale(tag ?? <string>locales, { calendar }));

      return (
        dateText(date, asked, options, patterns, tags, own, x) ??
        date.toTemporal().toLocaleString(asked, options)
      );
    }
  } catch {
    return undefined;
  }

  return dateText(date, locales, options, patterns, tags, tag, x);
};

/**
 * What writes a date pack's patterns. Every pack of `yugajs/locale/date/*` brings it (`write`), an
 * app without a pack has none of it.
 */
// NOTE: Not a property of the writer, which every app with a pack has (see `range-writer.ts`).
setRangeWriter(range);

const dateWriter: yuga.DateWriter = { date: calendared };

export default dateWriter;
