---
"yugajs": patch
---

A counted rule whose last occurrence falls after year 9999 now runs to 9999 in `contains` and `conflicts`, instead of being cut at 200,000 occurrences.
