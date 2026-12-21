---
"yugajs": patch
---

fix: a Proxy that is revoked or whose traps throw, passed as a unit, an amount, a duration or an option, no longer throws. `add`, `subtract` and `set` return an invalid date, `yuga.duration(p)` is an invalid duration, `yuga.isDuration(p)` and `yuga.isRecurrence(p)` are `false`, `yuga.recurrence(p, …)` is an invalid rule, and the options of `from`, `to`, `fromNow`, `toNow`, `calendar` and `preciseDiff` that can't be read are ignored.
