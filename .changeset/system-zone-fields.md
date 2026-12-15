---
"yugajs": minor
---

**Breaking:** the system time zone is read once, on first use, and a change of `process.env.TZ` at runtime is no longer supported (Day.js and Luxon follow it). Fields and wall-clock conversions of instances in the system time zone come from the cached zone, not from `Date`, so they are faster to create and read, and so are month, year and DST-day arithmetic.

Not everything follows the cached zone: `toString()` (`toDate().toString()`) and the `Date` fallbacks for parsing a non-ISO local string still read the live zone. After a change of `TZ` at runtime, results can mix the old and the new zone. Set `TZ` before the process starts, or use `.tz(zone)` for a time zone that changes.

A system time zone `Temporal` doesn't know (a malformed `TZ`) or reads differently from `Date` (a fixed `TZ` such as `EST5`, which `Temporal` reads as UTC) has its offsets and wall clocks read from `Date` in core, so they stay right in every epoch, with daylight saving time. `yuga.tz.guess()` and the plugins and extensions (recurrence, shift, chronology, `formatRange`) then use a fixed offset (`"-05:00"`) taken when the zone is first read, right apart from daylight saving time.
