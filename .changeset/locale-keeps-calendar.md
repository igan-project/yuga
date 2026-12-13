---
"yugajs": patch
---

With `yugajs/extension/calendar-systems`, a locale without a calendar keeps the one in use: `yuga("2024-05-15").withCalendar("hebrew").locale("he")` is `he-u-ca-hebrew`, it was `he` in the ISO calendar, so the order of `locale` and `withCalendar` no longer matters. The same for the global calendar of `yuga.calendar(id)`, kept by `yuga.locale(name)`, `instance.locale(name)` and the `locale` of a config (`yuga(date, { locale: "he" })` keeps the calendar of `date`, then the global one). A locale that names a calendar still sets it (`"he-u-ca-gregory"`, `"he-u-ca-iso8601"`), and `withCalendar("iso8601")` and `yuga.calendar("iso8601")` go back to ISO. Core has a `yuga.$.calendar.carry(name, from)` hook for it, unset without the extension.
