import { defineAddon, type yuga, type Addon } from "yugajs";
import { isYuga } from "../../internal.js";
import { chainOf } from "../../shared/locale-chain.js";
import localeTags from "../../shared/locale-tags.js";
import type { Settings } from "../../utils.js";
import { ancestorOf, has } from "./ancestor.js";
import { dateText } from "./date-text.js";
import { cldrText, intlLocales, useAncestor, weekOf } from "./intl-name.js";
import { extension } from "../../shared/locale-extension.js";
import { takePacks, takesPack } from "../../shared/packs.js";
import { en, lazy, locales as registry, namesInDate } from "./registry.js";
import { hasIntlData, locale } from "./resolve.js";

/**
 * `LocalePartial` as `define` takes it: `weekStart` and `yearStart` may be `undefined` with
 * `exactOptionalPropertyTypes`, the same as leaving them out.
 *
 * NOTE: Only here: `LocaleInput` and `LocalePartial` stay assignable to `Locale` and to
 * `updateLocale`'s partial.
 */
type Definable<W extends number, Y extends number, Ids extends string> = Omit<
  yuga.LocalePartial<W, Y, Ids>,
  "weekStart" | "yearStart"
> & {
  weekStart?:
    | (number extends yuga.Unbranded<W> ? number : W extends yuga.Weekday ? W : yuga.Weekday)
    | undefined;
  yearStart?:
    | (number extends yuga.Unbranded<Y>
        ? number
        : Y extends 1 | 2 | 3 | 4 | 5 | 6 | 7
          ? Y
          : 1 | 2 | 3 | 4 | 5 | 6 | 7)
    | undefined;
};

declare module "yugajs" {
  export namespace yuga {
    export interface Definitions<
      Ids extends string = never,
      // oxlint-disable-next-line no-unused-vars
      W extends number = number,
      // oxlint-disable-next-line no-unused-vars
      Y extends number = number,
    > {
      /**
       * Locales to register for every factory, by name (lowercase, without a calendar:
       * `"en-u-ca-hebrew"` isn't a name): a locale, or a partial one (without `months`, `weekdays`
       * and `ordinal`) merged over the locale of that name (the registered one, or built out of
       * `Intl`: `{ fr: { recurrence } }`). Anything else (a number, `null`, an array) registers
       * nothing. A registered locale replaces the one of that name, for the instances that look it
       * up from then on. `yugajs/addons/locales`.
       *
       * @example
       *   const pirate = { months: Array<string>(12).fill("Mayo, matey") };
       *   yuga.define({ locales: { pirate } });
       *   yuga.locale("pirate")("2024-05-15").or(null)?.format("MMMM"); // "Mayo, matey"
       */
      locales?: Record<string, LocaleInput<W, Y, Ids> | Definable<W, Y, Ids>> | undefined;
    }

