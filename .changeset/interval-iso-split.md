---
"yugajs": patch
---

`yuga.interval` from an ISO 8601 string is faster: a string without a `]` is split at its `/` without a regex, and a duration is told by its first characters instead of a regex. The result is the same.
