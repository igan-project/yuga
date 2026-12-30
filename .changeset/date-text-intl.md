---
"yugajs": patch
---

With the `locales` addon, a date's `toLocaleString()` writes what `Intl.DateTimeFormat` writes, in Node.js too, where `Temporal`'s own text has other patterns in some languages (`ja`'s long date is `2024年5月15日`, not `2024/5/15`). It is also much faster.
