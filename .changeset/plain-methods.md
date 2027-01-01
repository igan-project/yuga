---
"yugajs": minor
---

Plain dates and date-times have more of the methods of a date, each with its addon: `startOf`, `endOf`, `dayOfYear`, `isLeapYear`, week numbers, `preciseDiff`, `locale()`, `isBetween`, `yuga.min`, `yuga.max` and `yuga.median`, `toObject`, `toArray`, `round`, `floor` and `ceil` on a date-time, `calendar()`, `isToday`, `isTomorrow`, `isYesterday`, `fromNow` and `toNow`. With the chronology addon, their parts may name the month by `monthCode`. `yuga.preciseDiff(a, b)` takes plain values, and with the custom-parse-format addon `yuga.plainDate` and `yuga.plainDateTime` read text with a format.
