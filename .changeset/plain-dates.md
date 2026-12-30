---
"yugajs": minor
---

Dates and date-times without a time zone: the `plain` addon adds `yuga.plainDate(value)` for a birthday or a holiday and `yuga.plainDateTime(value)` for a clock time that is the same everywhere. They are values of their own, with no zone to convert and no offset, so their date can't change by accident. Names and results follow `Temporal.PlainDate` and `Temporal.PlainDateTime`, `in(zone)` gives the moment in a zone, and `toTemporal()` gives the Temporal value. `set`, `diff`, `isBefore` and `until` come with the addons that give them to dates.
