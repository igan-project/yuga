// cspell:ignore arabext
/**
 * The name with the native digits of Bengali, Marathi and Urdu of India, where it has no numbering
 * system of its own (Apple's default numbering system, Safari on macOS, is Latin for them, CLDR's is
 * their own digits: the same text in every engine). Any `-u-` extension (`bn-u-ca-gregory`) keeps its
 * keywords, and the private use subtags (`-x-`) stay last.
 */
const withNumbers = (name: string): string => {
  const native = /^bn(-|$)/i.test(name)
    ? "beng"
    : /^mr(-|$)/i.test(name)
      ? "deva"
      : /^ur-in(-|$)/i.test(name)
        ? "arabext"
        : "";
  const [head = "", ...rest] = name.split(/(?=-x-)/i);
  const tail = rest.join("");

  if (!native || /-u(?=-|$)(?:-[a-z\d]{2,8})*-nu(?:-|$)/i.test(head))
    return name;

  return (
    (/-u(?=-|$)(?:-[a-z\d]{2,8})*/i.test(head)
      ? head.replace(/-u(?=-|$)(?:-[a-z\d]{2,8})*/i, `$&-nu-${native}`)
      : `${head}-u-nu-${native}`) + tail
  );
};

/**
 * The name `Intl` formats a locale in: the name when `Intl` has data for it, otherwise `"en"`
 * (rather than the host's locale, what `Intl` falls back to).
 */
export const intlName = (
  name: string,
  of: { supportedLocalesOf(name: string): string[] } = Intl.DateTimeFormat,
): string => {
  try {
    return of.supportedLocalesOf(name)[0] ? withNumbers(name) : "en";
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
