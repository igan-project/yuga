---
"yugajs": patch
---

Local date and date-time strings (`YYYY-MM-DD`, `YYYY-MM-DD HH:mm`, `YYYY-MM-DDTHH:mm:ss.SSS`) are read by position instead of by a regex, about twice as fast. Anything the scan can't read exactly (another shape, a field out of range, a fraction of other than 3 digits) is read as before, so the result is the same. The core size budget is 9,250 B.
