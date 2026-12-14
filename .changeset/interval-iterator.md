---
"yugajs": minor
---

Intervals of the `interval` plugin (`yugajs/plugin/interval`) are iterable by day: `for (const day of interval)`, `[...interval]` and `Array.from(interval)` give `iterate(1, "day")`, from the start up to the end without it, in the interval's time zone and locale. An invalid, empty or reversed interval gives none.
