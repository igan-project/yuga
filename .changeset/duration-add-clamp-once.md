---
"yugajs": patch
---

`instance.add(duration)` and `instance.subtract(duration)` clamp the end of a month once, after the years and the months, as Temporal does. February 29, 1976 minus 5 years and 1 month is now January 29, 1971, not January 28, and February 29, 2020 plus 1 year and 1 month is March 29, 2021. Day.js clamps after each of the two, so it differs for a day past the 28th.
