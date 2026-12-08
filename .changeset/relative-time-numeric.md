---
"yugajs": minor
---

`relativeTime` and a duration's `humanize` take `numeric`, words or counts in every locale: `"always"` is `"1 minute ago"` (also in `en`), `"auto"` is `"a minute ago"` in `en` and `Intl`'s words elsewhere (`"yesterday"`, `"last month"`), and `"never"` drops the counts (`"minutes ago"`; `Intl` locales can't, they are `"auto"`). It is an option of `yuga.extend(relativeTime, { numeric })`, and of `fromNow`, `from`, `toNow` and `to`, which now take an options object (`{ withoutSuffix, numeric }`). Omitted, each locale keeps its wording. `humanize` takes `{ withSuffix, numeric, round }` too: `round: false` skips the thresholds and gives the largest whole unit (`"45 minutes"` rather than `"an hour"`), the same as Day.js's pull request 2973. The new `unitWords` gives the words of an exact count.