    /**
     * What the locales addon adds to the types of a factory that has it: the locale registry, an
     * instance's locale, and the `locale` option.
     */
    export interface AddonKinds<Ids extends string> {
      locales: {
        Yuga: {
          /**
           * A clone in another locale, Day.js's `locale`. Names are registered locales (`en` is
           * built in) or any BCP 47 tag (built out of `Intl`). A locale of your own is defined with
           * `yuga.define({ locales })` and used by its name: `date.locale("pirate")`. An unknown
           * locale keeps the current one. The text is the packs the factory has for it
           * (`yuga.locale(fr)`), the engine's otherwise. The language only: a calendar in the name
           * (`"he-u-ca-hebrew"` is `"he"`) is the chronology of `yugajs/addons/chronology`, ignored
           * without it.
           *
           * NOTE: The factory's locale stays as is, see `yuga.locale`.
           *
           * @example
           *   // With `format` too.
           *   yuga("2024-05-15").or(null)?.locale("fr").format("dddd D MMMM"); // "mercredi 15 mai"
           */
          locale(preset: string): yuga.Yuga<Ids>;
        };

        Factory: {
          locale: {
            /**
             * The name of the factory's locale (`"en"`), the one new instances use.
             */
            (): string;
            /**
             * A new factory whose locale (the one new instances use) is `tag`, synchronously. Its
             * text is the engine's plus the packs the factory has for the tag, the ones it was
             * given before: `locale("fr")` after `locale(fr)` prints CLDR's French. The factory
             * it's called on is left as it is.
             *
             * A name is a registered locale (lowercased: `"en-GB"` is `"en-gb"`, `en` is built in,
             * `yuga.define({ locales })` registers more) or any BCP 47 tag (built out of `Intl`).
             * An unknown locale is ignored: the result has the factory's locale. A calendar in the
             * name (`"he-u-ca-hebrew"` is `"he"`) is the chronology of `yugajs/addons/chronology`,
             * ignored without it.
             *
             * NOTE: At most 512 tags are built out of `Intl` (every valid tag is a locale,
             * `en-x-u123` too), another tag is unknown after that. Locales registered with
             * `yuga.define({ locales })` aren't limited.
             *
             * A date given to the factory returned, and to the ones made from it, takes its locale,
             * also a locale chosen with `.locale()` on the date, and also when the tag is `"en"`. A
             * `locale` option in the call still wins. A factory whose locale was never chosen keeps
             * the date's, and the methods of a date keep its own.
             *
             * @example
             *   const he = yuga.locale("he");
             *   he(yuga(Temporal.PlainDate.from("2026-05-15"))).format("MMMM"); // "מאי"
             *
             * @example
             *   const fr = yuga.locale("fr");
             *   fr("2024-05-15").or(null)?.format("dddd"); // "mercredi" (the engine's text)
             */
            (tag: string): Factory<Ids>;
            /**
             * The same, with every pack of a locale, what the app imports from
             * `yugajs/locale/<tag>` (a module namespace of it is taken too, so a lazy dynamic
             * import of it works, at the app's own split point). The packs are merged over the
             * locale of the pack's tag (`fr-CA` has the French pack) and over the locale of the
             * pack's language (`fr`), for the addons the factory has: a pack for another addon is
             * ignored. The factory keeps them for good: the ones made from it (`with`, `locale`,
             * `tz.default`, `chronology`) have them, and instances use the ones of their factory
             * (`yuga("2024-05-15").or(null)?.locale("fr")` reads the factory's `fr`).
             *
             * @example
             *   import fr from "yugajs/locale/fr";
             *   yuga.locale(fr)("2024-05-15").or(null)?.format("dddd"); // "mercredi"
             */
            (pack: LocalePack | { readonly default: LocalePack }): Factory<Ids>;
            /**
             * The same, with some packs of a locale, the ones of `yugajs/locale/<kind>/<tag>`
             * (`words`, `duration`, `date`, `recurrence`) the app imports.
             *
             * @example
             *   import frRange from "yugajs/locale/date/fr";
             *   import frWords from "yugajs/locale/words/fr-CA";
             *   yuga.locale("fr-CA", [frRange, frWords]);
             */
            (tag: string, packs: readonly Pack[]): Factory<Ids>;
          };

          /**
           * Every registered locale, keyed by name (built-in `en`, and every locale resolved so
           * far), a read-only view shared by every factory: `yuga.define({ locales })` registers.
           */
          readonly locales: Readonly<Record<string, Locale<Ids>>>;

          /**
           * Day.js's name of `locales`.
           */
          readonly Ls: Readonly<Record<string, Locale<Ids>>>;

          /**
           * The built-in English locale (Day.js's `en`).
           */
          en: Locale<Ids>;
        };

        Options: {
          /**
           * The locale of the instance, a name (see `yuga.locale`; `yuga.define({ locales })`
           * registers a locale of your own). By default the locale of a parsed instance, or the
           * factory's: a locale chosen on the factory (`yuga.locale(tag)`) wins over the
           * instance's. A calendar in the name (`"he-u-ca-hebrew"`) is the chronology of
           * `yugajs/addons/chronology`, ignored without it.
           */
          locale?: string | undefined;
        };

        Utils: {
          /**
           * The locale of an instance, or of a config (its `locale`, the locale of the instance it
           * parses, or the factory's), `en` when unknown. Addons use it rather than looking locales
           * up.
           */
          localeOf: (that: Yuga | Config) => Locale;

          /**
           * The name a factory asks `Intl` for when it formats a locale by its name: CLDR's parent
           * of it when the factory's packs name one and the engine has no data of the tag.
           */
          intlOf?: (name: string) => string;

          /**
           * Builds the locale of a name: given a lowercase name and optionally a partial locale
           * object to merge over it, returns the name to register it under (without its calendar)
           * and the locale, or `undefined` when unknown. Never throws.
           */
          // NOTE: A method, as `definers` (core) is, so a factory with more locale keys is a subtype.
          resolveLocale(
            name: string,
            partial?: Partial<Locale<Ids>>
          ): [name: string, locale: Locale] | undefined;
        };
      };
    }
  }
}

/**
 * CLDR's territories whose first week of the year needs 4 days (`<minDays count="4">`), two letters
 * each with no separator (matched at even offsets).
 */
const MIN_DAYS_4 =
  "ADANATAXBEBGCHCZDEDKEEESFIFJFOFRGBGFGGGIGPGRHUIEIMISITJELILTLUMCMQNLNOPLPTRERUSESJSKSMVA";

/**
 * The tags of the locales built out of `Intl`, at most 512: every valid tag is a locale,
 * private-use ones too (`en-x-u123`), an application that reads tags from its users would otherwise
 * register them without end.
 *
 * NOTE: A registered locale is never dropped, instances only keep its name (and unknown names are
 * `en`). The tags rather than a count, so a locale deleted from `locales` can be built again.
 */
const built = new Set<string>();

// NOTE: The locales built out of `Intl`, their packed copies and partials of `define` over them,
// each with the keys the app defined: what `Intl` wrote a pack replaces. A locale that isn't here
// is entirely the app's.
const definedKeys = new WeakMap<yuga.Locale, string[]>();

// NOTE: What `yuga.define` gave a tag with an extension itself, which wins over what its plain tag
// has.
const exact = new Map<string, object>();

// NOTE: The tables of the `"en"` factories, chosen or not: one for the factories of one family, time
// zone, chronology and layer under it, so a chosen `"en"` reads and writes the table of the factory
// that never chose.
const tables = new WeakMap<object, Map<string, Record<string, yuga.Locale>>>();

// NOTE: What was merged into a table or found nothing to merge into, each with the registry's object
// of then: `yuga.define` replaces that one, and the name is merged again.
const mergedOf = new WeakMap<object, WeakMap<yuga.Locale, yuga.Locale | null>>();

// NOTE: CLDR's parents named by the packs a factory's layer was made with (and those of the layers
// under it), by the key of the tag they were given for: what each pack serves and its tag.
const parentsOf = new WeakMap<object, Record<string, (readonly [tag: string, serves: string])[]>>();

/**
 * The number of each pack handed to a factory, for the factories made with it to be told apart
 * (shared by every factory: the one family of factories is memoized by them).
 */
const numbers = new WeakMap<object, number>();
let issued = 0;
const idOf = (pack: object): number => numbers.get(pack) ?? (numbers.set(pack, ++issued), issued);

