// NOTE: The helper policy of addons, what is shared and what is duplicated:
//
// - `yuga.$` carries only what needs core's private state (its caches, its parser, its tokens, the
//   ISO date of `isoWallOf`), what core has for itself and addons would otherwise copy
//   (`daysInMonth`, `fromWall`, `localeOf`), and `intlName`, the one fallback of every `Intl`
//   constructor, given the constructor whose data it checks (a locale `Intl` has no data for is
//   English everywhere). A helper that is pure arithmetic on public fields is not added to it, each
//   one is public API.
// - Another calendar's fields are the calendar's (`yugajs/addons/chronology`): what works on
//   ISO dates (weeks, business days, day counts, the Buddhist Era) reads `isoWallOf`, not `y`, `M` and `D`. What
//   differs by calendar is a hook on `yuga.$.calendar` read when called (`dayOfYear`, `inLeapYear`),
//   not a wrapper, so the order addons are installed in never matters.
// - What addons share lives here, in `src/addons/shared`, which addons import by the path of the module
//   (`../shared/week-year.js`, so a build shares one chunk and an unbundled import loads only
//   what it needs), and `yugajs/addons/shared` is public API for addons of your own: a helper that owns shared state or behavior that must not
//   fork (`templateFor`, `rtfOf`, `intlNameOf`, `relativeWords`), or one the copies of which would
//   drift (`weekYear`). An addon imports another addon only when it depends on it (`duration` for
//   `duration-format`, `interval` and `precise-diff`).
// - Tiny pure helpers (`pad`, the leap-year test, `localeWeek`, Hinnant's day numbers of chronology
//   and recurrence, the regex of a locale tag's calendar of core's `withoutCalendar` and
//   chronology's `CA`) stay duplicated, importing one would load a module for a few lines. Each
//   copy has a NOTE naming the original, and `tests/unit/duplicated-helpers.test.ts` pins the
//   copies against each other (Hinnant's copies live in a `days.ts` next to each entry, not
//   exported from it).

export { templateFor } from "./localized-format.js";
export { weekYear } from "./week-year.js";
export { intlNameOf, rtfOf } from "./rtf.js";
export {
  relativeWords,
  unitWords,
  type RelativeTimeConfig,
  type RelativeTimeFormatter,
  type RelativeTimeNumeric,
  type RelativeTimeOptions,
  type RelativeTimeStrings,
  type RelativeTimeThreshold,
  type RelativeTimeWrapper,
} from "./relative-words.js";
