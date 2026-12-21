import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * How a format token formats an instance (see `Utils.formatToken`).
     */
    export type TokenFormatter = (
      instance: Yuga,
      locale: Locale,
      format: (instance: Yuga, template: string, locale: Locale) => string
    ) => string | number;

    export interface UtilsMembers {
      /**
       * The index of each settable unit in the wall-clock values `[y, M, D, h, m, s, ms]`, the same
       * order as the `Date` constructor's arguments (the month is 0-indexed).
       */
      readonly wall: {
        y: 0;
        M: 1;
        D: 2;
        h: 3;
        m: 4;
        s: 5;
        ms: 6;
      };

      /**
       * The short unit of any unit spelling, case-insensitively (`"Days"` is `"d"`, `"M"` is
       * `"M"`), `null` when unknown (or not a string). The same normalization as `add`, `startOf`,
       * `get`…, and the one way to resolve a unit (`"hours"`, `"hour"` and `"h"` are all `"h"`).
       * `"isoWeek"` is `"w"`: a week, whose bounds start on Monday (`startOf("isoWeek")`). Every
       * unit-taking method follows the rule of `Unit` for an unknown unit.
       */
      readonly unit: (name: string) => Unit.Short | null;

      /**
       * Any value as a number, `NaN` where `Number` throws (a symbol, an object without a
       * primitive, a `Temporal` value): a bigint is its number (`1n` is 1). Addons read every
       * numeric argument with it, so a value that isn't a number is `NaN` (an invalid instance)
       * rather than a throw.
       */
      readonly number: (value: unknown) => number;

      /**
       * The locale of an instance, or of a config (its `locale`, the locale of the instance it
       * parses, or the global one), `en` when unknown. Addons use it rather than looking locales
       * up.
       */
      readonly localeOf: (that: Yuga | Config) => Locale;

      /**
       * The method an addon wraps, in the `f` of a holder: the one another addon set on this
       * factory's class before, or core's, and a later `yuga.augment` that replaces core's method
       * is in `f` too. Read `f` in the wrapper (`const add = previous("add")`, then
       * `add.f.call(this, ...)`), don't copy it when installing the addon.
       */
      previous: (name: string) => { readonly f: Function };

      /**
       * The locale name to give `Intl`: the name when `Intl` has data for it, otherwise `"en"`. A
       * custom locale (`"custom"`) or a malformed name (`"x_y"`, which `Intl` throws for) is
       * English everywhere, rather than the host's locale where `Intl` falls back to it. Addons
       * pass it to every `Intl` constructor. `of` is the constructor whose data is checked
       * (`Intl.DurationFormat`…), `Intl.DateTimeFormat` by default.
       */
      readonly intlName: (
        name: string,
        of?: { supportedLocalesOf(name: string): string[] }
      ) => string;

      /**
       * Adds a getter to the locales built out of `Intl` that reads its value once, then replaces
       * itself with it (building formatters and `Intl.Locale`s is slow, most locales are only used
       * for a few tokens). Returns the getters of every such locale, to define on a new one: the
       * names of months and weekdays come with core's, `yugajs/addons/locales` adds the rest.
       */
      readonly lazy: (key: string, read: (locale: Locale) => unknown) => PropertyDescriptorMap;

      /**
       * Builds the locale of a name, set by `yugajs/addons/locales` (a registered name resolves
       * without it): given a lowercase name and optionally a partial locale object to merge over
       * it, returns the name to register it under (without its calendar) and the locale, or
       * `undefined` when unknown. Never throws.
       */
      resolveLocale?: (
        name: string,
        partial?: object
      ) => [name: string, locale: Locale] | undefined;

      /**
       * The first day of a locale's week (0 is Sunday): its `weekStart` when it is an integer from
       * 0 to 6, otherwise 0. Addons read it rather than the locale's own (unchecked) value.
       */
      readonly weekStart: (locale: Locale) => Weekday;

      /**
       * The days of the new year the first week of a locale needs: its `yearStart` when it is an
       * integer from 1 to 7, otherwise 1.
       */
      readonly yearStart: (locale: Locale) => number;

      /**
       * The week of the year of an instance, for weeks starting on `weekStart` (0 is Sunday) whose
       * first week of the year has at least `yearStart` days in it (a locale's `weekStart` and
       * `yearStart`, ISO weeks are 1 and 4). `NaN` when invalid.
       */
      readonly weekOfYear: (instance: yuga.Yuga, weekStart: number, yearStart: number) => number;

      /**
       * The epoch milliseconds of wall-clock values `[y, M, D, h, m, s, ms]` (see `wall`) in a time
       * zone (`undefined` is the system's), `NaN` when invalid. Overflowing values carry (`M: 12`
       * is January of the next year) and years 0-99 stay as written, the same as `parse` reads a
       * string without an offset.
       */
      readonly fromWall: (wall: number[], timeZone: string | undefined) => number;

      /**
       * The wall-clock values `[y, M, D, h, m, s, ms]` of an instance (see `wall`) with its ISO
       * date: in another calendar (`yugajs/addons/chronology`), the ISO date rather than the
       * calendar's. Every value is `NaN` when invalid.
       */
      readonly isoWallOf: (instance: yuga.Yuga) => number[];

      /**
       * The UTC offset in milliseconds of an epoch in a time zone (not `undefined`, the system's:
       * pass its id), and the epochs `[start, end)` between the transitions around it that have it:
       * `end` is the next transition, `-Infinity` and `Infinity` past the first and the last.
       * Cached, the same as `fromWall` reads it. Every value is `NaN` for an invalid epoch or time
       * zone.
       */
      readonly offsetWindow: (
        epoch: number,
        timeZone: string
      ) => readonly [start: number, end: number, offset: number];

      /**
       * The days in an ISO month (0-indexed, overflowing: `M: 12` is January of the next year) of a
       * whole year, years 0-99 and negative ones as written.
       */
      readonly daysInMonth: (year: number, month: number) => number;

      /**
       * The epoch milliseconds of an instance moved by a value of a unit (`add`'s, in the
       * instance's time zone and calendar), `NaN` when out of the range of dates. Without creating
       * an instance.
       */
      readonly valueOfAdd: (
        instance: yuga.Yuga,
        value: number,
        unit?: Unit,
        prefer?: boolean
      ) => number;

      /**
       * The format parsing tokens of addons, read by `yugajs/addons/custom-parse-format`, unset
       * until one adds a token (`yugajs/addons/weeks` adds `w` and `ww`). Each token has the regex
       * of its single capturing group, and how the text it matched changes the parsed wall-clock
       * values (`[y, M, D, h, m, s, ms]`, see `wall`), once the format's own fields and their
       * defaults are read (before `A` / `a` moves the hour), with the locale and the config parsed,
       * and the values the format itself read (`read`, `undefined` for a field it has no token for,
       * before the defaults). Either addon can be installed first.
       *
       * - Tokens are read longest first, among these and the built-in ones (`tokensMap`), whatever
       *   order they were added in: `EE` is read before `E`, and `YYYY` before a custom `YYY`.
       * - A name is any text, matched as written (`"+"` is a plus sign, not a regex). An empty name
       *   is ignored.
       * - They don't replace the built-in tokens, a token with the name of one is never read.
       * - Text in brackets is literal, no token is read inside it.
       *
       * ```ts
       * // NOTE: The week of the year (`weekOf` stands for the addon's code).
       * (yuga.$.parseTokens ??= {}).w = [
       *   "(\\d{1,2})",
       *   (wall, raw, locale) => (wall[2] += (+raw - weekOf(wall, locale)) * 7),
       * ];
       * ```
       *
       * NOTE: Formats are compiled once and cached, tokens only apply to formats not used yet.
       */
      parseTokens?: Record<
        string,
        [
          pattern: string,
          apply: (
            wall: number[],
            raw: string,
            locale: Locale,
            config: Config,
            read: readonly (number | undefined)[]
          ) => void,
        ]
      >;

      /**
       * The hooks of `yugajs/addons/chronology`, where core's steps on the wall clock (the fields,
       * the epoch of a wall clock, adding and the bounds of a unit) work on another calendar's
       * years, months and dates, and the global chronology. Each hook is unset until the addon is
       * installed. `add` and `bounds` only run for an instance whose fields `fields` set, the
       * others answer `undefined` for the ISO calendar (core then goes on as if they weren't set).
       *
       * NOTE: An instance's fields (`year()`, `month()`, `date()`, and the wall clock of `set`) are
       * the calendar's (its chronology, `$k`), the rest (the time, the day of the week) is the same
       * in every calendar.
       */
      readonly calendar: {
        /**
         * The chronology of new instances that don't name one (`Yuga.create` without one),
         * `"iso8601"` until `yuga.chronology(id)` sets another.
         */
        id: string;

        /**
         * The chronology of a config: its `chronology`, the calendar its `locale` names, the
         * chronology of the instance it parses, or the global one (`id`). Set by the addon for the
         * others (`custom-parse-format`), core passes the config to `fields`.
         */
        chronology?: (config: Config) => string;

        /**
         * Whether a chronology id is valid although `Intl` and Temporal don't know it (a calendar
         * `yugajs/addons/custom-chronology` registers): `true` makes it a chronology of
         * `chronology()`, `yuga.chronology(id)` and the config. `false` or `undefined` leaves it to
         * `Temporal`, which ignores an unknown one.
         */
        known?: (id: string) => boolean | undefined;

        /**
         * The name of an instance's month or era in a calendar that `Intl` doesn't know, for the
         * tokens `MMMM`, `MMM`, `N` and `NNNN` (`style` is `"long"` or `"short"`, `withDay` is
         * whether the month is written with its day, `D MMMM`): `undefined` goes on to `Intl`'s. It
         * is asked for every instance in a calendar other than ISO's and Gregorian's.
         */
        names?: (
          instance: Yuga,
          type: "month" | "era",
          style: "long" | "short",
          withDay: boolean | undefined,
          locale: string
        ) => string | undefined;

        /**
         * The unit fields of an instance in its calendar, `[y, M, D, h, m, s, ms, d, offset,
         * window]` (the ISO calendar's, see `fieldsAt`, are built by reading one of them): called
         * when an instance is created, it sets and returns the fields to use, with the ISO year,
         * month and date at indexes 10 to 12 (the week of the year is ISO's). For the ISO calendar
         * the fields it was given, or `undefined` to build them when read. An instance parsed from
         * a config (`new Yuga(config)`) has the global chronology until this sets the config's
         * (`chronology`), first.
         */
        fields?: (instance: Yuga, config?: Config) => number[] | undefined;

        /**
         * The epoch milliseconds of a wall clock `[y, M, D, h, m, s, ms]` in the calendar of an
         * instance (or of a config, see `chronology`, for the parsing of `custom-parse-format`) and
         * a time zone (see `fromWall`), `prefer` keeps its offset when valid.
         */
        fromWall?: (
          instance: Yuga | Config,
          wall: number[],
          timeZone: string | undefined,
          prefer?: Yuga
        ) => number | undefined;

        /**
         * The epoch milliseconds of an instance with an amount of a month, quarter or year added
         * (the unit is short, see `unit`), `NaN` when invalid. Days and weeks are added to the ISO
         * wall clock (indexes 10 to 12 of the fields) by core, the same in every calendar.
         */
        add?: (instance: Yuga, value: number, unit: Unit.Short, prefer?: boolean) => number;

        /**
         * The `[start, end]` of a day, week, month, quarter or year (see `startOf`), `which` is 1
         * for the start only (the end is `NaN`), 2 for the end only and 3 for both.
         */
        bounds?: (
          instance: Yuga,
          unit: Unit.Short,
          weekStart: number,
          which: 1 | 2 | 3
        ) => [number, number];

        /**
         * The whole months from the month of `a` to the one of `b` (their years and months), for
         * the difference in months.
         */
        months?: (a: Yuga, b: Yuga) => number | undefined;

        /**
         * The day of the year of an instance in its calendar (1 for the first day), for
         * `yugajs/addons/day-of-year`. `undefined` for the ISO calendar.
         */
        dayOfYear?: (instance: Yuga) => number | undefined;

        /**
         * Whether the year of an instance is a leap year in its calendar (a 13th month in the
         * Hebrew calendar, a longer year in the others), for `yugajs/addons/is-leap-year`.
         * `undefined` for the ISO calendar.
         */
        inLeapYear?: (instance: Yuga) => boolean | undefined;
      };

      /**
       * The default display format, ISO 8601 with the local offset (the same as Day.js).
       *
       * @constant "YYYY-MM-DDTHH:mm:ssZ"
       */
      readonly format: string;

      /**
       * Adds a format token, or replaces one: `format` calls `formatter` with the instance and its
       * locale. This is how addons add tokens (e.g. `k`, the hour from 1 to 24):
       *
       * ```ts
       * yuga.$.formatToken("k", ({ h }) => h || 24);
       * ```
       *
       * NOTE: The default templates, `"YYYY-MM-DDTHH:mm:ssZ"` and `"YYYY-MM-DDTHH:mm:ss[Z]"` (what
       * `format()` uses, and the UTC one), don't read the tokens, so replacing `YYYY`, `HH` and the
       * like doesn't change them. This holds for any template equal to either string, not only
       * `format()` without a template.
       *
       * Templates already used are compiled again, they may have read the token as literal text.
       * Parsing doesn't read the token (see `parseTokens`).
       *
       * A name is any text, matched as written (`"+"` and `"."` are those characters, not a regex),
       * and a longer token wins over a shorter one that shares its prefix, whichever was added
       * first. Text in brackets is matched before tokens, a token is never read inside it (`[k]`
       * stays the literal `k`), only a token named as the whole bracket (`"[k]"`) replaces it. An
       * empty name (it would match everywhere), one that isn't a string or a formatter that isn't a
       * function adds nothing.
       *
       * It returns the formatter it replaced (`null` for a new token), so a formatter can leave the
       * instances it doesn't format to it. `inDate` sets the formatter of a month name (`MMM`,
       * `MMMM`) in a template with a day before the month (`D MMMM`), core keeps those apart (the
       * names a locale's `$months` has).
       *
       * A token that stands for a template in each locale (`LT` is `h:mm A` in `en`) formats it
       * with the `format` it's given (`instance.format` would apply `postformat` to the inner
       * result):
       *
       * ```ts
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

      /**
       * The time zone an instance of the config is in, `undefined` is the system's.
       *
       * `config.zone` comes first (validated, `""` when unknown: the instance is invalid, in the
       * default time zone), then Yuga instances and `Temporal.ZonedDateTime`s keep theirs, and
       * `config.utc` is `"UTC"`.
       */
      zone(config: Config): string | undefined;

      /**
       * Extracts the epoch milliseconds out of the provided config, `NaN` when invalid. Wall-clock
       * values are read in `timeZone` (see `zone`).
       *
       * - `undefined` is now, `null` is invalid, numbers are epoch milliseconds.
       * - Yuga instances, `Temporal.ZonedDateTime` and `Temporal.Instant` keep their epoch.
       * - Strings with a format go to `parseFormatted` (`yugajs/addons/custom-parse-format`), they're
       *   invalid without it. Strings without one use an ISO 8601
       *   `YYYY[-MM[-DD]][THH[:mm[:ss[.SSS]]]]` regex as wall-clock values (unless they end in `Z`
       *   or an offset; Day.js's loose forms are `yugajs/addons/lenient-parse`'s, RFC 2822
       *   `yugajs/addons/rfc2822`'s). Years 0000-0099 stay as is.
       * - Strings go through `preparse` first, when set.
       * - The parsables of addons (arrays, plain objects, `bigint`s, `Temporal.PlainDate`…) go to
       *   their `handlers`.
       * - Everything else is read the same as the `Date` constructor, and is invalid where it would
       *   throw (a `bigint` or a `Temporal.PlainDate` without its addon).
       */
      parse(config: Config, timeZone: string | undefined): number;

      /**
       * The epoch milliseconds of a parsable (`NaN` when invalid) without creating an instance, the
       * way `isBefore` reads its argument: an instance keeps its own, a string without an offset is
       * read in the default time zone (`yuga.tz.setDefault`), the same as `yuga(parsable)`. Addons
       * that compare with a parsable use it (`yugajs/addons/is-between`).
       *
       * NOTE: Not a hook, core calls its own. To change how values are read see `parse` and `zone`.
       */
      epoch(parsable: Parsable): number;

      /**
       * How core reads the values of addons, by constructor. Each constructor has one handler,
       * setting it again replaces it, so the order addons are installed in doesn't change any
       * result.
       *
       * - `parse` reads parsables `parse` doesn't read itself (`Array` for any array, otherwise the
       *   parsable's `constructor`: `Object` for plain objects only), right before reading the rest
       *   as the `Date` constructor would. It returns the epoch milliseconds, `NaN` when invalid
       *   (or when it throws), and can call `yuga.$.parse` with a parsable core knows. A `bigint`
       *   is looked up by `BigInt`. `undefined`, `null`, numbers, strings, dates, instances,
       *   `Temporal.ZonedDateTime`s and `Temporal.Instant`s never get here.
       * - `add` moves an instance by an object value of `add` (`sign` 1) and `subtract` (`sign` -1),
       *   by the value's `constructor` (`Object` for plain objects, a class). Numbers never get
       *   here, and objects without one are read as numbers.
       * - `set` sets an instance by an object given to `set` in place of a unit (`set({ hour: 1 })`),
       *   by the value's `constructor` too. Units (strings) never get here, objects without one are
       *   read as a unit, and invalid instances stay as they are without calling it.
       *
       * ```ts
       * yuga.$.handlers.set(Array, {
       *   parse: (config, timeZone) => yuga.$.parse({ ...config, parsable: … }, timeZone),
       * });
       * yuga.$.handlers.set(Duration, {
       *   add: (instance, duration: Duration, sign) => instance.add(duration.asMilliseconds() * sign),
       * });
       * ```
       */
      readonly handlers: Map<
        object,
        {
          parse?: (config: Config, timeZone: string | undefined) => number;
          add?: (instance: Yuga, value: never, sign: 1 | -1) => Yuga;
          set?: (instance: Yuga, values: never) => Yuga;
        }
      >;

      /**
       * Adds a hook on top of the one already set, so several addons can share one: `wrap` gets the
       * previous hook (`undefined` when none is set, otherwise bound to `yuga.$`) and returns the
       * new one, which decides when to call it. Addons set their hooks with it, assigning a hook
       * directly (`yuga.$.preparse = …`) still replaces what was there.
       *
       * - `parseString` and `zoneOf` chain: the newest runs first and falls back to `previous` when
       *   it has no answer of its own (`undefined`).
       * - `preparse`, `postformat` and `parseFormat` compose: the newest transforms the output of
       *   `previous`.
       *
       * ```ts
       * yuga.$.hook(
       *   "parseString",
       *   (previous) => (input, config, timeZone) =>
       *     input === "tomorrow" ? Date.now() + 864e5 : previous?.(input, config, timeZone)
       * );
       * yuga.$.hook(
       *   "postformat",
       *   (previous) => (output, instance) =>
       *     (previous?.(output, instance) ?? output).toUpperCase()
       * );
       * ```
       *
       * NOTE: `parseFormatted` has a single reader (`NaN` is its answer for a string it can't read,
       * there is nothing to fall back on), and `parse` and `zone` are wrapped by assigning them.
       */
      hook<K extends "parseString" | "zoneOf" | "preparse" | "postformat" | "parseFormat">(
        name: K,
        wrap: (previous: NonNullable<UtilsMembers[K]> | undefined) => NonNullable<UtilsMembers[K]>
      ): void;

      /**
       * Reads a string parsable in the config's `format` (each of them, when a list), the epoch
       * milliseconds or `NaN` when invalid. Wall-clock values are read in `timeZone`, `input` is
       * the string after `preparse`. `parse` calls it for every string with a format, they're
       * invalid when it is unset (the default). Set by `yugajs/addons/custom-parse-format`
       * (Day.js's `customParseFormat`).
       */
      parseFormatted?: (input: string, config: Config, timeZone: string | undefined) => number;

      /**
       * Rewrites each format of a string parsable before it is read (`yugajs/addons/
       * localized-format` expands `L`, `LT`…), unset by default. Called by
       * `yugajs/addons/custom-parse-format`. Set it with `hook`.
       */
      parseFormat?: (format: string, config: Config) => string;

      /**
       * Reads a string `parse` can't read itself (`yugajs/addons/iso`'s RFC 9557 strings, week
       * dates…), unset by default. Strings that don't match Day.js's loose regex get here before
       * `Date` reads them, strings in UTC or with an offset only when `Date` finds them invalid.
       * Strings in the RFC 2822 grammar (`Mon, 01 Jan 2024 10:00:00 GMT`) never get here, core
       * reads them, `NaN` for a field out of range or a wrong weekday. It returns the epoch
       * milliseconds (`NaN` when invalid), or `undefined` to leave the string to `Date`, and can
       * call `yuga.$.parse` with another parsable. Set it with `hook`, another addon may read other
       * strings.
       */
      /**
       * The epoch of a string in RFC 2822 form (`yugajs/addons/rfc2822`), `NaN` when it looks like
       * one and isn't a date (a field out of range, a wrong weekday), `undefined` for any other
       * string (core goes on with it). Unset by default.
       */
      rfc?: (input: string) => number | undefined;

      parseString?: (
        input: string,
        config: Config,
        timeZone: string | undefined
      ) => number | undefined;

      /**
       * The time zone of a string parsable (`yugajs/addons/iso` reads its RFC 9557 annotation),
       * unset by default. `zone` asks it only for a string, when the config has no `zone` and isn't
       * `utc`, `undefined` is the default time zone. Other parsables never get here. Set it with
       * `hook`.
       */
      zoneOf?: (config: Config) => string | undefined;

      /**
       * The offset of the last string `parse` read, the text as written in it: `"Z"` (or `"z"`), or
       * a sign and hours with optional minutes (`"+05"`, `"+0530"`, `"+05:30"`, and with
       * `yugajs/addons/iso` seconds, `"+05:30:15"`). The RFC 2822 path records its US zone names as
       * `"-0500"`…`"-0800"` (`EST` to `PDT`), and `UT`, `GMT` and the military letters as `"Z"`.
       *
       * - `parse` sets it when it reads an offset itself (a string ending in `Z` or `±HH:mm` /
       *   `±HHmm`, `"Z"` for the former), and to `""` when it leaves the string to `Date` as a last
       *   resort: `Date` reads it in the system's time zone, unless the string names one `Date`
       *   knows (`GMT+0530`, `EST`).
       * - `yugajs/addons/iso`'s `parseString` sets it to the offset of the strings it reads with one,
       *   `yugajs/addons/custom-parse-format` to the text of the `Z` / `ZZ` token of the format
       *   that parsed (`undefined` when that format has none).
       * - A string without an offset doesn't set it, and nothing resets it: clear it before a `parse`
       *   and read it right after. `yugajs/addons/parse-zone` reads it.
       *
       * NOTE: Not a hook, it's set rather than called, so reading an offset costs no second parse.
       * perf, the text as written: converting it costs every parse, only its reader does.
       */
      offset?: string | undefined;

      /**
       * Rewrites a string parsable before `parse` reads it (Day.js's `preparse`), unset by default.
       * The config keeps the string as given. Set it with `hook`.
       */
      preparse?: (input: string, config: Config) => string;

      /**
       * Rewrites the result of `format` (Day.js's `postformat`), unset by default. Tokens that
       * format again (`LT`, `L`…) use the formatter they're given (see `formatToken`), so only the
       * outermost result goes through it. Set it with `hook`.
       */
      postformat?: (output: string, instance: Yuga) => string;
    }

    /**
     * The helpers of a factory with the addons `Ids` (`yuga.$`): core's, plus the ones each addon
     * adds. `Utils` is plain core.
     */
    export type Utils<Ids extends string = never> = UtilsMembers & Kinds<Ids, "Utils">;
  }
}
