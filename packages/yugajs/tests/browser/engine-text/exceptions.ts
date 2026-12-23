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
  "kk",
  "kk-Arab",
  "kok",
  "kok-Latn",
  "pa",
  "ps-PK",
  "sd",
  "uz",
]);

// NOTE: The regions the comparison holds to the day periods and templates only.
const regionVariants = new Set([
  "es-BR",
  "es-CU",
  "hi-IN",
  "nl-NL",
  "pt-CH",
  "pt-MO",
  "pt-MZ",
  "ta-IN",
  "ta-SG",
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
    apis: ["interval", "duration", "duration-format", "relative-time"],
    engines: ["chromium", "firefox", "webkit-linux", "webkit-macos"],
    locale: (tag) => regionVariants.has(tag),
    reason:
      "These regions have no pack of their own: the thin spaces of ranges, the duration lists and the relative words of the language's packs aren't resolved to them yet, only the day periods and templates of `format` are (their texts are the engine's, the same as any other region).",
  },
];

export const skipped = (api: Api, tag: string): boolean =>
  exceptions.some(
    (rule) =>
      rule.apis.includes(api) && rule.engines.includes(engine) && (rule.locale?.(tag) ?? true)
  );
