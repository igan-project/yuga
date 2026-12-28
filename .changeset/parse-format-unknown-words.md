---
"yugajs": minor
---

**Breaking:** `parseFormat` now returns `null` for a date in words of another language, such as `"4 März 2026"` in English, or `"3/4 of 2026"`, where it used to read the day as the month. More precisely, it gives `null` when there is no month name and a word stands between the numbers of a date (`"2026-W14-2"` too), unless the locale's own long or medium date has that word (Spanish `"de"`, Japanese `"年"`). Pass the `locale` the text is written in.
