---
"yugajs": patch
---

Strict parsing now reads the text of a locale registered under a different key from its `name`. For example, a copy of English with its own month names works even if its `name` is still `"en"`.
