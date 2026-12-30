---
"yugajs": minor
---

**Breaking:** the range packs are now date packs, one per language: `yugajs/locale/range/*` is `yugajs/locale/date/*` and the type `yuga.RangePack` is `yuga.DatePack`. Change `import de from "yugajs/locale/range/de"` to `import de from "yugajs/locale/date/de"`. The same pack now fixes a date's `toLocaleString` as well as `formatRange`, and it brings the code that writes its patterns, so `interval` and `locales` are smaller in apps without a pack.
