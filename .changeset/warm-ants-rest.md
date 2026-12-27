---
"yugajs": patch
---

Four fixes. `yuga.every` in an unknown zone has an invalid `current`, not the local time. An all-day recurrence rule ignores `byHour`, `byMinute` and `bySecond`, and is invalid with an hourly or faster frequency (RFC 5545). An empty interval overlaps nothing, unlike Luxon's. A function of `yuga.augment` that throws isn't kept, so the factory keeps working and the key can be used again.
