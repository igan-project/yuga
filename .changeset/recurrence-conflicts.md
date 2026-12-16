---
"yugajs": minor
---

`rule.conflicts(other)` of the recurrence plugin tells whether two rules share an instant, by generating and merging both: `{ conflict, decided, at }`. `at` is the first shared instant, or the start of the first overlap when both rules have a `duration`. `decided` is `false` when it stopped at the safety caps before it reached the end of both rules.
