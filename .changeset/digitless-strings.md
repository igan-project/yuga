---
"yugajs": patch
---

Faster invalid strings: a string without a digit skips `Date.parse`, which reads no date without one in any engine, and a string with an offset that `Date` can't read is no longer parsed twice.
