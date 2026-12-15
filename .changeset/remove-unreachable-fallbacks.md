---
"yugajs": patch
---

Removed three unreachable fallbacks (a `NaN` offset, an unknown interval step key and an empty regex match), with no change in behavior.
