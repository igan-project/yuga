---
"yugajs": minor
---

Durations, intervals and recurrence rules print readably in Node.js, Deno and Bun (`console.log`, `util.inspect`), the same as instances, instead of their internal fields: `Duration<PT1H30M>` (its `toISOString`), `Interval<2024-05-15T10:20:00.000-04:00/2024-05-16T10:20:00.000-04:00 America/New_York>` (its ends with their offsets, and its time zone) and `Recurrence<DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=DAILY;COUNT=3>` (its RFC 5545 `toString`). Invalid ones are `Duration<Invalid Duration>`, `Interval<Invalid Interval>` and `Recurrence<Invalid Recurrence>`.
