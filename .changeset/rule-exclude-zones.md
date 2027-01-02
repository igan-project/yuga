---
"yugajs": patch
---

A date in a recurrence rule's `exclude` stays excluded when the rule moves to another time zone with `tz`, `utc` or `local`, also when it is in `dates` too. Before, it could come back after a clock change that one zone has and the other doesn't.
