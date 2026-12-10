---
"yugajs": patch
---

The core is about 60 bytes smaller (brotli), and `isSame(date, "year" | "quarter")` is about 4 times faster: it compares the year (and quarter) of the date in the instance's time zone rather than building the bounds of the unit. In the system's time zone, a wall clock away from any transition resolves through the cached offsets rather than `Date`'s local constructor, which speeds up `startOf("year")`, `add(1, "month")` and `set` there. `daysInMonth` and the time of the day are computed in one place.
