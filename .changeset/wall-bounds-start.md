---
"yugajs": patch
---

`startOf` of an hour, a minute or a second whose start a transition skips is the transition, the unit's first instant, the same as a day whose midnight is skipped. It was the skipped start moved forward by the whole gap, sometimes after the instance: Africa/Abidjan went from 00:00:00 to 00:16:08 on 1912-01-01, and `startOf("minute")` of 00:16:30 was 00:32:08, now 00:16:08.
