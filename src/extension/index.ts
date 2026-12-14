import { type yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * An extension is used to extend the existing yuga structure.
     *
     * It is given its config, the class to patch (`yugaClass.prototype`, and `yugaClass.create` for
     * new instances) and the factory (`yugaFactory.$` for core's hooks), so it needs no import of
     * `yugajs` but its types. `Extension<undefined>` takes no config.
     */
    export type Extension<TConfig> = (
      extensionConfig: TConfig,
      yugaClass: yuga.YugaClass,
      yugaFactory: yuga.Factory
    ) => void;
  }
}

// NOTE: The helper policy of extensions, what is shared and what is duplicated:
//
// - `yuga.$` carries only what needs core's private state (its caches, its parser, its tokens, the
//   ISO date of `isoWallOf`), what core has for itself and extensions would otherwise copy
//   (`daysInMonth`, `fromWall`, `localeOf`), and `intlName`, the one fallback of every `Intl`
//   constructor, given the constructor whose data it checks (a locale `Intl` has no data for is
//   English everywhere). A helper that is pure
//   arithmetic on public fields is not added to it, each one is public API.
// - Another calendar's fields are the calendar's (`yugajs/extension/chronology`): what works on
//   ISO dates (weeks, business days, day counts, the Buddhist Era) reads `isoWallOf`, not `y`, `M` and `D`. What
//   differs by calendar is a hook on `yuga.$.calendar` read when called (`dayOfYear`, `inLeapYear`),
//   not a wrapper, so the order extensions are installed in never matters.
// - An extension imports another only when the exporter owns shared state or behavior that must not
//   fork: `templateFor` (localized-format), `rtfOf`, `intlNameOf` and `relativeWords`
//   (relative-time).
// - Tiny pure helpers (`pad`, the leap-year test, `weekYear`, `localeWeek`, Hinnant's day numbers of
//   chronology and recurrence, the regex of a locale tag's calendar of core's `withoutCalendar` and
//   chronology's `CA`) stay duplicated, importing one would load the whole extension it lives in.
//   Each copy has a NOTE naming the original, and `tests/unit/duplicated-helpers.test.ts` pins the
//   copies against each other (Hinnant's copies live in a `days.ts` next to each entry, not
//   exported from it).
export const defineExtension = <TConfig>(
  extension: yugaType.Extension<TConfig>
): yugaType.Extension<TConfig> => extension;
