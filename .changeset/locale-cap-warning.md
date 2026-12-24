---
"yugajs": patch
---

In development, `yuga.locale(tag)` and `.locale(tag)` now log a `console.warn` the first time a tag is refused because 512 locales were already built out of `Intl`. Register the locales you need with `yuga.define({ locales: { name: object } })`. Production builds don't include the warning.
