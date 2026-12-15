---
"yugajs": patch
---

In the chronology extension, setting a date in the earliest month of the range (`set("date", …)` near -8.64e15) is now valid wherever the result is within the range, in every calendar, Chinese and Dangi included. It was invalid there before, while a large value that moved the date far from the end was valid.
