---
"yugajs": minor
---

**Breaking:** the `exact` option of `diff` (`a.diff(b, "month", { exact: true })`, Temporal's calendar arithmetic) moves from core's `diff` to the `precise-diff` addon, so an app that only needs the normal `diff` gets smaller. It now needs `preciseDiff`: install it (`yuga.with(diff, preciseDiff)`, or `preciseDiff` alone, it installs `diff`), and `{ exact: true }` gives the same results as before. Without `preciseDiff` the option is ignored: `diff` returns the normal (Day.js algorithm) difference and doesn't throw. `yuga.DiffOptions.exact` is declared by `precise-diff` too.
