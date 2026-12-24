---
"yugajs": minor
---

**Breaking:** `rule.includes(date)` is now `rule.contains(date, unit?)`, the same as `interval.contains`. `includes` is removed. With a unit it tells whether an occurrence is in the same unit as the date, read in the rule's time zone: `rule.contains(date, "day")` is whether the rule occurs on that day, and `"week"` starts on the locale's first day of the week. Without a unit it is the exact match `includes` was. A date or unit it can't read is `false`. With a `duration`, an occurrence is a window, `[start, start + duration)`: a date inside it is contained, and with a unit so is any window that overlaps the unit, even one that started before it (a 23:00 occurrence of two hours is on the next day too). It answers by the rule itself (`count`, `until`, `dates` and `exclude`), not by the occurrences `all()` lists: a daily rule with `count: 150000` contains its 120,000th day, whatever `maximumOccurrences` is.
