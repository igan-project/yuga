// NOTE: What the date patterns need from the library, run in Node.js (the reference) and in each
// browser's page (`dates.ts` builds it): the pattern of a locale's options, and what an engine
// writes with it.
import { cldrText } from "../../src/addons/locales/intl-name.ts";
import { keyOf, writePattern } from "../../src/shared/date-pattern.ts";
import { hourPeriodLocales, periodNames } from "./options.ts";

export type Options = Intl.DateTimeFormatOptions | null;

/**
 * A locale's pattern for one option set, as Node.js writes it: the text of every date, and for each
 * name in the pattern (by its token) the text of every date.
 */
export type Truth = {
  pattern?: string;
  reason?: string;
  texts: string[];
  names: { [token: string]: string[] };
};

/**
 * What an engine does with it: whether its own text differs, whether the pattern (with the names
 * given) writes Node.js's text, and the names it writes beside Node.js's.
 */
export type Answer = {
  differs: number;
  wrong: number;
  reason?: string;
  seen: { [token: string]: [string, string][] };
};

const tokens: { [type: string]: string[] } = {
  year: ["1", "2"],
  month: ["3", "4", "5", "6", "7", "9", "0", "M"],
  day: ["D", "E"],
  hour: ["H", "I", "J", "K"],
  minute: ["N", "O"],
  second: ["S"],
  weekday: ["W", "X", "8"],
  dayPeriod: ["P", "B", "Q"],
  timeZoneName: ["Z"],
};
const named = new Set(["5", "6", "7", "9", "0", "M", "W", "X", "8", "P", "B", "Q", "Z"]);
// cspell:ignore DEHIJKNOS WXGPBQMZF
const special = new Set("1234DEHIJKNOS567890WXGPBQMZF\\");
const units = ["year", "month", "day", "hour", "minute", "second"] as const;
const fieldNames = [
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
];

const clean = (text: string, locale: string): string =>
  cldrText(text.replaceAll("\u202f", " "), locale);

/**
 * The format `packText` writes a pattern with, and the pattern's key.
 */
const prepare = (locale: string, options: Options) => {
  const settings: Record<string, Intl.DateTimeFormatOptions[keyof Intl.DateTimeFormatOptions]> = {
    timeZone: "UTC",
    ...options,
  };
  const fielded = fieldNames.some((name) => settings[name] !== undefined);

  if (!fielded) {
    for (const unit of units) settings[unit] = "numeric";
    settings["timeZoneName"] ??= "short";
  }

  let format = new Intl.DateTimeFormat(locale, settings);
  let resolved = format.resolvedOptions();
  const style = fielded ? keyOf(resolved, options ?? undefined) : ".d";

  // NOTE: `Temporal` pads the hour where `Intl` of the same fields may not, and the library's text
  // of a date before 1582 does as it does (`dateText`).
  const temporal = (globalThis as { Temporal?: typeof Temporal }).Temporal;

  if (style === ".d" && temporal) {
    const modern = Date.UTC(2000, 0, 15, 5);
    const padded = new Intl.DateTimeFormat(locale, {
      ...settings,
      hour: "2-digit",
    });
    const text = temporal.Instant.fromEpochMilliseconds(modern)
      .toZonedDateTimeISO("UTC")
      .toLocaleString(locale);

    if (padded.format(modern) === text) {
      settings["hour"] = "2-digit";
      format = padded;
      resolved = padded.resolvedOptions();
    }
  }

  return { settings: settings, format, resolved, style };
};

/**
 * The text an engine writes without a pack: `Temporal`'s for a date without a field, as the
 * library.
 */
const engineText = (locale: string, own: ReturnType<typeof prepare>, date: number): string => {
  const temporal = (globalThis as { Temporal?: typeof Temporal }).Temporal;

  return clean(
    own.style === ".d" && temporal && date >= Date.UTC(1582, 9, 16)
      ? temporal.Instant.fromEpochMilliseconds(date)
          .toZonedDateTimeISO("UTC")
          .toLocaleString(locale)
      : own.format.format(date),
    locale
  );
};

