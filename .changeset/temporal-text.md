---
"yugajs": minor
---

**Breaking:** `toString()` and `toJSON()` of a date give Temporal's text, `2024-05-15T10:00:00-04:00[America/New_York]` (`[u-ca=hebrew]` for another calendar), where `toString()` gave `Wed May 15 2024 10:00:00 GMT-0400` and `toJSON()` gave `2024-05-15T14:00:00.000Z`. The code doesn't change and nothing fails to compile, so check what reads the text: a server, a JSON schema or a database column that takes only `Z` can reject the new JSON. Write `toISOString()` where you need UTC with `Z`, and `toDate().toString()` for the old kind of local text.

`yuga()` reads that text back to the same moment and time zone, without the `iso` addon. A calendar other than ISO's needs `chronology`; without it the date is invalid with the new reason `"unknown-calendar"`.

`toTemporal()` and `toPlainDate()` keep the date's calendar. A `Temporal` value in another calendar keeps it with `chronology`, and is invalid (`"unknown-calendar"`) without it. `periods` of a date in another calendar gives that reason too.

`toLocaleString(locales, options)` of a date and of a duration now use their arguments. **Breaking:** with `duration-format`, pass options second: `duration.toLocaleString(undefined, { style: "long" })`.

**Breaking:** `zone-names` no longer adds the zone's name to `toString()`; use `offsetName()`.
