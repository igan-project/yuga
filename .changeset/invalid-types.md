---
"yugajs": minor
---

**Breaking:** invalid values have a type of their own. Reading text, numbers, `Date`s and the rest gives a union such as `Yuga | Yuga.Invalid`, and only `isValid()`, `or()` and `reason` can be used until it's checked. Durations are read the same way, unless their amounts are written in the code. Valid values give valid values, unless a unit, a time zone or an offset comes from a `string` variable, `set` rejects values out of range, or `periods`, `parseZone`, `min`, `preciseDiff` or a format read text. A method that takes another date takes a valid one, or text as before. `or(fallback)` and `reason` (why a value is invalid) are new, `Yuga.Valid` and `Duration.Valid` are removed. What runs gives the same results.
