---
"yugajs": patch
---

The caches of compiled templates are bounded: `format` keeps 1000 templates, `custom-parse-format` 1000 formats and `localized-format` 256 expanded formats per locale, a full cache is dropped and refilled. Formatting 300,000 distinct templates (`"[order 123] HH:mm"`) grew the heap by 62 MB. Parsing with a format named as a property of `Object.prototype` (`"toLocaleString"`) no longer throws with `localized-format`.
