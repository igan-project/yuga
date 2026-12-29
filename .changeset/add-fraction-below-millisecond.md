---
"yugajs": patch
---

`add` and `subtract` keep a fraction of `ms`, `s`, `m` and `h` below a millisecond, to the nearest nanosecond: `add(0.5, "ms")` moves 500 microseconds.
