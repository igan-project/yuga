---
"yugajs": patch
---

Extensions that meet now agree, whatever order they're installed in:

- In another calendar (`calendar-systems`), what works on ISO dates reads the ISO date rather than the calendar's year, month and date: `isBusinessDay()` and the other methods of `business-days` (a Hebrew Monday is a working day), `isToday()`, `isTomorrow()` and `isYesterday()`, the day buckets of `calendar()`, and `gggg` / `GGGG` of `advanced-format`, which are now the same as `weekYear()` and `isoWeekYear()` (the Buddhist 2027-01-01 is in the ISO week year 2026, not 2569).
- `dayOfYear()` and `isLeapYear()` are the calendar's with `day-of-year` and `is-leap-year` installed before or after `calendar-systems`, through the new `dayOfYear` and `inLeapYear` hooks of `yuga.$.calendar`.
- `calendar()` of the `calendar` extension counts the days of the years 0-99 as written: `"0099-12-31"` is "Yesterday" from `"0100-01-01"`, it was a date.
- `array-support` and `object-support` read a wall clock with `yuga.$.fromWall`, the same as core: the first hours of the range of dates (`[-271821, 3, 19, 23]` in `America/New_York`) were invalid. `wallToEpoch` of `array-support` is deprecated, it is `yuga.$.fromWall`.
- `yuga.$.intlName(name)` is the locale name every extension and plugin gives `Intl`: the name when `Intl` has data for it, otherwise `"en"`. A custom locale (`"custom"`, or a malformed `"x_y"`) is now English in `interval`'s `formatRange`, `relative-time`, `calendar`, `localized-format` and `parse-format` too, where `Intl` used the host's locale (`formatRange` on a French host was French, `toLocaleString` of a duration English), and the month names and eras of `calendar-systems` no longer throw for a malformed name.
- `weeks`, `localized-format` and `parse-format` read locales with `yuga.$.localeOf`, and `recurrence` uses `yuga.$.daysInMonth`.
