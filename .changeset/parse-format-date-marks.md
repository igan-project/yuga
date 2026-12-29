---
"yugajs": patch
---

`parseFormat` reads a number with 年, 月 or 日 (or 号, 년, 월, 일) after it as that part of the date, whatever the locale's order. Before, `"2024年1月4日"` in `zh-HK` and `zh-MO` had the day before the month. In locales that don't write these characters, a text such as `"1月4日"` is now `null` instead of being read as hours and minutes.
