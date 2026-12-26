---
"yugajs": patch
---

`defineAddon` compiles with `dependencies` that install addons of their own (`defineAddon<undefined, "mine" | "calendar">(addon, [calendar])`), and with only a config type. A generic factory that requires an addon with members gated on another addon keeps its other members, and the examples of `defineAddon` compile under `strict`. `diff` and an interval's `length` count days for the date's spellings (`"date"`, `"D"`), where they gave milliseconds, as Day.js still does, and `"isoweek"` and `"IsoWeek"` are units in types. Months, quarters and years from a start in the second pass of a repeated hour are no longer one short.
