---
"yugajs": patch
---

Apps get less code for addons they don't use: what `recurrence` does with `chronology`, `interval` and `observable`, and `weeks` with `customParseFormat`, is now in an app only when it imports both (Rollup, Rolldown, Vite and webpack drop it, esbuild keeps it). `core.with()` works as before, in either order.

A `w` or `ww` token that your own addon adds to `yuga.$.parseTokens` before `weeks` now stays.
