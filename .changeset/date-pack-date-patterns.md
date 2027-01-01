---
"yugajs": minor
---

Date packs (`yugajs/locale/date/<tag>`) now also fix `toLocaleString`'s dates with the `locales` addon: where Chromium, Firefox or Safari order or punctuate a date differently from Node.js, the pack's pattern writes Node.js's text, Hindi's and Urdu's am and pm included. Options a pack has no pattern for (an hour cycle, an era, another calendar, another locale than the date's) are written by the engine as before, and so are dates and ranges, thin spaces included, of a region the pack isn't made for because CLDR writes it differently (`fr`'s pack for `fr-CA`, `en`'s for `en-GB`): load that region's own pack. `formatRange` also leaves a range to the engine where it would have lost its era (Hebrew dates in French in Safari), and adds thin spaces only where Node.js writes them: none to a range with a narrow month, to a time range, or an unusual set of date fields, in a calendar that isn't the locale's own, or to the dash between a date and its time. A range with `hourCycle` `h11` or `h24`, or with a `-u-hc-` in the locale, is the engine's own text (the pack wrote its hours as another cycle's). The patterns are made for every pair of `dateStyle` and `timeStyle`, and `formatRange` also has them with a `long` or `full` `timeStyle`. A language's pack now also works for `toLocaleString` under a private use name (`kk-Arab-x-app`) in an engine without the script.

With the `ar-SA` date pack, `toLocaleString()` and ranges of `ar-SA` are Gregorian in every engine
(CLDR's calendar), also in Safari, whose default there is the Islamic one, unless a calendar was
chosen: by the factory's or the instance's chronology, by the date's own calendar, by the
`calendar` option or by `-u-ca-` in the locale. Other locales keep their own calendar.

Some texts still differ from Node.js with a pack: in languages Chromium has no data for, and where an
engine's names or digits can't be turned into CLDR's (`ku-Latn-IQ`, `ps`, `sd` and `gd` among
them, and a few Chinese regions in Safari). Safari also writes a comma of its own before the year
of an `ar-SA` full date.
Among them are single times (not ranges) of `ku-Latn-IQ` in Safari and Firefox: they stay the
engine's own, on the 24-hour clock.

The packs of a region written with its script (`zh-Hans-MY`, `zh-Hant-MY`, `yue-Hant-CN`) now also
apply to `toLocaleString` in the WebKit of Linux.
