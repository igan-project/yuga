import { intlName } from "../addons/locales/intl-name.js";

// NOTE: perf, building `Intl` formatters is slow, they're built on first use and cached.
// NOTE: Bounded by the names of the registered locales (the `locales` addon builds at most 512 out of `Intl`).
export const cache: Record<string, Intl.RelativeTimeFormat | Intl.NumberFormat | string> =
  Object.create(null);

/**
 * The name `Intl.RelativeTimeFormat` writes a locale's words in, cached (`yuga.$.intlName`): `"en"`
 * for a locale it has no data for. The words are the same in every calendar, a locale's name has
 * none (the chronology is apart, `yugajs/addons/chronology`).
 *
 * NOTE: perf, `supportedLocalesOf` takes about 700 ns.
 */
export const intlNameOf = (name: string): string =>
  <string>(cache[`i ${name}`] ??= intlName(name, Intl.RelativeTimeFormat));

/**
 * The cached `Intl.RelativeTimeFormat` of a locale, `auto` says "yesterday" and "tomorrow" for a
 * day (`numeric: "auto"`). Throws for a name `Intl` rejects, see `intlNameOf`.
 */
export const rtfOf = (name: string, auto?: boolean): Intl.RelativeTimeFormat =>
  <Intl.RelativeTimeFormat>(
    (cache[`r${auto ? "a" : ""} ${name}`] ??= new Intl.RelativeTimeFormat(
      name,
      auto ? { numeric: "auto" } : undefined
    ))
  );

/**
 * The words of a day (`numeric: "auto"`) as CLDR writes them: Apple's data (Safari on macOS) joins
 * Swedish's "i dag", "i morgon" and "i går", has Hindi's tomorrow as "आने वाला कल" ("कल"), and
 * Punjabi's and Urdu's yesterday as their tomorrow.
 *
 * @internal
 */
// cspell:disable
export const dayWord = (text: string, name = "", isPast?: boolean): string =>
  text
    .replace(/^i(?=dag|morgon|går)/, "i ")
    .replace("आने वाला ", "")
    // NOTE: Punjabi's and Urdu's yesterday is "ਬੀਤਿਆ ਕੱਲ੍ਹ" and "گزشتہ کل" in CLDR, Apple's is the same word as their tomorrow.
    .replace(/^(?:ਕੱਲ੍ਹ|کل)$/, (word) =>
      isPast && /^(pa|ur)\b/i.test(name) ? (word === "کل" ? "گزشتہ " : "ਬੀਤਿਆ ") + word : word
    );
// cspell:enable
