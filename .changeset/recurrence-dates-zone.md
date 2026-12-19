---
"yugajs": patch
---

The recurrence plugin reads a string (or any wall-clock value) in the `dates` and `except` options in the rule's time zone, the start's, as RFC 5545 reads `RDATE` and `EXDATE`, not in the system's. A yuga instance, `Date`, number or string with an offset keeps its moment.
