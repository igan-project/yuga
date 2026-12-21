---
"yugajs": minor
---

**Breaking:** an all-day recurrence rule without a `duration` lasts one calendar day (RFC 5545), in the rule's time zone. `rule.contains(date)` is true for any moment of an occurrence's day, and `rule.intervals(range)` of the interval addon returns day-long intervals for it, where it returned empty ones. An explicit `duration` on an all-day rule still wins, and `conflicts` reads the rules as before.
