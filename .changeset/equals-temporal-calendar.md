---
"yugajs": patch
---

`equals()` given a `Temporal.ZonedDateTime` compares its calendar too, and `date.equals(date.toTemporal())` is `true` for a date of any calendar.
