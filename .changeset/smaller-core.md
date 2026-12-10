---
"yugajs": patch
---

The core is about 160 bytes smaller (brotli): `startOf`, `endOf` and the unit comparisons share one path for years and quarters in the system's time zone (`isSame(date, "year")` there takes about 250 ns rather than 200 ns), and `daysInMonth` and the time of the day are computed in one place.
