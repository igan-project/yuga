---
"yugajs": patch
---

`require("yugajs")` works, with every subpath (`yugajs/extension/*`, `yugajs/plugin/*`): the `exports` resolved scripts under the `import` condition only, so `require` threw `ERR_PACKAGE_PATH_NOT_EXPORTED`. They now resolve by `default` (after `types`), the build is still ES modules only, loaded by Node.js's `require(esm)` (Node.js 22.12 and later, 20.19 and later). `yugajs/package.json` is exported too.
