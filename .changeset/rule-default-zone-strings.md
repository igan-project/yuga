---
"yugajs": patch
---

A recurrence rule whose start is in the system's time zone, on a factory with a default zone (`yuga.tz.default`), now reads date strings in the system's zone, as its occurrences are: `until`, `dates`, `exclude`, and the dates given to the rule's methods (`contains`, `next`, `between`, `iterate`…). Before, they were read in the default zone.
