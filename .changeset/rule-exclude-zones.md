---
"yugajs": patch
---

A date in a recurrence rule's `exclude` stays on its occurrence when the rule moves to another time zone with `tz`, `utc` or `local`. A cancelled occurrence could come back after a clock change that one zone has and the other doesn't.
