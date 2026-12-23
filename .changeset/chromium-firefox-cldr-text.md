---
"yugajs": patch
---

Chromium and Firefox print CLDR's text, the same as Node.js, where the engine comparison still found a difference (#444):

- `interval.formatRange` writes the thin spaces around the dash of CLDR 48 in 131 locales (Chromium's and Firefox's older data has plain spaces), for the options the range packs describe.
- Range packs have the patterns of a month and a day (`md short`), with a weekday, a year and a month, an hour and a minute, and numeric dates for the languages where the engines differ, and the new tokens `7` and `8` (a month and a weekday alone, in the nominative case). Packs for Belarusian, Persian and Upper Sorbian are new.
- Irish English's `a` and `A` are `am` and `pm` in Chromium, Urdu's digital durations write the colon in Firefox, and the weekdays of a Tibetan or Rwandan rule are joined with `and` in every engine.
