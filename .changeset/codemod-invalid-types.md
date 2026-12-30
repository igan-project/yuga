---
"@yugajs/codemod": minor
---

The codemod works with yugajs's types for invalid dates: the module's `Yuga` type is a valid date. In TypeScript projects, the places that use a date which may be invalid are now type errors to check. The summary and the README say how. A rerun updates the `Yuga` type of a module an earlier version wrote.
