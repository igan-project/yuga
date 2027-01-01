// NOTE: Makes the date packs (`src/locale/date/*.ts`) out of the probes of the engines (`probe.ts`): the
// patterns of CLDR (what Node.js writes, its ICU) for every range, as the characters of
// `src/shared/date-pattern.ts`, and for each locale the patterns and names where an engine writes
// something else. The text of Firefox, Chromium and both WebKits is made the text of Node.js.
import type * as Range from "../../src/shared/thin-space.ts";
import type * as Pattern from "../../src/shared/date-pattern.ts";
import {
  hourPeriodLocales,
  latePairs,
  options,
  pairs,
  periodNames,
  tagOf,
  tags,
  widthPairs,
} from "./options.ts";
import { servesOf } from "../serves.ts";
import type { Probe, RawProbe } from "./probe.ts";

/**
 * The module of the range patterns, `src/shared/thin-space.ts`: what writes the text of a pattern.
 */
export type Patterns = Pick<typeof Range, "thinKey" | "thinOf"> &
  Pick<typeof Pattern, "difference" | "keyOf" | "patternText">;

/**
 * The chain a tag's locale data is looked up by (\`chainOf\` of \`src/shared/locale-chain.ts\`).
 */
export type Chain = (tag: string) => string[];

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
 * The characters a part of the text can be, by its type (the first of those that write it is used).
 */
