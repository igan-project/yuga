---
"yugajs": minor
---

**Breaking:** the range packs are now date packs, one per language: `yugajs/locale/range/*` is `yugajs/locale/date/*` and the type `yuga.RangePack` is `yuga.DatePack`. Change `import de from "yugajs/locale/range/de"` to `import de from "yugajs/locale/date/de"`.
