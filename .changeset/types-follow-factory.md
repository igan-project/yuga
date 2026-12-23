---
"yugajs": minor
---

**Breaking:** types follow each factory, there is no global augmentation any more. `yuga.with(recurrence)` has the types of recurrence, and `yuga` without it doesn't, so a method of an addon you didn't install is a type error instead of a runtime one.

- `Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval` and `Locale` take the ids of the addons a factory has (`Yuga<"recurrence" | "interval">`), and what returns an instance returns the factory's own type through any chain. With no argument they are core's (`Yuga` is a plain instance). You rarely write the argument, the factory from `with` has it.
- Fields addons add to core's types follow the factory too: a locale's `relativeTime`, `calendar`, `formats` and the like, `yuga.$` helpers, and what `yuga()` parses (`yuga([2024])` needs `inputs`). Locales are still shared by every factory at runtime, only their types follow.
- Addon authors: `defineAddon<Config, "id">` and register the types in `AddonKinds` instead of augmenting `Yuga`, `Factory`, `Locale` and the like. An entry is keyed by the addon's id and has one object per kind it extends (`Yuga`, `Factory`, `Recurrence`, `Duration`, `Interval`, `Value`, `Options`, `Locale`, `Utils`, `Input`), which can name the factory's types with the ids it is given.
- `yuga.augment({ key: fn, ... }, { quiet: true })` is an escape hatch that changes core's class and the root factory, so every factory sees it, for a local fix before a patched release. Each function is `(Class, factory) => void`. Addons can't be passed (a type error, and skipped at runtime): install them with `with`. In development it logs one warning for each key, `quiet` turns it off. A function that throws is caught and reported.
