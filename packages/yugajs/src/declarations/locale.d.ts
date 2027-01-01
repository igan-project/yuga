import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * A day of the week, 0 is Sunday and 6 is Saturday.
     */
    export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

    /**
     * A day of the week as `dayOfWeek` numbers it, 1 is Monday and 7 is Sunday.
     */
    export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7;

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
      weekStart?: number extends Unbranded<W> ? number : W extends Weekday ? W : Weekday;
      yearStart?: number extends Unbranded<Y>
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
      /**
       * The words `numeric: "auto"` and `"never"` write instead of a count in relative time, by the
       * count, negative in the past (`"-1"` of `day` is "yesterday"). A unit that has them has all
       * it has: any other count is written as one.
       */
      named?: Partial<Record<"-2" | "-1" | "0" | "1" | "2", string>>;
      /**
       * The language whose plural rules pick the text of a count, for a locale the engine has none
       * of.
       */
      plurals?: "ar" | "hi";
    }

    /**
     * What every pack says of itself, so a factory files it: its kind (the addon that reads it) and
     * the tag of its language. The packs of `yugajs/locale/<kind>/<tag>` are one each.
     */
    export interface Pack {
      /**
       * The addon that reads the pack: `words` (the locales addon), `duration`, `date` or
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
     * CLDR's interval patterns where the engines' text differs, by the format and where the dates
     * differ the most: `".Ms:d"` is a `medium` date and a `short` time with the day differing,
     * `"y1M3d1:M"` the options `year`, `month: "short"` and `day` with the month differing (a
     * letter and the width of the option: 1 `numeric`, 2 `2-digit`, 3 `short`, 4 `long`, 5
     * `narrow`). A pattern writes the numbers (`1` a year, `D` a day, `J` an hour) in the locale's
     * digits and the months, weekdays and day periods with the engine's own names, CLDR's text for
     * the rest: `"D–D 5 1"` is `15–17 May 2024`, `\\` quotes the next character. The first of a
     * field is the start's, the second the end's. The other keys are the names an engine writes
     * differently, `"5": "May>of May"`, CLDR's text for the engine's (`P.s` for the day periods of
     * a format only), `n` the numbering system and `c` the calendar to write them in, `t` where the
     * dash is between thin spaces.
     */
    export type RangeRules = { [key: string]: string };

    /**
     * What a date pack (`yugajs/locale/date/en`) holds: CLDR's patterns of the ranges `formatRange`
     * writes (`range`) and of `toLocaleString`'s dates (`date`, read by the `locales` addon), where
     * an engine's own data differs. A partial locale to register under the language's name
     * (`yuga.define({ locales: { en } })`), or given to a factory with `yuga.locale("en", [en])`.
     */
    export interface DatePack extends Pack {
      readonly kind: "date";
      range: RangeRules;
      date?: RangeRules;
      /**
       * The code that writes the patterns, so only apps with a date pack have it.
       */
      write: DateWriter;
    }

    /**
     * What writes a date pack's patterns (`range` for `formatRange`, `date` for `toLocaleString`).
     */
    export interface DateWriter {
      range(
        format: Intl.DateTimeFormat,
        start: number,
        end: number,
        patterns: RangeRules,
        options: Intl.DateTimeFormatOptions | undefined,
        used: Intl.DateTimeFormatOptions | undefined,
        tag: string | undefined,
        chronology: boolean
      ): string;
      date(
        date: Yuga,
        locales: Intl.LocalesArgument,
        options: Intl.DateTimeFormatOptions | undefined,
        patterns: RangeRules | undefined,
        tags: string[],
        tag: string | undefined,
        intl: (locales: string) => Intl.LocalesArgument,
        rules: RangeRules | undefined,
        requested: Intl.LocalesArgument
      ): string | undefined;
    }

    /**
     * A pack of `toLocaleString`'s words, merged into a locale: `yuga.define({ locales: { de } })`.
     */
    export interface DurationFormatPack extends Pack {
      readonly kind: "duration";
      duration: DurationFormatter;
    }

    /**
     * The text of a duration in CLDR's words, what a pack holds (see `build.ts`).
     */
    export type DurationFormatter = (
      formatter: Intl.DurationFormat,
      total: Temporal.Duration,
      native?: boolean
    ) => string;

    /**
     * A phrase with placeholders in braces (`"every {unit}"`), or a table of them to choose from.
     *
     * A table is keyed by what the phrase depends on, the first key that exists is taken and a
     * table that results is chosen from again: a plural category of `Intl.PluralRules` (`one`,
     * `two`, `few`, `many`, `other`), a unit's letter (`y`, `M`, `w`, `d`, `h`, `m`, `s`), a
     * weekday's number (`"0"` is Sunday) or a count (`"2"`), whichever the word documents. `other`
     * is the last choice.
     */
    export type RecurrencePattern = string | { [key: string]: RecurrencePattern };

    /**
     * The phrases `rule.humanize()` puts together, each a whole phrase with placeholders rather
     * than single words, so a language can order them and inflect them its own way. A locale
     * supplies the ones it has in its `recurrence`, English's are used for the rest. The packs of
     * `yugajs/locale/recurrence/*` (`import fr from "yugajs/locale/recurrence/fr"; yuga.define({
     * locales: { fr } })`) hold all of them for a language.
     *
     * Names, unit nouns and times come from the locale's `Intl` data, the placeholders hold them:
     * `{unit}` (`"2 weeks"`, `"week"` for 1), `{days}`, `{months}`, `{date}`, `{times}`...
     */
    export interface RecurrenceWords {
      /**
       * The frequency (`"every day"`, `"every 2 weeks"`). Placeholders: `{n}` the interval,
       * `{unit}` the unit's noun with the count (`"2 weeks"`, `"week"` for 1). A table is keyed by
       * the unit's letter (for words that agree with its gender: a word in front of a day is not
       * the one in front of a week), then by the interval (`"1"`) or its plural category (`"every
       * {n} weeks"`).
       */
      every: RecurrencePattern;
      /**
       * Monday to Friday, in place of `every` (`"every weekday"`).
       */
      weekday: string;
      /**
       * The weekdays (`"on Monday and Wednesday"`), `{days}`.
       */
      on: string;
      /**
       * The months (`"in March and May"`), `{months}`.
       */
      in: string;
      /**
       * The days of the month (`"on the 1st and last day of the month"`), `{days}` are ordinals.
       */
      monthDay: string;
      /**
       * The days of the year, like `monthDay`.
       */
      yearDay: string;
      /**
       * The weeks of the year (`"in week 2"`), `{weeks}`.
       */
      weekNumber: string;
      /**
       * The positions in the set (`"on the 1st instance"`), `{positions}` are ordinals.
       */
      position: string;
      /**
       * A date or month the calendar doesn't have moves to the previous one (`skip: "backward"`).
       */
      skipBackward: string;
      /**
       * Like `skipBackward`, the next valid date (`skip: "forward"`).
       */
      skipForward: string;
      /**
       * The times (`"at 9:30 AM and 10:30 AM UTC"`), `{times}`, with the zone's name when the rule
       * has one. A table is keyed by the first hour as it is written (`"1"`, `"13"`), for the
       * languages whose word depends on it (Spanish "a la 1:00", "a las 2:00").
       */
      at: RecurrencePattern;
      /**
       * The minutes of a rule with no hours (`"at minute 15"`), `{minutes}`.
       */
      atMinute: string;
      /**
       * The seconds of a rule with no hours, `{seconds}`.
       */
      atSecond: string;
      /**
       * The first date, with the option `start` (`"starting from January 6, 2025"`), `{date}`.
       */
      from: string;
      /**
       * The last date (`"until March 1, 2025"`), `{date}`.
       */
      until: string;
      /**
       * The count (`"for 10 times"`), `{n}`. A table is keyed by the count's plural category.
       */
      count: RecurrencePattern;
      /**
       * A weekday that has an ordinal (`"2nd Monday"`), `{ordinal}` and `{day}`.
       */
      nth: string;
      /**
       * The last (`"last Friday"`, `"on the last day"`). A table is keyed by the weekday's number
       * (`"5"`) for the languages that agree the word with it, `"D"` is for a day of the month or
       * year, or a position.
       */
      last: RecurrencePattern;
      /**
       * A position from the end other than the last (`"2nd to last"`), `{ordinal}` the position's
       * ordinal and `{n}` its number. A table is keyed by the number (`"2"` is the one before the
       * last in German), then like `last`, then by the plural category.
       */
      toLast: RecurrencePattern;
      /**
       * The week's first day (`"week starts on Monday"`), `{day}`.
       */
      weekStart: string;
      /**
       * The additional dates (`"with 2 additional dates"`), `{n}`. A table is keyed by the plural
       * category.
       */
      extraDates: RecurrencePattern;
      /**
       * The excluded dates (`"excluding 1 date"`), `{n}`. Like `extraDates`.
       */
      excludeDates: RecurrencePattern;
      /**
       * The occurrences moved to another time (`"with 1 moved date"`), `{n}`. Like `extraDates`.
       */
      movedDates: RecurrencePattern;
      /**
       * Joins the last two items of a list. An empty one (what the packs have) writes the lists
       * with `Intl.ListFormat` of the locale instead.
       */
      and: string;
      /**
       * The ordinal of a day or position (`"{n}."` is German's), `{n}`. A table is keyed by the
       * weekday's number or `"D"`, then by a number (`"#2"`) or the plural category of an ordinal
       * (`Intl.PluralRules` with `type: "ordinal"`: `"{n}st"` for `one` in English). The locale's
       * `ordinal` is used when there is none.
       */
      ordinal?: RecurrencePattern;
      /**
       * The weekdays' names as they are after `on`, `nth` and `weekStart` (the accusative of Slavic
       * languages), from Sunday. The locale's `weekdays` are used when there is none.
       */
      onDays?: readonly string[];
      /**
       * The months' names as they are after `in`, from January (the prepositional of Slavic
       * languages). The locale's `months` are used when there is none.
       */
      inMonths?: readonly string[];
      /**
       * The order of the phrases in the text, each a name in braces that is left out when the rule
       * has none of it: `{every}`, `{on}`, `{in}`, `{monthDay}`, `{yearDay}`, `{weekNumber}`,
       * `{skip}`, `{at}`, `{from}`, `{until}`, `{count}`, `{position}`, `{weekStart}`, `{extra}`
       * and `{exclude}` (English's order is the default). The spaces around a phrase that is left
       * out are collapsed.
       */
      order?: string;
    }

    /**
     * What a pack of `yugajs/locale/recurrence/*` is: the words of a language for
     * `rule.humanize()`, a partial locale to register under the language's name (`yuga.define({
     * locales: { fr } })`).
     */
    export interface RecurrencePack extends Pack {
      readonly kind: "recurrence";
      recurrence: RecurrenceWords;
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
       * default, also for a definition that gives `months` over a locale that has `$months`.
       *
       * NOTE: `Intl` locales have them when they differ from the standalone names, and there they
       * aren't enumerable (spreading one into a custom locale doesn't keep them). A custom locale
       * may supply its own. Day.js's `months.f` (its locale files make `months` a function for
       * those).
       */
      $months?: readonly string[] | undefined;

      /**
       * Short month names used inside a date (`MMM` of templates with a day before the month),
       * `monthsShort` by default, also for a definition that gives `monthsShort` over a locale that
       * has `$monthsShort`. The same as `$months` otherwise.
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
