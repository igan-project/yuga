---
"yugajs": patch
---

The year `-000000` is an invalid date, as in `Date.parse` and Temporal. Before, it was read as the year 0.
