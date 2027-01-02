---
"yugajs": patch
---

Apps get less code for addons they don't use. What these addons only do together is now in an app
only when it imports both (Rollup, Rolldown, Vite and webpack drop it, esbuild keeps it):
`recurrence` with `chronology`, `interval` and `observable`, `plain` with `relativeTime`,
`localizedFormat` and `duration`, and `weeks` with `customParseFormat`. `core.with()` works as
before, in either order.

A `w` or `ww` token that your own addon adds to `yuga.$.parseTokens` before `weeks` now stays.
