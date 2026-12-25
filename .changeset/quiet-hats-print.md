---
"yugajs": patch
---

In production, Node's `console.log` and `util.inspect` print instances of factories made by `with` as `Yuga {...}`, not under a minified name such as `i`.
