---
"@yugajs/codemod": minor
---

The codemod writes yugajs's field properties and `set()`: `d.year()` becomes `d.year`, `d.month()` becomes `d.month - 1`, `d.date()` becomes `d.day`, `d.month(0)` becomes `d.set("month", 1)`, and object and array input count months from 1. Where the result could differ from Day.js it leaves a TODO.
