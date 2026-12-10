---
"yugajs": patch
---

Parsing is the same in every engine and in range. An expanded year with an offset that moves it out of the range of `Date` (`+275760-09-13T00:00:00-01:00`) is invalid instead of a valid instance with an out-of-range time. A fraction of more than 3 digits in a string in UTC or with an offset is truncated to the milliseconds (WebKit rounded it), and a nonexistent day in such a string (`2024-02-30T00:00:00Z`) overflows to the next month like the local form and like V8 and Firefox, instead of being invalid in WebKit.
