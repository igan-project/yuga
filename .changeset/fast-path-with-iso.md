---
"yugajs": patch
---

`yuga(number)`, `yuga(Date)`, `yuga()`, `yuga.unix` and comparisons with them keep their fast path once `yugajs/extension/iso` is installed. `yuga.$.zoneOf` is only asked for string parsables (the only ones `iso` reads), so setting it no longer sends every other parsable the slow way.
