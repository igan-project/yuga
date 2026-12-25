---
"yugajs": patch
---

The ISO 8601 text of a duration with parts of different signs keeps each part's sign (`{ months: 1, days: -1 }` is `P1M-1D`, not `-P1M1D`), so it reads back as the same duration.
