---
"yugajs": patch
---

Without `Temporal` (no polyfill loaded), what needs it throws a `ReferenceError`, as core does, instead of giving an empty or wrong result: recurrence rules, `$.offsetWindow` and the periods that use it, `duration.toTemporal()`. `Temporal`, native or a polyfill, is required.
