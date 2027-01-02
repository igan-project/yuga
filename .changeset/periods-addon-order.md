---
"yugajs": minor
---

**Breaking:** with `periods`, the order of the addons no longer matters. `w`, `ww`, `wo` and `gggg` are the week of the date's own periods, and `chronology()` or `locale()` with another calendar on such a date is invalid (`"unknown-calendar"`), whichever addon was installed first. Parsing still reads `w` and `ww` as the locale's week, so a custom week printed with them may not read back.
