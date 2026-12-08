---
"yugajs": minor
---

Removed `yuga.$.short`, the unit lookup table no extension used: it was typed as 30 fixed keys but gained mixed-case spellings at runtime. Use `yuga.$.unit(name)` instead (`yuga.$.short.hours` is `yuga.$.unit("hours")`).
