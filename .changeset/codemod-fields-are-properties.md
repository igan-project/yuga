---
"@yugajs/codemod": minor
---

The codemod writes yugajs's field properties and `set()`: `d.year()` becomes `d.year`, `d.month()` becomes `d.month - 1`, `d.date()` becomes `d.day`, `d.month(0)` becomes `d.set("month", 1)`, and objects and arrays passed as dates count months from 1. Where it can't keep Day.js's result it leaves a TODO; the README lists the cases, and the values it doesn't look at.
