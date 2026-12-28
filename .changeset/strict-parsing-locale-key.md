---
"yugajs": patch
---

Strict parsing uses the locale it was given, also one defined under another key than its `name`. Before, it compared with the text of the locale of that name.
