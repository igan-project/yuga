---
"yugajs": minor
---

`yuga.$.hook(name, wrap)` adds a hook on top of the one already set, so several extensions can share `parseString`, `zoneOf`, `preparse`, `postformat` and `parseFormat`: `wrap` gets the previous hook and returns the new one. `parseString` and `zoneOf` fall back to the previous hook when they have no answer, the others transform its output. `iso`, `pre-parse-post-format` and `localized-format` set theirs with it, so an extension of yours that reads other strings no longer turns `yuga("2024-W20-3")` invalid (or the other way around). Assigning a hook directly still replaces it.
