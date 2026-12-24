// cspell:ignore arabext
/**
 * The name with the native digits of Bengali, Marathi and Urdu of India, unless it has a numbering
 * system of its own (Apple's default, Safari on macOS, is Latin for them, CLDR's is their own
 * digits: the same text in every engine). They go last in the name's `-u-` extension, or in one
 * before its private use (`-x-`).
 */
const withNumbers = (name: string): string => {
  const native = /^bn(-|$)/i.test(name)
    ? "beng"
    : /^mr(-|$)/i.test(name)
      ? "deva"
      : /^ur-in(-|$)/i.test(name)
        ? "arabext"
        : "";

  return native && !/-nu-/i.test(name)
    ? name.replace(/-u(?=-|$)(?:-\w{2,8})*|(?=-x-|$)/i, (end) => `${end || "-u"}-nu-${native}`)
    : name;
};

/**
 * The name a locale asks `Intl` for: its own, or CLDR's parent of it (`intl`, set on the locale a
 * factory made of packs that name the parent, when the engine has no data of the tag).
 */
export const intlTag = (locale: { name: string; intl?: string }): string =>
  locale.intl ?? locale.name;

let ancestor: (name: string) => string = String;

/**
 * Sets the fallback to the nearest CLDR ancestor `Intl` has data of for a name (`ancestorOf` of the
 * `locales` addon, it sets it when it is installed: the table of parent locales is its own, not
 * every addon's).
 */
export const useAncestor = (of: typeof ancestor): void => {
  ancestor = of;
};

/**
 * The name `Intl` formats a locale in: the name when `Intl` has data for it (the nearest CLDR
 * ancestor with data when it only has the language's, see `useAncestor`: only with the `locales`
 * addon), otherwise `"en"` (rather than the host's locale, what `Intl` falls back to).
 */
export const intlName = (
  name: string,
  of: { supportedLocalesOf(name: string): string[] } = Intl.DateTimeFormat
): string => {
  try {
    return of.supportedLocalesOf(name)[0] ? withNumbers(ancestor(name)) : "en";
  } catch {
    // NOTE: Malformed tags (`"en_US"`) throw a `RangeError`.
    return "en";
  }
};
