---
"yugajs": minor
---

`rule.conflicts(rules)` of the recurrence plugin takes a list and returns an aligned array of results (`results[i]` is `rule.conflicts(rules[i])`), and `yuga.recurrence.conflicts(rules)` returns every pair of a list that conflicts or isn't decided, as `{ a, b, conflict, decided, at, method }` in the order of the list, leaving out the pairs decided not to conflict. `conflicts` is faster: what a rule is calculated from is kept on it, days are read from tables by type of year, a walk of two filtered rules goes along the sparser one and stops at the first pair, and rules on different times of the day are decided without a search (some pairs that used to give up undecided are now decided). The work cap now counts offset lookups, so a pair that came near the old cap may now come back undecided. A list of more than 100,000 entries gives no results.
