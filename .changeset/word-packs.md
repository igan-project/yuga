---
"yugajs": minor
---

<!-- cspell:ignore Kinyarwanda minti Konkani Sinhala -->

Word packs close the remaining differences in the text engines write (#444): `yugajs/locale/words/*` (month and weekday names, templates, day periods and relative words) and 10 more `yugajs/locale/duration/*` packs. They are opt-in, everything works without them and prints the engine's own text: `await yuga.locale.load("fi")`, or `import fi from "yugajs/locale/words/fi"; yuga.define({ locales: { fi: fi } })`.

- Every pack folder moves under `locale`: `yugajs/locale/duration/*`, `yugajs/locale/range/*`, `yugajs/locale/recurrence/*` and `yugajs/locale/words/*` (the old paths `yugajs/duration/*`, `yugajs/range/*` and `yugajs/recurrence/*` are gone).
- `yuga.locale.load(tag)` loads the words pack of the tag's language too, in the same call as the other addons' packs. It replaces the names of a locale built out of `Intl` (what the engine writes), it still only fills in what a locale registered with an object lacks.
- Names, templates and day periods (47 packs, 8 kB in brotli in all, 50 to 370 B each): Bengali, Catalan, Greek, English (Australia, Ireland, India, New Zealand and others), Spanish (day periods, Chile), Estonian, Finnish, Gujarati, Hindi, Kannada, Lao, Macedonian, Marathi, Punjabi, Kinyarwanda, Thai, Vietnamese, Yoruba, Cantonese (Simplified) and Chinese (Traditional, China).
- Relative words (`from`, `to`, a duration's `humanize`, `calendar()`'s day words): Nynorsk, Tamil, Bengali, Hausa, Hebrew, Igbo, Polish, Pashto, Welsh, Canadian French, Kannada, Yoruba and Kinyarwanda.
- Duration packs for `toLocaleString`: Afrikaans, Amharic, Galician, Armenian, Igbo, Kannada, Lao, Nepali, Tajik and Yoruba, and `pt-CH`, `pt-MO` and `pt-MZ` have Portugal's.
- A pack is found by the tag, then its likely language, script and region, then its language, and a region whose CLDR text differs from its language's has a pack of its own (`es-MX`, `en-AU`).
- Chinese templates follow the locale's script and region: `zh-Hant-CN` and `zh-TW-u-nu-latn` keep the space before the weekday (`日 星期五`), as `zh-TW` does.
- Hausa's `humanize` and `from` without a suffix write the unit before the count as CLDR does (`minti 1`), they wrote `1minti`.
- Not fixed: locales that WebKit on Linux has no data for (Akan, Chuvash, Esperanto, Konkani, Quechua, Kurdish, Somali, Sinhala, Sindhi, Kazakh in Arabic script) and Arabic's digits there.
