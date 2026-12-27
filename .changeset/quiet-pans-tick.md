---
"yugajs": patch
---

Four fixes. `yuga.every` no longer spins when a time zone falls back by part of the unit (Lord Howe's 30 minutes) or back over midnight. A fraction of a second without an offset is now a fraction (`"10:00:00.5"` is 500 ms, not Day.js's 5 ms). A duration with a fraction of a second is the exact number of milliseconds (`PT1.005S` is 1005). The text of a recurrence rule in a fixed offset (`TZID=+03:00`) reads back.

Differences from Day.js: without an offset, `".5"` is 500 ms and `".12"` is 120 ms (Day.js reads 5 and 12 ms), formats with `S`, `SS` and `SSS` are unchanged; a duration of `1.005` seconds is 1005 ms (Day.js has `1004.9999999999999`).
