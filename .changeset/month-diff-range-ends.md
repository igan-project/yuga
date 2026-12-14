---
"yugajs": patch
---

`diff(…, "month")`, `"quarter"` and `"year"` no longer return `NaN` between a date at an end of the range of dates and another valid date, in every calendar. The month anchor next to the end could fall past the range: in the Chinese and Dangi calendars, `yuga(-8.64e15).chronology("chinese").diff(yuga(), "month")` was `NaN` whenever today was the 17th day of a lunar month or later (the range starts on the 17th of a month), and from the end of the range on the 29th or 30th. Now the whole months are exact (Temporal's) and the fraction of the month past the range is measured over the month next to it. Dates inside the range give the same numbers as before.
