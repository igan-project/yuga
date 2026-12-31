---
"yugajs": minor
---

Plain dates and date-times print in every locale: `format` (with the `localized-format` and `advanced-format` tokens), `toLocaleString`, and `from` and `to` of `relative-time`, with the same text as a date of the same clock. A token a value can't answer (the zone, the offset, the timestamp, the time of a `plainDate`) is written as it is, and a `plainDate`'s `LLL` and `LLLL` are its date. A `plainDate`'s relative time counts in days and longer ("today", "tomorrow", "in 3 days"), by the installed thresholds of a day and longer, and a locale's own `relativeTime` strings or an explicit `numeric` are used instead of those words. With the `disambiguation` addon, `in(zone)` takes its `disambiguation` option.
