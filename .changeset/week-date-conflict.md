---
"yugajs": patch
---

Parsing a date together with a week (`ww`, `w`) that doesn't contain it now gives an invalid date instead of letting the week win. A month with a week and no day reads the first day of the month in that week. `yuga.$.parseTokens` handlers get a fifth argument, `read`: the values the format itself read.
