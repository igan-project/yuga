---
"yugajs": patch
---

`hi-Latn`, `zh-Hant` and the regions and scripts of a locale print CLDR's text (#444):

- Latin script Hindi's `LLL` and `LLLL` have no Devanagari "को" and "बजे" (they were Hindi's rules), and Traditional Chinese's `LLLL` (Taiwan's) keeps the space before the weekday.
- The day periods CLDR writes differently from the engine (Apple's and older ICU data) are found for a region or a script of the language too (`es-US`, `es-419`, `pt-MO`, `th-TH`, `ta-IN`, `hi-Latn`, `ps-PK`, `nl-NL`), by the tag, its resolved locale, its language and region, then its language (when the tag has the language's script).
