---
"yugajs": patch
---

Smaller `yugajs/addons/localized-format`, `calendar`, `locale-data` and `recurrence` (about 910 B of brotli each, none grows): the table that rewrote Apple's (Safari on macOS) and older ICU's templates of dozens of languages' long dates and times (`LT` to `LLLL`) into CLDR's moves from the shared code into the word packs (`yugajs/locale/words/*`, 29 new ones and 48 extended), the opt-in fixes `yuga.locale(tag)` loads. Each pack holds the six templates, so with it every engine prints CLDR's text; without one the templates are the engine's, as the rest of its text is. This includes the long dates of `en-GB`, `en-AU` and `en-IN` in Safari (plain `en` and `en-US` don't change).
