---
"yugajs": patch
---

`conflicts` of two rules without an end that never meet takes microseconds rather than milliseconds in a time zone with clock changes, when the rules are at other hours than the clock changes.
