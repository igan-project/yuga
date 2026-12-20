---
"yugajs": patch
---

`toString()` writes `includeStart` as the experimental line `X-YUGA-INCLUDE-START:TRUE` (nothing when it is `false`), and `yuga.recurrence(text)` reads it back, so a rule's own text keeps its start as an occurrence. Other readers skip the line.
