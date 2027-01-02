---
"yugajs": minor
---

**Breaking:** with a default time zone, a rule in the system's zone (a `start` made with `local()`) reads text without an offset in its own zone, not in the default one: in `until`, `dates`, `exclude` and the queries (`next`, `between`, `contains` and the others). With the default zone `Asia/Tokyo` on a system in New York, `contains("2024-05-17 05:00")` matched the occurrence at 16:00 New York time on 16 May; now write `contains("2024-05-16 16:00")`.
