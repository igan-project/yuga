---
"yugajs": patch
---

perf(recurrence): a rule with `bySetPos` reads each period from either end only as far as its positions, and converts only the dates it picks (and the ones within 3 days of a transition of the time zone), rather than building an instance for every date of the period: `FREQ=YEARLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=10000` takes about 24 ms rather than 375 ms in V8, and `FREQ=MONTHLY` with `COUNT=100000` about 92 ms rather than 390 ms. The occurrences are the same. A rule with `byMonth` checks the month first, so a rule that never matches reaches the safety caps 15 to 25% sooner in V8. `yuga.$.offsetWindow(epoch, zone)` gives plugins core's cached offset of an epoch and the transitions around it.
