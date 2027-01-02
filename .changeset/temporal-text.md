---
"yugajs": minor
---

**Breaking:** `toString()` and `toJSON()` of a date give Temporal's text, `2024-05-15T10:00:00-04:00[America/New_York]` (`[u-ca=hebrew]` for another calendar), where `toString()` gave `Wed May 15 2024 10:00:00 GMT-0400` and `toJSON()` gave `2024-05-15T14:00:00.000Z`. The code doesn't change and nothing fails to compile, so check what reads the text: a server, a JSON schema or a database column that takes only `Z` can reject the new JSON. Write `toISOString()` where you need UTC with `Z`, and `format("ddd MMM DD YYYY HH:mm:ss [GMT]ZZ")` (the `format` addon) for the old text of `toString()`: it keeps the date's time zone, where `toDate().toString()` writes the system's. Writing the new text takes longer than before, `toJSON()` most of all, since it now writes the wall clock and the zone: where a UTC string is enough, `toISOString()` is the fast one.

`yuga()` reads that text back to the same moment and time zone, without the `iso` addon. A calendar other than ISO's needs `chronology`; without it the date is invalid with the new reason `"unknown-calendar"`. With `chronology` and `iso`, text with a calendar and no time zone (`2024-05-15[u-ca=hebrew]`, `PlainDate`'s `toString()`) is read too.

**Breaking:** `toTemporal()` and `toPlainDate()` keep the date's calendar, so with `chronology` their fields are that calendar's. Where you need ISO fields, write `toTemporal().withCalendar("iso8601")` or `toPlainDate().withCalendar("iso8601")`. A `Temporal` value in another calendar keeps it with `chronology`, and is invalid (`"unknown-calendar"`) without it. `periods` of a date in another calendar gives that reason too.

**Breaking:** `toLocaleString()` of a date gives `Intl`'s text (`5/15/2024, 10:00:00 AM GMT+2`), where it gave the text of `toString()`, and it now uses its locales and options: `date.toLocaleString("de", { dateStyle: "long" })` is `15. Mai 2024`. Node.js writes a date before 15 October 1582 as the Julian day (1500-01-01 as `12/23/1499`), which `Intl.DateTimeFormat` does not; the `locales` addon fixes this except in the `buddhist`, `roc` and `japanese` calendars. A duration's `toLocaleString(locales, options)` uses its arguments too.

**Breaking:** a duration's `toLocaleString` takes the locales first, as `Intl` does: with `duration-format`, write `duration.toLocaleString(undefined, { style: "long" })` where you wrote `duration.toLocaleString({ style: "long" })`. Without that addon it gave the ISO text (`P1D`) and now gives words (`1 day`): write `toISOString()` for the ISO text.

**Breaking:** `zone-names` no longer adds the zone's name to `toString()`; use `offsetName()`.
