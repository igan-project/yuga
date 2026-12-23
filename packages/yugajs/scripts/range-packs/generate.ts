// NOTE: Makes the range packs (`src/range/*.ts`) out of the probes of the engines (`probe.ts`): the
// patterns of CLDR (what Node.js writes, its ICU) for every range, as the characters of
// `src/addons/interval/range.ts`, and for each locale the patterns and names where an engine writes
// something else. The text of Firefox, Chromium and both WebKits is made the text of Node.js.
import type * as Range from "../../src/addons/interval/range.ts";
import { chainOf, hourPeriodLocales, options, pairs, periodNames, tagOf, tags } from "./options.ts";
import type { Part, Probe, RawProbe } from "./probe.ts";

/**
 * The module of the range patterns, `src/addons/interval/range.ts`: what writes the text of a
 * pattern.
 */
export type Patterns = Pick<typeof Range, "difference" | "keyOf" | "patternText">;

/**
 * What the engines answered: Node.js (the reference), the two WebKits (their parts too) and the
 * text of Firefox and Chromium.
 */
export type Probes = {
  node: Probe;
  mac: Probe;
  linux: Probe;
  firefox: RawProbe;
  chromium: RawProbe;
};

/**
 * A pattern of a pack for a locale and a key (the style and the place the dates differ the most),
 * as the characters each part of the text can be, the first of them taken.
 */
type Item = { lit: string; set?: undefined } | { lit?: undefined; set: string[] };
type Written = { items: Item[]; pat: string; ks: string[] };

/**
 * The places the dates differ the most in a key of a pack are the letters of this, in the order of
 * `difference`.
 */
const places = ["y", "M", "d", "a", "h", "m", "s"];

/**
 * The text of a probe with the spaces of the engines alike: no. A narrow no-break space or a thin
 * space isn't a difference to make a pattern for (the packs write the same literal).
 */
const spaced = (text: string): string => text.replace(/[   ]/g, " ");

const thin = (text: string): string => text.replace(/ /g, " ");

/**
 * The characters a part of the text can be, by its type (the first of those that write it is used).
 */
const candidates: { [type: string]: string[] } = {
  year: ["1", "2"],
  month: ["3", "4", "5", "6", "7"],
  day: ["D", "E"],
  weekday: ["W", "X"],
  hour: ["H", "I", "J", "K"],
  minute: ["N"],
  second: ["S"],
  era: ["G"],
  dayPeriod: ["P"],
};

const escape = (text: string): string => text.replace(/[\\0-9A-Z]/g, (char) => `\\${char}`);

const formats = new Map<string, Intl.DateTimeFormat>();

const formatOf = (locale: string, name: string): Intl.DateTimeFormat => {
  const key = `${locale} ${name}`;
  let own = formats.get(key);

  if (!own) {
    own = new Intl.DateTimeFormat(tagOf(locale), { ...options[name], timeZone: "UTC" });
    formats.set(key, own);
  }

  return own;
};

/**
 * The patterns of every locale, by the key of a pack (`style:place`), that write the text of
 * Node.js, with the probe keys each is for.
 */
