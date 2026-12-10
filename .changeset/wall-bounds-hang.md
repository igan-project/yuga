---
"yugajs": patch
---

`startOf`, `endOf` and the comparisons by an hour, a minute or a second no longer hang when a transition skips the start of the next unit: `yuga.tz(Date.parse("1944-04-01T07:00:00.123Z"), "America/Creston").endOf("hour")` (Creston jumped from 00:01 to 01:01) never returned, and is now `01:59:59.999-06:00`.
