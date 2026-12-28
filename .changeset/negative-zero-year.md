---
"yugajs": patch
---

The year `-000000` is an invalid date, as in `Date.parse` and Temporal, also with a format string (`YYYY`, `Y`). Before, it was read as the year 0.
