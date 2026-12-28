---
"yugajs": minor
---

**Breaking:** `add` and `subtract` move by a fraction of a day, week, month, quarter or year the same as `interval({ start, duration })`: the whole units on the calendar first, then the rest as time, with a day of 24 hours, a week of 7 days, a month of 30 days and a year of 365 days. Before, the amount was rounded or cut: `yuga("2024-01-01").add(1.5, "month")` was February 1 and is now February 16. The same holds for a duration or a plain object with such a part (`{ days: 1.5 }`) added to a date. `Temporal` throws for these.
