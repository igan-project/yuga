// NOTE: Writes the relative words (`relativeWords`) of the word packs (`src/locale/words/<tag>.ts`)
// from Node.js's `Intl`, whose ICU is CLDR: the rest of a pack is kept, a pack that isn't there yet
// is made. A run leaves `git diff` empty, a change in the words is made here and the packs are made
// again. A new pack needs `pnpm locale-packs:update` too.
//
//   pnpm word-packs:update
//
// NOTE: `table` is what an engine writes differently (Safari on Linux, and Apple's data for some),
// the only text a pack holds. A pack that spreads another's (`sv-FI`, `ta-LK`) has its words, and a
// tag without a pack of its own (`be-tarask`, `ta-IN`) is served by the parent's.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

type Unit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
type Text = string | Record<string, string>;

/**
 * What a unit of a pack holds: the patterns of the `past`, the `future` and the count alone
 * (`plain`), the words `numeric: "auto"` writes instead of a count (`named`) and `calendar()`'s day
 * words (`auto`).
 */
type Parts = string;

const all = "past future plain";
const units: Unit[] = ["second", "minute", "hour", "day", "week", "month", "year"];
const each = (parts: Parts, of: readonly Unit[] = units): Partial<Record<Unit, Parts>> =>
  Object.fromEntries(of.map((unit) => [unit, parts]));
const untilYear = units.slice(0, -1);

const table: Record<string, Partial<Record<Unit, Parts>>> = {
  ak: each(`${all} named`),
  ar: each(all),
  // NOTE: Over `ar`'s words (`spread`), CLDR writes the seconds of Saudi Arabia differently.
  "ar-SA": { second: all },
  be: { year: "named" },
  cv: { ...each(`${all} named`), day: all, month: all },
  eo: each(`${all} named`),
  he: {
    day: all,
    year: `${all} named`,
    ...each(`${all} named`, ["second", "minute", "hour", "week", "month"]),
  },
  ig: { ...each(all), month: `${all} named`, year: `${all} named` },
  "kk-Arab": each(`${all} named`),
  kok: {
    ...each(all),
    minute: `${all} named`,
    day: "future",
    week: `${all} named`,
    year: `${all} named`,
  },
  "kok-Latn": each(`${all} named`),
  ku: {
    ...each("past future named"),
    second: `${all} named`,
    day: "past future",
    year: "future named",
  },
  qu: each("past future", untilYear),
  rw: { day: "named auto", week: "named", month: "named", year: "named" },
  sd: { second: "future", week: all, month: "future plain", year: "future" },
  sv: { year: "named" },
  "sv-AX": { year: "named" },
  ta: { ...each(all, ["second", "minute", "hour"]), day: "named" },
  yo: {
    year: `${all} named`,
    second: "named",
    minute: "named",
    hour: "named",
  },
};

// cspell:ignore Konkani
// NOTE: Older ICU data has no plural rules for Chuvash and Konkani (every count is `other`): Arabic has
// Chuvash's zero and one, Hindi's are Konkani's.
const plurals: Record<string, "ar" | "hi"> = { cv: "ar", kok: "hi", "kok-Latn": "hi" };

// NOTE: A pack that spreads another's and has only the units it writes differently from it.
const spread: Record<string, string> = { "ar-SA": "ar" };

const categories = ["zero", "one", "two", "few", "many", "other"];
const counts = [...Array.from({ length: 201 }, (_, at) => at), 1000, 1_000_000];

/**
 * The pattern of formatted parts, the number is `{0}`.
 */
const pattern = (parts: readonly { type: string }[]): string =>
  (parts as { type: string; value: string }[])
    .map(({ type, value }) =>
      type === "integer" ? "{0}" : type === "group" || type === "decimal" ? "" : value
    )
    .join("")
    .replace(/(\{0\})+/g, "{0}");

/**
 * The patterns by plural category, one string when every count has the same.
 */
const byCategory = (tag: string, format: (count: number) => string): Text => {
  const rules = new Intl.PluralRules(tag);
  const found: Record<string, string> = {};

  for (const count of counts) found[rules.select(count)] ??= format(count);

  const other = found["other"]!;
  const own = categories.filter((name) => name in found && found[name] !== other);

  return own.length
    ? Object.fromEntries([...own, "other"].map((name) => [name, found[name]!]))
    : other;
};

type Words = Record<string, ReturnType<typeof byCategory> | string[] | (typeof plurals)[string]>;

const unitWords = (tag: string, unit: Unit, parts: Parts): Words => {
  const always = new Intl.RelativeTimeFormat(tag);
  const auto = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
  const number = new Intl.NumberFormat(tag, { style: "unit", unit, unitDisplay: "long" });
  const formats: Record<string, (count: number) => string> = {
    past: (count) => pattern(always.formatToParts(-count, unit)),
    future: (count) => pattern(always.formatToParts(count, unit)),
    plain: (count) => pattern(number.formatToParts(count)),
  };
  const words: Words = {};

  for (const part of parts.split(" ")) {
    if (part === "auto") words[part] = [-1, 0, 1].map((count) => auto.format(count, unit));
    else if (part === "named") {
      words[part] = Object.fromEntries(
        [-2, -1, -0, 1, 2].flatMap((count) => {
          const text = auto.format(count, unit);

          return text === always.format(count, unit) ? [] : [[String(count), text]];
        })
      );
    } else words[part] = byCategory(tag, formats[part]!);
  }

  // NOTE: Only patterns chosen by the count need the rules.
  if (plurals[tag] && Object.values(words).some((text) => typeof text === "object"))
    words["plurals"] = plurals[tag];

  return words;
};

const root = new URL("../src/locale/words/", import.meta.url);

for (const [tag, parts] of Object.entries(table)) {
  const file = new URL(`${tag}.ts`, root);
  const base = spread[tag];
  const source = existsSync(file)
    ? readFileSync(file, "utf8")
    : `import { type yuga } from "yugajs";\n${base ? `import base from "./${base}.js";\n` : ""}\nexport default <yuga.WordsPack>{ ${base ? "...base" : `kind: "words"`}, tag: "${tag}" };\n`;
  const words = Object.fromEntries(
    Object.entries(parts).map(([unit, own]) => [unit, unitWords(tag, unit as Unit, own)])
  );
  const own = JSON.stringify(words).slice(1);
  const property = `relativeWords: {${base ? "...base.relativeWords," : ""}${own},\n`;
  const start = source.indexOf("  relativeWords: {");
  // NOTE: A property ends at the next line of its own depth, the object's `}` or the pack's.
  const end = start < 0 ? -1 : source.indexOf("\n", source.indexOf("\n  }", start) + 1);

  writeFileSync(
    file,
    start < 0
      ? source.replace(/,?\s*\};\n$/, `,\n  ${property}};\n`)
      : source.slice(0, start) +
          property +
          source.slice(
            source.slice(start).split("\n")[0]!.includes("},")
              ? source.indexOf("\n", start) + 1
              : end + 1
          )
  );
}

execFileSync(
  "pnpm",
  [
    "exec",
    "oxfmt",
    ...Object.keys(table).map((tag) => `packages/yugajs/src/locale/words/${tag}.ts`),
  ],
  { cwd: new URL("../../../", import.meta.url), stdio: "inherit" }
);
