---
"yugajs": minor
---

**Breaking:** Plain dates and plain dates and times have intervals, business days and other calendars.

- With the `interval` and `plain` addons, `yuga.interval(a, b)` of plain values, `yuga.plainDate.interval(…)` and `yuga.plainDateTime.interval(…)` make `PlainDateInterval` and `PlainDateTimeInterval`, with the methods of an interval. They exclude their end. `{ start, last }` makes a date interval from its last day, `last` reads it, and `format` and `formatRange` name the first and last day it contains, in every language.
- `intervals()` of a recurrence rule without a time zone, which was not there, gives plain intervals: an all-day rule gives one of a day, or of its `duration`. `between()` takes them, and `merge` and `xor` do too.
- With `business-days`, a plain value has `isBusinessDay`, `businessAdd`, `businessDiff` and the rest, and `holidays` may be plain dates.
- With `chronology`, a plain value has `chronology(id)`.
- Every interval has a `kind`: `"zoned"`, `"date"` or `"date-time"`. An object of your own that implements `yuga.Interval` needs it.
