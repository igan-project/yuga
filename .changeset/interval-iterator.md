---
"yugajs": minor
---

Intervals of the `interval` plugin (`yugajs/plugin/interval`) are now iterable, by day: `for (const day of interval)`, `[...interval]` and `Array.from(interval)` give `iterate(1, "day")`, from the start up to the end without it, in the interval's time zone and locale. An invalid, empty or reversed interval gives none, and so does one of more than 100,000 days (the same limit as `splitBy` and `divideEqually`), checked before any day is made. Tools that check for iterables now walk an interval's days too, such as the deep equality of Vitest's and Jest's `toEqual`.
