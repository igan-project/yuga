---
"yugajs": patch
---

`toString()` of an all-day rule writes its time zone as an `X-YUGA-TZID:…` line and `DTSTART;VALUE=DATE:…` with no `TZID`, since RFC 5545 has no `TZID` on a date (so the days read back the same in any system time zone, as before). `yuga.recurrence` reads `X-YUGA-TZID`, and still reads the earlier `DTSTART;VALUE=DATE;TZID=…` form, but not in strict mode.
