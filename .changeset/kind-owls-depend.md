---
"yugajs": patch
---

`defineAddon` compiles with `dependencies` that install addons of their own (`defineAddon<undefined, "mine" | "calendar">(addon, [calendar])`), and with only a config type. A generic factory that requires an addon with members gated on another addon keeps its other members, and the examples of `defineAddon` compile under `strict`. `diff` and an interval's `length` refuse a unit written as the date (`"date"`, `"D"`), which gave milliseconds, and `"isoweek"` and `"IsoWeek"` are units in types.
