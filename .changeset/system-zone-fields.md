---
"yugajs": minor
---

**Breaking:** the system time zone is read once, on first use, and a change of `process.env.TZ` at runtime is no longer supported (Day.js and Luxon follow it). Fields and wall-clock conversions of instances in the system time zone come from the cached zone, not from `Date`, so they are faster to create and read, and so are month, year and DST-day arithmetic.

Not everything follows the cached zone: `toString()` (`toDate().toString()`) and the `Date` fallbacks for parsing a non-ISO local string still read the live zone. After a change of `TZ` at runtime, results can mix the old and the new zone. Set `TZ` before the process starts, or use `.tz(zone)` for a time zone that changes.

A system time zone `Temporal` doesn't know (a malformed `TZ`) or reads differently from `Date` (a fixed `TZ` such as `EST5`, which `Temporal` reads as UTC) has its offsets and wall clocks read from `Date`, so they stay right in every epoch, with daylight saving time and the seconds of local mean time: fields, wall-clock conversions, `startOf` and `endOf` (the hour, minute and second at a 30-minute daylight saving change too), `offsetName()`, `diff`, `toTemporal()` and the `chronology` extension all follow the offset `Date` has at the instant. What is built as a `Temporal` value (and `yuga.tz.guess()`, `tz()`) gets that offset as a fixed time zone (`"-04:00"`, to the minute) at the instant, so a `Temporal` result across a daylight saving change (`preciseDiff` with a smallest unit above the millisecond, and the recurrence, shift and interval plugins) is right when its instants share an offset. `offsetName()` is then `GMT-4`, the name of an offset (`Date` has no zone names). The bounds of an hour, minute or second in the repeated hour of a fall back of a whole unit (the first 01:30 of New York's 2024-11-03) end at the end of the second one: `endOf('hour' | 'minute' | 'second')` ends one unit late there, `startOf` is right.

For such a time zone, precise-diff and the recurrence, shift and interval plugins are exact only when both instants share an offset: across a daylight saving change they can differ from a named zone.
