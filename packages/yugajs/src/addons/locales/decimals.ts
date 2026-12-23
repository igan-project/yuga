import { intlName } from "./intl-name.js";

/**
 * A number's or a duration's text in CLDR's decimal separator: the data of Apple (Safari on macOS)
 * writes Swiss French's with a point ("1.5"), CLDR's is a comma, the same as French's elsewhere,
 * and older data (WebKit on Linux) writes South African English's with one. Only points between
 * digits, the group separators of both are an apostrophe and a no-break space.
 *
 * NOTE: Older data (WebKit on Linux) has none for the English of some regions (`en-FR`), `Intl`
 * writes the numbers of the CLDR ancestor it has (`en-150`: `12,345.67`), the point and the comma
 * between digits swap for the region's: CLDR 48's `en-FR` writes `12 345,67`, `en-ES` `12.345,67`.
 */
export const decimalsOf = (name: string, text: string): string => {
  const group = /^en-(es|it|pl|ro)(?![a-z])/i.test(name)
    ? "."
    : /^en-(cz|ee|fr|ge|hu|lt|lv|no|pt|sk|ua)(?![a-z])/i.test(name)
      ? "\u00A0"
      : "";

  return /^(fr-CH|en-ZA)(-|$)/i.test(name)
    ? text.replace(/(\d)\.(?=\d)/g, "$1,")
    : group && intlName(name).startsWith("en-") && intlName(name) !== name
      ? text.replace(/(?<=\d)[,.](?=\d)/g, (mark) =>
          mark === "." ? "," : group,
        )
      : text;
};
