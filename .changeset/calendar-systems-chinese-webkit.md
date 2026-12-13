---
"yugajs": patch
---

perf(calendar-systems): Chinese and Dangi dates are fast in WebKit. Its Temporal reads a Chinese date's `month` in up to 340 µs and its `year` in up to 160 µs, so each instance took 45 µs around 2024 and 700 µs far from it to create or format, and `startOf`/`endOf` of a month 7 ms. A year's months are now read once from `day`, `dayOfYear` and `daysInYear` and kept: creating, formatting, `set` and `startOf`/`endOf` of a month, quarter or year are a lookup (a 42-day month grid in 2100 takes 0.2 ms rather than 5.2). The dates are Temporal's in every engine; where WebKit's months aren't 29 or 30 days (far from now, and a day 0 such as 2057-09-28), the year is still read from Temporal.
