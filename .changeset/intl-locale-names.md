---
"yugajs": patch
---

Locales built from `Intl` named months in their default calendar, so `fa`, `fa-AF`, `ps` and `ckb-IR` (Persian) gave "دی" for January; month and weekday names now use the Gregorian calendar. Japanese months lost their "月" ("5" rather than "5月"), a standalone name is now the whole output of the formatter.
