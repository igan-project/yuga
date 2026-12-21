---
"yugajs": patch
---

Safari on macOS prints the same text as Chromium, Firefox and Node.js. Apple's locale data differs from the standard CLDR text, and yugajs now writes CLDR's: the day periods of Hebrew, Hindi, Dutch, Norwegian and Greek (and Hindi's and Chinese's AM and PM at any hour), the localized formats (`LLL` and the others) of Japanese, Chinese, Arabic, Hindi, Polish, Swedish and Vietnamese, the unit words and day words of relative time (Japanese, Traditional Chinese, Turkish, Hebrew, Norwegian, Swedish and Hindi), the names of Russian's weekdays and months, Greek's months and British English's "Sept", and the words of a recurrence rule's `humanize`. Intl-only text that yugajs passes through (`formatRange`, `toLocaleString` of durations) and the Chinese and Korean calendars of `chronology` still follow Safari's data.
