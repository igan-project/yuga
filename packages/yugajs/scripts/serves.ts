// NOTE: The tags a pack of a parent serves, from CLDR's parent locales: `serves` of the packs.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { parentLocale }: { parentLocale: Record<string, string> } =
  require("cldr-core/supplemental/parentLocales.json").supplemental.parentLocales;

/**
 * The names the locales addon reads in a tag itself (see `derive`), lowercase.
 */
const namesOf = (tag: string): string[] => {
  const { language, script, region } = new Intl.Locale(tag).maximize();
  const own = new Intl.Locale(language).maximize().script === script;

  const short = `${language}-${region}`;
  const isShort =
    new Intl.Locale(tag).region && new Intl.Locale(short).maximize().script === script;

  return [tag, `${language}-${script}-${region}`, `${language}-${script}`]
    .concat(isShort ? [short] : [])
    .concat(own ? [language] : [])
    .map((name) => name.toLowerCase());
};

/**
 * The tags the pack of `tag` is for in CLDR's chain that they don't name themselves, separated by
 * spaces (empty when there are none).
 */
export const servesOf = (tag: string, chainOf: (tag: string) => string[]): string =>
  Object.entries(parentLocale)
    .filter(([child, parent]) => parent !== "und" && child !== "ht")
    .map(([child]) => child)
    .filter(
      (child) =>
        !namesOf(child).includes(tag.toLowerCase()) &&
        chainOf(child).some((name) => name.toLowerCase() === tag.toLowerCase())
    )
    .toSorted()
    .join(" ");
