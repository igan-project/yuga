---
"yugajs": patch
---

Core is one file again: `dist/index.js` holds all of core's code instead of importing five chunks shared with the addons, which import the bindings they need from `index.js`. That saves about 390 B of brotli (6,165 B to 5,777 B), and an addon that read core's internals is no longer sized with a copy of them.
