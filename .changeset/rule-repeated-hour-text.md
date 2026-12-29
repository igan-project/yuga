---
"yugajs": patch
---

`toString()` of a rule keeps more of the second times of a repeated hour: an added date, an excluded one and the start of a moved occurrence there are written in UTC (`Z`), on a line of their own, where they read back an hour earlier before. The rule's start there, and the `until` of a rule in the system's zone there, still read back as the first time.
