---
"yugajs": patch
---

`toString()` of an all-day rule in UTC writes `DTSTART;VALUE=DATE;TZID=UTC:…`, so reading it back gives the same days in any system time zone (a date has no `Z`, it was read in the system's zone). `includeStart` is still not written (part of #400).
