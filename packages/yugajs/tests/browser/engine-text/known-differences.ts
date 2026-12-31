// NOTE: The differences found by the engine comparison (`engine-text.test.ts`) and not fixed yet,
// one list per engine, `known/*.json`: measured in Chromium and Firefox (the same on Linux and
// macOS), WebKit on Linux (the GTK build's ICU) and on macOS (Apple's data, Safari's;
// `webkit-macos-27.json` has what only macOS 27 writes). The ICU data of an engine is older or
// newer than Node.js's CLDR, or its text has a variant yuga's packs and normalization don't cover.
// Each is a yuga bug (#444): remove the entry when it's fixed (the test fails until you do). To
// list a new one, add the sample's label and the engine's text from the failure's diff.
//
// What is left of the engine's ranges (`engine-ranges`) is the engine's own data, none of it is
// spaces: the Hebrew calendar (Apple's and the GTK build's data have other month names, digits and
// era text than CLDR's, Chromium's and Firefox's write Hebrew's own letters as Latin digits in `he`),
// the era and day period names of the older ICU of the GTK build (and its missing locale data), a
// day period that CLDR's range writes by the hour (Urdu) and Firefox's Greek era. The same is what is
// left of a date's `toLocaleString` (`to-locale-string`): the engine's own patterns, "at", hour digits
// and names, which only a pack of its patterns would replace.
//
// `date-patterns` is `toLocaleString` with the date packs' patterns, what is left of it is:
// - `ar-SA` (both WebKits): the Islamic calendar's text, one name of the engine stands for two of
//   CLDR's, and Apple's numbers, which no pattern writes.
// - `hi`, `ur` and their regions (macOS): Apple writes one day period (`रात`) for CLDR's am and pm.
// - `gd`: no date patterns, Node.js 26.13 aborts in its `formatToParts`, so none could be checked.
// - `zh-Hant-*`, `zh-TW-u-nu-latn`, `yue-*`: a region or a numbering system without a pack of its own
//   takes the language's, whose patterns don't have this region's day period and time zone name; where
//   it has a pack (`zh-Hant-MY`, `yue-Hant-CN`), the engine's data differs where the pack was not
//   checked (the generator asks a set of options under one tag).
// - `th` (Firefox, `00:05` for `0:05`): no entry for a time after a day and a month. Before 1582
//   Node.js writes the Buddhist calendar's dates by the Julian calendar, Firefox by the Gregorian, so
//   the generator's check of those entries failed and dropped them.
// - `ps`: an era name no pattern has a token for, and names the engine writes for two of CLDR's.
// - `sd`, `ps-PK` (and Chromium has no data of them), `hi-Latn` (Linux): numbers and literals of the
//   GTK build's and Apple's data that no pattern writes.
import chromium from "./known/chromium.json" with { type: "json" };
import firefox from "./known/firefox.json" with { type: "json" };
import webkitLinux from "./known/webkit-linux.json" with { type: "json" };
import webkitMacos27 from "./known/webkit-macos-27.json" with { type: "json" };
import webkitMacos from "./known/webkit-macos.json" with { type: "json" };
import type { Engine } from "./exceptions.js";
import type { Api } from "./samples.js";

/**
 * The texts an engine writes that aren't CLDR's, by API, locale and sample label (the sample's
 * label is the key, the engine's own text the value).
 */
type Differences = Partial<Record<Api, Record<string, Record<string, string>>>>;

/**
 * The texts of one macOS only (its major version), over the ones every macOS writes: Apple's data
 * is the system's, so a newer or older one writes other texts. A tag here replaces the tag's list.
 */
const macosOnly: Partial<Record<string, Differences>> = { "27": webkitMacos27 };

const macos = ((): Differences => {
  const own = macosOnly[import.meta.env["MACOS_VERSION"] ?? ""] ?? {};
  const merged: Differences = { ...webkitMacos };

  for (const [api, tags] of <[Api, Record<string, Record<string, string>>][]>Object.entries(own))
    merged[api] = { ...merged[api], ...tags };

  return merged;
})();

const known: Record<Exclude<Engine, "node">, Differences> = {
  chromium,
  firefox,
  "webkit-linux": webkitLinux,
  "webkit-macos": macos,
};

/**
 * The listed texts of an API (or the engine's ranges) in a locale, none for Node.js.
 */
export const listed = (engine: Engine, api: Api, tag: string): Record<string, string> =>
  (engine === "node" ? undefined : known[engine][api]?.[tag]) ?? {};

/**
 * The locales listed for an engine, by API (or the engine's ranges), none for Node.js.
 */
export const listedTags = (engine: Engine): [api: Api, tag: string][] =>
  engine === "node"
    ? []
    : Object.entries(known[engine]).flatMap(([api, tags]) =>
        Object.keys(tags).map((tag): [Api, string] => [api as Api, tag])
      );
