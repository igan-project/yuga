// NOTE: perf, building a formatter to read the locale it resolves to is slow, a name is resolved once
// (bounded, the names are the caller's).
const ancestors = new Map<string, string>();

/**
 * Forgets the names resolved (a test's engine changes).
 *
 * @internal
 */
export const resetAncestors = (): void => {
  ancestors.clear();
  parents.clear();
};

// NOTE: CLDR's parents of the tags given packs, from the lists of the packs (`serves`): bounded by
// those lists, only a listed tag is kept.
const parents = new Map<string, string[]>();

/**
 * Keeps the parents the packs of a tag name, the nearest first.
 */
export const learn = (tag: string, found: string[]): void => {
  // NOTE: perf, the same packs again (an app that chooses them for each request) keep the names.
  if (!found.length || parents.get(tag.toLowerCase())?.join() === found.join()) return;

  parents.set(tag.toLowerCase(), found);
  ancestors.clear();
};

const has = (tag: string): boolean =>
  new Intl.DateTimeFormat(tag).resolvedOptions().locale.toLowerCase() === tag.toLowerCase();

/**
 * The locale `Intl` formats a name in, when it knows it: the name's own data, or (an older ICU
 * doesn't know the region, `en-FR`) the data of its nearest CLDR ancestor (`en-150`, see `chainOf`)
 * rather than the language's (`en` is the United States'). The name keeps its extensions. The
 * language alone is no ancestor to name, `Intl` falls back to it by itself, and a script is one
 * only for a name that has a script (`yue-Hant-CN`'s `yue-Hant`, not `zh-US`'s `zh-Hant`). An
 * engine that has the data resolves the name itself and keeps it.
 *
 * NOTE: A region `Intl` has no data of falls back to CLDR's parent where an engine would pick the
 * language (`pt-FR` is `pt-PT`, `es-JP` is `es-419`).
 */
export const ancestorOf = (name: string): string => {
  let found = ancestors.get(name);

  if (!found) {
    const [base = name] = name.split(/-(?=[0-9a-z]-)/i);
    // NOTE: A name with a script truncates without the data of parents (`yue-Hant-CN` is
    // `yue-Hant`), the language alone is no ancestor to name, `Intl` falls back to it by itself.
    // NOTE: The language and region are the same locale only of their likely script (`zh-CN` isn't
    // `zh-Hant-CN`'s). A script written in lowercase (a lowercased name) gives no language-script.
    const [, language, script, region] =
      /^([a-z]+)-([a-z]{4})(?:-([a-z]{2}|\d{3}))?/i.exec(base) ?? [];
    const short = `${language}-${region}`;
    const truncated = script
      ? [
          region &&
            new Intl.Locale(short).maximize().script?.toLowerCase() === script.toLowerCase() &&
            short,
          /^[A-Z]/.test(script) && `${language}-${script}`,
        ]
      : [];
    const own = has(base)
      ? base
      : ([...(parents.get(base.toLowerCase()) ?? []), ...truncated].find(
          (tag) => tag && tag !== base && has(tag)
        ) ?? base);

    if (ancestors.size > 512) ancestors.clear();

    ancestors.set(name, (found = own + name.slice(base.length)));
  }

  return found;
};
