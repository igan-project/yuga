---
"yugajs": minor
---

`rule.conflicts(other)` of the recurrence plugin tells whether two rules share an instant: `{ conflict, decided, at, method }`. `at` is the first shared instant, or the start of the first overlap when the rules have a `duration`. It calculates daily, weekly, hourly, minutely and secondly rules (with `INTERVAL`, `BYDAY` weekdays, `BYHOUR`, `BYMINUTE`, `BYSECOND`, `until`, `count`, `dates`, `except` and time zones) by arithmetic, without generating their occurrences (`method: "calculated"`), and generates the other rules, up to the safety caps (`method: "generated"`, `decided` is `false` when it stopped at them).
