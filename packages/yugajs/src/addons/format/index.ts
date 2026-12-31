import { defineAddon, type yuga, type Addon } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { createFormat } from "./engine.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the format addon adds to the types of a factory that has it: `format`, and the format
     * tokens of `yuga.$`. It installs `locales`.
     */
    export interface AddonKinds<Ids extends string> {
      format: {
        Requires: Id;
        Yuga: {
          /**
           * Formats with a template, Day.js's `format` and the `Do` and `Q` tokens of its
           * `advancedFormat`, in the instance's locale. Text in brackets is escaped (`"[Today is]
           * dddd"`).
           *
           * - `YY YYYY M MM MMM MMMM D DD Do d dd ddd dddd H HH h hh a A m mm s ss SSS Z ZZ Q`
           * - `yugajs/addons/weeks` adds `w ww` (the week of the locale, its `weekStart` and
           *   `yearStart`) and `W WW` (the ISO week), without it they are literal text.
           * - `yugajs/addons/advanced-format` adds `X x k kk wo gggg GGGG z zzz`, and
           *   `yugajs/addons/localized-format` adds `LT LTS L LL LLL LLLL` and the short `l ll lll
           *   llll`.
           *
           * NOTE: With no template (or `""`) it is ISO 8601 with the offset
           * (`"2024-05-15T06:00:00-04:00"`, and `"…Z"` in UTC), invalid instances are the locale's
           * `invalidDate` (`"Invalid Date"`).
           *
           * NOTE: A bracket literal of more than 256 characters isn't literal, its text is
           * formatted as tokens (Day.js keeps it), and the `[` and `]` stay in the output as
           * literal characters: `format("[" + "a".repeat(300) + "]")` keeps the brackets and
           * formats each `a` as `am`/`pm`.
           *
           * @example
           *   yuga("2024-05-15").or(null)?.format("dddd, MMMM Do YYYY"); // "Wednesday, May 15th 2024"
           */
          format(template?: string): string;
        };

        Utils: {
          /**
           * The default display format, ISO 8601 with the local offset (the same as Day.js).
           *
           * @constant "YYYY-MM-DDTHH:mm:ssZ"
           */
          format: string;

          /**
           * Adds a format token, or replaces one: `format` calls `formatter` with the instance and
           * its locale. This is how addons add tokens (e.g. `k`, the hour from 1 to 24):
           *
           * ```ts
           * yuga.$.formatToken("k", (instance) => String(instance.hour || 24));
           * ```
           *
           * NOTE: The default templates, `"YYYY-MM-DDTHH:mm:ssZ"` and `"YYYY-MM-DDTHH:mm:ss[Z]"`
           * (what `format()` uses, and the UTC one), don't read the tokens, so replacing `YYYY`,
           * `HH` and the like doesn't change them. This holds for any template equal to either
           * string, not only `format()` without a template.
           *
           * Templates already used are compiled again, they may have read the token as literal
           * text. Parsing doesn't read the token (see `parseTokens`).
           *
           * A name is any text, matched as written (`"+"` and `"."` are those characters, not a
           * regex), and a longer token wins over a shorter one that shares its prefix, whichever
           * was added first. Text in brackets is matched before tokens, a token is never read
           * inside it (`[k]` stays the literal `k`), only a token named as the whole bracket
           * (`"[k]"`) replaces it. An empty name (it would match everywhere), one that isn't a
           * string or a formatter that isn't a function adds nothing.
           *
           * It returns the formatter it replaced (`null` for a new token), so a formatter can leave
           * the instances it doesn't format to it. `inDate` sets the formatter of a month name
           * (`MMM`, `MMMM`) in a template with a day before the month (`D MMMM`), core keeps those
           * apart (the names a locale's `$months` has).
           *
           * A token that stands for a template in each locale (`LT` is `h:mm A` in `en`) formats it
           * with the `format` it's given (`instance.format` would apply `postformat` to the inner
           * result):
           *
           * ```ts
           * const templateOf = (locale: object) => "h:mm A"; // the locale's template
           * yuga.$.formatToken("LT", (instance, locale, format) =>
           *   format(instance, templateOf(locale), locale)
           * );
           * ```
           */
          formatToken(
            token: string,
            formatter: TokenFormatter,
            inDate?: boolean
          ): TokenFormatter | null;
        };
      };
    }
  }
}

// NOTE: The ids of a factory with the addon: its own, and `locales` that it installs.
type Id = "format" | "locales";

const iso = "YYYY-MM-DDTHH:mm:ssZ";

/**
 * Day.js's `format` (with the `Do` and `Q` tokens of its `advancedFormat`), the tokens addons add
 * to (`yuga.$.formatToken`) and the default display format. `yugajs/addons/format`.
 *
 * NOTE: Installs `locales`, a format reads the names of its locale.
 */
export const format: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, { prototype }, { $ }) => {
    // NOTE: A formatter with its own tokens and compiled templates for each factory.
    const { format: formatter, formatToken } = createFormat();

    $.format = iso;
    $.formatToken = formatToken;

    prototype.format = function (this: yuga.Yuga<Id>, template?: string): string {
      // NOTE: The same as Day.js's `utc` plugin and Moment.js, UTC is "Z" rather than "+00:00".
      // NOTE: A plain value's default has no offset: its ISO 8601, the text of its `toString`.
      const { $kind } = <yuga.Yuga & { $kind?: string }>(<object>this);
      const result = formatter(
        this,
        template ||
          ($kind
            ? $.format === iso
              ? $kind === "date"
                ? "YYYY-MM-DD"
                : "YYYY-MM-DDTHH:mm:ss"
              : $.format
            : this.$z === "UTC"
              ? "YYYY-MM-DDTHH:mm:ss[Z]"
              : $.format),
        $.localeOf(this)
      );

      // NOTE: Tokens that format again (`LT`, `L`…) use the formatter they're given, not this
      // method, so only the outermost result goes through `postformat`.
      return $.postformat?.(result, this) ?? result;
    };
  },
  [locales]
);
