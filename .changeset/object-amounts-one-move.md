---
"yugajs": minor
---

**Breaking:** with the inputs addon, the order of the keys of an object given to `add` or `subtract` no longer matters. All amounts are added in one move, the same as `Temporal` and a duration of the same object: years, quarters and months first, then weeks and days, then hours and smaller units as time. Before, each key was added to the result of the one before: `yuga("2024-01-30").add({ days: 1, months: 1 })` was February 29 and is now March 1, the same as `add({ months: 1, days: 1 })`. `set` with an object still applies its keys in order.