const patternsOf = (
  node: Probe,
  { difference, keyOf, patternText }: Patterns
): { [locale: string]: { [key: string]: Written } } => {
  const out: { [locale: string]: { [key: string]: Written } } = {};
  const failed: { [reason: string]: number } = {};
  const fail = (reason: string) => (failed[reason] = (failed[reason] ?? 0) + 1);

  for (const locale of tags) {
    const own: { [key: string]: Written } = (out[locale] = {});

    for (const name of Object.keys(options))
      for (const [pair, [first, last]] of Object.entries(pairs)) {
        const probe = `${locale}|${name}|${pair}`;
        const answer = node.ranges[probe];

        if (!answer) continue;

        const format = formatOf(locale, name);
        const option = name === "default" ? undefined : options[name];
        const resolved = format.resolvedOptions();
        const start = Date.parse(first);
        const end = Date.parse(last);
        const style = keyOf(resolved, option);

        if (!style) {
          fail("no key");
          continue;
        }

        const key = `${style}:${places[difference("UTC", resolved.calendar, start, end)]}`;
        const parts = answer[1].map(([type, value, source]): Part => [
          type,
          type === "literal" ? thin(value) : value,
          source,
        ]);
        const values: { [type: string]: string[] } = {};

        for (const [type, value] of parts)
          if (type !== "literal") (values[type] ??= []).push(value);

        const items: Item[] = [];
        const seen: { [type: string]: number } = {};
        const prefer = resolved.hourCycle === "h12" ? ["H", "I", "J", "K"] : ["J", "K", "H", "I"];
        let bad = false;

        for (const [type, value] of parts) {
          if (type === "literal") {
            items.push({ lit: escape(value) });
            continue;
          }

          let choices = candidates[type];

          if (!choices) {
            bad = true;
            break;
          }

          if (type === "hour") choices = prefer;
          if (type === "dayPeriod" && hourPeriodLocales.has(locale)) choices = ["Q"];
          if (type === "weekday") choices = /^\.F|E4/.test(key) ? ["X", "W"] : ["W", "X"];

          seen[type] = (seen[type] ?? 0) + 1;

          const texts = values[type]!;
          const set = choices.filter((token) =>
            texts
              .map((_, at) =>
                patternText(
                  format,
                  at ? end : start,
                  at ? end : start,
                  new Proxy(
                    {},
                    {
                      get: (_target, field) =>
                        field === style
                          ? `${"|".repeat(6)}${token}`
                          : field === "P" || field === "n" || field === "c" || field === "Q"
                            ? undefined
                            : token,
                    }
                  ),
                  option
                )
              )
              .every((text, at) =>
                token === "Q"
                  ? text?.toLowerCase() === texts[at]!.toLowerCase()
                  : text === texts[at]
              )
          );

          if (!set.length) {
            bad = true;
            fail("token");
            break;
          }

          items.push({ set });
        }

        if (bad) continue;

        const previous = own[key];
        let merged = items;

        if (previous) {
          if (
            previous.items.length !== items.length ||
            previous.items.some(
              (item, at) =>
                (item.lit !== undefined) !== (items[at]!.lit !== undefined) ||
                (item.lit !== undefined && item.lit !== items[at]!.lit)
            )
          ) {
            fail("conflict-structure");
            continue;
          }

          merged = items.map((item, at): Item =>
            item.lit !== undefined
              ? item
              : { set: item.set.filter((token) => previous.items[at]!.set!.includes(token)) }
          );

          if (merged.some((item) => item.set && !item.set.length)) {
            fail("conflict-token");
            continue;
          }
        }

        const pat = merged.map((item) => item.lit ?? item.set![0]).join("");
        const names = hourPeriodLocales.has(locale) && periodNames[locale];
        const got = patternText(
          format,
          start,
          end,
          {
            [style]: `${"|".repeat(difference("UTC", resolved.calendar, start, end))}${pat}`,
            ...(names ? { Q: names } : {}),
          },
          option
        );

        if (got !== parts.map((part) => part[1]).join("")) {
          fail("verify");
          continue;
        }

        own[key] = { items: merged, pat, ks: [...(previous?.ks ?? []), probe] };
      }
  }

  console.log("patterns that failed:", failed);

  return out;
};

/**
 * The packs of every locale that has one, by the key of a pack (`style:place`, the old shape of a
 * value) or the name of a map (`5`, `P`, `n`, `c`), from the probes of the other engines.
 */
