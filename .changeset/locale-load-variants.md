---
"yugajs": patch
---

`yuga.locale.load("de-AT-1996")`, `"de-AT-u-ca-gregory"` and `"zh-Hant-TW-x-foo"` find the packs of the region (`de-AT`, `zh-TW`) like the tags without a variant or extension do. `interval.formatRange()` with a range pack builds its formatters once, not on every call.
