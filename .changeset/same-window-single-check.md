---
"yugajs": patch
---

Faster `set` and `add` of short units in the system time zone (`millisecond(5)`, `hour(5)`, `add(1, "day")`, `startOf("day")`…): the offset is checked against `Date` once instead of twice for the same epoch.
