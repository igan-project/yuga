---
"yugajs": patch
---

Faster `week()` and the `W`/`WW` format tokens' ISO week: the date's fields are read once instead of through four getters.
