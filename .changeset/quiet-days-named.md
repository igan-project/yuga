---
"yugajs": patch
---

Business days now work across a calendar day that a time zone skipped (Apia had no 2011-12-30): `businessAdd`, `businessSubtract`, `nextBusinessDay` and `previousBusinessDay` move and end on a working day, by weeks too, and `monthBusinessDays` lists no day twice. The skipped weekday is still counted, as before.

English rule descriptions now put "the" before a numbered weekday: "every month on the last Friday", not "every month on last Friday".
