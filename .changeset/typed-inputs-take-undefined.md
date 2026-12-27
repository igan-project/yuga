---
"yugajs": patch
---

A `Temporal.Duration` passed with a unit gives an invalid duration instead of throwing, and `undefined` in a locale given to `define`, or as a part of a duration object in a recurrence rule, `splitBy` or `iterate`, counts as left out. With `exactOptionalPropertyTypes`, options, the parts of a duration object and `weekStart` and `yearStart` in `define` may now be `undefined` (a locale's names and words may not), and `min`, `max` and `median` take read-only lists.
