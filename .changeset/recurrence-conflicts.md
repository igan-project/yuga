---
"yugajs": minor
---

`rule.conflicts(other)` of the recurrence plugin tells whether two rules share an instant: `{ conflict, decided, at, method }`. `at` is the first shared instant, or the start of the first overlap when the rules have a `duration`. It calculates rules by arithmetic and calendar walks, without generating their occurrences (`method: "calculated"`, always `decided`, even for rules without an end): yearly, monthly, weekly, daily, hourly, minutely and secondly rules with `INTERVAL`, `BYDAY` (nth weekdays too), `BYMONTH`, `BYMONTHDAY`, `BYYEARDAY`, `BYWEEKNO`, `BYHOUR`, `BYMINUTE`, `BYSECOND` (also as filters of an hourly or faster rule), `until`, any `count` (`includeStart` too), all-day rules, `dates`, `except`, durations (of days too) and time zones (split at their transitions). `BYSETPOS` is generated up to the safety caps (`method: "generated"`, `decided` is `false` when it stopped at them).
