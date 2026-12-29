---
"yugajs": patch
---

`toString()` of a rule keeps the second time of a repeated hour: an added date, an excluded one and the start of a moved occurrence there are written in UTC (`Z`), on a line of their own. Before, they read back an hour earlier.
