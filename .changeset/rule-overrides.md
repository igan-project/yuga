---
"yugajs": minor
---

Recurrence rules have an `overrides` option: occurrences that happen at another time or with another length. `rule.move(from, to)` adds one, `rule.move(from, to, { duration })` changes the length too, and `rule.duration(date)` is the length of that occurrence. `contains`, `intervals` and `conflicts` use an occurrence's own length. `toString` writes them as `EXDATE` and `RDATE` (with `VALUE=PERIOD` for a length of its own), `yuga.recurrence(text)` reads periods, and a changed event with another length is now read instead of making the rule invalid.