/**
 * Whether the first tag refused at the limit was reported, once per process.
 */
let isWarned = false;

// NOTE: A tag without its `-u-` extension: packs are for the words, the extension only sets options
// (digits, calendar, hour cycle).
const plain = (tag: string): string => tag.replace(extension, "$1");

/**
 * A lowercase locale tag without its calendar: every `ca` key of its `-u` extension, with or
 * without a value, and the `-u` when it had no other key (`Intl` rejects a `-u` alone).
 * `"de-u-nu-arab-ca-hebrew"` is `"de-u-nu-arab"`. The calendar of a locale is the instance's
 * chronology (`yugajs/addons/chronology` reads it with the same regex), apart from its language.
 *
 * NOTE: The private use part (`-x-`) matches first when it comes first, it stays as it is: its `-u`
 * isn't an extension. A `-ca` out of the `-u` extension is a region (Canada). Linear in the length
 * of the tag, no lookbehind.
 */
const withoutCalendar = (tag: string): string =>
  tag.replace(
    extension,
    (keys, privateUse?: string) =>
      privateUse || ((keys = keys.replace(/-ca(-\w{3,})*(?![^-])/g, "")) > "-u" ? keys : "")
  );

// NOTE: The names of an `Intl` locale that are read from other names: [key, the key it reads].
const sources: Record<string, string> = {
  weekdaysMin: "weekdaysShort",
  $monthsShort: "monthsShort",
  $months: "months",
};

// NOTE: The packs a factory's layer was made with, and those of the layers under it, each with the
// name it's for: its tag, and the tag it was asked for with (`fr`'s pack for `fr-CA`). Only packs
// are shared by the tags of a key, never locales (see `keyOf`).
const packsOf = new WeakMap<object, (readonly [name: string, pack: yuga.Pack])[]>();

/**
 * The key a factory's packs are looked up under, lowercase: the canonical tag (`he` for `iw`), or
 * the language when the tag writes out its default script or region alone (`az-Latn`, `ru-RU`).
 * Nothing is formatted, so every engine gives the same key. `ar-EG` and `kok-IN` stay their own:
 * CLDR writes them differently from `ar` and `kok` (a test keeps this list). So do `en`'s tags (the
 * built-in `en` isn't built out of `Intl`), a tag with a script and a region, one with an extension
 * and one that `Intl` rejects.
 */
const keyOf = (tag: string): string => {
  let key = plain(tag);

  try {
    const parsed = new Intl.Locale(key);
    // NOTE: A bare language when the tag writes out its default script or region alone. Its
    // `language` isn't compared: WebKit's is `iw` for `iw-IL`, whose text is `he-IL`.
    const short = `${parsed.minimize()}`;

    key =
      /-|^en$/.test(short) || (parsed.region && (parsed.script || /^(ar|kok)$/.test(short)))
        ? `${parsed}`
        : short;
  } catch {}

  return key.toLowerCase();
};

// NOTE: A copy of a partial locale of the app without its `undefined` values, which count as absent
// (as in `updateLocale`): copied over a locale they would take its names away. Month names given
// without the ones used in a date are used there too, so those of the locale under it are cleared.
const definitionOf = (partial: Partial<yuga.Locale>): Partial<yuga.Locale> => {
  const given = <Partial<Record<string, yuga.Locale[keyof yuga.Locale]>>>(
    Object.fromEntries(Object.entries(partial).filter(([, value]) => value !== undefined))
  );

  for (const key of ["months", "monthsShort"])
    if (key in given && !(`$${key}` in given)) given[`$${key}`] = undefined;

  return given;
};

/**
 * A copy of a locale with the own properties of a partial one over it, without its `name`.
 *
 * NOTE: The descriptors are copied as they are, the non-configurable properties of a frozen custom
 * locale stay so.
 */
const merge = (base: yuga.Locale, partial: Partial<yuga.Locale>): yuga.Locale =>
  Object.defineProperties(Object.create(Object.getPrototypeOf(base)), {
    ...Object.getOwnPropertyDescriptors(base),
    // NOTE: The partial's values, read here.
    ...Object.getOwnPropertyDescriptors({ ...partial, name: base.name }),
  });

// NOTE: A copy of a locale under another name.
const renamed = (from: yuga.Locale, name: string): yuga.Locale =>
  Object.defineProperties(Object.create(Object.getPrototypeOf(from)), {
    ...Object.getOwnPropertyDescriptors(from),
    name: { value: name, enumerable: true },
  });

// NOTE: A plain object of this realm or another (`vm`, an iframe), or one without a prototype: its
// prototype is the last of its chain.
const isPlain = (value: object): boolean => {
  const prototype = <object | null>Object.getPrototypeOf(value);

  return !prototype || !Object.getPrototypeOf(prototype);
};

const isTag = (tag: string): boolean => {
  try {
    return !!new Intl.Locale(tag);
  } catch {
    return false;
  }
};

/**
 * The locale of the plain tag of a tag with a `-u-` extension (`he` for `he-u-nu-latn`) when the
 * app defined names or anything else for it: the extension only sets options, those apply to it
 * too.
 */
const definedFor = (tag: string): yuga.Locale | undefined => {
  const from = plain(tag) === tag ? undefined : registry[plain(tag)];

  return from === en || definedKeys.get(from!)?.length === 0 ? undefined : from;
};

/**
 * A tag with an extension with what its plain tag was given (see `definedFor`), under what
 * `yuga.define` gave the tag itself. A complete locale of the app is copied under the tag, so its
 * digits are the extension's.
 */
