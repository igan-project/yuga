import { chainOf } from "../../shared/locale-chain.js";

// NOTE: perf, building a formatter to read the locale it resolves to is slow, a name is resolved once
// (bounded, the names are the caller's).
const ancestors = new Map<string, string>();

const has = (tag: string): boolean =>
  new Intl.DateTimeFormat(tag).resolvedOptions().locale.toLowerCase() === tag.toLowerCase();

/**
 * The locale `Intl` formats a name in, when it knows it: the name's own data, or (an older ICU
 * doesn't know the region, `en-FR`) the data of its nearest CLDR ancestor (`en-150`, see `chainOf`)
 * rather than the language's (`en` is the United States'). The name keeps its extensions. The
 * language alone is no ancestor to name, `Intl` falls back to it by itself.
 */
export const ancestorOf = (name: string): string => {
  let found = ancestors.get(name);

  if (!found) {
    const [base = name] = name.split(/-(?=[0-9a-z]-)/i);
    const own = has(base)
      ? base
      : (chainOf(base).find((tag) => tag !== base && tag.includes("-") && has(tag)) ?? base);

    if (ancestors.size > 512) ancestors.clear();

    ancestors.set(name, (found = own + name.slice(base.length)));
  }

  return found;
};
