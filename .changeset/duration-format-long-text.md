---
"yugajs": patch
---

`duration.format(template)` reads a run of text in a template in one piece instead of one character at a time, together with the `[`s that can't start a literal and the `*`s before no token. A template of a million characters took 65 ms of text, 85 ms of `*` and 370 ms of `[` (each `[` looked up to 256 characters ahead for a `]`). It now takes about 1 ms for any of them, and a small template that isn't cached is about 10% faster. Templates are read the same as before.
