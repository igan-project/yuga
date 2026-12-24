---
"yugajs": patch
---

A factory's packs are used for the other tags of their locale: an alias (`iw` and `he`, `in` and `id`, `tl` and `fil`) and a language with its default script or region written out (`az-Latn` and `az`, `ru-RU` and `ru`). Each tag keeps its own `Intl` locale with the packs merged over it, and a tag with packs of its own uses those (`es` and `es-ES`). Factories without packs and other tags (`de-AT`, `zh-Hant`, `ar-EG`, `kok-IN`) behave as before. Names from `yuga.define` now win over a pack whenever they're defined, also in a factory that already used the pack.
