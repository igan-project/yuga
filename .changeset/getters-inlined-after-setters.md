---
"yugajs": patch
---

The unit getters (`hour()`, `month()`, `year()`) stay inlined after their setter has run. Once `hour(5)` ran, V8 recompiled the accessor with `set` inlined into it, and callers stopped inlining the getter (about 20% slower in a loop). Each setter now has its own function, called out of line from the accessor. The core size budget is raised to 9,400 B for it.
