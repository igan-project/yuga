---
"yugajs": minor
---

**Breaking:** instances no longer expose their internals in the types. The short getters `y`, `M`, `D`, `h`, `m`, `s`, `ms`, `d`, `q` and `w` (fast field reads used by core and addons, `year()`, `month()`... are the API) and the fields `$e`, `$z`, `$l`, `$k`, `$T`, `$v` and `$isYugaClass` are type errors on `yuga(x)` and gone from autocomplete. The constructor from epoch milliseconds is hidden too (`Yuga.create` is public). Runtime is unchanged.

An addon (or an app) that needs them opts in with a type-only import, which types them as before:

```ts
import type {} from "yugajs/declarations/internal";
```
