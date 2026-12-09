---
"yugajs": minor
---

A new `interval` plugin, `yugajs/plugin/interval`: `yuga.interval(start, end)` is the time from a start up to an end, which contains its start but not its end, the same as Luxon's `Interval`. It's created from two parsables, any two of `{ start, end, duration }` or any ISO 8601 interval (`"2024-05-15T10:00Z/PT2H"`, `"PT2H/2024-05-15T12:00Z"`, and the shortened `"2024-05-15T10:00/12:00"`), and has Luxon's comparisons (`contains`, `overlaps`, `abuts`, `engulfs`, by unit too), set operations (`intersection`, `union`, `difference`, `yuga.interval.merge`, `yuga.interval.xor`), `count`, `splitBy`, `splitAt`, `divideEqually` and a lazy `iterate`. `splitBy(1, "month")` keeps month ends the same as `add`. `formatRange()` writes a range in the interval's locale and time zone with `Intl.DateTimeFormat#formatRange` ("May 15 – 17, 2024", "15–17 mai 2024"). It installs the `duration` plugin for its durations. Inspired by dayjs-plugin-time-interval (MIT).