const write = (
  locale: string,
  own: ReturnType<typeof prepare>,
  pattern: string,
  date: number,
  patterns: { [key: string]: string }
): string =>
  clean(
    writePattern(
      own.format,
      own.resolved,
      pattern,
      own.style,
      date,
      date,
      patterns,
      own.settings
    ) ?? "",
    locale
  );

const shape = (list: Intl.DateTimeFormatPart[]): string =>
  list.map(({ type, value }) => (type === "literal" ? value : type)).join("\u0001");

export const derive = (
  locale: string,
  options: Options,
  dates: number[]
): Truth & { key: string } => {
  const own = prepare(locale, options);
  const texts = dates.map((date) => engineText(locale, own, date));
  const result = { key: own.style, texts, names: {} as Truth["names"] };

  const parts = dates.map((date) => own.format.formatToParts(date));

  if (parts.some((list) => shape(list) !== shape(parts[0]!)))
    return { ...result, reason: "parts differ by date" };

  let pattern = "";
  // NOTE: Hindi and Urdu: Apple's data writes a flexible period (`night`) for am and for pm, no map of
  // its text knows which, so the period is the one of the hour (`Q`), with the pack's names for it.
  const tag = Intl.getCanonicalLocales(locale)[0]!.replace(/-[ux]-.*/, "");
  const byHour = hourPeriodLocales.has(tag);
  const names: { [token: string]: string } =
    byHour && periodNames[tag] ? { Q: periodNames[tag] } : {};

  for (let at = 0; at < parts[0]!.length; at++) {
    const { type, value } = parts[0]![at]!;

    if (type === "literal") {
      for (const char of value.replaceAll("\u202f", " "))
        pattern += special.has(char) ? `\\${char}` : char;
      continue;
    }

    const choices = tokens[type] ?? [];
    const token = (type === "dayPeriod" && byHour ? ["Q", ...choices] : choices).find((one) =>
      dates.every(
        (date, index) =>
          write(locale, own, one, date, names) === clean(parts[index]![at]!.value, locale)
      )
    );

    if (!token) return { ...result, reason: `no token for ${type}` };
    if (named.has(token)) result.names[token] = parts.map((list) => clean(list[at]!.value, locale));
    pattern += token;
  }

  if (dates.some((date, index) => write(locale, own, pattern, date, names) !== texts[index]))
    return { ...result, reason: "pattern is not Node's text" };

  return { ...result, pattern };
};

export const check = (
  locale: string,
  options: Options,
  dates: number[],
  truth: Truth,
  patterns: { [key: string]: string } = {}
): Answer => {
  const own = prepare(locale, options);
  const seen: Answer["seen"] = {};
  const differs = dates.filter(
    (date, index) => engineText(locale, own, date) !== truth.texts[index]
  ).length;

  if (!truth.pattern) return { differs, wrong: differs, reason: truth.reason!, seen };

  let numbers = false;
  let literal = false;
  let wrong = 0;

  // NOTE: Every name the engine writes, beside Node.js's: the pack's names are made of them.
  for (const [token, expected] of Object.entries(truth.names))
    seen[token] = dates.map((date, index) => [
      write(locale, own, token, date, {}),
      expected[index]!,
    ]);

  dates.forEach((date, index) => {
    const written = write(locale, own, truth.pattern!, date, patterns);

    if (written === truth.texts[index]) return;
    wrong++;

    if (written.replace(/\P{Nd}/gu, "") !== truth.texts[index]!.replace(/\P{Nd}/gu, ""))
      numbers = true;
    else literal = true;
  });

  return {
    differs,
    wrong,
    ...(wrong ? { reason: numbers ? "numbers" : literal ? "names" : "other" } : {}),
    seen,
  };
};
