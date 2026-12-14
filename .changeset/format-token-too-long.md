---
"yugajs": patch
---

fix(format): a format token with a name of 32,767 characters or more no longer makes every later `format()` throw. V8 compiles a regex on its first use, so `formatToken` now runs the new one once inside its `try`, and a name too long for a regex returns `null` and leaves the tokens as they were.
