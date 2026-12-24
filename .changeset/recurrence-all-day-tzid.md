---
"yugajs": patch
---

`toString()` of an all-day rule writes its time zone, UTC too, as an `X-YUGA-TZID:…` line, with `DTSTART;VALUE=DATE:…` and no `TZID`, since RFC 5545 has no `TZID` on a date. The days now read back the same in any system time zone (an all-day rule in UTC was read in the system's). `yuga.recurrence` reads `X-YUGA-TZID`, and still reads the earlier `DTSTART;VALUE=DATE;TZID=…` form, but not in strict mode.
