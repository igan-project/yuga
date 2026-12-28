---
"yugajs": patch
---

Business days: where the clocks skip the hour before midnight, `businessAdd`, `businessSubtract`, `nextBusinessDay` and `previousBusinessDay` (by days and by weeks) now stay on the working day, an hour earlier, instead of keeping the day or ending on the day after.

A holiday function is asked about the day being tested there too, not the day after. Moves by several weeks now keep the start's time of day after a week on which the clocks skipped it (`2024-03-03T02:30` in New York plus 2 weeks is 02:30, no longer 03:30), and a week move with a holiday function that was invalid across such a change now gives a date.

A holiday function is no longer asked about a day that the zone skipped (it was given the day after).
