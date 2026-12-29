---
"yugajs": patch
---

`add` and `subtract` keep a fraction of `ms`, `s`, `m` and `h` below a millisecond, to the nearest nanosecond: `add(0.5, "ms")` moves 500 microseconds.

Before 1970 `valueOf()` of such a date is now floored: -498.5 milliseconds gives -499, was -498.
