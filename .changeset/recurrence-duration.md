---
"yugajs": minor
---

A recurrence rule has a `duration` option for how long each occurrence lasts (milliseconds, an ISO 8601 string such as `"PT1H"`, or a duration), read as `rule.duration`. `toString()` writes it as a `DURATION` line and `yuga.recurrence()` reads it back.
