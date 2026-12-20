---
"yugajs": patch
---

An invalid duration formatted with `trim: "final"` and a `minValue` is an empty string in every rounding mode, it was `"0"` in some.
