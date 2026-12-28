---
"yugajs": minor
---

**Breaking:** `add` and `subtract` give an invalid date for a fraction of a day, week, month, quarter or year, as `Temporal` throws for it. Before, the amount was rounded or cut. The same holds for a duration with such a part (`{ days: 1.5 }`) added to a date. Hours and smaller units can still be split.
