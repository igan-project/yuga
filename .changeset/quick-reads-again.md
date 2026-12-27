---
"yugajs": patch
---

Reading dates is faster than in 0.5.1: in our measurements `startOf("month")` and `startOf("day")` went from 63 to 45 ns, `duration(n, unit)` from 71 to 66 ns, and `format` and `diff` got about 3% faster.