const packsOf = (
  probes: Probes,
  out: { [locale: string]: { [key: string]: Written } }
): { [locale: string]: { [key: string]: string } } => {
  const node = probes.node.ranges;
  const engines: { [engine: string]: { [key: string]: string } } = {};
  const parts: { [engine: string]: Probe["ranges"] } = {
    mac: probes.mac.ranges,
    linux: probes.linux.ranges,
  };

  for (const engine of ["mac", "linux"])
    engines[engine] = Object.fromEntries(
      Object.entries(parts[engine]!).map(([key, [text]]) => [key, text])
    );

  engines["firefox"] = probes.firefox.ranges;
  engines["chromium"] = probes.chromium.ranges;

  // NOTE: A locale Chromium's ICU has no data for is a different text at nearly every range: it
  // isn't made right, those locales' packs are for the other engines.
  const wrong: { [locale: string]: number } = {};

  for (const key in node)
    if (spaced(engines["chromium"]![key]!) !== spaced(thin(node[key]![0])))
      wrong[key.split("|")[0]!] = (wrong[key.split("|")[0]!] ?? 0) + 1;

  const chromiumBad = new Set(Object.keys(wrong).filter((locale) => wrong[locale]! >= 80));

  // NOTE: The probe keys an engine writes differently from Node.js, by locale.
  const need: { [locale: string]: Set<string> } = {};

  for (const key in node) {
    const locale = key.split("|")[0]!;

    for (const engine of ["mac", "linux", "firefox", "chromium"]) {
      if (engine === "chromium" && chromiumBad.has(locale)) continue;

      if (spaced(engines[engine]![key]!) !== spaced(thin(node[key]![0])))
        (need[locale] ??= new Set()).add(key);
    }
  }

  const packKeyOf: { [probe: string]: string } = {};

  for (const locale in out)
    for (const key in out[locale])
      for (const probe of out[locale]![key]!.ks) packKeyOf[probe] = key;

  const unrepresented: { [locale: string]: number } = {};
  const needKeys: { [locale: string]: Set<string> } = {};

  for (const locale in need) {
    needKeys[locale] = new Set();

    for (const probe of need[locale]!) {
      const key = packKeyOf[probe];

      if (key) needKeys[locale].add(key);
      else unrepresented[locale] = (unrepresented[locale] ?? 0) + 1;
    }
  }

  console.log("probe keys without a pattern, by locale:", unrepresented);

  const FP = { node: probes.node.fields, mac: probes.mac.fields, linux: probes.linux.fields };
  const conflicts: unknown[][] = [];

  /**
   * The maps of a locale: the field texts where an engine writes another (`3` to `7`, `W`, `X` as
   * the engine's text > CLDR's), the numbering system and calendar when they differ, and the day
   * periods (`P` is the one of most formats, `P<style>` those that differ).
   */
  const mapsOf = (locale: string): { [name: string]: string | { [engine: string]: string } } => {
    const res: { [name: string]: string | { [engine: string]: string } } = {};
    const add = (token: string, engine: string | undefined, text: string) => {
      if (engine === text) return;

      const map = (res[token] ??= {}) as { [engine: string]: string };

      if (engine === undefined) return;
      if (map[engine] !== undefined && map[engine] !== text)
        conflicts.push([locale, token, engine, map[engine], text]);
      else map[engine] = text;
    };
    const reference = FP.node[locale];
    const styled: { [style: string]: { [engine: string]: { [text: string]: number } } } = {};

    if (!reference) return res;

    for (const engine of ["mac", "linux"] as const) {
      const own = FP[engine][locale]!;

      for (const token in reference.t) {
        if (own.cal !== reference.cal && "34567".includes(token)) continue;

        reference.t[token]!.forEach((text, at) => add(token, own.t[token]![at], text));
      }

      for (const name in reference.P) {
        const style = (packKeyOf[`${locale}|${name}|sameMonth`] ?? "").split(":")[0]!;

        reference.P[name]!.forEach((text, at) => {
          const engineText = own.P[name]![at]!;
          const count = ((styled[style] ??= {})[engineText] ??= {});

          count[text] = (count[text] ?? 0) + 1;
        });
      }

      if (own.nu !== reference.nu) res["n"] = reference.nu;
      if (own.cal !== reference.cal) res["c"] = reference.cal;
    }

    // NOTE: The text of CLDR for the day period an engine writes is the one most formats have, the
    // formats that have another keep their own.
    const styles = Object.keys(styled);
    const tally: { [engine: string]: { [text: string]: number } } = {};

    for (const style of styles)
      for (const engine in styled[style]!)
        for (const text in styled[style]![engine]!)
          (tally[engine] ??= {})[text] =
            (tally[engine]![text] ?? 0) + styled[style]![engine]![text]!;

    const common: { [engine: string]: string } = {};

    for (const engine in tally)
      common[engine] = Object.entries(tally[engine]!).toSorted((a, b) => b[1] - a[1])[0]![0];

    const global = Object.fromEntries(
      Object.entries(common).filter(([engine, text]) => engine !== text)
    );

    if (Object.keys(global).length) res["P"] = global;

    for (const style of styles) {
      const own: { [engine: string]: string } = {};

      for (const engine in styled[style]!) {
        const texts = Object.entries(styled[style]![engine]!).toSorted((a, b) => b[1] - a[1]);

        if (texts[0]![0] !== common[engine]) own[engine] = texts[0]![0];
      }

      if (Object.keys(own).length) res[`P${style}`] = own;
    }

    return res;
  };

  const packs: { [locale: string]: { [key: string]: string } } = {};

  const ownOf = (locale: string): { [key: string]: string } => {
    const own: { [key: string]: string } = {};

    for (const key of needKeys[locale] ?? []) own[key] = out[locale]![key]!.pat;

    const maps = mapsOf(locale);
    const used = new Set<string>();

    for (const key in own) {
      const pattern = own[key]!;

      for (let at = 0; at < pattern.length; at++)
        if (pattern[at] === "\\") at++;
        else used.add(pattern[at]!);
    }

    if (used.has("Q") && periodNames[locale] !== undefined) own["Q"] = periodNames[locale];

    for (const token in maps) {
      if (token !== "n" && token !== "c" && !used.has(token[0]!)) continue;

      const map = maps[token]!;

      own[token] =
        typeof map === "string"
          ? map
          : Object.entries(map)
              .map(([engine, text]) => `${engine}>${text}`)
              .join("|");
    }

    return own;
  };

  // NOTE: Would the pack, the one of the locale's parent as it is, make every engine write the
  // locale's text?
  const fits = (locale: string, pack: { [key: string]: string }): boolean => {
    for (const key in out[locale]) {
      const want = out[locale]![key]!.pat;
      const got = pack[key];

      if (
        [...(needKeys[locale] ?? [])].includes(key)
          ? got !== want
          : got !== undefined && got !== want
      )
        return false;
    }

    const mine = ownOf(locale);

    for (const token of new Set([...Object.keys(mine), ...Object.keys(pack)]))
      if (token.length === 1 && pack[token] !== mine[token]) return false;

    return true;
  };

  const sorted = tags.toSorted(
    (a, b) => a.split("-").length - b.split("-").length || a.localeCompare(b)
  );

  for (const locale of sorted) {
    const parent = chainOf(locale)
      .slice(1)
      .find((name) => packs[name] !== undefined);
    const own = ownOf(locale);

    if (parent !== undefined && fits(locale, packs[parent]!)) continue;

    if (Object.keys(own).length) packs[locale] = own;
    else if (parent !== undefined) packs[locale] = {};
  }

  console.log("conflicts between the day periods of engines:", conflicts.length);

  return packs;
};

