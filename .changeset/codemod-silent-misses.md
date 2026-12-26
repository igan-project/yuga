---
"@yugajs/codemod": patch
---

Files that import Day.js through your own modules are now converted or get a TODO, `x instanceof dayjs` becomes `yuga.isYuga(x)`, a re-exported `Dayjs` type becomes `Yuga`, and a TypeScript project gets `yuga.ts`.
