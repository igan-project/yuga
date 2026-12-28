---
"yugajs": minor
---

**Breaking:** `toTemporal()` gives equal values, but not always the same object, also for a date made from a `Temporal.ZonedDateTime`: compare two results with `equals`, not `===`. For addon authors, `create` of a factory's class takes four arguments, it no longer takes a `Temporal.ZonedDateTime` as a fifth.

Creating a date is faster.
