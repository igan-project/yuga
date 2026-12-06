---
"yugajs": patch
---

Faster unit fields in UTC and named time zones: the first read of an instance's year, month, day or time computes them with integer arithmetic instead of a `Date` and its eight getters, about twice as fast. Core is smaller (7.12 kB to 6.96 kB brotli), and the built-in `en` locale's month and weekday names are built from `Intl` on first use, the same as every other locale's.
