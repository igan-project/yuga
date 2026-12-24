import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A day of the week, 0 is Sunday and 6 is Saturday.
     */
    export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

    /**
     * A locale to register (`yuga.locale`): a `Locale` whose literal `weekStart` has to be a
     * `Weekday` and whose literal `yearStart` has to be 1 to 7, a type error otherwise. A value of
     * type `number` is fine, and an integer out of range is the default at runtime (0 and 1).
     *
     * NOTE: A type rather than type parameters of `Locale`, which addons extend by declaration
     * merging (every declaration of an interface needs the same parameters). The two type
     * parameters are the types of `weekStart` and `yearStart`, inferred from the object. `number`
     * (the default) accepts any number.
     */
    export type LocaleInput<
      W extends number = number,
      Y extends number = number,
      Ids extends string = never,
    > = Locale<Ids> & {
      weekStart?: number extends W ? number : W extends Weekday ? W : Weekday;
      yearStart?: number extends Y
        ? number
        : Y extends 1 | 2 | 3 | 4 | 5 | 6 | 7
          ? Y
          : 1 | 2 | 3 | 4 | 5 | 6 | 7;
    };

    /**
     * What `yuga.define({ locales: { name: partial } })` takes to merge over the locale of that
     * name: any part of a locale (`recurrence`, the word packs of `yugajs/locale/recurrence/*` and
     * `yugajs/locale/duration/*`), `weekStart` and `yearStart` typed as in `LocaleInput`.
     */
    export type LocalePartial<
      W extends number = number,
      Y extends number = number,
      Ids extends string = never,
    > = Omit<Partial<Locale<Ids>>, "weekStart" | "yearStart"> &
      Pick<Partial<LocaleInput<W, Y, Ids>>, "weekStart" | "yearStart">;

    /**
     * The words of a unit in relative time (`fromNow`, `from`, a duration's `humanize`), what a
     * pack of CLDR's text holds: the patterns of the past (`"{0} days ago"`), the future and the
     * count alone (`"{0} days"`), a string for every count or one by plural category (`one`,
     * `other`...). `{0}` is the count.
     */
    export type RelativeWords = Partial<Record<RelativeUnit, RelativeWordsUnit>>;

    /**
     * The units `RelativeWords` has words for.
     */
    export type RelativeUnit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

    /**
     * The words of a unit: a text for every count, or one by plural category (`one`, `other`...).
     */
    export interface RelativeWordsUnit {
      past?: string | Partial<Record<Intl.LDMLPluralRule, string>>;
      future?: string | Partial<Record<Intl.LDMLPluralRule, string>>;
      plain?: string | Partial<Record<Intl.LDMLPluralRule, string>>;
      /**
       * Yesterday, today and tomorrow (`calendar()`'s day words, `numeric: "auto"`).
       */
      auto?: readonly [yesterday: string, today: string, tomorrow: string];
    }

    /**
     * What every pack says of itself, so a factory files it: its kind (the addon that reads it) and
     * the tag of its language. The packs of `yugajs/locale/<kind>/<tag>` are one each.
     */
    export interface Pack {
      /**
       * The addon that reads the pack: `words` (the locales addon), `duration`, `range` or
       * `recurrence`.
       */
      readonly kind: string;
      /**
       * The tag the pack is of (`"fr"`, `"zh-Hant"`).
       */
      readonly tag: string;
      /**
       * Other tags the pack is for, separated by spaces, in any case (`"pt-AO pt-MZ"` on
       * `pt-PT`'s). A pack is used for its own tag, the tags that shorten to it (`fr`'s for
       * `fr-CA`) and the ones listed here, so CLDR's children of a locale (`en-AU` of `en-001`) are
       * only served when listed. In a factory given the pack, an engine without a listed tag's data
       * formats it as this pack's tag (the nearest of them: the one with the shortest list), when
       * that tag has a region (or a script, for a listed tag written with one): a language alone
       * (`ja`) is never taken for a parent.
       */
      readonly serves?: string;
    }

    /**
     * What `yugajs/locale/<tag>` exports as its default: every pack of a tag (the kinds that have
     * text for it), what `yuga.locale(pack)` takes.
     */
    export interface LocalePack {
      readonly tag: string;
      readonly packs: readonly Pack[];
    }

    /**
     * What a word pack (`yugajs/locale/words/fi`) holds: the text of CLDR where the engine's own
     * data differs (Apple's, in Safari, older ICU data, in Safari on Linux): names, templates, day
     * periods and relative words. `yuga.locale(tag, [pack])` applies it and replaces the names of
     * the locale built out of `Intl`.
     */
    export interface WordsPack
      extends
        Pack,
        Partial<
          Pick<
            LocaleMembers,
            | "months"
            | "monthsShort"
            | "$months"
            | "$monthsShort"
            | "weekdays"
            | "weekdaysShort"
            | "weekdaysMin"
            | "meridiem"
          >
        > {
      readonly kind: "words";
      /**
       * Templates of `LT`, `LTS`, `L`, `LL`, `LLL` and `LLLL` (and their short forms), CLDR's.
       */
      formats?: Partial<Record<string, string>>;
      relativeWords?: RelativeWords;
    }

    /**
     * A locale, the same shape as Day.js's locale objects (the parts `format` uses).
     *
     * `en` is built in, `yugajs/addons/locales` builds a locale out of `Intl` for any BCP 47 tag.
     * Optional names fall back to slicing the long ones, the same as Day.js (`"Jan"`, `"Sun"`,
     * `"Su"`).
     */
    export interface LocaleMembers {
      /**
       * The lowercase name the locale is registered under (`"en"`, `"en-gb"`).
       */
      name: string;

      /**
       * Month names, January first (`MMMM`).
       */
      months: readonly string[];

      /**
       * Short month names (`MMM`), the first 3 letters of `months` by default.
       */
      monthsShort?: readonly string[];

      /**
       * Month names used inside a date (`MMMM` of templates with a day before the month, such as `D
       * MMMM`), Russian's genitive "мая" next to the standalone "май" of `months`. `months` by
       * default.
       *
       * NOTE: `Intl` locales have them when they differ from the standalone names, and there they
       * aren't enumerable (spreading one into a custom locale doesn't keep them). A custom locale
       * may supply its own. Day.js's `months.f` (its locale files make `months` a function for
       * those).
       */
      $months?: readonly string[] | undefined;

      /**
       * Short month names used inside a date (`MMM` of templates with a day before the month),
       * `monthsShort` by default. The same as `$months` otherwise.
       */
      $monthsShort?: readonly string[] | undefined;

      /**
       * Weekday names, Sunday first (`dddd`).
       */
      weekdays: readonly string[];

      /**
       * Short weekday names (`ddd`), the first 3 letters of `weekdays` by default.
       */
      weekdaysShort?: readonly string[];

      /**
       * Minimal weekday names (`dd`), the first 2 letters of `weekdays` by default.
       */
      weekdaysMin?: readonly string[];

      /**
       * The first day of the week, 0 is Sunday (the default) and 6 is Saturday (see `Weekday`). An
       * integer out of that range (or anything else) is Sunday.
       */
      weekStart?: number;

      /**
       * The days of the new year its first week needs (`w`), 1 (the week of January 1st) by
       * default. ISO weeks need 4 (the week of January 4th). An integer from 1 to 7 is kept,
       * anything else is 1.
       *
       * NOTE: Day.js's `yearStart` (`weekOfYear` plugin), Moment.js's `7 + dow - doy`.
       */
      yearStart?: number;

      /**
       * The meridiem of an hour (`A`, and `a` when `isLowercase`), `"AM"` / `"PM"` by default.
       */
      meridiem?: (hour: number, minute: number, isLowercase: boolean) => string;

      /**
       * The ordinal of a number (`Do`), `"1st"` in English.
       *
       * NOTE: Day.js's `en` wraps it in brackets (`"[1st]"`), those are removed when formatting.
       */
      ordinal: (number: number, token?: string) => string | number;

      /**
       * What invalid instances format to, `"Invalid Date"` by default.
       */
      invalidDate?: string;
    }

    /**
     * A locale of a factory with the addons `Ids`: the fields of a locale, plus the ones each addon
     * adds (`relativeTime`, `calendar`, `formats`, ...). `Locale` is plain core.
     *
     * NOTE: Locales are shared by every factory at runtime, only the type follows the factory.
     */
    export type Locale<Ids extends string = never> = LocaleMembers & Kinds<Ids, "Locale">;
  }
}
