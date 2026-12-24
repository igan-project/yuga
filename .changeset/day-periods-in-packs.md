---
"yugajs": patch
---

Smaller `yugajs/addons/locales` (about 490 B of brotli): the table of CLDR's day periods that replaced the AM and PM of Apple's and older ICU data in 68 tags of 37 languages moves into the word packs (`yugajs/locale/words/*`, 26 new ones and 17 extended), the opt-in fixes `yuga.locale(tag)` loads. Without a pack the day periods are the engine's, as the rest of the engine's text is.
