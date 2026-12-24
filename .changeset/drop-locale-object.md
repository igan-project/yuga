---
"yugajs": minor
"yugajs-codemod": minor
---

**Breaking:** `date.locale(name, object)` is removed. It stored the object in its factory's locale table, so other dates of that factory saw it, against the immutable factories. Define a locale of your own with `yuga.define({ locales: { name: object } })` and use it by its name, `date.locale(name)`. `date.locale()` and `date.locale(tag)` are unchanged.

The codemod rewrites `yuga(…).locale(name, object)` into a `yuga.define` before the statement and `.locale(name)`, and leaves a TODO on any other receiver.
