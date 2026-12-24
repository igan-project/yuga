---
"yugajs": patch
---

Reading an invalid recurrence rule is faster: missing options (`yuga.recurrence(undefined)`) and a `dates` or `exclude` that isn't a list are now rejected directly, instead of through a caught `TypeError`. Both took about 7.5 times as long as reading a valid rule with its occurrences; every invalid rule now takes less than one.
