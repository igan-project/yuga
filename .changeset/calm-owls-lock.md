---
"yugajs": patch
---

`durationFormat` installs under SES `lockdown()`, and `String(duration)` prints the ISO 8601 text of `toISOString()` instead of `[object Object]`.
