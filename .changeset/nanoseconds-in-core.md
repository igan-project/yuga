---
"yugajs": minor
---

**Breaking:** dates keep microseconds and nanoseconds, which were dropped before.

- ISO 8601 strings are read to 9 fraction digits, and `Temporal.ZonedDateTime` and `Temporal.Instant` exactly.
- `microsecond` and `nanosecond` read them. `add` and `subtract` take the units `microsecond` (`us`) and `nanosecond` (`ns`), and so do `get`, `startOf`, `endOf` and the comparisons.
- A fraction of `ms`, `s`, `m` or `h` is kept to the nanosecond: `add(0.5, "ms")` moves 500 microseconds. Before 1970, `valueOf()` rounds such a date down: `yuga(-499).add(0.5, "ms").valueOf()` is -499, it was -498.
- `isBefore`, `isAfter`, `isSame`, `isBetween`, `yuga.min`, `yuga.max` and `yuga.median` tell dates apart that are less than a millisecond apart. `valueOf()`, `toDate()` and `unix` stay in milliseconds, so `<` can't.
- `toISOString()`, `toJSON()` and `toTemporal()` have the extra digits of a date that has them. A date without them prints as before.
