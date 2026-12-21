---
"yugajs": patch
---

`get("week")` and `set("week", n)` (and `"isoWeek"`, `"weeks"`, `"w"`) only type-check in a factory that has the `weeks` addon, as the week methods do. Without it they were accepted but gave `NaN` or an invalid date.
