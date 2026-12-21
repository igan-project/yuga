import { defineAddon, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Locale {
      /**
       * Rewrites a string before it's parsed (`"٢٠٢٤-٠٥-١٥"` to `"2024-05-15"`), Day.js's
       * `preparse`. Needs the `preParsePostFormat` extension.
       */
      preparse?: (input: string) => string;

      /**
       * Rewrites the result of `format` (`"2024-05-15"` to `"٢٠٢٤-٠٥-١٥"`), Day.js's `postformat`.
       * Needs the `preParsePostFormat` extension.
       */
      postformat?: (output: string) => string;
    }
  }
}

/**
 * Day.js's `preParsePostFormat`: string parsables go through the locale's `preparse` (the config's
 * locale, or the global one), and `format` results through the instance's locale's `postformat`.
 *
 * NOTE: `Intl` locales have no such hooks (`Intl` formats native digits itself), register a locale
 * object that has them. Unlike Day.js, `fromNow` and `toNow` (`relativeTime`) don't apply
 * `postformat`.
 */
export const preParsePostFormat: Addon<undefined> = defineAddon<undefined>((_, __, factory) => {
  // NOTE: Both compose with the hooks of other extensions (`hook`), the locale's rewrites what the
  // one set before returns.
  factory.$.hook("preparse", (previous) => (input, config) => {
    input = previous?.(input, config) ?? input;

    return factory.$.localeOf(config).preparse?.(input) ?? input;
  });
  factory.$.hook("postformat", (previous) => (output, instance) => {
    output = previous?.(output, instance) ?? output;

    return factory.$.localeOf(instance).postformat?.(output) ?? output;
  });
});
