import { apis, type Api } from "./samples.js";

export type Engine = "node" | "chromium" | "firefox" | "webkit-linux" | "webkit-macos";

const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;

/**
 * The engine running the tests. WebKit is two engines: Apple's ICU data on macOS (Safari), the GTK
 * build's own on Linux (Playwright's build reports a Macintosh user agent there, the platform tells
 * them apart).
 */
export const engine: Engine = /Chrome\//.test(agent)
  ? "chromium"
  : /Firefox\//.test(agent)
    ? "firefox"
    : /AppleWebKit\//.test(agent)
      ? /Linux/.test(navigator.platform)
        ? "webkit-linux"
        : "webkit-macos"
      : "node";

const chromiumStubs = new Set([
  "ak",
  "az",
  "bs",
  "ha-GH",
  "kk",
  "kk-Arab",
  "kok",
  "kok-Latn",
  "ne-IN",
  "pa",
  "ps-PK",
  "sd",
  "so-KE",
  "sq-MK",
  "sq-XK",
  "uz",
]);

const noDataTags = new Set([
  "en-CZ",
  "en-EE",
  "en-ES",
  "en-FR",
  "en-GE",
  "en-GS",
  "en-HU",
  "en-IT",
  "en-JP",
  "en-LT",
  "en-LV",
  "en-NO",
  "en-PL",
  "en-PT",
  "en-RO",
  "en-SK",
  "en-UA",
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
  {
    apis,
    engines: ["webkit-macos", "webkit-linux"],
    locale: (tag) => tag === "ku-Latn-IQ",
    reason:
      "WebKit's data (Apple's, the GTK build's) has no 12-hour day periods for `ku-Latn-IQ` (it writes `BN` for the afternoon too), CLDR's are `BN` and `PN`.",
  },
  {
    apis,
    engines: ["firefox"],
    locale: (tag) => tag === "ku-Latn-IQ",
    reason:
      "Firefox's data writes `ku-Latn-IQ`'s times in 24 hours (its `Intl` default is `h23`, CLDR's is `h12` with `BN` and `PN`) and its ranges write `BN` for the afternoon too.",
  },
  {
    apis,
    engines: ["webkit-linux"],
    locale: (tag) => noDataTags.has(tag),
    reason:
      "The GTK build's data has no region data for these tags, `Intl` resolves them to `en` (the United States' dates and 12-hour times), the packs only reach the names and templates.",
  },
  {
    apis,
    engines: ["webkit-linux"],
    locale: (tag) => tag === "yue-Hant-CN",
    reason:
      "The GTK build's data has no region data for `yue-Hant-CN`, `Intl` resolves it to `yue-Hant` (12-hour times with `上晝` and `下晝`, CLDR's are 24-hour), the packs only reach the names and templates.",
  },
  {
    apis,
    engines: ["webkit-linux"],
    locale: (tag) => tag === "zh-Hans-MY",
    reason:
      "The GTK build's data writes `上午` for every hour of `zh-Hans-MY`'s 12-hour times (CLDR's afternoon is `下午`).",
  },
];

export const skipped = (api: Api, tag: string): boolean =>
  exceptions.some(
    (rule) =>
      rule.apis.includes(api) && rule.engines.includes(engine) && (rule.locale?.(tag) ?? true)
  );
