---
"yugajs": patch
---

`parseFormat` reads a weekday written right after 日 or 일 (`"2024年1月4日星期四"` with `{ locale: "zh" }` is `YYYY[年]M[月]D[日]dddd`).
