---
"yugajs": patch
---

Faster `get(unit)`, `set(unit, value)` and every method that takes a unit: the table of unit spellings has fast properties in V8, a known unit (`"hour"`, `"hours"`, `"h"`) is read like a field rather than looked up in a hash table.
