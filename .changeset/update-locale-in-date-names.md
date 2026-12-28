---
"yugajs": patch
---

`updateLocale` now keeps `$months` and `$monthsShort` given together with `months` and `monthsShort`, whatever the order of the keys. Before, one written first was dropped.
