---
"yugajs": patch
---

Faster `week()` and the `W`/`WW` format tokens' ISO week: the date's fields are read once instead of through four getters. `week()`, `quarter()` and `daysInMonth()` use integer arithmetic only, and `utcOffset()` without arguments is small enough to inline, which matters most on x86 CPUs.
