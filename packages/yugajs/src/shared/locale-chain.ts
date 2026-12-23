import parents from "./parent-locales.js";

/**
 * CLDR's parent of a locale that isn't its truncation (`parents`: `en-AU` is `en-001`, not `en`),
 * keyed by the locale. Built on the first use.
 */
let table: Map<string, string> | undefined;

const parentOf = (id: string): string | undefined => {
  table ??= new Map(
    Object.entries(parents).flatMap(([parent, children]) =>
      children.split(" ").map((child): [string, string] => [child, parent])
    )
  );

  return table.get(id);
};

/**
 * Walks CLDR's chain of a tag, the names its data may be kept under in the order CLDR looks them
 * up, and appends them to `names`.
 */
const walk = (tag: string, names: string[]): void => {
  const own = new Intl.Locale(tag);
  const likely = own.maximize();
  const pieces = [likely.language, likely.script, likely.region].filter(
    (piece) => piece !== undefined
  );
  const isLikely = (code: string): boolean =>
    new Intl.Locale(code).maximize().script === likely.script;
  // NOTE: The language and region (`de-AT`, `ar-EG`, `zh-TW`) of the same locale names the data of a region.
  const short = `${pieces[0]}-${pieces.at(-1)}`;
  const isShort = own.region && pieces.length > 2 && isLikely(short);

  if (isShort) names.push(short);

  // NOTE: Parents are looked up by the region, then the script (`hi-Latn`), then the language (`nb`).
  for (let length = pieces.length; length; length--) {
    const name = pieces.slice(0, length).join("-");
    const next =
      length === 3
        ? own.region
          ? (parentOf(short) ?? parentOf(name))
          : undefined
        : parentOf(name);

    // NOTE: The language alone is the data of its own script only: `az-Cyrl` isn't Latin Azerbaijani's,
    // `pa-Arab` isn't the default script of `pa`.
    if (length !== 1 || isLikely(name)) names.push(name);

    if (next) return walk(next, names);
  }
};

/**
 * The chain a tag's locale data (a pack, a table entry) is looked up by, most specific first: the
 * tag with its likely script and region and the ones it truncates to, where each locale with a
 * parent of CLDR's (`en-AU`'s is `en-001`, `es-MX`'s `es-419`, `pt-AO`'s `pt-PT`, see
 * `supplemental/parentLocales.json`) continues with the parent's chain instead of its language, and
 * the chain ends in the language (of its script). The same for every engine, whatever data it has.
 * Throws for a tag `Intl.Locale` rejects (a caller of the public API has `Intl` throw for it first,
 * or catches).
 *
 * NOTE: An extension (`-u-ca-gregory`) or a private use part (`-x-foo`) of the tag isn't in the
 * names.
 *
 * @example
 *   chainOf("en-KE"); // ["en-KE", "en-Latn-KE", "en-001", "en-Latn-001", "en-Latn", "en"]
 */
export const chainOf = (tag: string): string[] => {
  const names: string[] = [];

  walk(tag, names);

  return [...new Set(names)];
};