/**
 * The text of the files of `src/range`, by the file name: a pack as `{ range: { key: value } }`,
 * the patterns of a style as the choices by the place the dates differ the most (a pattern the same
 * as the one before it is `~`, the empty ones last are left out), without the styles in `dropped`.
 * It isn't formatted: the formatter of the repository does that.
 */
export const generate = (
  probes: Probes,
  range: Patterns,
  dropped: string[]
): { [file: string]: string } => {
  const packs = packsOf(probes, patternsOf(probes.node, range));
  const files: { [file: string]: string } = {};
  const made: { [tag: string]: true } = {};

  for (const tag of Object.keys(packs).toSorted(
    (a, b) => a.split("-").length - b.split("-").length || (a < b ? -1 : 1)
  )) {
    const styles = new Map<string, string[]>();
    const extra: [string, string][] = [];

    for (const [key, value] of Object.entries(packs[tag]!).toSorted(([a], [b]) =>
      a < b ? -1 : 1
    )) {
      const colon = key.indexOf(":");

      if (colon < 0) {
        extra.push([key, value]);
        continue;
      }

      const style = key.slice(0, colon);

      if (dropped.includes(style)) continue;
      if (!styles.has(style)) styles.set(style, Array(places.length).fill(""));

      styles.get(style)![places.indexOf(key.slice(colon + 1))] = value;
    }

    const lines: [string, string][] = [];

    for (const [style, choices] of styles)
      lines.push([
        style,
        choices
          .map((value, at) => (value && value === choices[at - 1] ? "~" : value))
          .join("|")
          .replace(/\|+$/, ""),
      ]);

    lines.push(...extra);

    // NOTE: A pack the dropped styles left empty is no file, unless it is there to have the locale
    // not take the pack of a locale before it in its chain.
    if (
      !lines.length &&
      !chainOf(tag)
        .slice(1)
        .some((name) => name in made)
    )
      continue;

    made[tag] = true;
    files[`${tag}.ts`] =
      `import { type yuga } from "yugajs";\n\nexport default <yuga.RangePack>{\n  range: {\n${lines
        .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
        .join("\n")}\n  },\n};\n`;
  }

  return files;
};
