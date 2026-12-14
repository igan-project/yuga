---
"yugajs": minor
---

**Breaking:** `instance.add(duration)` and `instance.subtract(duration)` resolve the wall clock once, at the new date, the same as Temporal's `add`. The years, months, weeks and days move the date (the end of a month is still clamped once, after the years and the months). The wall clock is then read in the time zone at that date: a time the zone skips moves forward, and a repeated one is the earlier. The time is added last, as absolute time. Before, each part was added in turn, so a date on the way whose time a DST gap skipped moved the wall clock for every later part. For example, Santiago's 1971-01-30 00:00 plus 2 years, 8 months and 28 days was 1973-10-28 01:00, because 1973-09-30 00:00 was skipped; it is now 00:00. This differs from Day.js, which adds each part in turn. There is no option to keep the previous behavior.

An interval built from a start and a duration (`yuga.interval({ start, duration })`, or a duration before an end), `splitBy` and the ISO 8601 `start/duration` form move by the duration the same way, so the interval ends where `start.add(duration)` does.
