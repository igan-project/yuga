---
"yugajs": patch
---

A factory's packs are used for the other tags of their locale: an alias (`iw` and `he`, `in` and `id`, `tl` and `fil`) and a language with its default script or region written out (`az-Latn` and `az`, `ru-RU` and `ru`). Each tag keeps its own `Intl` locale with the packs merged over it. Factories without packs, locales given to `yuga.define`, and other tags (`de-AT`, `zh-Hant`, `ar-EG`, `kok-IN`) behave as before.
