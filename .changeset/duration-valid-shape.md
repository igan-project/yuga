---
"yugajs": minor
---

A duration has `isValid()`, and input it can't read is an invalid duration, not a zero one: `yuga.duration("x")`, an object with a key that isn't a unit, a `NaN` or infinite part or number are invalid (Day.js gives `P0D`, so a typo no longer becomes zero). An invalid duration has `NaN` getters and totals (`hours()`, `asHours()`, `get()`), `"Invalid Duration"` as its `toISOString()` and `format()`, `null` as its `toJSON()` and `toTemporal()`, and an invalid result for `add` and `subtract`, and for a date's `add` and `subtract` of it. The `duration-format` addon's `format()` is `"Invalid Duration"` too (it was zero). `isValid()` narrows like an interval's, `toJSON()` is a `string` after it.

- Breaking: `recurrence.duration` is a method, `recurrence.duration()`, the same shape as `interval.duration()` (a value read from the rule, like `count()`, where the rule's own part is `options.duration`). It is still `null` when unset or invalid.
- Breaking: `toJSON()` of an invalid duration is `null` (it was `"P0D"`), and `toISOString()` is `"Invalid Duration"`.
- The codemod flags `dayjs.duration("text")` where the text isn't ISO 8601.
