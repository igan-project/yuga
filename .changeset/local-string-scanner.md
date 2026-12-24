---
"yugajs": patch
---

Faster, with no change in behavior:

- Local date and date-time strings (`YYYY-MM-DD`, `YYYY-MM-DD HH:mm`, `YYYY-MM-DDTHH:mm:ss.SSS`) are read by position instead of by a regex.
- `format`, `toUTCString` and `add` and `subtract` of an invalid instance (which now return the same instance, as `set` does).
- The unit getters (`hour()`, `month()`, `year()`) stay fast after their setter has run.
- Parsing a recurrence rule, its `next`, and reading an invalid one.
- `yuga.interval` from an ISO 8601 string.
