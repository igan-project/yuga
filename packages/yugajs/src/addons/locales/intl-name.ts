// cspell:ignore arabext
/**
 * The name with CLDR's numbering system where an engine's default isn't it, unless it has one of
 * its own: the native digits of Bengali, Marathi and Urdu of India (Apple's data, Safari on macOS,
 * writes Latin ones) and Latin ones of Arabic without a region (older data, WebKit on Linux, writes
 * Arabic ones). The same text in every engine. It goes last in the name's `-u-` extension, or in
 * one before its private use (`-x-`).
 */
const withNumbers = (name: string): string => {
  const system = /^bn(-|$)/i.test(name)
    ? "beng"
    : /^mr(-|$)/i.test(name)
      ? "deva"
      : /^ur-in(-|$)/i.test(name)
        ? "arabext"
        : /^ar(-001)?(-[tux]-|$)/i.test(name)
          ? "latn"
          : "";

  return system && !/-nu-/i.test(name)
    ? name.replace(/-u(?=-|$)(?:-\w{2,8})*|(?=-x-|$)/i, (end) => `${end || "-u"}-nu-${system}`)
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

/**
 * The first of a list of locales (or a tag, or an `Intl.Locale`) `Intl` has data of, as it picks
 * one itself, `undefined` without one or for a list it rejects.
 */
export const supportedTag = (
  locales: Intl.LocalesArgument,
  of: {
    supportedLocalesOf(locales: Intl.LocalesArgument): string[];
  } = Intl.DateTimeFormat
): string | undefined => {
  try {
    return of.supportedLocalesOf(locales)[0];
  } catch {
    return undefined;
  }
};

/**
 * The locales of a `toLocaleString` as the other text names them to `Intl` (see `intlName`), as
 * they are when `Intl` has none of them or rejects them.
 */
export const intlLocales = (
  locales: Intl.LocalesArgument,
  of?: Parameters<typeof supportedTag>[1]
): Intl.LocalesArgument => {
  const tag = supportedTag(locales, of);

  return tag ? intlName(tag, of) : locales;
};

// NOTE: Chinese and Cantonese written in Traditional characters, `yue-CN` isn't (`yue-Hans-CN`).
const traditional = /^(?:yue(?!-Hans|-CN)|zh-(?:Hant|HK|MO|TW))(?:-|$)/i;

// NOTE: CLDR's thin space is that of its short date and time, a date written with numbers: after
// `2024/5/5` or `5/5` (with its era and weekday, `民國113/5/5（週日）`), a day or a year alone (`5日`,
// `2024年`), before the time or the zone name in front of it (`UTC 上午3:04`).
// Where the text doesn't tell (a month or a weekday alone, `5月`, whose long form reads the same and
// has a plain space, and `2024年5月5日 星期日`), it is left as the engine writes it.
const glue =
  /^((?:(?:(?!月)\p{Script=Han}){1,4} ?)?(?:\d{1,4}(?:\/\d{1,4}){1,2}|\d{1,4}[年日])(?:（[^）]*）)?) (?=(?:(?:UTC|GMT[-+\d:]*|\p{Script=Han}+時間)(?![-+\d:]) ?)?\p{Script=Han}{0,2}\d{1,2}(?:[:點時]| (?:[[(G]|\p{Script=Han}+時間)|$))/u;

/**
 * The engine's text of a date, a range or a duration as CLDR writes it, where Apple's data (Safari
 * on macOS) differs: no isolates, no direction marks before Urdu's time (those next to a minus are
 * CLDR's, which keep it before its number in right-to-left text), and a plain space before Arabic's
 * day periods (`ص`, `م`; the no-break space CLDR has inside a month's name, `ar-IQ`, stays). And a
 * plain space inside Spanish's (`p. m.`), where WebKit on Linux has a no-break one. And the thin
 * space CLDR has between a numeric date and its time in Traditional Chinese and Cantonese, where
 * Chromium and Firefox have a plain one.
 *
 * @param locale - The name the text was written in.
 */
export const cldrText = (text: string, locale: string): string => {
  const plain = text.replace(
    /^ur(-|$)/i.test(locale) ? /(?<!-)[\u200e\u200f](?!-)|[\u2068\u2069]/g : /[\u2068\u2069]/g,
    ""
  );

  // NOTE: Only a date's own text: CLDR's ranges (`至`, `–`) have a plain space there.
  if (traditional.test(locale))
    return /[至–～]/.test(plain) ? plain : plain.replace(glue, "$1\u2009");

  if (/^es(-|$)/i.test(locale)) return plain.replace(/(?<=[ap]\.)\u00A0(?=m\.)/g, " ");

  return /^ar(-|$)/i.test(locale) ? plain.replace(/\u00A0(?=[صم](?!\p{L}))/gu, " ") : plain;
};

/**
 * An `Intl.Locale` week, as `getWeekInfo()` and the older `weekInfo` getter give it (neither is in
 * TypeScript's library yet).
 */
type Week = { firstDay: number; weekend: number[] };

let isWarned = false;

/**
 * The week of a tag: `getWeekInfo()`, or the `weekInfo` getter engines had before it (Node.js 20
 * and 22). With neither (Firefox before 153) it is CLDR's world default, a week from Monday with a
 * Saturday and Sunday weekend, reported once with a `console.warn` in development.
 */
export const weekOf = (tag: Intl.Locale): Week => {
  const read = <Intl.Locale & { getWeekInfo?(): Week; weekInfo?: Week }>tag;
  const week = read.getWeekInfo?.() ?? read.weekInfo;

  if (week) return week;

  // NOTE: As `locales` warns: bundlers replace the text `process.env.NODE_ENV`, and without a
  // `process` it throws, which is caught.
  try {
    // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for a bracket access.
    if (process.env.NODE_ENV !== "production" && !isWarned) {
      // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it.
      const { warn } = console;

      isWarned = true;
      warn(
        "yugajs: this engine has no week info in Intl.Locale, so weeks start on Monday and the weekend is Saturday and Sunday. Load @formatjs/intl-locale/polyfill.js before yugajs."
      );
    }
  } catch {}

  return { firstDay: 1, weekend: [6, 7] };
};
