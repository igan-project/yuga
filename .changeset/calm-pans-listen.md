---
"yugajs": patch
---

`conflicts` of a window of months against an hourly, minutely or secondly rule, in a time zone with clock changes, no longer throws `RangeError` and finds the conflict: it reads the rules only up to the first pair.
