import { type yuga as yugaType } from "yugajs";

// cspell:ignore Mwdhms
const letters = "yMwdhmsSun";
const durationUnits = [
  "year",
  "month",
  "week",
  "day",
  "hour",
  "minute",
  "second",
  "millisecond",
  "microsecond",
  "nanosecond",
];

/**
 * The text of a duration in CLDR's words: the parts of the engine's `Intl.DurationFormat` with the
 * unit words and the list joiners of `entry` where Apple's data (Safari on macOS) differs.
 */
const cldrText = (
  entry: yugaType.DurationFormatWords,
  formatter: Intl.DurationFormat,
  total: Temporal.Duration
): string => {
  const options = <Intl.ResolvedDurationFormatOptions & Record<string, string>>(
    formatter.resolvedOptions()
  );
  const style = options["style"];
  const listStyle = style === "digital" ? "s" : style[0]!;
  const parts = formatter.formatToParts(total);
  const groups: { unit: string; text: string; number: string }[] = [];
  const separators: string[] = [];
  let joined = false;
  let sign = "";
  const numeric = (unit?: string) => !!unit && !/^(long|short|narrow)$/.test(options[`${unit}s`]!);

  parts.forEach(({ type, value, unit }, index) => {
    const last = groups.at(-1);

    if (!unit) {
      // NOTE: The `:` of "1:30:00" (between numbers) isn't a joiner of the list.
      if (type !== "literal") {
        // NOTE: The sign, before the first number (the engine's unit, if it has none).
        if (last) last.text += value;
        else sign = value;
      } else if (last && numeric(last.unit) && numeric(parts[index + 1]?.unit)) {
        // NOTE: Firefox writes the Arabic decimal separator between the numbers of the Urdu (India)
        // digital style, CLDR's is the colon.
        last.text += value.replace("\u066b", ":");
        joined = true;
      } else separators.push(value);
    } else {
      const group =
        joined || last?.unit === unit || (numeric(unit) && numeric(last?.unit))
          ? last!
          : (groups[groups.length] = { unit, text: sign, number: sign });

      sign = "";
      group.text += value;
      // NOTE: The direction marks (U+061C, U+200E, U+200F) are the number's, CLDR's Arabic and Urdu
      // have one before the minus.
      if (
        /^(integer|group|decimal|fraction|minusSign|plusSign)$/.test(type) ||
        /^[\u061c\u200e\u200f]+$/.test(value)
      )
        group.number += value;
      joined = false;
    }
  });

  const entries = <Record<string, Record<string, string | string[] | Record<string, string>>>>entry;
  const joiners = <string[] | undefined>entries[listStyle]?.["L"];
  const texts = groups.map(({ unit, text, number }, index) => {
    const word = numeric(unit)
      ? undefined
      : entries[options[`${unit}s`]![0]!]?.[letters[durationUnits.indexOf(unit)]!];
    const value = (<Temporal.Duration & Record<string, number>>total)[`${unit}s`]!;
    const count = Math.abs(value);

    return word
      ? (typeof word === "string"
          ? word
          : ((<Record<string, string>>word)[
              new Intl.PluralRules(options["locale"]).select(count)
            ] ?? (<Record<string, string>>word)["other"]!)
        ).replace(
          "{0}",
          // NOTE: The engine's word has no number for some (a Hebrew dual), the first one then
          // takes the duration's sign.
          number ||
            new Intl.NumberFormat(options["locale"], {
              numberingSystem: options["numberingSystem"],
            }).format(index ? count : value)
        )
      : text;
  });

  return texts
    .map(
      (text, index) =>
        (index
          ? joiners
            ? joiners[texts.length === 2 ? 0 : index === 1 ? 1 : index === texts.length - 1 ? 3 : 2]
            : (separators[index - 1] ?? "")
          : "") + text
    )
    .join("")
    .replace(/[\u2068\u2069]/g, "");
};

/**
 * Arabic-Indic digits, then their decimal and group separators.
 */
const arabic = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669\u066b\u066c";

/**
 * The formatter of a duration-format pack (`yugajs/locale/duration/de`): the words of the styles
 * `l`ong, `s`hort and `n`arrow (and the `L` list joiners) where the engine's own text differs.
 *
 * `latin` writes Latin digits where the engine's data has Arabic-Indic ones (Arabic's CLDR default
 * since 42, older data, WebKit on Linux, has the Arabic-Indic ones) unless the caller asked for a
 * numbering system (`native`).
 */
export const build =
  (entry: yugaType.DurationFormatWords, latin?: boolean): yugaType.DurationFormatter =>
  (formatter, total, native) => {
    const text = cldrText(entry, formatter, total);

    return latin && !native
      ? text.replace(
          /[\u0660-\u0669\u066b\u066c]/g,
          (char) => "0123456789.,"[arabic.indexOf(char)]!
        )
      : text;
  };
