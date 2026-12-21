/**
 * A number's or a duration's text in CLDR's decimal separator: the data of Apple (Safari on macOS)
 * writes Swiss French's with a point ("1.5"), CLDR's is a comma, the same as French's elsewhere,
 * and older data (WebKit on Linux) writes South African English's with one. Only points between
 * digits, the group separators of both are an apostrophe and a no-break space.
 */
export const decimalsOf = (name: string, text: string): string =>
  /^(fr-CH|en-ZA)(-|$)/i.test(name) ? text.replace(/(\d)\.(?=\d)/g, "$1,") : text;
