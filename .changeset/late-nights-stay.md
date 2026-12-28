---
"yugajs": patch
---

Business days: where the clocks skip the hour before midnight, `businessAdd`, `businessSubtract`, `nextBusinessDay` and `previousBusinessDay` (by days and by weeks) now stay on the working day, an hour earlier, instead of keeping the day or ending on the day after.
