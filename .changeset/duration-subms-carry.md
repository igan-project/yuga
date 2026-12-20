---
"yugajs": patch
---

`duration.toTemporal()` (and so `toLocaleString`) splits the milliseconds' fraction into microseconds and nanoseconds in whole nanoseconds, so a number like `8572678.37` is `678 ms, 370 µs` and not `369 µs, 1000 ns`.
