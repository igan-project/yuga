---
"yugajs": minor
---

`yuga.recurrence(text, start?, strict?)` and `yuga.recurrence(options, start?, strict?)` read strictly with `true`, as `yuga(text, format, strict)` does: a rule that deviates from RFC 5545 is invalid (`isValid()` is `false`) instead of being read leniently. It rejects a date `UNTIL` with a `DTSTART` that has a time, an `UNTIL` that isn't in UTC when the `DTSTART` has a `TZID`, `BYWEEKNO`, `BYYEARDAY`, `BYMONTHDAY`, an nth weekday or `BYSETPOS` where RFC 5545 doesn't allow it, a rule part twice, whitespace, no `DTSTART`, a `TZID` on a UTC time or a date, a `VALUE` that isn't the form of its value (a date needs `VALUE=DATE`), a date that doesn't exist, and a `DURATION` that isn't an RFC 5545 one. It checks the `X-YUGA-` lines too (once each, no whitespace, `X-YUGA-TZID` only on an all-day rule) and reads a second 60 as the next minute. A strict rule stays strict through `with`, `tz` and `locale`. Without it nothing changes.
