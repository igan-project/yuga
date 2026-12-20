---
"yugajs": patch
---

The `at` of `conflicts` calculated for rules that reach far into the future (the year 5300 or 9990, for example) is no longer off by an hour where the time zone's offset differs between the start and the end of the range searched.
