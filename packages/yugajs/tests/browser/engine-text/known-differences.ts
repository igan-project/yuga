// NOTE: The differences found by the engine comparison (`engine-text.test.ts`) and not fixed yet, one
// list per engine, `known/*.json`: measured in Chromium and Firefox (the same on Linux and macOS),
// WebKit on Linux (the GTK build's ICU) and on macOS 27.3 (Apple's data, Safari's). The ICU data of an
// engine is older or newer than Node.js's CLDR, or its text has a variant yuga's packs and
// normalization don't cover. Each is a yuga bug (#444): remove the entry when it's fixed (the test
// fails until you do). To list a new one, add the sample's label and the engine's text from the
// failure's diff.
import chromium from "./known/chromium.json" with { type: "json" };
import firefox from "./known/firefox.json" with { type: "json" };
import webkitLinux from "./known/webkit-linux.json" with { type: "json" };
import webkitMacos from "./known/webkit-macos.json" with { type: "json" };
import type { Engine } from "./exceptions.js";
import type { Api } from "./samples.js";

/**
 * The texts an engine writes that aren't CLDR's, by API, locale and sample label (the sample's
 * label is the key, the engine's own text the value). `engine-ranges` are the texts of the options
 * the range packs leave to the engine (`engineRanges`), compared with the engine's `Intl`.
 */
type Differences = Partial<Record<Api | "engine-ranges", Record<string, Record<string, string>>>>;

const known: Record<Exclude<Engine, "node">, Differences> = {
  chromium,
  firefox,
  "webkit-linux": webkitLinux,
  "webkit-macos": webkitMacos,
};

/**
 * The listed texts of an API (or the engine's ranges) in a locale, none for Node.js.
 */
export const listed = (
  engine: Engine,
  api: Api | "engine-ranges",
  tag: string
): Record<string, string> => (engine === "node" ? undefined : known[engine][api]?.[tag]) ?? {};

/**
 * The locales listed for an engine, by API (or the engine's ranges), none for Node.js.
 */
export const listedTags = (engine: Engine): [api: Api | "engine-ranges", tag: string][] =>
  engine === "node"
    ? []
    : Object.entries(known[engine]).flatMap(([api, tags]) =>
        Object.keys(tags).map((tag): [Api | "engine-ranges", string] => [
          api as Api | "engine-ranges",
          tag,
        ])
      );
