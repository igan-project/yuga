---
"yugajs": minor
---

Date packs (`yugajs/locale/date/<tag>`) now also fix `toLocaleString` with the `locales` addon, where Chromium, Firefox or Safari write a date differently from Node.js, and `formatRange` matches Node.js in more cases, thin spaces and `hourCycle` `h11` and `h24` included. A pack is for its own region: `fr`'s pack leaves `fr-CA` to the engine, so load that region's pack. Options a pack has no pattern for, and some languages (`ku-Latn-IQ`, `ps`, `sd` and `gd` among them), are still written by the engine. With the `ar-SA` pack, dates and ranges are Gregorian in every engine, Safari too, unless a calendar was chosen.
