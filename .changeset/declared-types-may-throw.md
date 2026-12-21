---
"yugajs": minor
---

**Breaking:** yuga no longer checks for values outside its declared types, which makes core and every addon smaller (about 1 KB across all addons). Values of the declared types never throw: an invalid date, duration or rule, `NaN`, an unknown unit spelling the types allow, or a zone, locale or calendar that Temporal or Intl can't use still give an invalid result, `null` or the documented fallback. Values outside the declared types (a number where a unit name is declared, a class instance where a plain object is declared) may throw. A throw from your own code (a revoked proxy, a getter or trap that throws, a callback, an augmenter, an addon's install function) reaches you unchanged instead of becoming an invalid result.

`updateLocale` with a required field (`name`, `months`, `weekdays`, `ordinal`) set to `undefined` keeps that field. A locale's empty or missing day and month names, or an empty `every` in its recurrence words, fall back to English's one word at a time in `humanize`.
