---
"yugajs": patch
---

`parseFormat` reads a number with 年, 月 or 日 (or 号, 년, 월, 일) after it as that part of the date, in every locale. Before, `"2024年1月4日"` in `zh-HK` and `zh-MO` had the day before the month.
