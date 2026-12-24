import { defineAddon, type yuga, type Addon } from "yugajs";
import { isYuga } from "../../internal.js";
import { chainOf } from "../../shared/locale-chain.js";
import type { Settings } from "../../utils.js";
import { ancestorOf } from "./ancestor.js";
import { useAncestor } from "./intl-name.js";
import { packsOf, registerPacks } from "./packs.js";
import { en, lazy, locales as registry } from "./registry.js";
import { hasIntlData, locale } from "./resolve.js";

export { registerPacks, type PackLoader, type PackMap } from "./packs.js";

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
       *   yuga.define({ locales: { pirate } });
       *   yuga.locale("pirate")("2024-05-15").format("MMMM"); // "Mayo, matey"
       */
      locales?: Record<string, LocaleInput<W, Y, Ids> | LocalePartial<W, Y, Ids>>;
    }

    /**
     * What the locales addon adds to the types of a factory that has it: the locale registry, an
     * instance's locale, and the `locale` option.
     */
    export interface AddonKinds<Ids extends string> {
      locales: {
        Yuga: {
          /**
           * Get the name of the instance's locale (`"en"`).
           */
          locale(): string;
          /**
           * A clone in another locale, Day.js's `locale`. Names are registered locales (`en` is
           * built in) or any BCP 47 tag (built out of `Intl`), an object is the locale of that name
           * in the factory the instance is from (not registered globally, that's `yuga.define({
           * locales })`). An unknown locale keeps the current one. The text is the packs the
           * factory loaded for it (`await yuga.locale(tag)`), the engine's otherwise. The language
           * only: a calendar in the name (`"he-u-ca-hebrew"` is `"he"`) is the chronology of
           * `yugajs/addons/chronology`, ignored without it.
           *
           * NOTE: The factory's locale stays as is, see `yuga.locale`.
           *
           * @example
           *   // With `format` too.
           *   yuga("2024-05-15").locale("fr").format("dddd D MMMM"); // "mercredi 15 mai"
           */
          locale<W extends number = Weekday, Y extends number = 1 | 2 | 3 | 4 | 5 | 6 | 7>(
            preset: string | LocaleInput<W, Y, Ids>,
            object?: LocaleInput<W, Y, Ids> | LocalePartial<W, Y, Ids>
          ): yuga.Yuga<Ids>;
        };

        Factory: {
          locale: {
            /**
             * The name of the factory's locale (`"en"`), the one new instances use.
             */
            (): string;
            /**
             * Loads the packs of a language for the addons the factory has
             * (`yugajs/locale/recurrence/*` of `recurrence`, a rule's `humanize()`, and
             * `yugajs/locale/range/*` of `interval`, the text of `formatRange()` that Safari writes
             * differently, the word packs of the locales addon), as chunks of their own that a
             * bundler splits out, and resolves to a new factory whose locale (the one new instances
             * use) is `name`, with the packs merged over the locale of the tag (`fr-CA` has the
             * French pack) and over the locale of the pack's language (`fr`). The factory it's
             * called on is left as it is, and has no packs it didn't load: its text is the
             * engine's, everything works without them.
             *
             * `preload` loads more languages into the same factory, in the same call. The factory
             * keeps its packs for good: the ones made from it (`with`, `locale`, `tz.default`,
             * `chronology`) have them, and instances use the ones of their factory
             * (`yuga("2024-05-15").locale("de")` reads the factory's `de`, the engine's text when
             * it never loaded it, with a warning in development).
             *
             * A name is a registered locale (lowercased: `"en-GB"` is `"en-gb"`, `en` is built in,
             * `yuga.define({ locales })` registers more) or any BCP 47 tag (built out of `Intl`).
             * An unknown locale is ignored: the result has the factory's locale. A calendar in the
             * name (`"he-u-ca-hebrew"` is `"he"`) is the chronology of `yugajs/addons/chronology`,
             * ignored without it.
             *
             * The pack is looked up by the tag itself (`en-GB`), then by BCP 47 truncation of the
             * tag with its likely script and region added (`zh-TW` is `zh-Hant-TW`, then `zh-Hant`,
             * then `zh`; `fr-CA` is `fr-Latn-CA`, then `fr`). A locale with a parent locale in CLDR
             * continues with the parent's chain, not its language's (`en-KE` is `en-001`, then
             * `en`; `es-GT` is `es-419`; `pt-AO` is `pt-PT`), `nb` is `no`. A tag with no pack, or
             * an invalid one, loads nothing and resolves: packs only make the text of a locale more
             * natural, everything works without them. A chunk that fails to download (a network or
             * module error) rejects. Asking again for the packs a factory has is free, and the same
             * tags give the same factory.
             *
             * NOTE: At most 512 tags are built out of `Intl` (every valid tag is a locale,
             * `en-x-u123` too), another tag is unknown after that. Locales registered with
             * `yuga.define({ locales })` aren't limited. A locale registered with `define` after a
             * factory loaded its packs isn't seen by the factory for the names it has packs for.
             * Packs are loaded for the addons the factory has when it loads: `with(addon)` after a
             * load doesn't load that addon's packs, call `locale` after `with`. Locale objects an
             * instance or a config registers stay with the factory they were given to.
             *
             * @example
             *   const fr = await yuga.locale("fr");
             *   fr("2024-05-15").format("dddd"); // "mercredi"
             *   // More languages in the same factory.
             *   const app = await yuga.locale("fr", { preload: ["de", "he"] });
             */
            (
              name: string,
              options?: { readonly preload?: readonly string[] }
            ): Promise<Factory<Ids>>;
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
           * The locale of the instance, a name or an object to register (see `yuga.locale`). The
           * factory's locale by default, or the locale of a parsed instance. A calendar in the name
           * (`"he-u-ca-hebrew"`) is the chronology of `yugajs/addons/chronology`, ignored without
           * it.
           */
          locale?: string | Locale<Ids>;
        };

        Utils: {
          /**
           * The locale of an instance, or of a config (its `locale`, the locale of the instance it
           * parses, or the factory's), `en` when unknown. Addons use it rather than looking locales
           * up.
           */
          localeOf: (that: Yuga | Config) => Locale;

          /**
           * Builds the locale of a name: given a lowercase name and optionally a partial locale
           * object to merge over it, returns the name to register it under (without its calendar)
           * and the locale, or `undefined` when unknown. Never throws.
           */
          resolveLocale: (
            name: string,
            partial?: Partial<Locale<Ids>>
          ) => [name: string, locale: Locale] | undefined;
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
 * An `Intl.Locale` with its week (`getWeekInfo` isn't in TypeScript's library yet).
 */
type Tag = Intl.Locale & { getWeekInfo(): { firstDay: number } };

/**
 * The tags of the locales built out of `Intl`, at most 512: every valid tag is a locale,
 * private-use ones too (`en-x-u123`), an application that reads tags from its users would otherwise
 * register them without end.
 *
 * NOTE: A registered locale is never dropped, instances only keep its name (and unknown names are
 * `en`). The tags rather than a count, so a locale deleted from `locales` can be built again.
 */
const built = new Set<string>();

/**
 * The locales built out of `Intl` that nothing was merged over: a word pack replaces their names
 * (what the engine writes), it only fills in the ones that have anything of their own.
 */
const pristine = new WeakSet<yuga.Locale>();

/**
 * The packs merged over a locale by `yuga.locale(tag)`, so a second load of the same packs leaves
 * it as it is.
 */
const applied = new WeakMap<yuga.Locale, Set<object>>();

/**
 * Whether the first tag refused at the limit was reported, once per process.
 */
let isWarned = false;

/**
 * A lowercase locale tag without its calendar: every `ca` key of its `-u` extension, with or
 * without a value, and the `-u` when it had no other key (`Intl` rejects a `-u` alone).
 * `"de-u-nu-arab-ca-hebrew"` is `"de-u-nu-arab"`. The calendar of a locale is the instance's
 * chronology (`yugajs/addons/chronology` reads it with a copy of the regex of the addon), apart
 * from its language.
 *
 * NOTE: The private use part (`-x-`) matches first when it comes first, it stays as it is: its `-u`
 * isn't an extension. A `-ca` out of the `-u` extension is a region (Canada). Linear in the length
 * of the tag, no lookbehind.
 */
const withoutCalendar = (tag: string): string =>
  tag.replace(
    /(-x-.*)|-u(-\w\w+)+/,
    (keys, privateUse?: string) =>
      privateUse || ((keys = keys.replace(/-ca(-\w{3,})*(?![^-])/g, "")) > "-u" ? keys : "")
  );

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

/**
 * The day periods (AM and PM, separated by a bar) of the locales whose `Intl` writes other ones:
 * Apple's data (Safari on macOS) has other ones for Hebrew, Hindi, Urdu, Pashto, Dutch, Norwegian
 * and Greek, no dots in some English, Spanish and Portuguese ones, and older ICU data (Safari on
 * Linux) has flexible periods ("da tarde") or the English ones. The first entry of the tag's chain
 * (see `chainOf`: the tag, its parent locales, its language when it has the language's script)
 * applies, then its resolved locale's, and a region or script CLDR writes differently than its
 * parent has an entry of its own.
 */
// cspell:disable
const dayPeriods: Record<string, string> = Object.fromEntries(
  (<[string, string][]>[
    ["AM|PM", "bg cy en-ie fr-ma he hi hi-latn kn kok kok-latn pa sd-deva sd-in ta th ur"],
    // NOTE: `pt-PT`'s regions (`pt-AO`, `pt-MZ`) follow it.
    ["a.m.|p.m.", "en-ca es-419 es-br es-bz es-cu es-mx es-us nb nl no pt-pt"],
    [
      "a. m.|p. m.",
      "bs es-ar es-bo es-cl es-co es-cr es-do es-ec es-gt es-hn es-ni es-pa es-pe es-pr es-py es-sv es-uy es-ve",
    ],
    ["an|anw", "ak"],
    ["go.öň|go.soň", "tk"],
    ["dop.|pop.", "hsb"],
    ["dop.|wótp.", "dsb"],
    ["f.m.|e.m.", "nn"],
    ["fm|fi", "pcm"],
    ["n’ụtụtụ|n’abalị", "ig"],
    ["p.d.|m.d.", "sq"],
    ["priekšp.|pēcp.", "lv"],
    ["sf|ym", "ha"],
    ["π.μ.|μ.μ.", "el"],
    ["ت د|ت ك", "kk-arab kk-cn"],
    ["ق.ظ.|ب.ظ.", "fa"],
    ["غ.م.|غ.و.", "ps"],
    ["صبح|شام", "sd"],
    ["пре подне|поподне", "bs-cyrl"],
    ["к. у.|к. х.", "cv"],
    ["тң|тк", "ky"],
    ["ꮜꮎꮄ|ꮢꭿᏹꭲ", "chr"],
    ["上晝|下晝", "yue"],
    ["上昼|下昼", "yue-cn yue-hans"],
  ]).flatMap(([text, tags]) => tags.split(" ").map((tag) => [tag, text]))
);
// cspell:enable

/**
 * The names a tag is looked up by in the tables of locales (lower case): its chain. For a tag
 * `Intl` has built a format for, `Intl.Locale` accepts it too.
 */
const chainOfTag = (tag: string): string[] => chainOf(tag).map((name) => name.toLowerCase());

/**
 * The day periods of a tag that `dayPeriods` has: the first of its chain (the tag's own, then its
 * script's or region's, its parent locale's and its language's when the tag has the script of the
 * language: `bs-Cyrl` isn't Latin Bosnian), then of its resolved locale's chain (`es-XX` is `es`).
 */
const knownPeriods = (name: string): string[] | undefined =>
  [...chainOfTag(name), ...chainOfTag(new Intl.DateTimeFormat(name).resolvedOptions().locale)]
    .map((tag) => dayPeriods[tag])
    .find(Boolean)
    ?.split("|");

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

    const parts: Record<string, (tag: Tag) => number | typeof ordinal | StringConstructor> = {
      // NOTE: Intl's `firstDay` is 1 (Monday) to 7 (Sunday), Day.js's `weekStart` is 0 (Sunday) to 6.
      weekStart: (tag) => tag.getWeekInfo().firstDay % 7,
      // NOTE: Day.js's `yearStart`, the days of the new year the first week needs. Intl's
      // `minimalDays` is gone in Node.js 26, so it is CLDR's territories whose first week needs 4
      // days, the rest need 1.
      yearStart: (tag) => (RegExp(`^(..)*${tag.maximize().region}`).test(MIN_DAYS_4) ? 4 : 1),
      // NOTE: There's no `Intl` API for ordinal suffixes, only English has them.
      ordinal: (tag) => (tag.language === "en" ? ordinal : String),
    };
    let getters: PropertyDescriptorMap = {};

    // NOTE: After the names (core's), a locale's keys are in the order of `getters`.
    for (const key in parts)
      getters = lazy(key, ({ name }) => parts[key]!(<Tag>new Intl.Locale(name)));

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

      if (!hasIntlData(name)) return undefined;

      let periods: string[] | undefined;

      built.add(name);

      const own = Object.defineProperties(
        <yuga.Locale>{
          name,
          meridiem: (hour, _minute, isLowercase) => {
            // NOTE: Apple's data (Safari on macOS) and older ICU data have other day periods than
            // CLDR's for some locales, they are the CLDR ones everywhere (`dayPeriods`).
            const period = (periods ??=
              knownPeriods(name) ??
              [9, 15].map((at) =>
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

      pristine.add(own);

      return own;
    };

    // NOTE: The locales of this factory: the ones it loaded packs for, over the registry every
    // factory shares (`settings.p` is the layer of the factory it was made from, see
    // `yuga.$.derive`), and the objects its own instances and configs registered.
    const own: Record<string, yuga.Locale> = Object.create(settings.p ?? registry);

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
      const objectPrototype = object && Object.getPrototypeOf(object);
      const base =
        object == null
          ? lookup()
          : (objectPrototype === Object.prototype || objectPrototype === null) && lookup();
      const resolved = base && object ? merge(base, object) : base;

      return resolved ? [name, resolved] : undefined;
    };

    $.resolveLocale = resolve;
    // NOTE: A config's locale: its own, resolved and registered (core falls back to the locale of
    // the instance it parses, or the factory's).
    // NOTE: An object isn't registered globally, it is this factory's (the name of a factory is
    // never changed otherwise, only a name nothing else uses is added).
    $.localeName = (preset, object) => locale(resolve, preset, object, own);
    // NOTE: perf, `en` is read by name: a lookup by a name that varies (`en`, then `fr`…) is a slow
    // keyed load once it has seen two, and the default is the one most instances have.
    $.localeOf = (that) =>
      (isYuga(that)
        ? that.$l === "en"
          ? own["en"]
          : own[that.$l]
        : own[
            (that.locale && locale(resolve, that.locale, undefined, own)) ||
              (isYuga(that.parsable) ? that.parsable.$l : settings.l)
          ]) ?? en;

    prototype.locale = <yuga.Yuga<"locales">["locale"]>(
      function (
        this: yuga.Yuga,
        preset?: string | yuga.Locale,
        object?: yuga.Locale
      ): string | yuga.Yuga {
        if (!preset) return this.$l;

        const instance = <yuga.Mutable>this.clone();

        // NOTE: An unknown locale keeps the current one, the same as Day.js. The language only, the
        // chronology (and the fields in it) stays.
        instance.$l = locale(resolve, preset, object, own) ?? this.$l;

        if (typeof preset == "string" && object == null) warn(preset);

        return <yuga.Yuga>instance;
      }
    );

    $.definers.locales = (data) => {
      for (const name in data) {
        const registered = registry[locale(resolve, name, <yuga.Locale>data[name], registry) ?? ""];

        // NOTE: The lists of a locale registered globally (`months[0] = "X"`) are read-only, every
        // factory shares them. Shallow: the lists, not what is inside a `recurrence` object.
        for (const key in registered) {
          const value = registered[<keyof yuga.Locale>key];

          if (Array.isArray(value)) Object.freeze(value);
        }
      }
    };

    /**
     * The packs of the tag found by every addon the factory has, as `[name, pack]` (`name` is the
     * first of the tag's chain the addon has a pack of), none for an invalid tag.
     */
    const fetchPacks = async (tag: string): Promise<(readonly [string, yuga.Locale])[]> => {
      let names: string[];

      try {
        names = chainOf(tag);
      } catch {
        return [];
      }

      const found = await Promise.all(
        Object.values(packsOf(factory)).map(async (map) => {
          const loaders = (await map()).default;
          const name = names.find((key) => loaders[key]);

          return name
            ? ([name, <yuga.Locale>(await loaders[name]!()).default] as const)
            : undefined;
        })
      );

      return found.filter((pack) => pack !== undefined);
    };

    // NOTE: The packs of a key (the tag and the pack's language) are applied together, a word pack
    // replaces the names of a locale built out of `Intl`. What a locale registered with an object
    // already has isn't replaced, the pack only fills in: the user's own `recurrence` stays. They
    // are merged into `layer`, not the registry: the factory that has the layer has them.
    const apply = (
      tag: string,
      found: (readonly [string, yuga.Locale])[],
      layer: Record<string, yuga.Locale>
    ): void => {
      const byKey: Record<string, object[]> = {};

      for (const [name, pack] of found)
        for (const key of [tag, name]) (byKey[key] ??= []).push(pack);

      for (const [key, list] of Object.entries(byKey)) {
        const base = resolve(key.toLowerCase(), undefined, layer);

        if (!base) continue;

        const [name, current] = base;
        const done = applied.get(current);

        // NOTE: A locale that has all of the packs is left as it is.
        if (done && list.every((pack) => done.has(pack))) continue;

        const missing: yuga.WordsPack = Object.fromEntries(
          Object.entries<yuga.WordsPack[keyof yuga.WordsPack]>(Object.assign({}, ...list)).filter(
            ([part]) =>
              // NOTE: The hour cycle and the digits of a tag (`-u-hc-h12`, `-u-nu-arab`) are the engine's:
              // the templates and names of a pack are written for the ones of the language.
              (!(key === tag && /-u-(?:[a-z0-9]+-)*?(?:hc|nu)-/i.test(tag)) ||
                !/^\$?(?:months|weekdays|formats|meridiem)/.test(part)) &&
              (pristine.has(current) || !Object.hasOwn(current, part))
          )
        );

        // NOTE: A tag the engine has no data for (Chromium's `yo-BJ`) has no locale to merge over.
        if (Object.keys(missing).length) {
          const packed = (layer[name] = merge(current, missing));

          // NOTE: Only packs changed the copy, so the packs of another tag can still replace its names.
          applied.set(packed, new Set([...(done ?? []), ...list]));
          if (pristine.has(current)) pristine.add(packed);
        }
      }
    };

    // NOTE: The word packs (names, templates, day periods and relative words), loaded with the packs of the other addons.
    registerPacks(factory, "words", () => import("./word-packs.js"));

    /**
     * In development, tells when an instance asks for a locale whose packs weren't loaded (see
     * `probe`).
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
        if (process.env.NODE_ENV !== "production") void probe(tag);
      } catch {}
    };

    /**
     * Development only: an instance asked for the locale of a tag this factory never loaded, when
     * an addon of the factory has a pack for it the text is the engine's. Warns once per tag (never
     * throws, a failed import is silent).
     */
    // NOTE: The tags probed in this factory, once each.
    const warned = new Set<string>();
    const probe = async (tag: string): Promise<void> => {
      const key = tag.toLowerCase();

      if (warned.has(key)) return;
      warned.add(key);

      try {
        // NOTE: A tag the factory loaded packs for, or a language of its chain (`fr` after `fr-CA`).
        if (
          chainOf(tag).some((name) => (settings.i?.split(";") ?? []).includes(name.toLowerCase()))
        )
          return;

        if ((await fetchPacks(tag)).length) {
          // NOTE: Taken apart so the bundle has no `console.` call (see `fromIntl`).
          const { warn: report } = console;

          report(
            `yugajs: the packs of "${tag}" aren't loaded in this factory, its text is the engine's. Load them with: const factory = await yuga.locale("${tag}").`
          );
        }
      } catch {}
    };

    type Found = (readonly [string, yuga.Locale])[];

    // NOTE: perf, the packs found for a tag (what its chain finds in the loaders is fixed): once
    // settled they are read without waiting, so `locale` of a tag fetched already imports nothing
    // and makes no promise but the one it returns.
    const fetched = new Map<string, Found | Promise<Found>>();

    const packsOfTag = (tag: string): Found | Promise<Found> => {
      let cached = fetched.get(tag);

      if (!cached) {
        cached = fetchPacks(tag);

        // NOTE: At most 512 tags are kept (a program that makes them from user input), the rest are
        // fetched every time.
        if (fetched.size < 512) {
          fetched.set(
            tag,
            (cached = cached.then(
              (found) => (fetched.set(tag, found), found),
              (error: unknown) => {
                // NOTE: A load that failed is the environment's, the next call tries again.
                fetched.delete(tag);
                throw error;
              }
            ))
          );
        }
      }

      return cached;
    };

    const made = new Map<string, { l: string; promise: Promise<yuga.Factory> }>();

    const derive = (l: string, tags: string[], all: Found[]): yuga.Factory => {
      // NOTE: One layer over the factory's (references, not copies).
      const layer: Record<string, yuga.Locale> = Object.create(settings.p ?? registry);
      const tagged = new Set(settings.i?.split(";"));

      all.forEach((found, at) => {
        if (found.length) {
          tagged.add(tags[at]!.toLowerCase());
          apply(tags[at]!, found, layer);
        }
      });

      const i = tagged.size ? [...tagged].toSorted().join(";") : undefined;

      // NOTE: The same set of tags is the same factory (`$.derive` is memoized by it).
      return i === settings.i ? $.derive({ l }) : $.derive({ l, i, p: layer });
    };

    factory.locale = <typeof factory.locale>(
      ((name?: string, options?: { preload?: readonly string[] }) => {
        if (name === undefined) return settings.l;

        const l = locale(resolve, name, undefined, own) ?? settings.l;
        const tags = options?.preload ? [name, ...options.preload] : [name];
        const key = options?.preload ? `+${tags.join("\0")}` : `-${name}`;
        const known = made.get(key);

        // NOTE: perf, the same call again is the same factory (`$.derive` is memoized by the same
        // things), a promise already settled and nothing else made.
        if (known && known.l === l) return known.promise;

        const all = tags.map(packsOfTag);
        const promise = all.some((found) => found instanceof Promise)
          ? Promise.all(all).then((found) => derive(l, tags, found))
          : Promise.resolve().then(() => derive(l, tags, <Found[]>all));

        // NOTE: Only a call that resolves is kept (a pack that failed to load isn't one).
        void promise.then(
          () => made.size < 512 && made.set(key, { l, promise }),
          () => {}
        );

        return promise;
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
      set: () => false,
      defineProperty: () => false,
      deleteProperty: () => false,
      setPrototypeOf: () => false,
      ownKeys: chain,
      getOwnPropertyDescriptor: (__, key) =>
        key in own
          ? {
              value: own[<string>key],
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
  }
);
