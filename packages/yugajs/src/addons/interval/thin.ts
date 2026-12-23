import { chainOf } from "../../shared/locale-chain.js";

/**
 * Where `Intl` writes the dash of a range between thin spaces (CLDR 48's text, the older data of
 * Chromium, Firefox and Safari writes plain ones), by locale (in lower case, as an instance's): a
 * hexadecimal digit for each key of the ranges (see `keyOf`: `.F`, `.L`, `.M`, `.S`, `.s`, `.m`,
 * `.Ms`, `.Fs`, `y1M4d1`, `M3d1`, `y1M4`, `j1m1`, `H2m2`, `E4M4d1`, `y1M1d1`), its bits the places
 * the dates differ the most in (`difference`: year 1, month 2, day 4, a time of day or less 8). A
 * locale that is not listed has the digits of the first locale of its chain that is (`en-ke` is
 * `en-001`, then `en`; `chainOf` of `src/shared/locale-chain.ts`), none of them is thin spaces.
 * Made by `scripts/range-packs.ts` from the answers of Node.js, which writes CLDR's text: do not
 * edit it.
 */
const thin: [digits: string, locales: string][] = [
  [
    "73377f773337777",
    "af br ca ro so en-150 en-ai en-bw en-bz en-cc en-ck en-cm en-cx en-dg en-fk en-gg en-gi en-gs en-id en-ie en-il en-im en-io en-je en-ke en-mg en-ms en-mt en-mu en-nf en-ng en-nr en-nu en-pn en-rw en-sc en-sh en-sx en-tk en-tv en-tz en-ug en-za en-zw",
  ],
  ["73377f773317777", "bo cv es eu fil gl ha id ig is it ms nl es-mx"],
  ["7777ffff773ff77", "dsb en ga hr hsb pt sk sq"],
  ["000000000010000", "zh-hans-hk zh-hans-mo zh-hans-sg"],
  ["733700003310077", "mi ne sd"],
  ["7337ffff333ff77", "bs fr hi-latn"],
  ["77777f777737777", "qu uz vi"],
  ["000000000200000", "chr tg"],
  ["73307f773317770", "et es-us"],
  ["73337f773317773", "de hu"],
  ["7337ffff333f777", "af-na en-001"],
  ["73707f773707770", "es-br es-bz"],
  ["73777f773337777", "sr-latn en-mv"],
  ["73777f773737777", "cs lt"],
  ["7777ffff733ff77", "jv zu"],
  ["000000000000000", "en-ca"],
  ["000000000000060", "kn"],
  ["000000000020000", "lo"],
  ["000000000030000", "zh"],
  ["000000000200020", "am"],
  ["000000000300070", "ps"],
  ["000000000400000", "hi"],
  ["00007f770007700", "zh-hant"],
  ["00007f770217700", "kk-arab"],
  ["030000003000000", "fi"],
  ["033000003310000", "my"],
  ["133000003310010", "si"],
  ["30027f770607f72", "kok"],
  ["33377f773317777", "ms-bn"],
  ["3337ffff373ff77", "fr-ca"],
  ["36677f776607777", "mk"],
  ["37777f777317777", "az"],
  ["37777f777737777", "en-gb"],
  ["3777ffff773ff37", "gd"],
  ["63307f773327760", "lv"],
  ["6337ffff373ff67", "eo"],
  ["63777f773307767", "yo"],
  ["71177f771337777", "rw"],
  ["722700002210077", "ps-pk"],
  ["730000003000070", "es-co"],
  ["73007f773037770", "pl"],
  ["7300ffff340f770", "es-pa"],
  ["7300ffff370f770", "es-pr"],
  ["733000003310070", "ml"],
  ["73377f773737777", "tr"],
  ["7337ffff331f777", "es-ph"],
  ["7337ffff373ff77", "cy"],
  ["734700003400077", "es-ar"],
  ["73507f773707770", "es-py"],
  ["7370ffff370f770", "es-419"],
  ["737700003400077", "es-cl"],
  ["73777f773407777", "es-gt"],
  ["7377ffff373ff77", "pt-pt"],
  ["7557ffff573ff57", "ku"],
  ["777700007330077", "or"],
  ["77777f777317777", "ak"],
  ["77777f777337777", "pcm"],
  ["77777f777717777", "tk"],
  ["77777f777737f77", "kok-latn"],
  ["7777ffff771ff77", "sw"],
];

const keys = [
  ".F",
  ".L",
  ".M",
  ".S",
  ".s",
  ".m",
  ".Ms",
  ".Fs",
  "y1M4d1",
  "M3d1",
  "y1M4",
  "j1m1",
  "H2m2",
  "E4M4d1",
  "y1M1d1",
];
const own = new Map<string, string>(
  thin.flatMap(([digits, tags]) => tags.split(" ").map((tag): [string, string] => [tag, digits]))
);

const chains = new Map<string, string[]>();

/**
 * The names a locale is looked up by: its chain (`chainOf`, the tag, then CLDR's parent locales
 * down to the language) in lower case. A tag `Intl` rejects (a custom locale's) is its own name.
 */
const names = (tag: string): string[] => {
  let found = chains.get(tag);

  if (!found) {
    try {
      found = chainOf(tag).map((name) => name.toLowerCase());
    } catch {
      found = [tag];
    }

    chains.set(tag, found);
  }

  return found;
};

/**
 * `Intl` writes the dash of a range between thin spaces in a locale, for the key of the options and
 * the place the dates differ the most in. The locale is the instance's (in lower case) or the one
 * `Intl` resolved it to: the first name of the instance's chain that is listed, then of the
 * resolved locale's. The result is asked for the milliseconds between the dates and `place`, the
 * place they differ the most in (a function: it is not read when the span says enough).
 */
export const hasThinSpaces = (
  locale: string,
  resolved: string,
  key: string
): ((span: number, place: () => number) => boolean) => {
  const digits = [...names(locale), ...names(resolved)]
    .map((name) => own.get(name))
    .find((found) => found !== undefined);
  const mask = parseInt(digits?.[keys.indexOf(key)] ?? "0", 16);
  const low = mask & 7;

  // NOTE: perf, dates three days apart or more differ in the year, month or day, and no time of day
  // is the place. When the digit is the same for all of them (almost always) the place isn't read
  // (it formats both dates), nor when no place has thin spaces.
  return (span, place) =>
    mask === 0 || (Math.abs(span) >= 2.592e8 && (low === 0 || low === 7))
      ? low === 7
      : ((mask >> Math.min(place(), 3)) & 1) === 1;
};
