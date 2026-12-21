---
"yugajs": patch
---

fix: a Proxy that is revoked or whose traps throw (or a proxy of a `Date`) is now an invalid date, `false` or `NaN` in every call that takes a date: `yuga(p, {})`, `yuga.tz(p, "UTC")`, the comparisons (`isBefore`, `isSame`...), `diff` and `min`/`max`/`median`, instead of throwing.
