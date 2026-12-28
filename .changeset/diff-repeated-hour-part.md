---
"yugajs": patch
---

`diff` in months, quarters and years with `float` no longer returns `0` between the two times of a repeated hour (the same wall time before and after the clock goes back): they are not the same moment.
