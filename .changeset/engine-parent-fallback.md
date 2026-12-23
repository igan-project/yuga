---
"yugajs": patch
---

An engine without a region's data writes its CLDR parent's text (#444). Older ICU data (WebKit on Linux) resolved `en-FR`, `en-CZ` and the rest of the English of Europe to `en` (the United States' dates and 12-hour times). With the `locales` addon, the locale `Intl` formats a tag in is now the tag itself or its nearest CLDR ancestor (`en-150`, then `en-001`), keeping its extensions.

- A region an engine has no data of (`pt-FR`, `es-JP`) is written in CLDR's parent (`pt-PT`, `es-419`) rather than the language's.
- `en-GS`, `en-JP` and `yue-Hant-CN` (Cantonese in Traditional script, mainland China) have `yugajs/locale/words/*` packs for their formats (24-hour times, Japan's `YYYY/MM/DD`), and `Duration#format` writes the decimal comma of the English of the regions that have one.
