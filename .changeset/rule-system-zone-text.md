---
"yugajs": patch
---

With a default time zone, a rule in the system's zone (`local()`) reads dates given as text in its own zone, not in the default one: in `cancel`, `move`, `until`, `dates`, `exclude`, `overrides` and the queries. Before, `cancel("2024-05-16")` of an all-day rule could remove May 15.
