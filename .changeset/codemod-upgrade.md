---
"@yugajs/codemod": minor
---

`--upgrade` moves a project from yugajs 0.5 to 0.6: it rewrites field calls to properties, months and weekdays in the new numbering, `defineAddon` to its object form and the renamed paths and types, and lists the calls that may now give another result without an error. A month or day that may be past its range gets a TODO, since 0.6 no longer rolls it over.
