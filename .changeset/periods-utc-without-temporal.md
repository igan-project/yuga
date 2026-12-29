---
"yugajs": patch
---

Dates of `yugajs/addons/periods` in UTC work without `Temporal`: `startOf` and `endOf` gave invalid dates.
With `yugajs/addons/chronology` too, `format` with a template threw a `ReferenceError` without `Temporal`.
