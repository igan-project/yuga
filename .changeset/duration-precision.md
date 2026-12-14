---
"yugajs": minor
---

**Breaking:** `duration.format` (`yugajs/plugin/duration-format`) cuts the last unit by default, like `Intl.DurationFormat` and `Temporal.Duration#toString`, instead of rounding it: `yuga.duration(59_600).format("m:ss", { trim: false })` is `"0:59"` (it was `"1:00"`), and with `precision: 1` `"0:59.6"`. The new `roundingMode` setting takes Temporal's values: `"trunc"` (the default), `"floor"`, `"ceil"`, `"expand"`, `"halfTrunc"`, `"halfFloor"`, `"halfCeil"`, `"halfExpand"` (the old rounding) and `"halfEven"`, and a negative duration is rounded the way Temporal does (`"floor"` is toward -Infinity). A rounding up carries into the higher units (`3_599_600` ms in `"h:mm:ss"` with `"halfExpand"` is `"1:00:00"`). An unknown `roundingMode` is the default.

**Breaking:** `precision` is an integer from 0 to 9, like `Intl.DurationFormat`'s `fractionalDigits`. A literal outside that range is a type error, while any `number` still type-checks (`yuga.DurationPrecision` is the 0 to 9 type). A negative one (it rounded the integer digits), one over 9, a fraction or `NaN` is the default, `0`. The `useSignificantDigits` setting is removed, and so is `trunc` (use `roundingMode: "trunc"`, now the default).

`trim` is typed: a single word has to be a `yuga.DurationTrim` (`"large"`, `"small"`, `"both"`, `"mid"`, `"final"`, `"all"`), so a misspelling is a type error and the words autocomplete, while a combination of them (`"large mid"`, an array) and any `string` variable still type-check.
