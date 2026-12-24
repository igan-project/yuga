---
"yugajs": patch
---

A pack is now used for every tag of the same locale. `iw` is the old code of `he` and `az-Latn` is `az` with its default script written out, so `yuga.locale(he)("2024-05-15").locale("iw")` prints the pack's text (it printed the engine's), and so do `az-Latn` and `az`, for every kind of pack. The development warning names the entry of the locale (`yugajs/locale/az` for `az-Latn`). Region tags are as they were: a factory given only `de`'s pack keeps the engine's text for `de-LI`.
