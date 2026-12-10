---
"yugajs": patch
---

Faster `preciseDiff` (about 3 times faster by default), `diff(…, "day", true)`, and Hebrew `daysInMonth`, `isLeapYear`, `startOf("month")` and `add(…, "month")`, with the same results. Mixed-case and alias ids (`withCalendar("PERSIAN")`, `"islamicc"`) are normalized once rather than on every call. `yuga.$` has `isoWallOf` (the wall clock of an instance with its ISO date, in any calendar) and `daysInMonth` (the days in an ISO month) for extensions. The core is 14 bytes smaller (brotli), `calendar-systems` 29 and `precise-diff` 20.
