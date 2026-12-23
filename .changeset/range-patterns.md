---
"yugajs": minor
---

Range packs carry CLDR's interval patterns, so `formatRange` of intervals prints CLDR's text in every engine for the 113 languages that have a pack. A pack (`import en from "yugajs/range/en"; yuga.locale("en", en)`, or `await yuga.locale.load("en-GB")`) holds, for the formats the engines write differently, the pattern of CLDR keyed by the options and the field the dates differ in (`"15–17 May 2024"` is `D–D 5 1`), and `formatRange` writes the range from it with the engine's own digits and names. That fixes what swapping literals couldn't: the fields a range writes (Czech's and Korean's years, Italian's and Turkish's padded days, Hindi's and Urdu's day periods, Catalan's `de`), the order and padding of the fields, month and weekday forms (Catalan, Gujarati, Russian, Spanish), the digits (Arabic) and the calendar (Saudi Arabic). Without a pack it works in every locale and prints the engine's own text, as before.

- Measured on 24,318 ranges (193 locales, 7 pairs of dates, 18 sets of options): macOS WebKit differs from CLDR in 1,118 without a pack and in 0 with one, Linux WebKit's older data in 1,807 and 2 (Yoruba: a Unicode normalization of Node.js's own text), Firefox in 129 and 0.
- A pack is a file of its own per locale that differs (113, up from 84: 273 B in the median, 733 B at most, 32.9 kB for all of them, canonical tags: `en-GB`, `zh-Hant`), an app pays for the ones it imports. They are found by `yuga.locale.load(tag)`. The format of a pack changed: the old literal rules are gone with the old packs (a pack of `RangeRules` is `{ [key: string]: string }` now).
- `yuga.locale.load("ar")` loads the pack of the tag when it has no region, not the one of its most likely region (Egyptian Arabic's, for `ar`), for every addon with packs.
