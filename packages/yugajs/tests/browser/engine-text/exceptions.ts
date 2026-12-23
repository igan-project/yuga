import { known } from "./known-differences.js";
import { apis, type Api } from "./samples.js";

export type Engine = "node" | "chromium" | "firefox" | "webkit";

const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
const engine: Engine = /Chrome\//.test(agent)
  ? "chromium"
  : /Firefox\//.test(agent)
    ? "firefox"
    : /AppleWebKit\//.test(agent)
      ? "webkit"
      : "node";

const chromiumStubs = new Set([
  "ak",
  "az",
  "bs",
  "kk",
  "kk-Arab",
  "kok",
  "kok-Latn",
  "pa",
  "ps-PK",
  "sd",
  "uz",
]);

/**
 * A text no engine but Node.js is held to, one reason for each. A rule skips the tests (never
 * passes them silently) of the API in the engines and locales it names, the report counts them as
 * skipped.
 */
const exceptions: {
  apis: readonly Api[];
  engines: readonly Engine[];
  /**
   * The locales it applies to, every one when missing.
   */
  locale?: (tag: string) => boolean;
  reason: string;
}[] = [
  {
    apis: ["interval-engine"],
    engines: ["chromium", "firefox", "webkit"],
    reason:
      "The options the range packs leave to the engine (a time zone name, an era, a day period, fractional seconds, an hour cycle with a style, a numbering system, a calendar other than the Gregorian) are written by the engine's own ICU, Node.js's text is the reference of the others only where the pack covers it.",
  },
  {
    apis,
    engines: ["chromium"],
    locale: (tag) => Intl.DateTimeFormat.supportedLocalesOf(tag).length === 0,
    reason:
      "Chromium builds ship without the ICU data of some locales (its `Intl` falls back to the host's locale), the tests of the unit project gate them the same way.",
  },
  {
    apis,
    engines: ["chromium"],
    locale: (tag) => chromiumStubs.has(tag),
    reason:
      "Chromium lists these locales as supported, but its ICU build has stub data for them (root's text: `2027 M12 31`, `-1 min`, English words), `supportedLocalesOf` can't tell.",
  },
];

/**
 * The differences found when the comparison was added, not fixed yet (`known-differences.ts`: the
 * locales per engine and API, measured in Chromium and Firefox on Linux and macOS, and WebKit on
 * Linux and macOS 27.3). The engine's ICU data is older or newer than Node.js's CLDR, or its text
 * has a variant yuga's packs and normalization don't cover (the Gregorian month names of Linux
 * WebKit, `a.m.` in some English locales, Apple's patterns of ranges). Each is a yuga bug (#444):
 * remove the locale from the list when it's fixed. The list is the comparison's only other skip,
 * the nightly fails on any difference outside it.
 */
const isKnown = (api: Api, tag: string): boolean =>
  engine !== "node" && (known[engine][api]?.includes(tag) ?? false);

export const skipped = (api: Api, tag: string): boolean =>
  isKnown(api, tag) ||
  exceptions.some(
    (rule) =>
      rule.apis.includes(api) && rule.engines.includes(engine) && (rule.locale?.(tag) ?? true)
  );
