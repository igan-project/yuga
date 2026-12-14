---
"yugajs": patch
---

fix(locale-data): `yuga.updateLocale` on a frozen locale, or one with properties that can't be redefined, returns the updated locale rather than throwing `TypeError: Cannot redefine property`. The copy it makes of the locale is configurable, as are the properties it sets.
