---
"yugajs": minor
---

**Breaking:** `toString()`, `toJSON()` and `toLocaleString()` of an interval (the `interval` addon) write both ends as a date does, with the offset, the time zone and the calendar, where they wrote them in UTC. An interval in New York was `2024-05-15T14:00:00.000Z/2024-05-16T14:00:00.000Z` and is `2024-05-15T10:00:00-04:00[America/New_York]/2024-05-16T10:00:00-04:00[America/New_York]`. The code doesn't change and nothing fails to compile, so check what reads the text: a server, a JSON schema or a database column that takes only `Z` can reject the new JSON. Write `toISOString()` where you need UTC with `Z`.

`yuga.interval(text)` reads the new text back to the same moments, time zones and calendars (a calendar other than ISO's needs `chronology`; without it the interval is invalid with the reason `"unknown-calendar"`). Text in UTC is read as before.
