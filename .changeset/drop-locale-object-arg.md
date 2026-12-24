---
"yugajs": minor
"yugajs-codemod": minor
---

**Breaking:** `date.locale(object)` is removed, and so is a locale object in the `locale` option (`yuga(value, { locale: object })`), in `yuga(value, format, locale)` and in the `locale` of a duration, an interval or a rule. It stored the object in its factory's locale table, so other dates of that factory saw it, against the immutable factories. Define a locale of your own with `yuga.define({ locales: { name: object } })` and use it by its name, `date.locale(name)`.

The codemod rewrites `yuga(…).locale(object)` into a `yuga.define` before the statement and `.locale(name)`, reading the name of an inline object or of a `dayjs/locale/*` import (`object.name`), and leaves a TODO when the name can't be known.
