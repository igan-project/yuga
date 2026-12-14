---
"yugajs": patch
---

A locale's `weekStart` out of 0 to 6, and its `yearStart` out of 1 to 7, is the default (Sunday, and 1) instead of weeks that start on no day or are numbered wrong: only an integer in range is kept, a fraction, `NaN`, a string or any other value isn't. `yuga.Weekday` (0 is Sunday to 6) is the type of `weekStart`, and `yuga.locale(locale)` (the global function and an instance's) reports a literal `weekStart` or `yearStart` out of range as a type error (`yuga.LocaleInput`), a `number` still passes.
