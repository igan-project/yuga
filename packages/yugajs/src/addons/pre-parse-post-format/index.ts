import { defineAddon, type yuga, type Addon } from "yugajs";
import { locales } from "yugajs/addons/locales";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the preParsePostFormat addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      preParsePostFormat: {
        Requires: Id;
        Locale: {
          /**
           * Rewrites a string before it's parsed (`"٢٠٢٤-٠٥-١٥"` to `"2024-05-15"`), Day.js's
           * `preparse`. Needs the `preParsePostFormat` addon.
           */
          preparse?: (input: string) => string;

          /**
           * Rewrites the result of `format` (`"2024-05-15"` to `"٢٠٢٤-٠٥-١٥"`), Day.js's
           * `postformat`. Needs the `preParsePostFormat` addon.
           */
          postformat?: (output: string) => string;
        };
      };
    }
  }
}

type Id = "preParsePostFormat" | "locales";

/**
 * Day.js's `preParsePostFormat`: string parsables go through the locale's `preparse` (the config's
 * locale, or the factory's), and `format` results through the instance's locale's `postformat`.
 *
 * NOTE: `Intl` locales have no such hooks (`Intl` formats native digits itself), register a locale
 * object that has them. Unlike Day.js, `fromNow` and `toNow` (`relativeTime`) don't apply
 * `postformat`.
 */
export const preParsePostFormat: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "preParsePostFormat",
  requires: [locales],
  install({ yuga: factory }) {
    // NOTE: Both compose with the hooks of other addons (`hook`), the locale's rewrites what the
    // one set before returns.
    // NOTE: The locale's type is the factory's own, the hooks are on the addon's `Locale` kind.
    const localeOf = (that: yuga.Yuga | yuga.Config) =>
      <yuga.Locale<"preParsePostFormat">>factory.$.localeOf(that);

    factory.$.hook("preparse", (previous) => (input, config) => {
      input = previous?.(input, config) ?? input;

      return localeOf(config).preparse?.(input) ?? input;
    });
    factory.$.hook("postformat", (previous) => (output, instance) => {
      output = previous?.(output, instance) ?? output;

      return localeOf(instance).postformat?.(output) ?? output;
    });
  },
});
