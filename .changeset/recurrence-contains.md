---
"yugajs": minor
---

**Breaking:** `rule.includes(date)` is now `rule.contains(date, unit?)`, the same as `interval.contains`. `includes` is removed. With a unit it tells whether an occurrence is in the same unit as the date, read in the rule's time zone: `rule.contains(date, "day")` is whether the rule occurs on that day, and `"week"` starts on the locale's first day of the week. Without a unit it is the exact match `includes` was. A date or unit it can't read is `false`.
