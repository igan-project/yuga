---
"yugajs": minor
---

**Breaking:** installing an addon returns a new factory and leaves the one it was called on unchanged. `yuga.extend` and `yuga.plug` are removed (no aliases), use `with`.

```diff
- yuga.extend(isToday);
- yuga.plug(minMax);
- yuga.plug(recurrence);
+ import { yuga as base } from "yugajs";
+ import { isToday, minMax, recurrence } from "yugajs/addons";
+ export const yuga = base.with(isToday, minMax, recurrence);
```

- `yuga.with(a, b, c)` and `yuga.with(a).with(b)` both work. `yuga.with([relativeTime, config], format)` gives the addon its config as a tuple (a bare object among the addons is a type error and ignored), and the same config object (`===`) on a factory that has it returns that factory. A new config replaces the old one in the new factory only.
- Every factory has its own settings (the current locale, default time zone and default chronology, copied when it is made), hooks, format tokens, and its own `Duration` and `Recurrence` classes, so what an addon adds to them never reaches another factory. `isDuration`, `isInterval` and `isRecurrence` are true for the values of any factory. Time zone data and the registered locales are shared by all factories.
- `yuga.with(a)` on a factory that has `a` with a config makes a child with the default config.
- Chains of `with` are fine: each call makes a flat copy, so nothing wraps twice. (This replaces the chaining of `extend` and `plug`.)
- An addon can list `dependencies`: `with` installs the missing ones first, with their default config (`durationFormat`, `interval` and `preciseDiff` need `duration`).
- Instances of different factories compare, and `isYuga` is true for all of them. What a factory returns belongs to that factory, `yuga(instance)` moves an instance into it.
- Addons are made with `defineAddon((config, Class, factory) => { ... })`, exported from `yugajs` along with the `Addon` type. It replaces `defineExtension` and `definePlugin`. An addon that is an extension keeps its `Class` first, one that was a plugin swaps its arguments: `(config, factory, Class)` is now `(config, Class, factory)`.
- `localeDataExtension` is gone: `localeData` adds the instance and the factory methods.