const inherit = (name: string, current?: yuga.Locale): yuga.Locale => {
  const from = definedFor(name);

  if (!from) return current!;

  const keys = definedKeys.get(from);
  const made = merge(
    keys
      ? merge(current!, Object.fromEntries(keys.map((key) => [key, from[<keyof typeof from>key]])))
      : renamed(from, name),
    exact.get(name) ?? {}
  );
  const had = definedKeys.get(current!);

  if (keys && had) definedKeys.set(made, had.concat(keys));

  return made;
};

/**
 * The part of a date as an `Intl` format writes it (the day period), nothing when it writes none
 * (`fr-CM`'s 12-hour pattern has no period).
 */
const periodOf = (format: Intl.DateTimeFormat, date: Date): string =>
  format.formatToParts(date).find((part) => part.type === "dayPeriod")?.value ?? "";

/**
 * Builds locales out of `Intl`, for any BCP 47 tag: `yuga.locale("fr")`, `yuga(…).locale("de")`,
 * the `locale` option and the locale of a parsed string. `yugajs/addons/locales`.
 *
 * The names of months and weekdays (and the ones used in a date), the first day of the week, the
 * days of the new year's first week, the day period and the English ordinals come from `Intl`. A
 * name with an object merges it over the locale of that name (`yuga.define({ locales: { fr: {
 * recurrence } } })`).
 *
 * - Names are lowercase (`"en-GB"` is `"en-gb"`) and without a calendar (`"he-u-ca-hebrew"` is
 *   `"he"`): the calendar is the chronology of `yugajs/addons/chronology`, ignored without it.
 * - At most 512 tags are built, another tag is unknown after that. The locales registered with an
 *   object aren't counted or limited, and a registered name always resolves. The first one refused
 *   logs a `console.warn` in development (not when `process.env.NODE_ENV` is `"production"`),
 *   register the locales you need with an object instead.
 *
 * NOTE: Names are standalone forms (Russian's nominative "май"), plus the month names used in a
 * date where they differ (its genitive "мая", `$months` of `yuga.Locale`). There's no `Intl` API
 * for ordinal suffixes so only English has them.
 */
