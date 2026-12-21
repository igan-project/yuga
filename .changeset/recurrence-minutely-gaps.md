---
"yugajs": patch
---

`rule.contains()`, `rule.between()` and `rule.previous()` of an hourly, minutely or secondly recurrence rule now agree with `all()` around a clock change: they include the occurrences a forward change moves (of any length, such as Samoa's skipped day), and `previous()` no longer returns a time that the list leaves out, in the hour after a forward change or the repeated hour of a backward one.
