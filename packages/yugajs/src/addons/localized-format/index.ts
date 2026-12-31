// cspell:ignore Hhmsk гараг
import { defineAddon, type yuga, type Addon } from "yugajs";
import { format as formatAddon } from "yugajs/addons/format";

import { templateFor } from "../../shared/localized-format.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * The keys of a locale's `formats`, the localized formats the `localized-format` addon reads
     * (`LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL` and the short forms `l`, `ll`, `lll`, `llll`).
     */
    export type LocalizedFormatKey =
      | "LT"
      | "LTS"
      | "L"
      | "LL"
      | "LLL"
      | "LLLL"
      | "l"
      | "ll"
      | "lll"
      | "llll";

    /**
     * What the localizedFormat addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      localizedFormat: {
        Requires: Id;
        Locale: {
          /**
           * The templates of the localized formats (`LT`, `LTS`, `L`, `LL`, `LLL`, `LLLL`), the
           * same as Day.js's locales' `formats`. They win over the ones derived from `Intl`. A
           * short form (`l`, `ll`, `lll`, `llll`) is its long one with shorter names (`MMM`, `ddd`)
           * and numbers (`M`, `D`), unless it has a template of its own.
           *
           * Available with `yugajs/addons/localized-format`.
           */
          formats?: Partial<Record<yuga.LocalizedFormatKey, string>>;
        };
      };
    }
  }
}

/**
 * The formats already expanded, by locale: at most 256 each, when full every format of the locale
 * is dropped.
 *
 * NOTE: A `Map`, a format can have the name of a property of `Object.prototype` (`"toLocaleString"`
 * has an `l`).
 */
const expanded = new WeakMap<yuga.Locale, Map<string, string>>();

const REGEX_TOKEN = /(\[[^\]]{1,256}])|(LTS?|l{1,4}|L{1,4})/g;

type Id = "localizedFormat" | "format" | "locales";

// NOTE: The time tokens, bracketed text is taken out first.
const REGEX_TIME = /LTS?|[Hhmsk]/;

// NOTE: A plain date's (`$kind`, see the plain addon) localized formats with a time are its date:
// `LLL` is `LL`, `LLLL` is the date part of the locale's, its `LL` and weekday, or `Intl`'s full
// date when it can't be taken out (no `LL` in it, or a time between them).
const dateTemplate = (locale: yuga.Locale, token: string): string => {
  if (!/^(lll|LLL)/.test(token)) return templateFor(locale, token);
  if (token.length === 3) return templateFor(locale, token.slice(1));

  const full = templateFor(locale, token);
  const date = templateFor(locale, token.slice(2));
  const fallback = templateFor(locale, token === "LLLL" ? "FULL" : "full");
  const at = full.indexOf(date);
  // NOTE: Bracketed text blanked, so the positions stay.
  const bare = full.replace(/\[[^\]]*]/g, (text) => " ".repeat(text.length));
  const weekday = bare.indexOf("ddd");
  // NOTE: Many locales have the weekday after the date.
  let end = Math.max(
    at + date.length,
    ...Array.from(bare.matchAll(/ddd+/g), (m) => m.index + m[0].length)
  );
  // NOTE: A word of the weekday after it (Mongolian's "гараг"), as `Intl`'s full date has it.
  const after = fallback.split(/ddd+/)[1];

  if (after && full.startsWith(after, end)) end += after.length;

  // NOTE: A time before the date is left out, with what separates them.
  const start = REGEX_TIME.test(bare.slice(0, at)) ? Math.min(at, weekday < 0 ? at : weekday) : 0;

  return at < 0 || REGEX_TIME.test(bare.slice(start, end)) ? fallback : full.slice(start, end);
};

/**
 * Day.js's `localizedFormat`: the `LT`, `LTS`, `L`, `LL`, `LLL` and `LLLL` tokens, and their short
 * forms (`l`, `ll`, `lll`, `llll`), in formatting and parsing.
 *
 * - `en` has Day.js's templates, other locales' come from `Intl` (`dateStyle` and `timeStyle`), with
 *   4-digit years. A locale's `formats` win.
 * - Parsing (with `yugajs/addons/custom-parse-format`, installed before or after) expands the tokens
 *   in the format first through `yuga.$.parseFormat`, the same as Day.js's `customParseFormat`. The
 *   weekday names of `LLLL` are checked by its weekday tokens (unknown names are invalid).
 *
 * ```ts
 * import { yuga as base } from "yugajs";
 * import { localizedFormat } from "yugajs/addons/localized-format";
 *
 * const yuga = base.with(localizedFormat);
 * yuga("2024-05-15T10:20").or(null)?.format("LLL"); // "May 15, 2024 10:20 AM"
 * ```
 */
export const localizedFormat: Addon<undefined, Id> = defineAddon<undefined, Id>(
  (_, __, { $ }) => {
    ["LT", "LTS", "L", "LL", "LLL", "LLLL", "l", "ll", "lll", "llll"].forEach((token) =>
      $.formatToken(token, (instance, locale, format) => {
        const { $kind } = <{ $kind?: string }>(<object>instance);
        const template = ($kind === "date" ? dateTemplate : templateFor)(locale, token);

        return format(instance, template, locale);
      })
    );

    // NOTE: Composes with the hooks of other addons (`hook`): it expands the format the one set
    // before returns. Most formats have no localized token, they skip the locale.
    $.hook("parseFormat", (previous) => (format, config) => {
      format = previous?.(format, config) ?? format;

      if (!/l/i.test(format)) return format;

      const locale = $.localeOf(config);
      let formats = expanded.get(locale);

      if (!formats) expanded.set(locale, (formats = new Map()));

      let result = formats.get(format);

      if (result === undefined) {
        if (formats.size > 255) formats.clear();

        formats.set(
          format,
          (result = format.replace(REGEX_TOKEN, (token, text?: string) =>
            text ? token : templateFor(locale, token)
          ))
        );
      }

      return result;
    });
  },
  [formatAddon]
);
