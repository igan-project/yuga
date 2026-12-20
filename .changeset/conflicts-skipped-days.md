---
"yugajs": patch
---

`conflicts` of the recurrence plugin no longer misses, or finds too late, a conflict of a weekly rule in a time zone that skipped a whole day (Pacific/Apia 2011-12-30, Pacific/Kiritimati 1994-12-31, Pacific/Kwajalein 1993-08-21): a day of the start's week before the start whose wall clock the skipped day moves forward to the start is an occurrence of the rule.
