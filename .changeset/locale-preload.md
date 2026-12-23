---
"yugajs": minor
"@yugajs/codemod": minor
---

feat!: choosing a locale loads its packs, per factory

- `yuga.locale(tag, { preload })` (the setter) is async: it resolves to a factory that has the packs of `tag` (and the `preload` languages) for the addons it has. `yuga.locale()` stays sync. `yuga.locale.load` is removed.
- Packs belong to factories and are inherited through `with`, `locale`, `tz.default` and `chronology`. A factory that loaded nothing prints the engine's text, and in development an instance's `.locale(tag)` warns once per tag.
- `registerPacks(factory, addon, map)` takes the factory. `yuga.locales` is a per-factory read-only view, `yuga.define({ locales })` is the only global registration, an instance `.locale(preset, object)` and a config `{ locale: object }` apply to their factory only.
- `define` keeps the literal `weekStart` and `yearStart` ranges. The lists of a locale are frozen.
- The codemod writes `const yugaLocale = await yuga.locale(x)` where it can, and leaves a TODO where it cannot.
