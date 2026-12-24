---
"yugajs": patch
---

The recurrence addon reads a string (or any wall-clock value) in the `dates`, `exclude` and `until` options in the rule's time zone, the start's, as RFC 5545 reads `RDATE`, `EXDATE` and `UNTIL`, not in the system's. A yuga instance, `Date`, number or string with an offset keeps its moment.
