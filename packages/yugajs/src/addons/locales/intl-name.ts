// cspell:ignore arabext
/**
 * The name `Intl` formats a locale in: the name when `Intl` has data for it, otherwise `"en"`
 * (rather than the host's locale, what `Intl` falls back to).
 */
export const intlName = (
  name: string,
  of: { supportedLocalesOf(name: string): string[] } = Intl.DateTimeFormat
): string => {
  try {
    // NOTE: Apple's default numbering system (Safari on macOS) is Latin for Bengali, Marathi and
    // Urdu of India, CLDR's is their own digits (the same text in every engine).
    return of.supportedLocalesOf(name)[0]
      ? name +
          (/-u-/.test(name)
            ? ""
            : /^bn(-|$)/i.test(name)
              ? "-u-nu-beng"
              : /^mr(-|$)/i.test(name)
                ? "-u-nu-deva"
                : /^ur-in$/i.test(name)
                  ? "-u-nu-arabext"
                  : "")
      : "en";
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return "en";
  }
};

/**
 * Whether `Intl` has data for a locale name (not English's fallback for a name it has none of).
 */
export const hasIntlData = (name: string): boolean => {
  try {
    return !!Intl.DateTimeFormat.supportedLocalesOf(name)[0];
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return false;
  }
};
