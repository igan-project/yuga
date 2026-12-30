---
"yugajs": patch
---

With the `locales` addon, `toLocaleString()` of a date before 15 October 1582 prints the date's own day in Node.js too, instead of the day of the Julian calendar.
