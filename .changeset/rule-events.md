---
"yugajs": minor
---

**Breaking:** `yuga.recurrence(text)` reads a whole iCalendar event, alone or in a `VCALENDAR`: its length from `DTEND` or `DURATION`, and events with a `RECURRENCE-ID` that cancel or move single occurrences. Other properties and components are left out, so text with a `UID`, a `SUMMARY` or a `DTEND`, invalid before, is now a rule. A strict rule reads the same text as before.
