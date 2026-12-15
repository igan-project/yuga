---
"yugajs": minor
---

**Breaking:** the system time zone is read once, on first use, and a change of `process.env.TZ` at runtime is no longer followed (Day.js and Luxon follow it). Set `TZ` before the process starts, or use `.tz(zone)` for a time zone that changes. Instances in the system time zone are faster to create and read, and so are month, year and DST-day arithmetic, since their fields and wall-clock conversions no longer go through `Date`.

Plugins and extensions use the same cached zone as core, and a system time zone `Temporal` rejects (an malformed `TZ`) falls back to the fixed offset `Date` has, rather than throwing.
