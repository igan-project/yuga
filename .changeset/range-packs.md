---
"yugajs": minor
---

`formatRange` of intervals writes the same range text in every engine with an opt-in pack: `import en from "yugajs/range/en"; yuga.locale("en", en)`, or `await yuga.locale.load("en-GB")`. Without a pack it works in every locale and prints the engine's own text, only the differences between engines remain (Safari's data differs from CLDR's in 85 of the 193 locales measured: `May 15, 2024 at 10:00 AM` for `May 15, 2024, 10:00 AM`, German without `Uhr`, Russian's em dash, Danish's and Chinese's dashes, Swedish without `kl.`, Greek's and Hindi's day periods).

- A pack is a file of its own per locale that differs (47, 80 to 330 B each, canonical tags: `en-GB`, `zh-Hant`), an app pays for the ones it imports. It holds the text CLDR has for each place of a range (the literal between two parts, the day periods), the engine's own text and CLDR's, found with `formatRangeToParts`. The packs are the first of the addons that register with `registerPacks`, found by `yuga.locale.load(tag)` by the tag itself first (`en-GB`), then its language's. A pack only rewrites text the engine writes as Safari does, in every other engine it changes nothing.
- Arabic's no-break spaces (Apple's) are plain spaces with or without a pack, the same as CLDR's.
- Not fixed by a pack: the differences in digits, month forms and which fields are written (for instance Czech and Korean short dates, Italian's and Turkish's padded days, Hindi's, Urdu's and Odia's day period positions, Catalan's `de`), 33 locales in all.
