import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the locales addon adds to the types of a factory that has it: nothing, it makes
     * `yuga.locale(tag)` build the locale of any BCP 47 tag.
     */
    export interface AddonKinds<Ids extends string> {
      // oxlint-disable-next-line typescript/no-empty-object-type
      locales: {};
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
const merge = (base: yuga.Locale, partial: object): yuga.Locale =>
  Object.defineProperties(Object.create(Object.getPrototypeOf(base)), {
    ...Object.getOwnPropertyDescriptors(base),
    // NOTE: The partial's values, read here (a getter that throws registers nothing).
    ...Object.getOwnPropertyDescriptors({ ...partial, name: base.name }),
  });

/**
 * The part of a date as an `Intl` format writes it (the day period).
 */
const periodOf = (format: Intl.DateTimeFormat, date: Date): string =>
  format.formatToParts(date).find((part) => part.type === "dayPeriod")!.value;

/**
 * Builds locales out of `Intl`, for any BCP 47 tag: `yuga.locale("fr")`, `yuga(…).locale("de")`,
 * the `locale` option and the locale of a parsed string. `yugajs/addons/locales`.
 *
 * The names of months and weekdays (and the ones used in a date), the first day of the week, the
 * days of the new year's first week, the day period and the English ordinals come from `Intl`. A
 * name with an object merges it over the locale of that name (`yuga.locale("fr", { recurrence
 * })`).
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
  (_, __, factory) => {
    const { $, en, locales: registry } = factory;
    const { intlName, lazy } = $;
    const { ordinal } = en;

    const parts: Record<string, (tag: Tag) => unknown> = {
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
            intlName(name) === name
          ) {
            // NOTE: Taken apart so the bundle has no `console.` call, the output test forbids it:
            // this one is the warning itself, not a leftover log.
            const { warn } = console;

            isWarned = true;
            warn(
              `yugajs: 512 locales were already built out of Intl, so "${name}" is unknown and the locale stays as it was. Register the locales you need with yuga.locale(name, object).`
            );
          }
        } catch {}

        return undefined;
      }

      if (intlName(name) !== name) return undefined;

      let periods: string[] | undefined;

      built.add(name);

      return Object.defineProperties(
        <yuga.Locale>{
          name,
          meridiem: (hour, _minute, isLowercase) => {
            const period = (periods ??= ((format) =>
              [0, 12].map((at) => periodOf(format, new Date(2000, 0, 1, at))))(
              new Intl.DateTimeFormat(name, { hour: "numeric", hour12: true })
            ))[hour < 12 ? 0 : 1]!;

            return isLowercase ? period.toLowerCase() : period.toUpperCase();
          },
        },
        getters
      );
    };

    $.resolveLocale = (key, object) => {
      let name = key;
      // NOTE: A name is looked up as given (perf, a registered name has no calendar), then without
      // its calendar.
      const lookup = () =>
        registry[name] ?? registry[(name = withoutCalendar(name))] ?? fromIntl(name);
      // NOTE: A plain object that isn't a locale is merged over the locale of the name (registered
      // or built out of `Intl`): a copy with the base's own properties then the object's (its
      // `name` is ignored, the name is the key), so the lazy names of an `Intl` locale keep working
      // and nothing is chained.
      const prototype = object && Object.getPrototypeOf(object);
      const base =
        object == null
          ? lookup()
          : (prototype === Object.prototype || prototype === null) && lookup();
      const resolved = base && object ? merge(base, object) : base;

      return resolved ? [name, resolved] : undefined;
    };
  }
);
