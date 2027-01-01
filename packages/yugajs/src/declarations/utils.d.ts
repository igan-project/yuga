import "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * How a format token formats an instance (see `formatToken` of `yugajs/addons/format`).
     */
    export type TokenFormatter = (
      instance: Yuga,
      locale: Locale,
      format: (instance: Yuga, template: string, locale: Locale) => string
    ) => string | number;

    /**
     * The names of the methods of a type.
     */
    type MethodName<Type> = {
      [Key in keyof Type]-?: Type[Key] extends (...args: never[]) => void ? Key : never;
    }[keyof Type];

    /**
     * What an addon adds to read a kind of value core doesn't (see `UtilsMembers.handlers`), the
     * value is the instance of the constructor the handler is set for.
     */
    export interface Handler<Value> {
      parse?: (config: Config, timeZone: string | undefined) => number;
      // NOTE: A handler calculates with a `number`, so what it returns may be typed invalid.
      add?: (instance: Yuga, value: Value, sign: 1 | -1) => Yuga | yuga.Yuga.Invalid;
    }

    /**
     * The handlers by constructor (any value with a `prototype`: `BigInt` has no `new`), each typed
     * with the instances of its own constructor.
     */
    export interface Handlers {
      get<Value extends object>(constructor: {
        readonly prototype: Value;
      }): Handler<Value> | undefined;
      set<Value extends object>(
        constructor: { readonly prototype: Value },
        handler: Handler<Value>
      ): this;
      delete(constructor: { readonly prototype: object }): boolean;
      has(constructor: { readonly prototype: object }): boolean;
    }

    export interface UtilsMembers<Ids extends string = never> {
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
       * `"M"`), `null` when unknown. The same normalization as `add`, `startOf`, `get`…, and the
       * one way to resolve a unit (`"hours"`, `"hour"` and `"h"` are all `"h"`). `"isoWeek"` is
       * `"w"`: a week, whose bounds start on Monday (`startOf("isoWeek")`). Every unit-taking
       * method follows the rule of `Unit` for an unknown unit.
       */
      readonly unit: (name: string) => Unit.Short | null;

      /**
       * A number, bigint, string or number-like object (a duration, an instance: its `valueOf`) as
       * a number (a bigint is its number, `1n` is 1, a string that isn't one is `NaN`, so is
       * `undefined`). Addons read every numeric argument with it.
       */
      readonly number: (
        value: number | bigint | string | null | undefined | { readonly valueOf: () => number }
      ) => number;

      /**
       * The name of the locale a config asks for (its `locale`, resolved and registered), `null`
       * for an unknown one. Set by `yugajs/addons/locales`: without it the `locale` of a config is
       * ignored and every instance is `en`. Core calls it for the `locale` of a config.
       */
      localeName?: (preset: string, object?: Locale) => string | null;
      /**
       * Whether `yuga.locale(x)` chose the factory's locale, a date given to it then takes that
       * locale. Set by `yugajs/addons/locales`.
       */
      hasOwnLocale?: boolean;
      /**
       * The same object for a factory and the ones made from it by changing settings (locale, time
       * zone, chronology), another for each made by `with`.
       */
      family?: object;

      /**
       * The method an addon wraps, in the `f` of a holder: the one another addon set on this
       * factory's class before this one, or core's own as it was before `yuga.augment` (which wraps
       * the outermost method of each class once, so a wrapper that calls `f` isn't wrapped twice).
       * Public, for addons made with `defineAddon`:
       *
       * ```ts
       * import { defineAddon, type yuga } from "yugajs";
       *
       * defineAddon<undefined>({
       *   id: "wrappedAdd",
       *   install({ Class: { prototype }, yuga: { $ } }) {
       *     const add = $.previous("add");
       *
       *     prototype.add = function (this: yuga.Yuga, value: number, unit?: yuga.Unit) {
       *       return <yuga.Yuga>add.f!.call(this, value, unit!);
       *     };
       *   },
       * });
       * ```
       *
       * - Give the override the method's usual signature and a valid result, as above: `call` reads
       *   the last overload (a `string` unit that may be no unit), so the unit needs `!` and the
       *   result a cast.
       * - Read `f` in the wrapper (`add.f.call(this, ...)`), don't copy it when installing the addon,
       *   or a wrapper that an addon installed later changes isn't followed.
       * - Call it with the instance as `this`, like the method itself.
       * - A name that no method has gives a holder whose `f` is `undefined`, so wrap only methods
       *   that core or an addon of the factory has (list that addon in `dependencies`).
       */
      previous: <K extends MethodName<Yuga<Ids>>>(
        name: K
      ) => { readonly f: Yuga<Ids>[K] | undefined };

      /**
       * A factory with the addons this one has (each with its config) and other settings: the
       * default locale `l` (a registered name), default time zone `z` (`null` is the system's) and
       * chronology `k` (`yuga.locale`, `yuga.tz.default` and `yuga.chronology` are made with it).
       * The factory itself when nothing differs. A factory never changes after it's made.
       *
       * The packs loaded (`p`, the layer of locales they were merged into, and `i`, the name of the
       * set of packs) are inherited, so a factory made from a loaded one has its packs, and the
       * factories that differ in them are never the same one. Only the locales addon passes them.
       */
      derive: (patch: {
        l?: string;
        z?: string | null;
        k?: string;
        p?: object;
        i?: string;
      }) => Factory<Ids>;

      /**
       * What `yuga.define` does for each key of `Definitions` (`locales`, `calendars`), set by the
       * addon that adds the key when it's installed.
       */
      // NOTE: A method's parameter is compared either way, a function's only one way, which would
      // make a factory with more locale keys no subtype of one with fewer. Then whether a union of
      // factories can be called depends on the order the compiler checks files in.
      definers: {
        [K in keyof Definitions<Ids>]?: {
          define(data: NonNullable<Definitions<Ids>[K]>): void;
        }["define"];
      };

      /**
       * The first day of a locale's week (0 is Sunday): its `weekStart` when it is an integer from
       * 0 to 6, otherwise 0. Addons read it rather than the locale's own (unchecked) value.
       */
      readonly weekStart: (locale: Locale) => Weekday;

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
       * an instance. With `prefer` `false` (`add`'s), also `NaN` for an amount of `h`, `m`, `s` or
       * `ms` with a fraction of a millisecond.
       */
      readonly valueOfAdd: (
        instance: yuga.Yuga,
        value: number | bigint,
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
       * const weekOf = (wall: unknown, locale: unknown) => 1;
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
       * years, months and dates, and the factory's chronology. Each hook is unset until the addon
       * is installed. `add` and `bounds` only run for an instance whose fields `fields` set, the
       * others answer `undefined` for the ISO calendar (core then goes on as if they weren't set).
       *
       * NOTE: An instance's fields (`year`, `month`, `day`, and the wall clock of `set`) are the
       * calendar's (its chronology, `$k`), the rest (the time, the day of the week) is the same in
       * every calendar.
       */
      readonly calendar: {
        /**
         * The chronology of new instances that don't name one (`Yuga.create` without one),
         * `"iso8601"` until `yuga.chronology(id)` sets another.
         */
        id: string;

        /**
         * The chronology of a config: its `chronology`, the calendar its `locale` names, the
         * chronology of the instance it parses, or the factory's (`id`). Set by the addon for the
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
         * a config (`new Yuga(config)`) has the factory's chronology until this sets the config's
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

        /**
         * The week of the year of an instance with its own weeks (`yugajs/addons/periods`), for the
         * week tokens (its week's year is `instance.year`). `undefined` for every other one.
         */
        week?: (instance: Yuga) => number | undefined;

        /**
         * `instance` in the calendar `id` (in the locale of `localized`), for an instance that
         * can't change its calendar (`yugajs/addons/periods`). `undefined` for every other one.
         */
        switchCalendar?: (instance: Yuga, id: string, localized: Yuga) => Yuga | undefined;
      };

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
       * - Everything else is invalid (`NaN`), what no handler reads: a `bigint` or a
       *   `Temporal.PlainDate` without its addon, `true`, an array or an object without one. It
       *   never throws and never falls back to the `Date` constructor.
       */
      parse(config: Config, timeZone: string | undefined): number;

      /**
       * What reads the options of an instance before `parse`, for `yugajs/addons/disambiguation`:
       * its epoch (`NaN` when invalid), `undefined` to leave it to `parse`. Only instances made of
       * a config come here: numbers, dates and now don't.
       */
      choose?: (config: Config, timeZone: string | undefined) => number | undefined;

      /**
       * The epoch milliseconds of a parsable (`NaN` when invalid) without creating an instance, the
       * way `isBefore` reads its argument: an instance keeps its own, a string without an offset is
       * read in the default time zone (`yuga.tz.default`), the same as `yuga(parsable)`. Addons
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
       *   parsable's `constructor`: `Object` for plain objects only), right before the rest are
       *   invalid. It returns the epoch milliseconds, `NaN` when invalid (or when it throws), and
       *   can call `yuga.$.parse` with a parsable core knows. A `bigint` is looked up by `BigInt`.
       *   `undefined`, `null`, numbers, strings, dates, instances, `Temporal.ZonedDateTime`s and
       *   `Temporal.Instant`s never get here.
       * - `add` moves an instance by an object value of `add` (`sign` 1) and `subtract` (`sign` -1),
       *   by the value's `constructor` (`Object` for plain objects, a class). Numbers never get
       *   here, and objects without one are read as numbers.
       * - `set` sets an instance by an object given to `set` in place of a unit (`set({ hour: 1 })`),
       *   by the value's `constructor` too. Units (strings) never get here, objects without one are
       *   read as a unit, and invalid instances stay as they are without calling it.
       *
       * ```ts
       * yuga.$.handlers.set(Array, {
       *   parse: (config, timeZone) =>
       *     yuga.$.parse({ ...config, parsable: "2024-05-15" }, timeZone),
       * });
       * const Duration = yuga.duration(0).constructor;
       * yuga.$.handlers.set(Duration, {
       *   add: (instance, duration: { asMilliseconds(): number }, sign) =>
       *     instance.add(duration.asMilliseconds() * sign),
       * });
       * ```
       */
      readonly handlers: Handlers;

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
        wrap: (
          previous: NonNullable<UtilsMembers<Ids>[K]> | undefined
        ) => NonNullable<UtilsMembers<Ids>[K]>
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
       * The epoch of a string in RFC 2822 form (`yugajs/addons/rfc2822`), `NaN` when it looks like
       * one and isn't a date (a field out of range, a wrong weekday), `undefined` for any other
       * string (core goes on with it). Unset by default.
       */
      rfc?: (input: string) => number | undefined;

      /**
       * The epoch of a string in Day.js's loose form (`yugajs/addons/lenient-parse`: `20240515`,
       * `2024/05/15`, `202405`), `undefined` for any other string. Core calls it after its own
       * regexes and before `parseString`, so what it reads doesn't depend on the order addons are
       * installed in. Unset by default.
       */
      lenient?: (input: string, timeZone: string | undefined) => number | undefined;

      /**
       * Reads a string `parse` can't read itself (`yugajs/addons/iso`'s RFC 9557 strings, week
       * dates…), unset by default. It gets the strings core's regex, `rfc`
       * (`yugajs/addons/rfc2822`) and `lenient` (`yugajs/addons/lenient-parse`) don't read. It
       * returns the epoch milliseconds, and `NaN` or `undefined` is invalid (core falls back to no
       * other reader, not to `Date`). It can call `yuga.$.parse` with another parsable. Set it with
       * `hook`, another addon may read other strings.
       */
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
       * `yugajs/addons/iso` seconds, `"+05:30:15"`).
       *
       * - `parse` sets it when it reads an offset itself (a string ending in `Z` or `±HH:mm` /
       *   `±HHmm`, `"Z"` for the former). Strings core can't read are invalid.
       * - `yugajs/addons/lenient-parse` sets it to `""` when it leaves a string to `Date` as a last
       *   resort: `Date` reads it in the system's time zone, unless the string names one `Date`
       *   knows (`GMT+0530`, `EST`).
       * - `yugajs/addons/rfc2822` doesn't set it.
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
       * The config keeps the string as given. Set it with `hook`. It can run more than once for a
       * string, so it must return the same for the same input.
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
    export type Utils<Ids extends string = never> = UtilsMembers<Ids> & Kinds<Ids, "Utils">;
  }
}
