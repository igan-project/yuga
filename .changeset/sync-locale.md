---
"yugajs": minor
---

Choosing a locale is synchronous, and the app imports the packs (#586). `yuga.locale(tag)` returns the new factory at once (no promise), printing the engine's text plus the packs that factory already has. `await yuga.locale(tag, { preload })` (unreleased) and the `import()` tables inside the addons are gone: a bundler no longer emits a chunk for every pack, the app chooses its own split points.

- `import fr from "yugajs/locale/fr"` holds every pack for that locale (words, duration, range, recurrence, the kinds that have text for it): `yuga.locale(fr)`. A module namespace is taken too, `yuga.locale(await import("yugajs/locale/fr"))`, for a lazy import.
- Per kind, `yugajs/locale/<kind>/<tag>` (unchanged paths) are passed as an array: `yuga.locale("fr", [frRange, frWords])`. Each pack says its kind and tag.
- A pack for an addon the factory doesn't have is ignored, nothing throws. A tag the factory has packs for keeps them: `yuga.locale(fr).locale("en").locale("fr")` prints CLDR's French again.
- `yuga("2024-05-15").locale("fr")` is still synchronous and uses its factory's packs; in development it warns once when that factory has none, pointing at the `yugajs/locale/<tag>` that holds the packs, and says nothing for a language that has no packs.
- Setting a factory's locale and back no longer waits on a promise (#575).
- `yuga.locale.load(tag)` of 0.4.0: the codemod rewrites a call with a literal tag to `import fr from "yugajs/locale/fr"` and `yuga.locale(fr)`.
