---
"yugajs": minor
---

Date packs (`yugajs/locale/date/<tag>`) now also fix `toLocaleString`'s dates with the `locales` addon: where Chromium, Firefox or Safari order or punctuate a date differently from Node.js, the pack's pattern writes Node.js's text. Options a pack has no pattern for (an hour cycle, an era, another calendar, another locale than the date's) are written by the engine as before, and so is a date or range a pack given to another region would write differently from that region's own text (`en`'s pack for `en-GB`).
