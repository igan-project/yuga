---
"yugajs": patch
---

perf(recurrence): a rule no day matches (`FREQ=SECONDLY;BYMONTH=2;BYMONTHDAY=30`, `BYMONTH=4;BYMONTHDAY=31`, `BYYEARDAY=1;BYMONTHDAY=2`) ends every query at once, rather than searching to its safety caps (a million days for each query of a secondly rule). It is read once, when the rule is made: none of the days from its start to `until`, or of a 400-year cycle of the calendar (after which the calendar and the weekdays repeat), matches its date parts. Its `count()` is 0 (with the start of `includeStart` and `dates`), not `Infinity`. The date parts of the last 100 such rules (and the days read, for one that ends with `until`) are kept, so a copy (`with`, `tz`, `locale`) isn't read again (about 0.003 ms rather than 4 ms). The occurrences are the same, none (and the start of `includeStart` and `dates`, as before).
