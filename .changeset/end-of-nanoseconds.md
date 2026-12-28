---
"yugajs": minor
---

**Breaking:** `endOf(unit)` ends at the last nanosecond of the unit: `endOf("day")` is `23:59:59.999999999`, not `23:59:59.999`. A time in the last millisecond of a day, which a database or Temporal can give, is now within `startOf("day")` and `endOf("day")`.

- This is for every unit of a millisecond or longer, `endOf("millisecond")` included. `endOf("microsecond")` is the last nanosecond of the microsecond. Adding 1 ns to the end of a unit gives the start of the next one.
- `toISOString()`, `toJSON()` and `toTemporal()` of an end have nine digits. `valueOf()`, `toDate()` and `format("SSS")` are still `999`, so code that compares `valueOf()` behaves as before.
- To get the end of 0.5.1, use `date.endOf(unit).startOf("millisecond")`.
- `preciseDiff` between the start and the end of a unit ends in `.999999999S`, and `diff` with a fraction is closer to the whole unit. Truncated to whole units it is the same as before.
- An interval you make from `startOf` to `endOf` ends 999,999 ns later: its text has nine digits, and `count()` without a unit counts one more millisecond (86,400,000 for a day).
- `round`, `ceil` and `floor` to `us` or `ns` round an end of a unit up to the start of the next one, not to `.999`.
- The end of a millisecond or microsecond of the last date JavaScript has is invalid.
