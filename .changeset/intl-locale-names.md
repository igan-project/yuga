---
"yugajs": patch
---

Locales built from `Intl` named months in their default calendar, so `fa`, `fa-AF`, `ps` and `ckb-IR` (Persian) gave "دی" for January, and their localized templates (`LL`) and parsed date order used it too; names, templates and order now use the Gregorian calendar. Japanese months lost their "月" ("5" rather than "5月"), also with `chronology`: a standalone month keeps what follows its name (Dzongkha's prefix isn't repeated). `customParseFormat` reads month names that start with a digit (`yuga("5月", "MMMM", "ja")`). Limit: month names of another calendar (`fa` in the Persian chronology, "اسفند") aren't parsed, use numbers.
