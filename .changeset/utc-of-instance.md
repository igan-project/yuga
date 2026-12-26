---
"yugajs": patch
---

`yuga.utc()` of an instance or a `Temporal.ZonedDateTime` in another time zone now gives the same moment in UTC, as Day.js does; it kept their time zone.
