---
"yugajs": patch
---

Without `Temporal` (no polyfill loaded), a rule, `duration.toTemporal()` or `$.offsetWindow` that needs it still gives an invalid rule, `null` or `NaN`, and now says why with a warning in development. A rule in UTC answers `contains`, `next`, `between` and the other queries given text dates, which threw a `ReferenceError` before.