const candidates: { [type: string]: string[] } = {
  year: ["1", "2"],
  month: ["3", "4", "5", "6", "7", "9", "0", "M"],
  day: ["D", "E"],
  weekday: ["W", "X", "8"],
  hour: ["H", "I", "J", "K"],
  minute: ["N", "O"],
  second: ["S"],
  era: ["G"],
  dayPeriod: ["P", "B"],
  timeZoneName: ["Z", "V"],
  fractionalSecond: ["F"],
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

  // NOTE: Whether a letter writes a field of a date as `text`, by the library's own `patternText`.
  const writes = (
    format: Intl.DateTimeFormat,
    date: number,
    token: string,
    style: string,
    option: Intl.DateTimeFormatOptions | undefined,
    text: string
  ): boolean => {
    const got = patternText(
      format,
      date,
      date,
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
    );

    return token === "Q" ? got?.toLowerCase() === text.toLowerCase() : got === text;
  };

  // NOTE: The dates of a probe can be written by letters of more than one width (`5` and `6` in
  // May). The ones that write the most of Node.js's text for the other ranges of the same place
  // are kept, so a text no letter writes (a padding no width has) doesn't decide the others.
  const byWidth = (
    format: Intl.DateTimeFormat,
    items: Item[],
    parts: Probe["ranges"][string][1],
    depth: number,
    style: string,
    option: Intl.DateTimeFormatOptions | undefined,
    calendar: string
  ): void => {
    if (!items.some((item) => item.set && item.set.length > 1)) return;

    // NOTE: Most pairs of a place are written the same way: what was kept for the first of them is
    // kept for the others, the dates of `widthPairs` aren't written again.
    const kept = `${JSON.stringify([
      format.resolvedOptions(),
      depth,
      style,
      option,
      calendar,
      parts.map(([type, value]) => (type === "literal" ? value : [type])),
      items.map((item) => item.set),
    ])}`;
    const before = widths.get(kept);

    if (before) {
      for (const [at, set] of before.entries()) if (set) items[at]!.set = set;

      return;
    }

    const scores = items.map(() => new Map<string, number>());

    for (const [start, end] of widthPairs) {
      if (difference("UTC", calendar, start, end) !== depth) continue;

      const own = format.formatRangeToParts(start, end);

      // NOTE: A range written another way (another day period, say) says nothing of this one.
      if (
        own.length !== parts.length ||
        own.some(
          ({ type, value }, at) =>
            type !== parts[at]![0] || (type === "literal" && value !== parts[at]![1])
        )
      )
        continue;

      const seen: { [type: string]: boolean } = {};

      for (const [at, { type, value }] of own.entries()) {
        const { set } = items[at]!;

        if (!set) continue;

        const date = seen[type] ? end : start;

        seen[type] = true;

        if (set.length > 1)
          for (const token of set)
            if (writes(format, date, token, style, option, value))
              scores[at]!.set(token, (scores[at]!.get(token) ?? 0) + 1);
      }
    }

    for (const [at, item] of items.entries()) {
      if (!item.set || !scores[at]!.size) continue;

      const best = Math.max(...scores[at]!.values());

      item.set = item.set.filter((token) => scores[at]!.get(token) === best);
    }

    widths.set(
      kept,
      items.map((item) => item.set)
    );
  };
  const widths = new Map<string, (string[] | undefined)[]>();

  for (const locale of tags) {
    const own: { [key: string]: Written } = (out[locale] = {});

    // NOTE: One locale's at a time, the keys of all of them are more than the heap.
    widths.clear();

    for (const name of Object.keys(options))
      for (const [pair, [first, last]] of Object.entries(pairs)) {
        const probe = `${locale}|${name}|${pair}`;
        const answer = node.ranges[probe];

        if (!answer) continue;

        const { timeStyle, second, fractionalSecondDigits } = options[name]!;

        // NOTE: Seconds are a range within a minute, one moment's pattern would write its start
        // alone.
        if (
          pair === "moment" &&
          (second || fractionalSecondDigits || (timeStyle && timeStyle !== "short"))
        )
          continue;

        // NOTE: The Hebrew calendar and fractions of a second have patterns for the pairs of one
        // grid entry each alone: the others' are further from Node.js's text than the engines' own.
        if ((name === "hebrew" || name === "fraction") && latePairs.has(pair)) continue;

        const format = formatOf(locale, name);
        const option = name === "default" ? undefined : options[name];
        const resolved = format.resolvedOptions();

        // NOTE: Hours of 0 to 11 (`en-JP` with `hour12`) are no token's, the engine's text stays.
        if (resolved.hourCycle === "h11") continue;

        const start = Date.parse(first);
        const end = Date.parse(last);
        const style = keyOf(resolved, option);

        if (!style) {
          fail("no key");
          continue;
        }

        const depth = difference("UTC", resolved.calendar, start, end);
        const key = `${style}:${places[depth]}`;

        const parts = answer[1];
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

          // NOTE: V8 crashes (a fatal error) on the long month with a year in the Hebrew calendar of Telugu.
          if (name === "hebrew") choices = choices.filter((token) => token !== "7");
          if (type === "hour") choices = prefer;
          // NOTE: `M` is for a month with an era (Greek): elsewhere it passes patterns (the Hebrew
          // calendar's) that engines write apart.
          if (!option?.era) choices = choices.filter((token) => token !== "M");
          if (type === "dayPeriod" && hourPeriodLocales.has(locale)) choices = ["Q"];
          if (type === "weekday") choices = /^\.F|E4/.test(key) ? ["X", "W", "8"] : ["W", "X", "8"];

          seen[type] = (seen[type] ?? 0) + 1;

          const texts = values[type]!;
          const set = choices.filter((token) =>
            texts.every((text, at) => writes(format, at ? end : start, token, style, option, text))
          );

          if (!set.length) {
            bad = true;
            fail(`token ${type} ${name}`);
            break;
          }

          items.push({ set });
        }

        if (bad) continue;

        byWidth(format, items, parts, depth, style, option, resolved.calendar);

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

        const pat = merged.map((item) => item.lit ?? item.set[0]).join("");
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
  out: { [locale: string]: { [key: string]: Written } },
  thins: { [locale: string]: string },
  chainOf: Chain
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

  // NOTE: What the library writes for an engine's text where its pack has no pattern: the text with
  // the dash between thin spaces where the pack's `t` says so (`thinOf`, checked against Node.js's
  // text for every probe by `thinsOf`: it is where Node.js writes them).
  const written = (engine: string, key: string): string => {
    const text = engines[engine]![key]!;

    return node[key]![0].includes("\u2009\u2013\u2009")
      ? text.replaceAll(" \u2013 ", "\u2009\u2013\u2009")
      : text;
  };

  // NOTE: A locale Chromium's ICU has no data for is a different text at nearly every range: it
  // isn't made right, those locales' packs are for the other engines.
  const wrong: { [locale: string]: number } = {};
  const total: { [locale: string]: number } = {};

  for (const key in node) {
    const locale = key.split("|")[0]!;

    total[locale] = (total[locale] ?? 0) + 1;
    if (written("chromium", key) !== node[key]![0]) wrong[locale] = (wrong[locale] ?? 0) + 1;
  }

  const chromiumBad = new Set(
    Object.keys(wrong).filter((locale) => wrong[locale]! >= total[locale]! / 5)
  );

  // NOTE: The probe keys an engine writes differently from Node.js, by locale.
  const need: { [locale: string]: Set<string> } = {};

  for (const key in node) {
    const locale = key.split("|")[0]!;

    for (const engine of ["mac", "linux", "firefox", "chromium"]) {
      if (engine === "chromium" && chromiumBad.has(locale)) continue;

      if (written(engine, key) !== node[key]![0]) (need[locale] ??= new Set()).add(key);
    }
  }

  const packKeyOf: { [probe: string]: string } = {};

  for (const locale in out)
    for (const key in out[locale]) for (const probe of out[locale][key]!.ks) packKeyOf[probe] = key;

  // NOTE: The places an engine writes apart in a month or an hour the pairs don't have.
  const months = {
    mac: probes.mac.months,
    linux: probes.linux.months,
    firefox: probes.firefox.months,
    chromium: probes.chromium.months,
  };
  const styleOf: { [own: string]: string } = {};

  for (const probe in packKeyOf) {
    const [locale, name] = probe.split("|");

    styleOf[`${locale}|${name}`] = packKeyOf[probe]!.split(":")[0]!;
  }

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

  for (const [own, hash] of Object.entries(probes.node.months)) {
    const [locale, name, place] = own.split("|") as [string, string, string];
    const key = `${styleOf[`${locale}|${name}`]}:${place}`;

    if (!out[locale]?.[key]) continue;

    for (const engine of ["mac", "linux", "firefox", "chromium"] as const) {
      if (engine === "chromium" && chromiumBad.has(locale)) continue;

      if (months[engine][own] !== hash) (needKeys[locale] ??= new Set()).add(key);
    }
  }

  console.log("probe keys without a pattern, by locale:", unrepresented);

  const FP = { node: probes.node.fields, mac: probes.mac.fields, linux: probes.linux.fields };
  const conflicts: [string, string, string, string, string][] = [];

  // NOTE: The fields of every engine's day, hour by hour.
  const hours = {
    mac: FP.mac,
    linux: FP.linux,
    firefox: probes.firefox.fields,
    chromium: probes.chromium.fields,
  };

  /**
   * The names of AM and PM (`Q`) of a locale an engine writes no day period in where Node.js does
   * (`ku-Latn-IQ`, which WebKit and Firefox count 24 hours in), none without such an engine.
   */
  const noPeriod = (locale: string): string | undefined => {
    const reference = FP.node[locale];

    if (!reference) return undefined;

    const missing = Object.entries(hours).some(
      ([engine, fields]) =>
        !(engine === "chromium" && chromiumBad.has(locale)) &&
        Object.entries(fields[locale]!.P).some(([name, texts]) =>
          texts.some((text, at) => !text && reference.P[name]![at])
        )
    );

    if (!missing) return undefined;

    // NOTE: The names of a format whose day period says no more than AM or PM.
    for (const texts of Object.values(reference.P)) {
      const [am, pm] = [0, 12].map(
        (from) => new Set(texts.filter((_, at) => at % 24 >= from && at % 24 < from + 12))
      );
      const [before] = am!;
      const [after] = pm!;

      if (am!.size === 1 && pm!.size === 1 && before && after && before !== after)
        return `AM>${before}|PM>${after}`;
    }

    return undefined;
  };

  /**
   * The style of the pattern a pack has for a locale's options, none without one.
   */
  const keyStyle = (locale: string, name: string): string | undefined =>
    Object.keys(pairs)
      .map((pair) => packKeyOf[`${locale}|${name}|${pair}`])
      .find(Boolean)
      ?.split(":")[0];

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
    const cored: typeof styled = {};
    const ownStyles = new Set(["zone", "period", "cycle"]);

    if (!reference) return res;

    // NOTE: By style, the day periods of an engine that are two of Node.js's within the hours of one
    // set of options (kok-Latn's night and morning in WebKit of Linux): no text is right for both.
    const two = new Set<string>();

    for (const engine of ["mac", "linux"] as const)
      for (const name in reference.P) {
        const style = keyStyle(locale, name);
        const seen = new Map<string, string>();

        FP[engine][locale]!.P[name]!.forEach((text, at) => {
          const want = reference.P[name]![at]!;

          if ((seen.get(text) ?? want) !== want) two.add(`${style} ${text}`);
          seen.set(text, want);
        });
      }

    for (const engine of ["mac", "linux"] as const) {
      const own = FP[engine][locale]!;

      for (const token in reference.t) {
        // NOTE: `3` and `4` are numbers, the library writes them itself in the digits asked
        // for: a map of them would undo a `numberingSystem` option.
        if ("34".includes(token) || (own.cal !== reference.cal && "56790".includes(token)))
          continue;

        reference.t[token]!.forEach((text, at) => add(token, own.t[token]![at], text));
      }

      for (const name in reference.P) {
        const style = keyStyle(locale, name);

        // NOTE: No pattern was made for the options (no key), nothing reads the names of its style.
        if (!style) continue;

        reference.P[name]!.forEach((text, at) => {
          const engineText = own.P[name]![at]!;

          // NOTE: No day period says nothing about the hour: one text for it would be written for
          // every hour of the day.
          if (!engineText || two.has(`${style} ${engineText}`)) return;

          const count = ((styled[style] ??= {})[engineText] ??= {});

          count[text] = (count[text] ?? 0) + 1;

          // NOTE: The options of the engine-only shapes (a time zone name, a day period, an hour cycle)
          // are the styles' own: they don't decide the names most formats have.
          if (!ownStyles.has(name)) {
            const core = ((cored[style] ??= {})[engineText] ??= {});

            core[text] = (core[text] ?? 0) + 1;
          }
        });
      }

      if (own.nu !== reference.nu) res["n"] = reference.nu;
      if (own.cal !== reference.cal) {
        res["c"] = reference.cal;
        // NOTE: The one locale the calendar is CLDR's of (see `cldrTag` in `date-writer.ts`).
        res["cl"] = locale;
      }
    }

    // NOTE: The text of CLDR for the day period an engine writes is the one most formats have, the
    // formats that have another keep their own.
    const styles = Object.keys(styled);
    const tally: { [engine: string]: { [text: string]: number } } = {};

    for (const style in cored)
      for (const engine in cored[style]!)
        for (const text in cored[style][engine]!)
          (tally[engine] ??= {})[text] = (tally[engine][text] ?? 0) + cored[style][engine][text]!;

    const common: { [engine: string]: string } = {};

    for (const engine in tally)
      common[engine] = Object.entries(tally[engine]!).toSorted((a, b) => b[1] - a[1])[0]![0];

    const global = Object.fromEntries(
      Object.entries(common).filter(([engine, text]) => engine !== text)
    );

    if (Object.keys(global).length) res["P"] = global;

    for (const style of styles) {
      const own: { [engine: string]: string } = {};

      // NOTE: The common names without the ones this style can't tell.
      const kept = Object.fromEntries(
        Object.entries(global).filter(([engine]) => !two.has(`${style} ${engine}`))
      );

      for (const engine in styled[style]!) {
        const texts = Object.entries(styled[style][engine]!).toSorted((a, b) => b[1] - a[1]);

        if (texts[0]![0] !== common[engine]) own[engine] = texts[0]![0];
      }

      // NOTE: A style's map is looked up instead of the common one, it has the common names too.
      if (Object.keys(own).length || Object.keys(kept).length < Object.keys(global).length)
        res[`P${style}`] = { ...kept, ...own };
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

    const names = (used.has("Q") ? periodNames[locale] : undefined) ?? noPeriod(locale);

    if (names !== undefined) own["Q"] = names;
    if (thins[locale]) own["t"] = thins[locale];

    for (const token in maps) {
      if (token !== "n" && token !== "c" && token !== "cl" && !used.has(token[0]!)) continue;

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
      const want = out[locale][key]!.pat;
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
      if (token.length === 1 && pack[token] !== mine[token]) {
        // NOTE: A parent's names of a month alone change nothing for a locale that needs none,
        // when none of the texts they replace is one Node.js writes for it (`bn-IN` abbreviates
        // its months another way than `bn`): no pack of its own.
        const inert =
          token === "9" &&
          mine[token] === undefined &&
          pack[token]!.split("|").every(
            (pair) => !FP.node[locale]?.t["9"]?.includes(pair.split(">")[0]!)
          );

        if (!inert) return false;
      }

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

  const wrongHours = new Set<string>();

  // NOTE: Nor may two hours 12 apart, which Node.js writes apart, be written alike by a pattern that
  // counts to 12.
  for (const locale of tags) {
    const parent = chainOf(locale).find((name) => packs[name] !== undefined);
    const served = parent === undefined ? undefined : packs[parent]!;
    const reference = FP.node[locale];

    if (!served || !reference) continue;

    for (const name in reference.P) {
      const style = keyStyle(locale, name);
      const map = style ? (served[`P${style}`] ?? served["P"])?.split("|") : undefined;
      // NOTE: The patterns of the style, by where a range's dates differ (`<style>:<place>`).
      const pattern = Object.keys(served)
        .filter((key) => key.split(":")[0] === style)
        .map((key) => served[key])
        .join("|");

      for (const [engine, fields] of Object.entries(hours)) {
        if (engine === "chromium" && chromiumBad.has(locale)) continue;

        const own = fields[locale]!.P[name]!;
        const texts = own.map((text, at) => {
          const mapped = map?.find((pair) => pair.startsWith(`${text}>`))?.slice(text.length + 1);
          const want = reference.P[name]![at]!;

          if (mapped !== undefined && mapped !== text && mapped !== want)
            wrongHours.add(
              `${locale} ${engine} ${name} ${at % 24}h: "${text}" > "${mapped}", "${want}"`
            );

          return mapped ?? text;
        });

        if (!/[HI]/.test(pattern) || !/[PB]/.test(pattern)) continue;

        // NOTE: The pack's `Q` writes an empty `P`'s AM or PM, not a `B`'s, nor with a day period
        // option (see `writePattern`).
        const covered = !!served["Q"] && !/B/.test(pattern) && !name.includes("dayPeriod");

        texts.forEach((text, at) => {
          const other = at + 12;

          // NOTE: No day period in the engine and no `Q`: the writer would leave the pack's
          // pattern for the engine's own text.
          if (!text && !covered && reference.P[name]![at])
            wrongHours.add(`${locale} ${engine} ${name} ${at % 24}h: no day period`);

          if (
            at % 24 < 12 &&
            text &&
            text === texts[other] &&
            reference.P[name]![at] !== reference.P[name]![other]
          )
            wrongHours.add(`${locale} ${engine} ${name} ${at % 24}h and 12h later: "${text}"`);
        });
      }
    }
  }

  if (wrongHours.size)
    throw new Error(`Wrong day periods (${wrongHours.size}):\n${[...wrongHours].join("\n")}`);

  return packs;
};

/**
 * The dates a range's thin spaces are asked for, by the place they differ the most in (the digit's
 * bits, see `thinOf`): the year, month and day for a key with a date, the day period, hour, minute
 * and second for a key with a time.
 */
const thinDates: [number, number][][] = [
  [
    ["2024-12-30T09:05:00Z", "2025-12-02T21:30:00Z"],
    ["2024-05-15T10:00:00Z", "2024-08-03T12:00:00Z"],
    ["2024-05-15T10:00:00Z", "2024-05-17T12:00:00Z"],
  ],
  [
    ["2024-05-15T09:05:00Z", "2024-05-15T16:30:00Z"],
    ["2024-05-15T09:05:00Z", "2024-05-15T11:30:00Z"],
    ["2024-05-15T14:05:00Z", "2024-05-15T14:30:00Z"],
    // NOTE: Only a shape with seconds writes two times of one minute.
    ["2024-05-15T10:00:05Z", "2024-05-15T10:00:40Z"],
  ],
].map((group) =>
  group.map(([first, last]): [number, number] => [Date.parse(first!), Date.parse(last!)])
);

/**
 * The options a range's thin spaces are probed with: every shape of a date (a weekday, an era, a
 * year, a month, a day), the styles, and every shape of a time (an hour cycle, minutes, seconds, a
 * time zone name, a day period, fractions), whose keys (`thinKey`) are the ones of the table.
 */
const thinShapes = (): Intl.DateTimeFormatOptions[] => {
  const shapes: Intl.DateTimeFormatOptions[] = [];
  const add = (shape: { [option: string]: string | number | undefined }) =>
    shapes.push(
      Object.fromEntries(
        Object.entries(shape).filter(([, value]) => value)
      ) as Intl.DateTimeFormatOptions
    );

  for (const weekday of [0, "short", "long"])
    for (const era of [0, "short"])
      for (const year of [0, "numeric"])
        for (const month of [0, "numeric", "2-digit", "short", "long"])
          for (const day of [0, "numeric"])
            if (month || day || year || weekday) add({ weekday, era, year, month, day });

  for (const dateStyle of ["full", "long", "medium", "short"]) add({ dateStyle });

  // NOTE: A calendar writes dates in its own way: the Hebrew, the Chinese and the one the others share.
  for (const calendar of ["hebrew", "chinese", "buddhist"]) {
    for (const dateStyle of ["full", "long", "medium", "short"]) add({ dateStyle, calendar });
    for (const month of ["numeric", "short", "long"])
      for (const day of [0, "numeric"])
        for (const year of [0, "numeric"]) add({ year, month, day, calendar });
  }

  for (const hourCycle of [0, "h12", "h23"])
    for (const hour of [0, "numeric"])
      for (const minute of [0, "numeric"])
        for (const second of [0, "numeric"])
          for (const timeZoneName of [0, "short"])
            for (const dayPeriod of [0, "long"])
              for (const fractionalSecondDigits of [0, 2])
                if (hour || minute || second || fractionalSecondDigits)
                  add({
                    hour,
                    hourCycle: hour && hourCycle,
                    minute,
                    second,
                    timeZoneName,
                    dayPeriod,
                    fractionalSecondDigits,
                  });

  for (const timeStyle of ["short", "medium", "long", "full"])
    for (const hourCycle of [0, "h12", "h23"]) add({ timeStyle, hourCycle });

  return shapes;
};

/**
 * Whether Node.js writes the dash of a range between thin spaces.
 */
const thin = (format: Intl.DateTimeFormat, [first, last]: [number, number]): number =>
  +format.formatRange(first, last).includes("\u2009\u2013\u2009");

/**
 * The `t` of a locale's pack (`thinOf`): where Node.js (CLDR) writes the dash of a range between
 * thin spaces, by the key of the options (`thinKey`) and the place the dates differ the most in,
 * for the locales that have any: `F`, then a hex digit for each index of `thinKey` (a shape that
 * wasn't probed is the most common digit, the zeros at the end are left out).
 */
const thinsOf = ({ thinKey }: Patterns): { [locale: string]: string } => {
  const out: { [locale: string]: string } = {};
  const shapes = thinShapes();
  // NOTE: The index of the last key a time can have: every one of its fields, the 24-hour cycle.
  const size =
    thinKey({ calendar: "gregory", hourCycle: "h23" } as Intl.ResolvedDateTimeFormatOptions, {
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      timeZoneName: "short",
      dayPeriod: "long",
      fractionalSecondDigits: 2,
    }) + 1;

  for (const locale of tags) {
    const digits = new Map<number, number>();
    const mixed = new Set<number>();

    for (const shape of shapes) {
      let format: Intl.DateTimeFormat;

      try {
        format = new Intl.DateTimeFormat(tagOf(locale), { ...shape, timeZone: "UTC" });
      } catch {
        continue;
      }

      const key = thinKey(format.resolvedOptions(), shape);
      const time = key > 495;
      const digit = thinDates[+time]!.reduce(
        (all, dates, bit) => all | (thin(format, dates) << bit),
        0
      );

      if (digits.has(key) && digits.get(key) !== digit) mixed.add(key);

      digits.set(key, digit);
    }

    if (mixed.size)
      throw new Error(
        `Thin spaces of ${locale} differ within the shapes of the indexes ${[...mixed].join(" ")}`
      );

    // NOTE: A range of a date with a time of day writes the same where the dates differ by a year, a
    // month or a day, whatever the options.
    const dated = new Intl.DateTimeFormat(tagOf(locale), {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      timeZone: "UTC",
    });
    const flags = thinDates[0]!.map((dates) => thin(dated, dates));

    if (new Set(flags).size > 1) throw new Error(`Thin spaces of ${locale} differ by the place`);

    const fallback = flags[0]!;

    // NOTE: Only the time keys have a digit for the places of a time, the date keys for the places of
    // a date: the digit's bits are in `thinDates`' order.
    const counts = new Map<number, number>();

    for (const digit of digits.values()) counts.set(digit, (counts.get(digit) ?? 0) + 1);

    const common = [...counts].toSorted((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;

    if (!fallback && !common && counts.size === 1) continue;

    // NOTE: A shape that wasn't probed is the common digit (the way a key asked for that has none
    // is read), the zeros at the end are left out.
    out[locale] =
      `${fallback}${Array.from({ length: size }, (_, key) => (digits.get(key) ?? common).toString(16)).join("")}`.replace(
        /0+$/,
        ""
      );
  }

  return out;
};

/**
 * Records by tag: the `range` or `date` ones of the packs.
 */
export type Records = { [tag: string]: { [key: string]: string } };

/**
 * The `x` of a pack: the regions of its language and script it isn't made for, CLDR writes them
 * otherwise (`bodies`, the records their own pack has). After a `+`, where that list is shorter,
 * the ones it is made for. Empty when it is made for all of them (`date-writer.ts` reads it so).
 */
const others = (
  tag: string,
  locales: string[],
  body: (locale: string) => string | undefined
): string => {
  const own = new Intl.Locale(tag).maximize();
  const made = new Set([own.region!]);
  const not = new Set<string>();

  for (const locale of locales) {
    const { language, script, region } = new Intl.Locale(locale).maximize();

    if (language === own.language && script === own.script)
      (body(locale) === body(tag) ? made : not).add(region!);
  }

  const kept = [...made].toSorted().join(" ");
  const excluded = [...not]
    .filter((name) => !made.has(name))
    .toSorted()
    .join(" ");

  if (!excluded) return "";

  // NOTE: An unlisted region has no data in CLDR, it is written as the pack's locale: the excluded
  // ones are listed unless that list is much the longer one.
  return excluded.length <= kept.length + 40 ? excluded : `+${kept}`;
};

/**
 * The files of the packs, of their `range` and `date` records.
 */
export const render = (
  ranges: Records,
  dates: Records,
  chainOf: Chain
): { [file: string]: string } => {
  const files: { [file: string]: string } = {};
  const made: { [tag: string]: true } = {};
  const served: Record<string, string> = {};
  const bodies: { [tag: string]: string } = {};

  for (const tag of [...new Set([...Object.keys(ranges), ...Object.keys(dates)])].toSorted(
    (a, b) => a.split("-").length - b.split("-").length || (a < b ? -1 : 1)
  )) {
    // NOTE: `x` is written below, the one of the packs as they are is left out.
    const lines = Object.entries(ranges[tag] ?? {}).filter(([key]) => key !== "x");
    const own = { ...dates[tag] };
    const names = ranges[tag]?.["Q"];

    // NOTE: A date's pattern with a day period takes the names of AM and PM the ranges have.
    if (names && Object.entries(own).some(([key, value]) => !/^[PQ]/.test(key) && /P/.test(value)))
      own["Q"] ??= names;

    const date = Object.entries(own).toSorted(([a], [b]) => (a < b ? -1 : 1));

    // NOTE: A pack with no style (every engine writes CLDR's text) is no file, unless it is there to have the locale
    // not take the pack of a locale before it in its chain.
    if (
      !lines.length &&
      !date.length &&
      !chainOf(tag)
        .slice(1)
        .some((name) => name in made)
    )
      continue;

    // NOTE: A pack the same as the one its locale would get without it is no file.
    const ancestor = chainOf(tag)
      .slice(1)
      .find((name) => name in made);

    bodies[tag] = JSON.stringify([lines.toSorted(([a], [b]) => (a < b ? -1 : 1)), date]);
    if (ancestor && bodies[ancestor] === bodies[tag]) continue;

    made[tag] = true;
    served[`${tag}.ts`] = servesOf(tag, chainOf);
    // NOTE: The list is a module the packs of the tag share (`locale-packs.ts` writes it).
    const [imports, serves] = served[`${tag}.ts`]
      ? [`import serves from "../serves/${tag}.js";\n`, "\n  serves,"]
      : ["", ""];
    files[`${tag}.ts`] =
      `import { type yuga } from "yugajs";\nimport write from "../../shared/date-writer.js";\n${imports}\nexport default <yuga.DatePack>{\n  kind: "date",\n  tag: ${JSON.stringify(tag)},${serves}\n  write,\n  range: {\n${lines
        .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
        .join("\n")}\n  },${
        date.length
          ? `\n  date: {\n${date
              .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
              .join("\n")}\n  },`
          : ""
      }\n};\n`;
  }

  const locales = [...new Set([...Object.keys(ranges), ...Object.keys(dates)])];

  for (const name of Object.keys(files)) {
    const tag = name.replace(/\.ts$/, "");
    const list = others(tag, locales, (locale) => {
      const file = [locale, ...chainOf(locale)].find((tagged) => tagged in made);

      return bodies[file ?? ""];
    });

    if (list)
      files[name] = files[name]!.replace(
        "  range: {\n",
        `  range: {\n    x: ${JSON.stringify(list)},\n`
      );
  }

  // NOTE: A pack the same as an earlier one (the least specific tag's) spreads it: the path of every
  // locale stays, its text is kept once. The tag is the pack's own, so the comparison leaves it out.
  const firsts = new Map<string, string>();

  for (const [file, text] of Object.entries(files)) {
    const body = text.replace(/^(?:import serves .*| {2}tag: .*| {2}serves,)\n/gm, "");
    const first = firsts.get(body);

    if (first) {
      // NOTE: The list is the pack's own, not the one of the pack it spreads.
      const tag = file.replace(/\.ts$/, "");
      const own = served[file];
      const inherited = served[first.replace(/js$/, "ts")] ? ", serves: undefined" : "";

      files[file] =
        `import { type yuga } from "yugajs";\nimport base from "./${first}";\n${own ? `import serves from "../serves/${tag}.js";\n` : ""}\nexport default <yuga.DatePack>{ ...base, tag: ${JSON.stringify(tag)}${own ? ", serves" : inherited} };\n`;
    } else firsts.set(body, file.replace(/\.ts$/, ".js"));
  }

  return files;
};

/**
 * The text of the files of `src/locale/date`, by the file name: a pack as `{ range: { key: value }
 * }`, the patterns of a style as the choices by the place the dates differ the most (a pattern the
 * same as the one before it is `~`, the empty ones last are left out). It isn't formatted: the
 * formatter of the repository does that.
 */
export const generate = (
  probes: Probes,
  range: Patterns,
  chainOf: Chain,
  dates: Records = {}
): { files: { [file: string]: string } } => {
  const patterns = patternsOf(probes.node, range);
  const packs = packsOf(probes, patterns, thinsOf(range), chainOf);
  const ranges: Records = {};

  for (const tag of Object.keys(packs)) {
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

      if (!styles.has(style)) styles.set(style, Array(places.length).fill(""));

      styles.get(style)![places.indexOf(key.slice(colon + 1))] = value;
    }

    const lines: [string, string][] = [];

    // NOTE: No pair of dates differs by the seconds alone: CLDR writes a range that shows them as it
    // writes one whose minutes differ, and an engine's own text is another one.
    for (const choices of styles.values()) {
      const [minute, second] = [places.indexOf("m"), places.indexOf("s")];

      if (!choices[second] && choices[minute]?.includes("S")) choices[second] = choices[minute]!;
    }

    for (const [style, choices] of styles)
      lines.push([
        style,
        choices
          .map((value, at) => (value && value === choices[at - 1] ? "~" : value))
          .join("|")
          .replace(/\|+$/, ""),
      ]);

    lines.push(...extra);

    ranges[tag] = Object.fromEntries(lines);
  }

  return { files: render(ranges, dates, chainOf) };
};
