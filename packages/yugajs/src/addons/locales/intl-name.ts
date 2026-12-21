/**
 * The name `Intl` formats a locale in: the name when `Intl` has data for it, otherwise `"en"`
 * (rather than the host's locale, what `Intl` falls back to).
 */
export const intlName = (
  name: string,
  of: { supportedLocalesOf(name: string): string[] } = Intl.DateTimeFormat
): string => {
  try {
    return of.supportedLocalesOf(name)[0] ? name : "en";
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return "en";
  }
};