export const locales: Addon<undefined, "locales"> = defineAddon<undefined, "locales">(
  (_, Class, factory) => {
    const { $ } = factory;
    const { prototype } = Class;

    useAncestor(ancestorOf);
    const settings = (<typeof Class & { s: Settings }>Class).s;
    const { ordinal } = en;

    const parts: Record<string, (tag: Intl.Locale) => number | typeof ordinal | StringConstructor> =
      {
        // NOTE: Intl's `firstDay` is 1 (Monday) to 7 (Sunday), Day.js's `weekStart` is 0 (Sunday) to 6.
        weekStart: (tag) => weekOf(tag).firstDay % 7,
        // NOTE: Day.js's `yearStart`, the days of the new year the first week needs. Intl's
        // `minimalDays` is gone in Node.js 26, so it is CLDR's territories whose first week needs 4
        // days, the rest need 1.
        yearStart: (tag) => (RegExp(`^(..)*${tag.maximize().region}`).test(MIN_DAYS_4) ? 4 : 1),
        // NOTE: There's no `Intl` API for ordinal suffixes, only English has them.
        ordinal: (tag) => (tag.language === "en" ? ordinal : String),
      };
    let getters: PropertyDescriptorMap = {};

    // NOTE: After the names (core's), a locale's keys are in the order of `getters`.
    for (const key in parts) getters = lazy(key, ({ name }) => parts[key]!(new Intl.Locale(name)));

    /**
     * Builds a locale out of `Intl`, `undefined` when the tag is invalid or unsupported, and once
     * 512 were built (see `built`). The first valid tag refused for that reason is reported with a
     * `console.warn`, in development only (`process.env.NODE_ENV` isn't `"production"`, bundlers
     * replace it, so production code drops the warning, and a runtime without `process` has none),
     * it has no option to turn it off.
     */
    const fromIntl = (name: string): yuga.Locale | undefined => {
      if (built.size > 511 && !built.has(name)) {
        // NOTE: Without a `typeof process` guard: bundlers replace the text `process.env.NODE_ENV`
        // only, so in a development build of a page it's there, and anywhere else a missing
        // `process` (or `env`) throws, which is caught: no warning, never a throw. Written as
        // bundlers match it, a bracket access wouldn't be replaced.
        try {
          if (
            // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
            process.env.NODE_ENV !== "production" &&
            !isWarned &&
            hasIntlData(name)
          ) {
            // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it:
            // this one is the warning itself, not a leftover log.
            const { warn } = console;

            isWarned = true;
            warn(
              `yugajs: 512 locales were already built out of Intl, so "${name}" is unknown and the locale stays as it was. Register the locales you need with yuga.define({ locales: { [name]: object } }).`
            );
          }
        } catch {}

        return undefined;
      }

      const from = definedFor(name);

      // NOTE: A complete locale of the app needs no `Intl` data, its tag only has to be valid.
      if (from && !definedKeys.has(from) && isTag(name)) {
        built.add(name);

        return inherit(name);
      }

      if (!hasIntlData(name)) return undefined;

      let periods: string[] | undefined;

      built.add(name);

      const own = Object.defineProperties(
        <yuga.Locale>{
          name,
          meridiem: (hour, _minute, isLowercase) => {
            // NOTE: Apple's data (Safari on macOS) and older ICU data have other day periods than
            // CLDR's for some locales, the word packs (`yugajs/locale/words/*`) have CLDR's.
            const period = (periods ??= [9, 15].map((at) =>
              periodOf(
                new Intl.DateTimeFormat(name, {
                  hour: "numeric",
                  hour12: true,
                }),
                new Date(2000, 0, 1, at)
              )
            ))[hour < 12 ? 0 : 1]!;

            return isLowercase ? period.toLowerCase() : period.toUpperCase();
          },
        },
        getters
      );

      definedKeys.set(own, []);

      return inherit(name, own);
    };

    // NOTE: The locales of this factory: the ones it loaded packs for, over the registry every
    // factory shares (`settings.p` is the layer of the factory it was made from, see
    // `yuga.$.derive`), and the objects its own instances and configs registered.
    const fresh = (): Record<string, yuga.Locale> => Object.create(settings.p ?? registry);
    let own: Record<string, yuga.Locale>;

    if (settings.l === "en") {
      const family = $.family!;
      const shared = tables.get(family) ?? tables.set(family, new Map()).get(family)!;
      const key = `${settings.z}|${$.calendar.id}|${idOf(settings.p ?? registry)}`;

      own = shared.get(key) ?? shared.set(key, fresh()).get(key)!;
    } else own = fresh();

    const resolve = (
      key: string,
      object?: Partial<yuga.Locale>,
      table: Record<string, yuga.Locale> = own
    ): [name: string, locale: yuga.Locale] | undefined => {
      let name = key;
      // NOTE: A name is looked up as given (perf, a registered name has no calendar), then without
      // its calendar.
      const lookup = () => table[name] ?? table[(name = withoutCalendar(name))] ?? fromIntl(name);
      // NOTE: A plain object that isn't a locale is merged over the locale of the name (registered
      // or built out of `Intl`): a copy with the base's own properties then the object's (its
      // `name` is ignored, the name is the key), so the lazy names of an `Intl` locale keep working
      // and nothing is chained.
      // NOTE: A name `Intl` has no data for is one of the app's own, what the object doesn't have
      // is English.
      const base =
        object == null
          ? lookup()
          : isPlain(object) && (lookup() ?? (hasIntlData(name) ? undefined : renamed(en, name)));
      let resolved = base;

      if (base && object) {
        const keys = definedKeys.get(base);

        const partial = definitionOf(object);

        resolved = merge(base, partial);
        if (keys) definedKeys.set(resolved, keys.concat(Object.keys(partial)));
      }

      return resolved ? [name, resolved] : undefined;
    };

    // NOTE: `!`, first in the packs setting, marks a factory whose locale was chosen with
    // `yuga.locale(x)`, also `"en"`: it's part of what a factory is, so every factory derived from it
    // has it too.
    const chosen = settings.i?.split(";") ?? [];

    $.hasOwnLocale = chosen.includes("!");
    $.resolveLocale = resolve;
    // NOTE: A config's locale: its own, resolved and registered (core falls back to the locale of
    // the instance it parses, or the factory's).
    // NOTE: An object isn't registered globally, it is this factory's (the name of a factory is
    // never changed otherwise, only a name nothing else uses is added).
    const held = packsOf.get(settings.p!);
    const merged = mergedOf.get(own) ?? mergedOf.set(own, new WeakMap()).get(own)!;
    // NOTE: A factory with packs merges them when a name is read: the packs of its own tag, else
    // those of its key (`iw` has `he`'s, `az-Latn` has `az`'s), over the locale of the name, kept
    // in this factory's table. The registry's object stays as it is, so other factories aren't
    // affected.
    // NOTE: perf, run by each read of a locale: it asks `held` before calling, and one lookup
    // answers for a name already merged.
    const share = (name: string): void => {
      // NOTE: Merged before: nothing to do, unless the registry's object was replaced since.
      const before = merged.get(own[name]!);

      if (before !== undefined) {
        if (before === (registry[name] ?? null)) return;

        delete own[name];
      }

      let current = own[name];

      const tag = plain(name);
      const key = keyOf(name);
      // NOTE: For each kind, the packs of the name's own tag, else those of the key's tag, else
      // those of another tag of the key, whatever order they were given in (packs of one tag keep
      // theirs: a pack sorts as any other).
      const ranked = held!
        .filter(([other]) => keyOf(other) === key)
        .map(([other, pack]) => <const>[other === tag ? "~~" : other === key ? "~" : other, pack])
        .toSorted();
      const best = Object.fromEntries(ranked.map(([rank, pack]) => [pack.kind, rank]));
      const list = ranked.filter(([rank, pack]) => rank === best[pack.kind]);

      if (list.length) current ??= resolve(name)?.[1];
      const parents = parentsOf.get(settings.p!)?.[key];
      // NOTE: A written-out script's own language and region (`en-latn-ai` is `en-ai`) comes first.
      const short = parents && !has(tag) && ancestorOf(tag);
      const parent =
        short &&
        (short === tag || !/^[a-z]+-([a-z]{2}|\d{3})$/i.test(short)) &&
        // NOTE: The nearest has the shortest list (`en-150`'s, not `en-001`'s).
        // NOTE: The nearest has the shortest list (`en-150`'s, not `en-001`'s). A language alone is no
        // parent to name (`no` for `nn-AO`), nor a script's tag for a name without one.
        parents
          .toSorted(([, a], [, b]) => a.length - b.length)
          .find(
            ([other]) =>
              (/-[a-z]{4}(-|$)/i.test(tag)
                ? other.includes("-")
                : /^[a-z]+-([a-z]{2}|\d{3})$/i.test(other)) && has(other)
          )?.[0];

      if (!current) return;

      own[name] = current;

      const keys = definedKeys.get(current);
      // NOTE: What the app defined: all a complete locale of its own has.
      const defined: (string | undefined)[] = keys ?? Object.getOwnPropertyNames(current);
      // NOTE: A digit system changes the digits some names have (Chinese months), another hour cycle
      // the templates and range patterns with an hour: the engine writes those.
      const hasDigits = /-u.*-nu-/i.test(name);
      const hasCycle = /-hc-/i.test(name);
      type Piece = yuga.Locale[keyof yuga.Locale] | Record<string, string>;
      type Pieces = Record<string, Piece>;
      const digits = (words: Piece): boolean =>
        hasDigits && Array.isArray(words) && /\p{Nd}/u.test(words.join());
      const pieces: Pieces = Object.assign({}, ...list.map(([, pack]) => pack));
      // NOTE: The app's templates are added to the pack's, one by one.
      const formats = <Record<string, string> | undefined>(
        (keys?.includes("formats") ? (<typeof current & Pieces>current)["formats"] : undefined)
      );

      // cspell:ignore HIJK
      for (const part of ["formats", "range"])
        if (pieces[part])
          pieces[part] = Object.fromEntries(
            Object.entries(<Record<string, string>>pieces[part]).filter(
              ([entry, value]) =>
                // NOTE: Nor the short form (`lll`) of a template the app defined.
                !formats?.[entry.toUpperCase()] &&
                // NOTE: A date pack writes other numbers as Latin ones, and its numbering system
                // (`n`) would replace the one the tag asks for.
                !(
                  part === "range" &&
                  hasDigits &&
                  (entry === "n" || /-u.*-nu-(?!latn)/i.test(name))
                ) &&
                // NOTE: An hour letter outside the literals. A key of one letter is the numbering
                // system or the calendar, a `>` is in the names.
                !(
                  hasCycle &&
                  entry.length > 1 &&
                  /[HIJK]/i.test(value.replace(/\\.|\[[^\]]*]|.*>.*/g, ""))
                )
            )
          );

      const missing: Pieces = Object.fromEntries(
        Object.entries(pieces).filter(
          ([part, value]) =>
            part !== "kind" &&
            part !== "tag" &&
            // NOTE: Nor names with digits, and no `$months: undefined` over the engine's then.
            !digits(value ?? pieces[sources[part]!]) &&
            // NOTE: Nor a name read from one the app defined, that one is read from the app's.
            !defined.includes(part) &&
            !defined.includes(sources[part])
        )
      );

      // NOTE: Whose patterns they are, a date pack's are right for its own locale (see `write`).
      const dated = list.findLast(([, pack]) => pack.kind === "date");

      if (dated) missing["tag"] = dated[1].tag;
      if (parent) missing["intl"] = parent + name.slice(tag.length);
      if (formats)
        missing["formats"] = { ...(<Record<string, string>>pieces["formats"]), ...formats };

      if (Object.keys(missing).length) {
        const packed = (own[name] = merge(current, missing));

        // NOTE: A pack's names in a date, as the engine's (see `namesInDate`).
        for (const part of ["$months", "$monthsShort"])
          if (Array.isArray(missing[part]))
            Object.defineProperty(packed, part, namesInDate(part, missing[part], packed));

        if (keys) {
          definedKeys.set(packed, keys);

          for (const read in parent ? getters : sources) {
            if (!(read in missing) && !defined.includes(read))
              Object.defineProperty(packed, read, getters[read]!);
          }
        }
      }

      merged.set(own[name], registry[name] ?? null);
    };

    $.intlOf = (name) => {
      if (held) share(name);

      return (<{ intl?: string } | undefined>own[name])?.intl ?? name;
    };
    $.localeName = (preset, object) => locale(resolve, preset, object, own);
    $.localeOf = (that) => {
      const name = isYuga(that)
        ? that.$l
        : (that.locale && locale(resolve, that.locale, undefined, own)) ||
          (isYuga(that.parsable) ? that.parsable.$l : settings.l);

      // NOTE: A name another factory chose: its locale here has this factory's packs.
      if (held) share(name);

      return (name === "en" ? own["en"] : own[name]) ?? en;
    };

    // NOTE: Core gives `Temporal` the names as they are and writes its text, without the native
    // digits of Bengali, Marathi and Urdu of India (see `intlName`), `Intl`'s patterns where
    // Node.js's `Temporal` has others (see `dateText`) or CLDR's marks and spaces where Apple's
    // differ (see `cldrText`). Core stays without them for its size.
    const { toLocaleString } = prototype;

    prototype.toLocaleString = function (this: yuga.Yuga, requested, options) {
      const tag = intlLocales(requested ?? $.intlOf!((<yuga.Mutable>this).$l));

      const { $l } = <yuga.Mutable>this;
      // NOTE: `intlOf` first, it shares the locale with the factory that chose it.
      const name = $.intlOf!($l);

      const pack = <
        | {
            range?: yuga.RangeRules;
            date?: yuga.RangeRules;
            write?: yuga.DateWriter;
            tag?: string;
          }
        | undefined
      >own[$l];

      return cldrText(
        pack?.write?.date(
          this,
          tag,
          options,
          pack.date,
          [$l, name],
          // NOTE: The locale its patterns are of, as `Intl` is asked for it. The one asked for when
          // the instance's is the pack's own: an engine without its data is asked for a parent.
          pack.tag &&
            String(
              intlLocales(
                pack.tag.toLowerCase() !== $l.replace(/-[ux]-.*/, "")
                  ? pack.tag
                  : String(tag).replace(/-[ux]-.*/i, "")
              )
            ),
          pack.range?.["x"]
        ) ??
          dateText(this, tag, options) ??
          toLocaleString.call(this, tag, options),
        String(tag)
      );
    };

    prototype.locale = <yuga.Yuga<"locales">["locale"]>(
      function (this: yuga.Yuga, preset?: string): string | yuga.Yuga {
        if (!preset) return this;

        const instance = <yuga.Mutable>this.clone();

        // NOTE: An unknown locale keeps the current one, the same as Day.js. The language only, the
        // chronology (and the fields in it) stays.
        instance.$l = locale(resolve, preset, undefined, own) ?? this.$l;

        if (typeof preset == "string") warn(preset);

        return instance;
      }
    );

    $.definers.locales = (data) => {
      for (const name in data) {
        const object = <yuga.Locale>data[name];
        const tag = locale(resolve, name, object, registry) ?? "";
        const registered = registry[tag];

        if (plain(tag) !== tag)
          exact.set(tag, { ...exact.get(tag), ...(object && definitionOf(object)) });
        else
          // NOTE: The tags with an extension built already have the plain tag's new ones too.
          for (const extended of built)
            if (plain(extended) === tag && registry[extended])
              registry[extended] = inherit(extended, registry[extended]);

        // NOTE: The lists of a locale registered globally (`months[0] = "X"`) are read-only, every
        // factory shares them. Shallow: the lists, not what is inside a `recurrence` object.
        for (const key in registered) {
          const value = registered[<keyof yuga.Locale>key];

          if (Array.isArray(value)) Object.freeze(value);
        }
      }
    };

    // NOTE: The packs of a key (the tag and the pack's language) are applied together, a word pack
    // replaces the names of a locale built out of `Intl`. What a locale registered with an object
    // already has isn't replaced, the pack only fills in: the user's own `recurrence` stays. They
    // are merged into `layer`, not the registry: the factory that has the layer has them.

    // NOTE: The factory keeps the word packs it is given (names, templates, day periods and relative
    // words), the other addons say the kinds they read.
    takePacks(factory, "words");
    takePacks(factory, "date");

    /**
     * In development, tells when an instance asks for a locale built out of `Intl` that this
     * factory has no packs for (see `warn`).
     */
    // NOTE: perf, the tags asked for already (at most 512): the environment is read once for each,
    // reading it costs about 100 ns a call.
    const asked = new Set<string>();
    const warn = (tag: string): void => {
      if (asked.has(tag)) return;
      if (asked.size < 512) asked.add(tag);

      // NOTE: Written as bundlers match it (see `fromIntl`), so a production build has none of
      // the warning.
      try {
        // @ts-expect-error `noPropertyAccessFromIndexSignature` asks for one.
        if (process.env.NODE_ENV !== "production") probe(tag);
      } catch {}
    };

    /**
     * Development only: an instance asked for a locale built out of `Intl` that the factory was
     * given no packs for, the text is the engine's. Warns once per tag (never throws), a registered
     * locale of the app's own isn't one.
     */
    // NOTE: The tags probed in this factory, once each.
    const warned = new Set<string>();
    const probe = (tag: string): void => {
      const key = tag.toLowerCase();

      if (warned.has(key)) return;
      warned.add(key);

      try {
        // NOTE: A tag the factory has packs for, or a language of its chain (`fr` after `fr-CA`).
        if (
          chainOf(tag).some((name) =>
            (settings.i?.split(";") ?? []).includes(name.toLowerCase())
          ) ||
          held?.some(([other]) => keyOf(other) === keyOf(tag))
        )
          return;

        const base = resolve(key, undefined, own);

        // NOTE: The entry the app can import is the tag's own (`en-GB`, `fr` for `fr-u-ca-hebrew`), and
        // only when it holds a kind of pack this factory takes: `derive` drops the others, so the
        // advice would leave the warning. The entry of a language isn't offered for its region: a
        // factory that is given it keeps the packs for the language's own locale, a region's locale is
        // built out of `Intl` again.
        // NOTE: The tag's own entry when it has one, else its key's (`az-Latn` has none, `az` is it).
        const tags = ` ${localeTags}`;
        const { baseName } = new Intl.Locale(tag);
        const entry = tags.includes(` ${baseName}:`)
          ? baseName
          : new Intl.Locale(keyOf(tag)).baseName;
        const mask = parseInt(tags.split(` ${entry}:`)[1]?.[0] ?? "0", 16);

        if (
          mask &&
          ["words", "duration", "date", "recurrence"].some(
            (kind, bit) => mask & (1 << bit) && takesPack(factory, kind)
          ) &&
          base &&
          definedKeys.has(base[1])
        ) {
          // NOTE: Taken apart so the bundle has no `console.` call (see `fromIntl`).
          const { warn: report } = console;

          report(
            `yugajs: this factory has no packs for "${tag}", its text is the engine's. Import the packs of yugajs/locale/${entry} and pass them to yuga.locale(pack).`
          );
        }
      } catch {}
    };

    type Found = (readonly [string, yuga.Pack])[];

    /**
     * The packs of the kinds the factory has an addon for, as `[tag, pack]` with the tag of the
     * pack: anything else (not a pack, a kind no addon of the factory reads) is ignored, the input
     * is the app's.
     */
    const foundIn = (packs: readonly yuga.Pack[]): Found =>
      (Array.isArray(packs) ? packs : []).flatMap((pack: yuga.Pack | null) =>
        typeof pack?.kind === "string" &&
        typeof pack.tag === "string" &&
        takesPack(factory, pack.kind)
          ? [[pack.tag, pack] as const]
          : []
      );

    // NOTE: perf, the factory a tag chose (a tag with no packs given), `$.derive` is memoized by what
    // it's given, so the same call again is the same factory and nothing else is made. At most 512
    // tags are kept (a program that makes them from user input).
    const made = new Map<string, { l: string; factory: yuga.Factory }>();

    const derive = (l: string, tag: string, all: Found, mark: string[]): yuga.Factory => {
      // NOTE: Only the packs of the tag's language (`fr` for `fr-CA`): a pack of another language
      // would replace the names of this one, unless it lists this tag (`serves`).
      const names = new Set([tag.toLowerCase()]);
      // NOTE: The language and region a tag written with a region has, of any script.
      let written: string | undefined;

      try {
        const { language, script, region } = new Intl.Locale(tag).maximize();

        const short = `${language}-${region}`;

        if (new Intl.Locale(tag).region) written = short.toLowerCase();
        // NOTE: The language and region (`zh-TW`) name a tag written with a region, of their script.
        if (new Intl.Locale(tag).region && new Intl.Locale(short).maximize().script === script)
          names.add(short.toLowerCase());
        names.add(`${language}-${script}-${region}`.toLowerCase());
        names.add(`${language}-${script}`.toLowerCase());
        if (new Intl.Locale(language).maximize().script === script) names.add(language);
      } catch {}

      const served = ([, pack]: Found[number]): string =>
        typeof pack.serves === "string" ? pack.serves.toLowerCase() : "";
      // NOTE: CLDR's parents are looked up by the language and region, whatever the script of the
      // tag (`en-Shaw-GB` has `en-GB`'s).
      const listedAs = written ? new Set(names).add(written) : names;

      const listed = all.filter((entry) =>
        served(entry)
          .split(" ")
          .some((name) => listedAs.has(name))
      );
      const found = all.filter(
        (entry) =>
          listed.includes(entry) ||
          names.has(entry[0].toLowerCase()) ||
          keyOf(entry[0]) === keyOf(tag)
      );

      const tagged = new Set([...mark, ...chosen]);

      // NOTE: Without a mark (an unknown tag) nothing is chosen.
      if (!found.length) return $.derive(mark.length ? { l, i: [...tagged].join(";") } : { l });

      // NOTE: One layer over the factory's (references, not copies).
      const layer: Record<string, yuga.Locale> = Object.create(settings.p ?? registry);

      tagged.add(tag.toLowerCase());
      for (const [name] of found) tagged.add(name.toLowerCase());
      // NOTE: A pack of another key is for the tag asked too (`fr`'s for `fr-CA`).
      const entries = found.flatMap(([other, pack]) =>
        (keyOf(other) === keyOf(tag) ? [other] : [other, tag]).map(
          (name) => <const>[plain(name.toLowerCase()), pack]
        )
      );

      packsOf.set(layer, (held ?? []).concat(entries));
      const before = parentsOf.get(settings.p!);

      parentsOf.set(layer, {
        ...before,
        [keyOf(tag)]: (before?.[keyOf(tag)] ?? []).concat(
          listed.map((entry) => <const>[entry[0], served(entry)])
        ),
      });

      // NOTE: A pack is part of what the factory is (`$.derive` is memoized by `i`), with the name
      // that has it: the same pack is the same token, another pack of the same tag another one. The
      // tokens of a name are in the order its packs apply (one given again moves to the end).
      for (const [name, pack] of entries) {
        const part = `${name}#${idOf(pack)}`;

        tagged.delete(part);
        tagged.add(part);
      }

      // NOTE: Only the order of one name's packs applies, names are sorted (stably).
      const i = [...tagged].toSorted((a, b) => a.split("#")[0]!.localeCompare(b.split("#")[0]!));

      return $.derive({ l, i: i.join(";"), p: layer });
    };

    factory.locale = <typeof factory.locale>(
      ((
        input?: string | yuga.LocalePack | { readonly default: yuga.LocalePack },
        packs?: readonly yuga.Pack[]
      ) => {
        if (input === undefined) return settings.l;

        // NOTE: A pack of a tag, or the module of one (a lazy dynamic import).
        const pack =
          typeof input === "object" && input !== null
            ? "default" in input
              ? input.default
              : input
            : undefined;
        const tag = typeof input === "string" ? input : pack?.tag;

        // NOTE: Not a tag, nor a pack of one: nothing to choose.
        if (typeof tag !== "string") return factory;

        const resolved = locale(resolve, tag, undefined, own);
        const l = resolved ?? settings.l;
        const known = made.get(tag);

        if (!pack && !packs && known && known.l === l) return known.factory;

        // NOTE: An unknown tag chooses nothing.
        const found = foundIn(pack ? pack.packs : (packs ?? []));
        const result = derive(l, tag, found, resolved ? ["!"] : []);

        if (!pack && !packs && made.size < 512) made.set(tag, { l, factory: result });

        return result;
      })
    );

    // NOTE: A read-only view of this factory's locales, with its packs over the registry's.
    const chain = (): (string | symbol)[] => {
      const keys = new Set<string | symbol>();

      for (let layer: object | null = own; layer; layer = Object.getPrototypeOf(layer))
        for (const key of Reflect.ownKeys(layer)) keys.add(key);

      return [...keys];
    };
    const view = new Proxy(own, {
      get: (__, key: string) => (held && share(key), own[key]),
      set: () => false,
      defineProperty: () => false,
      deleteProperty: () => false,
      setPrototypeOf: () => false,
      ownKeys: chain,
      getOwnPropertyDescriptor: (__, key) =>
        key in own
          ? {
              value: (held && share(<string>key), own[<string>key]),
              enumerable: true,
              configurable: true,
              writable: false,
            }
          : undefined,
    });

    Object.defineProperties(factory, {
      locales: { value: view, enumerable: true },
      Ls: { value: view, enumerable: true },
    });
    factory.en = en;

    // NOTE: The names of the packs are in `factory.locales` from the start.
    for (const [name] of held ?? []) share(name);
  }
);
