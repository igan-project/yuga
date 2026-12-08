---
"yugajs": patch
---

The `duration` plugin's types no longer take the quarter and the date as units: `yuga.duration({ quarters: 1 })`, `yuga.duration(1, "quarter")` and `{ D: 1 }` are `NaN` at runtime (the same as Day.js) and are now type errors. The new `yuga.DurationUnit` is every spelling of the units a duration has, and `yuga.DurationObject` takes its capitalised spellings too (`{ Hours: 1 }`).
