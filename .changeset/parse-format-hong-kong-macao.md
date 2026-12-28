---
"yugajs": patch
---

`parseFormat` now puts the month before the day in written dates from Hong Kong and Macau: with `zh-HK` or `zh-MO`, `2024年1月4日` is `YYYY[年]M[月]D[日]` instead of April 1.
