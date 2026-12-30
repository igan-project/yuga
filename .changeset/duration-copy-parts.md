---
"yugajs": patch
---

A copy of a duration keeps every part: `locale()`, `clone()` and `yuga.duration(duration)` no longer rebalance it, so `PT24H` stays 24 hours and `PT90M` stays 90 minutes in another language.
