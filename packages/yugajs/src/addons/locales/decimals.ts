/**
 * A number's or a duration's text in CLDR's decimal separator: Apple's data (Safari on macOS)
 * writes Swiss French's with a point ("1.5"), CLDR's is a comma, the same as French's elsewhere.
 * Only points between digits, the group separator of Swiss French is an apostrophe.
 */
export const decimalsOf = (name: string, text: string): string =>
  /^fr-CH(-|$)/i.test(name) ? text.replace(/(\d)\.(?=\d)/g, "$1,") : text;
