---
"yugajs": minor
---

`yuga.locale(name, partial)` with an object that isn't a full locale now merges it over the locale of that name, the registered one or the one built from `Intl`, and registers the result. `yuga.locale("fr", { weekStart: 1 })` changes one setting and keeps the names, formats and everything else. The names of a generated locale stay lazy. A number, an array or any other value is still ignored. `yuga.updateLocale` still ignores an update that leaves no valid locale.
