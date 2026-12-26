---
"@yugajs/codemod": patch
---

A file with a string as an export name (`export { dayjs as "my dayjs" }`), or with `locale(...args, object)`, is migrated instead of failing: what can't be rewritten stays, with a TODO.
