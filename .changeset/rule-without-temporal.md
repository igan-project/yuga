---
"yugajs": patch
---

Without `Temporal` (no polyfill loaded), what needs it throws a `ReferenceError`, as core does, instead of giving an empty or wrong result: a rule from text or options in a named zone, the system's or another calendar, `duration.toTemporal()` and `$.offsetWindow` with a named zone. A rule in UTC works, also in `contains`, `next`, `between` and the other queries given text dates.
