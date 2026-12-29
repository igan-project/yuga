---
"yugajs": patch
---

`Temporal`, native or a polyfill, is required. Without it, recurrence rules in a named time zone, `$.offsetWindow` in one, `duration.toTemporal()` and `yuga.with(inputs)` throw a `ReferenceError`, as core does, instead of giving an empty or wrong result.
