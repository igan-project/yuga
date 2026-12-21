---
"yugajs": patch
---

The Day.js codemod makes one configured module (`yuga.ts` next to the first `dayjs.extend` call, or the path of `--module`) with `export const yuga = base.with(...)`, imports addons from `yugajs/addons`, and rewrites every `dayjs` import to import that module. The `extend` calls are removed, one in a block becomes unconditional with a warning.
