---
"yugajs": patch
---

The recurrence addon reads a string (or any wall-clock value) in the `dates`, `exclude` and `until` options in the rule's time zone, the start's, as RFC 5545 reads `RDATE`, `EXDATE` and `UNTIL`, not in the system's. A yuga instance, `Date`, number or string with an offset keeps its moment.

**Breaking:** the queries do the same: `next`, `previous`, `between`, `iterate(from)` and the interval addon's `intervals` read such a date in the rule's time zone, as `contains` does (in 0.4.0, in the system's). For a 09:00 rule in Tokyo, on a computer in Paris, `next("2024-01-03T08:00")` was 4 January and is now 3 January, and the occurrences are in the rule's time zone as before. Give the date an offset, or pass an instance, to keep a moment.

`next()` and `previous()` are no longer stopped by `maximumOccurrences`, which caps the lists and counts (`all()`, `between()`, `count()`): in 0.4.0, past that many occurrences of a rule, `next()` was `null` and `previous()` gave the last one under it.
