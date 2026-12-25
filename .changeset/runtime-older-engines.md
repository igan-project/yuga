---
"yugajs": patch
---

Engines with `temporal-polyfill`: locales built from a language tag no longer throw on week methods where `Intl.Locale#getWeekInfo` is missing (Node.js 20 and 22 read the `weekInfo` getter, an engine with neither starts weeks on Monday with a Saturday and Sunday weekend and warns in development), and the chronology addon warns in development when `Temporal` lacks a calendar, which needs `temporal-polyfill/full/global`.
