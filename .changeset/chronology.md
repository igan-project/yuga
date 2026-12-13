---
"yugajs": minor
---

feat(chronology): keep the calendar apart from the locale. An instance has a calendar of its own, its chronology (`"iso8601"` by default), next to its locale: `locale("he")` changes the language and keeps the calendar, and `locale()` is the language only (`"he"`, never `"he-u-ca-hebrew"`). A locale tag that names a calendar sets the chronology, for an instance, the global locale and the config: `locale("he-u-ca-hebrew")` is the language `"he"` in the Hebrew calendar, and other keys stay (`"de-u-nu-arab-ca-hebrew"` is `"de-u-nu-arab"`). Without `yugajs/extension/chronology` the calendar of a tag is ignored. `yuga(input, { locale })` keeps the chronology of an instance it's given, otherwise the global one; a `chronology` in the config wins. The ids are a TypeScript union of `Intl`'s calendars and their aliases (`yuga.Chronology`), which an extension adds to through declaration merging (`yuga.Chronologies`); an unknown id is ignored, the chronology stays.

Migration:

- `yugajs/extension/calendar-systems` is `yugajs/extension/chronology`, and its export `calendarSystems` is `chronology`.
- `withCalendar(id)` is `chronology(id)`, and `calendarId()` is `chronology()`.
- `yuga.calendar(id)` is `yuga.chronology(id)` (`yuga.chronology()` gets it).
- The config's `calendar` is `chronology`: `yuga(text, { format, chronology: "persian" })`.
- `locale()` no longer has a `-u-ca-` part: read the calendar with `chronology()`.
- `withCalendar` of an unknown id was an invalid instance, `chronology` of one is the same instance in its calendar.
- `Yuga.create(epoch, zone, locale, chronology?, temporal?)` takes the chronology before the Temporal date.
- For extensions: an instance's chronology is `$k`, the global one `yuga.$.calendar.id`; the `fields` hook of `yuga.$.calendar` takes the config too, and its `locale` hook is gone.
