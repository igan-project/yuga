---
"yugajs": patch
---

`businessAdd` and `businessSubtract` by months, quarters, years or dates step on the calendar date. A time that the clocks skipped at midnight no longer moves the count to the next day, which skipped a month when that day wasn't a working day.
