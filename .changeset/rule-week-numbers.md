---
"yugajs": patch
---

A yearly rule with `BYWEEKNO` finds its dates of a week that runs across New Year with `contains`, `next`, `previous` and `between` too: `all()` listed them, the others could miss them. The same goes for a yearly or monthly date that a clock change moves past the end of its year or month (Singapore skipped the last half hour of 1981).
