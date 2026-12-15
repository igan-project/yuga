---
"yugajs": patch
---

`add` and `subtract` on an invalid instance now return the same instance, as `set` already does, instead of a new invalid instance. This is faster: an invalid instance no longer runs the whole date arithmetic before it is found to be invalid.
