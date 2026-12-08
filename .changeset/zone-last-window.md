---
"yugajs": patch
---

Faster unit fields when an application reads several time zones in turn: each time zone keeps the offset window of its last lookup, so going back to a time zone no longer searches its cache again (`date.tz(zone).hour()` alternating two time zones is about 17% faster).
