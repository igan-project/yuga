---
"yugajs": patch
---

`get("week")` and `set("week", n)` (and `"isoWeek"`, `"weeks"`, `"w"`) only type-check in a factory that has the `weeks` addon, as the week methods do. Without it they were accepted but gave `NaN` or an invalid date. The same goes for the week as a key of `set({ week: 3 })`, and a parsed object (`yuga({ week: 3, year: 2024 })`) no longer accepts it in any factory, since it is ignored. `add` and `subtract` still take weeks everywhere.
