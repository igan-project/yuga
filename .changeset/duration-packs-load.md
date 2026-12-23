---
"yugajs": minor
---

`yuga.locale.load(tag)` loads the duration-format packs too, along with the word packs of the recurrence addon: `await yuga.locale.load("de-AT")` makes `duration.toLocaleString()` print CLDR's words in every engine, with no import of `yugajs/locale/duration/de-AT`. A pack stays a fix, durations work without it in every locale, and importing a pack and passing it to `yuga.define({ locales: { de: pack } })` still works. A tag finds the pack of its region by its shortest tag (`de-AT`, `zh-TW`, `es-419`) before the one of its language. The packs are not in the addon's bundle, each is a chunk that loads on demand.
