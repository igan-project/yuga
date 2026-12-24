---
"yugajs": minor
---

**Breaking:** a locale object is no longer taken where a locale is chosen: `date.locale(name, object)`, `date.locale(object)`, `yuga(value, { locale: object })`, `yuga(value, format, locale)` and the `locale` of a duration, an interval or a rule. It stored the object in its factory's locale table, so other dates of that factory saw it, against the immutable factories. Define a locale of your own with `yuga.define({ locales: { name: object } })` and use it by its name, `date.locale(name)`. `date.locale()` and `date.locale(tag)` are unchanged.
