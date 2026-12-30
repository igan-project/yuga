---
"yugajs": minor
---

**Breaking:** `yuga.interval(…)` and `yuga.recurrence(…)` are typed `Interval | Interval.Invalid` and `Recurrence | Recurrence.Invalid`: check with `isValid()` or `or()` before using one. `Interval` and `Recurrence` are now valid values, `Interval.Valid` and `Recurrence.Valid` are gone, and invalid ones say why in `reason`. Methods that can give an invalid result (`withStart`, `withEnd`, `rule.with`, `rule.cancel`, `rule.move`, a time zone from a `string` variable, `keepLocalTime` on an interval) are typed the same way. Run-time results are unchanged.
