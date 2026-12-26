---
"yugajs": patch
---

Durations take every unit `yuga.Unit` spells: `"date"` and `"D"` are a day and `"quarter"` is three months (`get("quarter")` is `NaN`, a duration has no such part), where they were invalid or `0`. `"MS"`, `"S"`, `"H"`, `"W"`, `"Y"` and every casing of `"isoWeek"` are typed, in units and in a rule's `frequency`.
