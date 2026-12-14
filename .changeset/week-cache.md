---
"yugajs": patch
---

`week()` caches the ISO week of an instance on its first read, in an own property `$w` next to the other caches (`$d`, `$c`). `Object.keys` of an instance is now `$e`, `$z`, `$l`, `$k`, `$d`, `$c` and `$w`. Like those caches, it is filled lazily, so two instances of the same moment can differ in deep equality (`toEqual`, `_.isEqual`) when the week of only one of them was read; compare them with `isSame` or `valueOf`.
