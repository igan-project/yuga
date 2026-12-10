---
"yugajs": patch
---

`set` on a date in another calendar (`yugajs/extension/calendar-systems`) keeps the offset of the instance in a repeated hour of a DST fall back, as it does in the ISO calendar: `set("year", …)`, `set("month", …)` and `set("hour", 1.5)` on the second 01:30 gave the first one, because the offset was read from the calendar's date rather than the ISO one.
