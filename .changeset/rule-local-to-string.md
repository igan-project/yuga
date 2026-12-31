---
"yugajs": patch
---

The iCalendar text of a rule in the system's time zone (`toString()`, `toJSON()`) names that zone, so it reads back as the same moments on another computer and with a default time zone. Before, the text had no zone.

```ts
// The system's zone is Europe/Paris
yuga.recurrence({ frequency: "daily", count: 2 }, "2024-05-14 09:00").toString();

// Before: DTSTART:20240514T090000
// After:  DTSTART;TZID=Europe/Paris:20240514T090000
```
