---
"yugajs": patch
---

A `Temporal.Duration` passed with a unit now gives an invalid duration instead of throwing, and a value that is `undefined` in a locale given to `define` or in a recurrence rule's `duration` counts as left out. With `exactOptionalPropertyTypes`, options now take a value that may be `undefined`, and `min`, `max`, `median`, `stopTrim` and a custom calendar's month names take read-only lists.
