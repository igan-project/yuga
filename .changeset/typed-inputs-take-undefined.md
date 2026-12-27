---
"yugajs": patch
---

- A `Temporal.Duration` passed with a unit gives an invalid duration instead of throwing.
- `undefined` counts as left out in a locale given to `define` and in a part of a duration object (`{ hours: 1, minutes: undefined }`), also in recurrence rules, `splitBy` and `iterate`.
- With `exactOptionalPropertyTypes`, options, the parts of a duration object and `weekStart` and `yearStart` in `define` may be `undefined`.
- `min`, `max` and `median` take read-only lists.
