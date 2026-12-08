---
"yugajs": minor
---

`duration.toLocaleString(options?)` writes the whole duration in words, every part, in the duration's locale with `Intl.DurationFormat`: `yuga.duration({ hours: 1, minutes: 30 }).toLocaleString({ style: "long" })` is `"1 hour, 30 minutes"`, `yuga.duration(5400000).toLocaleString({ style: "digital" })` is `"1:30:00"`, and a French duration is `"1 heure et 30 minutes"`. `humanize` is still one rounded unit ("2 hours"). The options are `Intl.DurationFormat`'s (`style`, the display of each unit, `fractionalDigits`), the parts are `toTemporal`'s (a number's balanced, an object's as given, weeks included), an invalid duration is the locale's `invalidDate`, and where `Intl.DurationFormat` is missing (before Node.js 23, Chrome 129, Safari 16.4 and Firefox 136) it throws a `TypeError` that says so. Formatters are cached per locale and options, at most 256.
