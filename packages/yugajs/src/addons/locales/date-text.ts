import type { yuga } from "yugajs";
import { cached } from "../../shared/formatters.js";

// NOTE: ECMA-402's: without any of the first `fields` ones `Temporal` writes the date, the time and
// the time zone name, whatever the others say.
const names = [
  "weekday",
  "year",
  "month",
  "day",
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "dateStyle",
  "timeStyle",
  "localeMatcher",
  "calendar",
  "numberingSystem",
  "hour12",
  "hourCycle",
  "era",
  "timeZoneName",
  "formatMatcher",
];
const fields = 11;

const primitives = new Set(["boolean", "number", "string"]);

/**
 * A date's `toLocaleString` as `Intl.DateTimeFormat` writes it, `Temporal`'s own text in the
 * browsers. Node.js's `Temporal` has other patterns in some locales (`ja`'s long date). The
 * defaults are `Temporal`'s, and so is the calendar: the date's, the locale's own for an ISO date.
 *
 * `undefined` where only `Temporal`'s own `toLocaleString` can answer: an invalid date, options it
 * refuses (`timeZone`, a locale of another calendar) and a zone or calendar `Intl` can't take.
 */
export const dateText = (
  date: yuga.Yuga,
  locales: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions | undefined
): string | undefined => {
  if (!date.isValid() || (options !== undefined && (!options || typeof options !== "object")))
    return undefined;

  try {
    if (options?.timeZone !== undefined) return undefined;

    const { timeZoneId: timeZone, calendarId: calendar } = date.toTemporal();
    const iso = calendar === "iso8601";
    const settings: Record<string, unknown> = iso ? { timeZone } : { timeZone, calendar };
    let isDefault = true;
    // NOTE: Only a tag and primitive values are a key, the others are read every time.
    let key = typeof locales === "string" ? `date ${locales} ${timeZone} ${calendar}` : undefined;

    for (let at = 0; options && at < names.length; at++) {
      const name = names[at]!;
      const value = options[<keyof Intl.DateTimeFormatOptions>name];

      if (value === undefined) continue;

      settings[name] = value;
      if (at < fields) isDefault = false;
      if (!primitives.has(typeof value)) key = undefined;
      else if (key !== undefined) key += `\0${at} ${typeof value} ${<string>value}`;
    }

    const make = (): Intl.DateTimeFormat => {
      if (isDefault) {
        for (const name of ["year", "month", "day", "hour", "minute", "second"])
          settings[name] = "numeric";
        settings["timeZoneName"] ??= "short";
      }

      return new Intl.DateTimeFormat(locales, settings);
    };
    const format = key === undefined ? make() : cached(key, make);

    // NOTE: `Temporal` refuses a locale or options of another calendar than a date's own.
    if (!iso && format.resolvedOptions().calendar !== calendar) return undefined;

    // NOTE: As core writes it, narrow no-break spaces as spaces.
    return format.format(date.valueOf()).replaceAll("\u202f", " ");
  } catch {
    return undefined;
  }
};
