---
"yugajs": minor
---

**Breaking:** types follow each factory, there is no global augmentation any more. `yuga.with(recurrence)` has the types of recurrence, and `yuga` without it doesn't, so a method of an addon you didn't install is a type error instead of a runtime one.

- `Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval` and `Locale` take the ids of the addons a factory has (`Yuga<"recurrence" | "interval">`), and what returns an instance returns the factory's own type through any chain. With no argument they are core's (`Yuga` is a plain instance). You rarely write the argument, the factory from `with` has it.
- Fields addons add to core's types follow the factory too: a locale's `relativeTime`, `calendar`, `formats` and the like, `yuga.$` helpers, and what `yuga()` parses (`yuga([2024])` needs `inputs`). Locales are still shared by every factory at runtime, only their types follow.
- Addon authors: `defineAddon<Config, "id">` and register the types in `AddonKinds` instead of augmenting `Yuga`, `Factory`, `Locale` and the like. An entry is keyed by the addon's id and has one object per kind it extends (`Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval`, `Value`, `Options`, `Locale`, `Utils`, `Input`), which can name the factory's types with the ids it is given.
- The new `augment` addon has `yuga.augment({ key: fn }, { quiet: true })`, an escape hatch for a local fix before a patched release. It changes core's class and, through it, every factory made after `augment` was installed. Each function is `(Class, factory) => void`, run in key order; addons can't be passed. A key is applied once (hot reload is safe). In development it warns once for each key (`quiet`: `true`, or the keys to silence), and once when factories made before it was installed exist, as it doesn't reach them. A function that throws is reported and never throws out of `augment`.
