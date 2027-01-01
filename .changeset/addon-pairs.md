---
"yugajs": patch
---

Apps get less code for addons they don't use: what an addon only does together with another is now
in an app only when it imports both (Rollup, Rolldown, Vite, webpack and Rspack drop it; esbuild
keeps it). `core.with()` works as before, in either order.
