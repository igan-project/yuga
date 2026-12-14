---
"yugajs": patch
---

`duration.format(template)` reads a run of text in a template in one piece instead of one character at a time: a template of a million characters of text took 65 ms (180 ms under coverage), and takes under 1 ms now. Templates are read the same as before.
