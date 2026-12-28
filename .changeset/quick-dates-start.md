---
"yugajs": patch
---

**Breaking:** `toTemporal()` can return a new, equal `Temporal.ZonedDateTime` each time instead of the same object, also for a date made from a `ZonedDateTime`, and `create` of a factory's class no longer takes one as a fifth argument. Creating a date is faster, and each date takes a little less memory.
