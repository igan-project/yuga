---
"yugajs": minor
---

**Breaking:** the options of a recurrence rule are written out, in the options a rule is made from, in `rule.options` and in the types. The RRULE properties are the same: it still reads and writes `FREQ`, `BYSETPOS`, `BYWEEKNO`, `BYDAY=MO,-1FR` and `WKST=MO`. But `toString()` now writes `includeStart`, and the time zone of an all-day rule, as `X-` properties (`X-YUGA-INCLUDE-START`, `X-YUGA-TZID`), which 0.4.0 doesn't read. The old names are removed with no aliases: an old name is an unknown option (ignored), except `freq`, whose absence makes the rule invalid, and an old weekday (`"MO"`, `"2MO"`, a number in an object) is an invalid rule.

- `freq` is `frequency`
- `bySetPos` is `byPosition`
- `byWeekNo` is `byWeekNumber`
- `maxIterations`, `maxCandidates` and `maxOccurrences` are `maximumIterations`, `maximumCandidates` and `maximumOccurrences`
- the weekdays of `byDay` and `weekStart`, `"MO"` to `"SU"`, are `"monday"` to `"sunday"` (lowercase only)
- an nth weekday of `byDay`, `"2MO"` or `"-1FR"`, is `{ weekday: "monday", nth: 2 }` or `{ weekday: "friday", nth: -1 }`. The object form takes a weekday name and `nth` (it was `weekday` as a number, 0 is Sunday, and `n`): a number for `weekday`, or an object with another key (such as the old `n`), is an invalid rule

`rule.options.byDay` and `rule.options.weekStart` read the same way, and `RecurrenceWeekday` is the names.
