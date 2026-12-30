/**
 * The `Intl.DateTimeFormat`s of the addons' texts (`formatRange`'s, and a date's `toLocaleString`
 * with the `locales` addon), by a key of the locale and the settings, at most 1000.
 *
 * NOTE: perf, building a formatter takes about 40 µs.
 */
const formats = new Map<string, Intl.DateTimeFormat>();

/**
 * The formatter of a key, made by `make` the first time.
 */
export const cached = (key: string, make: () => Intl.DateTimeFormat): Intl.DateTimeFormat => {
  let format = formats.get(key);

  if (!format) {
    format = make();
    if (formats.size > 999) formats.clear();
    formats.set(key, format);
  }

  return format;
};
