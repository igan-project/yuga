---
"@yugajs/codemod": patch
---

In a monorepo each package that imports Day.js now gets its own `yuga` module, so no converted import leaves its package, and re-exported Day.js types name the yuga types that replace them.
