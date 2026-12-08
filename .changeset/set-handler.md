---
"yugajs": patch
---

`object-support` no longer wraps `Yuga.prototype.set`: `set({ hour: 1 })` goes through a new `set` handler of `yuga.$.handlers` (by the object's constructor, like `add`), so `set` of a unit and every unit setter skip the wrapper's extra call. An object given to `set` without a handler is read as before.
