---
"yugajs": patch
---

Fix the text of macOS WebKit (CI's Mac), which differed from CLDR's: the abbreviated weekdays of Portugal's regions (`pt-PT`, `pt-AO`, `pt-MZ`, ...) are in the new `yugajs/locale/words/pt-PT` pack, and the narrow days of the Arabic duration packs of `ar-AE`, `ar-EG`, `ar-MA` and `ar-SA` are written as one letter after a space.
