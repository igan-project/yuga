---
"yugajs": patch
---

WebKit prints CLDR's text, on macOS (Apple's data) and on Linux (older data), the same as every other engine (#444).

- The long date formats (`LL`, `LLL`, `LLLL`) and numeric dates (`L`) have CLDR's order, separators and words in Arabic (Morocco), Catalan, Canadian French, Croatian, Slovak, Serbian, Spanish, Odia, Kannada, Gujarati, Telugu, Tamil, Malayalam, Burmese, Marathi, Māori, Pashto, Tajik, Yoruba, Cantonese and more.
- The day periods (`a`, `A`) of English (Canada, Ireland), Spanish (Mexico, Chile), Portuguese (Portugal, Angola), Cantonese and a few more locales are CLDR's, and `am` and `pm` where CLDR's are those.
- `calendar()` writes Punjabi's and Urdu's yesterday as CLDR does, Nynorsk's days are `døgn`, the pairs of days in Tibetan, Kinyarwanda, Thai, Tajik, Yoruba and Malayalam rules are CLDR's, and `en-IL`, `en-TT` and `hi-Latn` have `yugajs/duration/*` packs for their `mins`.
