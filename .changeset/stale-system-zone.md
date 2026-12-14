---
"yugajs": patch
---

Fix a stale system time zone after a runtime change of `TZ`: wall clocks that the new zone repeats are read at the earlier epoch, and `interval.formatRange()` formats in the new zone.
