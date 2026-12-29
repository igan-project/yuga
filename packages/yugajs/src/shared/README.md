# Shared code of addons

What is shared between addons and what is duplicated:

- `yuga.$` carries only what needs core's private state (its caches, its parser, its tokens, the
  ISO date of `isoWallOf`), what core has for itself and addons would otherwise copy
  (`daysInMonth`, `fromWall`, `localeOf`), and `intlName`, the one fallback of every `Intl`
  constructor, given the constructor whose data it checks (a locale `Intl` has no data for is
  English everywhere; with the `locales` addon installed, an engine that lacks a region's data
  gets its nearest CLDR ancestor's). A helper that is pure arithmetic on public fields is not added to it, each
  one is public API.
- Another calendar's fields are the calendar's (`yugajs/addons/chronology`): what works on
  ISO dates (weeks, business days, day counts, the Buddhist Era) reads `isoWallOf`, not `y`, `M` and `D`. What
  differs by calendar is a hook on `yuga.$.calendar` read when called (`dayOfYear`, `inLeapYear`),
  not a wrapper, so the order addons are installed in never matters.
- What addons share lives here, in `src/shared` (not a public entry of the package), which addons import by the path of the module
  (`../../shared/week-year.js`, so a build shares one chunk and an unbundled import loads only
  what it needs): a helper that owns shared state or behavior that must not
  fork (`templateFor`, `rtfOf`, `intlNameOf`, `relativeWords`), or one the copies of which would
  drift (`weekYear`, `localeWeek`, Hinnant's day numbers in `days.ts`). An addon imports another addon only when it depends on it (`duration` for
  `duration-format`, `interval` and `precise-diff`).
- Addons use what there is (`yuga.$`, this folder, `src/text.ts`, `src/internal.ts`, another
  addon's through what it gives its dependents) rather than a wrapper or a copy of it. A helper stays
  duplicated only where sharing it made an addon more than about 30 B of brotli bigger (the import
  of a chunk): periods' day numbers, `timeOf` of bounds and precise-diff, the weekday of a day
  number, the leap-year test, the regex of a locale tag's calendar. Each copy has a NOTE where it
  matters, and `tests/unit/duplicated-helpers.test.ts` pins the copies that can differ.
