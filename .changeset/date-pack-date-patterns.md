---
"yugajs": minor
---

Date packs (`yugajs/locale/date/<tag>`) now also fix `toLocaleString`'s dates with the `locales` addon: where Chromium, Firefox or Safari order or punctuate a date differently from Node.js, the pack's pattern writes Node.js's text. Options a pack has no pattern for (an hour cycle, an era, another calendar, another locale than the date's) are written by the engine as before, and so are dates and ranges, thin spaces included, of a region the pack isn't made for because CLDR writes it differently (`fr`'s pack for `fr-CA`, `en`'s for `en-GB`): load that region's own pack. `formatRange` also leaves a range to the engine where it would have lost its era (Hebrew dates in French in Safari), and adds no thin spaces to a range with a narrow month.
