---
"yugajs": patch
---

Region locales follow CLDR's parent locales (#444): `yuga.locale.load("en-KE")` finds the packs of `en-001`, `es-GT` and `es-MX` the ones of `es-419`, `pt-AO` the ones of `pt-PT`, before the language's, and the thin spaces of a range and the day periods look locales up by the same chain. New packs for the regions whose text CLDR writes otherwise than its parent's, and `en-001`'s word and duration packs. A `-x-` private use tag is no longer read as a region, and the 12-hour pattern of `fr-CM` (no day period) no longer throws.
