---
"yugajs": minor
---

**Breaking:** `parseFormat` now returns `null` when there is no month name and a word it does not know stands between the numbers of a date, where it used to guess a format that could read the day as the month: `"4 März 2026"` in English, `"3/4 of 2026"`, `"2026-W14-2"`. Words of the locale's own long and medium dates (Spanish `"de"`, Japanese `"年"`) are still literal text. An engine without the locale's data doesn't know its words (Chromium has none for Mongolian). Two dates joined by a word (`"2024-01-04 to 2024-01-05"`) now give `null` too, as do long dates of locales whose month names change form in a date and were read right only in January (Hebrew, Basque, Kurdish, Mongolian, Tibetan). Some text in another language is still misread, such as `"März 4, 2026"` in English. Pass the `locale` the text is written in.
